// Control programme adherence: how many executions a schedule called for in a
// period, how many were recorded, how many met their due time, and how many
// were missed. «Expected» follows the calendar (owner, 11/12/2026): a daily
// control expects its set times of every day of the period (Monday–Friday for
// a weekdays-only one), a weekly one every week that ends (Sunday) in it, a
// monthly or yearly one every month or year that ends in it; while the period
// runs, only what is already due (its deadline has passed, or it was done
// early). Missed = expected − done; the headline rate is the on-time
// adherence: on-time entries / expected. Which entries count and which were
// on time follow the due rules (controlDueRules.executionMarks): the first N
// entries of a day by their slot deadline; otherwise by the deadline the
// previous entry set. Extra entries never count.
import { executionMarks, isDailyFrequency, isWeekdaysOnly, periodUnit, requiredPerPeriod, slotDeadline, slotStarts, zonedInstant, zonedParts } from './controlDueRules'
import { assignmentProgress } from './controlScheduling'
import { ADHERENCE_TARGET } from './adherenceTarget'
import type { ControlExecution, ControlFrequency, ControlRecord, ControlRow } from './controlTypes'

type Instant = Date | string | number
// The counts of a period: due, done (counted: never more than due), on time,
// late and missed, and the rates of the due ones done (rate) and done on time
// (onTimeRate, the headline), null when nothing was due.
export interface AdherenceCounts { expected: number, performed: number, counted: number, onTime: number, late: number, missed: number, rate: number | null, onTimeRate: number | null }
// The totals of several lines (the programme's leave out the late ones).
export type AdherenceTotals = Omit<AdherenceCounts, 'late'> & { late?: number }
// A day (or week) short of its entries, with the set times missed.
export interface MissedDay { day: string, missing: number, times?: string[], week?: boolean }
// A line of the adherence report (control × department) with its counts.
export interface AdherenceLine extends AdherenceCounts { item: ControlRecord, department: string, frequency: ControlFrequency, missedDays?: MissedDay[] }
// The head of a group: a control, or a department named as one.
export type GroupHead = Pick<ControlRecord, 'id' | 'title'> & Partial<Omit<ControlRecord, 'id' | 'title'>>
// An entry as the history is counted.
type HistoryEntry = Pick<ControlExecution, 'at'> & Partial<Pick<ControlExecution, 'status' | 'cancelledAt' | 'isExtra' | 'responseData'>>
type Counts = Map<string, { performed: number, onTime: number }>
type LocalDay = { year: number, month: number, day: number }
// A line as the groups add it up.
type GroupedLine = Pick<AdherenceLine, 'department' | 'expected' | 'performed' | 'onTime' | 'missed'> & { item: GroupHead }
interface LineGroup<L extends GroupedLine = AdherenceLine> { key: string, lines: L[], item: GroupHead, department?: string }
// A control (or a department) with its lines and their totals.
export interface AdherenceGroup<L extends GroupedLine = AdherenceLine> extends LineGroup<L> { totals: AdherenceCounts }

const HOUR = 3600000, DAY = 24 * HOUR

// Length of one scheduled slot in milliseconds.
export function slotLength(frequency: ControlFrequency = {}) {
  const interval = Math.max(1, Number(frequency.interval) || 1)
  if (frequency.kind === 'daily') {
    const perDay = Math.max(1, (frequency.times || []).filter(Boolean).length || Number(frequency.timesPerDay) || 1)
    return DAY / perDay
  }
  if (frequency.kind === 'weekly') return 7 * DAY * interval
  if (frequency.kind === 'monthly') return 30.4375 * DAY * interval
  if (frequency.kind === 'yearly') return 365.25 * DAY * interval
  return DAY * interval
}

const civilNumber = (d: LocalDay) => Math.round(Date.UTC(d.year, d.month - 1, d.day) / DAY)
const civilOf = (n: number): LocalDay => { const t = new Date(n * DAY); return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() } }
const isWeekendNumber = (n: number) => { const weekday = new Date(n * DAY).getUTCDay(); return weekday === 0 || weekday === 6 }
const positive = (value: unknown) => { const n = Math.floor(Number(value)); return Number.isFinite(n) && n >= 1 ? n : 1 }

// The calendar unit of a schedule (day, week Monday–Sunday, month, year) holding a local day, as a running number.
function unitIndex(unit: string, d: LocalDay) {
  if (unit === 'month') return d.year * 12 + d.month - 1
  if (unit === 'year') return d.year
  const n = civilNumber(d)
  return unit === 'week' ? Math.floor((n + 3) / 7) : n
}
// The last second of unit `i` (Athens): its deadline.
function unitDeadline(unit: string, i: number) {
  const next = unit === 'month' ? { year: Math.floor((i + 1) / 12), month: ((i + 1) % 12) + 1, day: 1 } : unit === 'year' ? { year: i + 1, month: 1, day: 1 } : civilOf(unit === 'week' ? (i + 1) * 7 - 3 : i + 1)
  return zonedInstant(next.year, next.month, next.day, 0).getTime() - 1000
}

// The slots of a daily control due in (from, to]: those whose deadline falls in it, day by day (Saturday and Sunday
// skipped for a weekdays-only control). Only the first and last day are looked at slot by slot.
function dueSlots(frequency: ControlFrequency, from: number, to: number) {
  const n0 = civilNumber(zonedParts(from)), n1 = civilNumber(zonedParts(to))
  const slots = requiredPerPeriod(frequency)
  let count = 0
  for (let n = n0; n <= n1; n += 1) {
    if (isWeekdaysOnly(frequency) && isWeekendNumber(n)) continue
    if (n > n0 && n < n1) { count += slots; continue }
    for (let i = 0; i < slots; i += 1) { const t = slotDeadline(frequency, civilOf(n), i).getTime(); if (t > from && t <= to) count += 1 }
  }
  return count
}

// Expected executions in (from, to], by the calendar (owner, 11/12/2026): a daily control its set times of each day
// (only those whose deadline has passed by `to`), a weekly one each week whose Sunday falls in it, a monthly or yearly
// one each month or year that ends in it, «every N days» each N-th day. «Every N» weeks, months or years counts every
// N-th unit from the one holding `anchor` (when the schedule started: its first deadline is the end of that unit, as
// in the database), or, without one, the units that end a block of N (every 3 months: March, June, September, December).
export function expectedOccurrences(frequency: ControlFrequency, from: Instant, to: Instant, anchor: Instant | null = null) {
  const start = new Date(from).getTime(), end = new Date(to).getTime()
  if (!(end > start)) return 0
  if (isDailyFrequency(frequency)) return dueSlots(frequency, start, end)
  const unit = periodUnit(frequency)
  const k = positive(frequency?.interval)
  const i0 = unitIndex(unit, zonedParts(start)), i1 = unitIndex(unit, zonedParts(end))
  const a = anchor ? unitIndex(unit, zonedParts(anchor)) : null
  let count = 0
  for (let i = i0; i <= i1; i += 1) {
    if (k > 1 && (a == null ? (i + 1) % k !== 0 : (((i - a) % k) + k) % k !== 0)) continue
    if (i > i0 && i < i1) { count += 1; continue }
    const deadline = unitDeadline(unit, i)
    if (deadline > start && deadline <= end) count += 1
  }
  return count
}

// The unit holding `end` (today, this week, month or year) may not have ended by then (the period still runs, or is
// shorter than the unit: a weekly control on a single day): what is not yet due in it counts once it is done (done
// early), never more than it asks. The entries already done in it beyond what was due by `end`, up to what is still to come.
function doneAhead(frequency: ControlFrequency, start: number, end: number, doneInUnit: number) {
  if (!(doneInUnit > 0)) return 0
  if (!isDailyFrequency(frequency)) {
    const unit = periodUnit(frequency)
    return unitDeadline(unit, unitIndex(unit, zonedParts(end))) > end ? 1 : 0
  }
  const n = civilNumber(zonedParts(end))
  if (isWeekdaysOnly(frequency) && isWeekendNumber(n)) return 0
  const deadlines = Array.from({ length: requiredPerPeriod(frequency) }, (_, i) => slotDeadline(frequency, civilOf(n), i).getTime()).filter((t) => t > start)
  const passed = deadlines.filter((t) => t <= end).length
  return Math.min(deadlines.length - passed, Math.max(0, doneInUnit - passed))
}

// The start of the unit (day, week, month, year) holding `at`.
function unitStartOf(frequency: ControlFrequency, at: number) {
  const unit = periodUnit(frequency)
  const i = unitIndex(unit, zonedParts(at))
  const d = unit === 'month' ? { year: Math.floor(i / 12), month: (i % 12) + 1, day: 1 } : unit === 'year' ? { year: i, month: 1, day: 1 } : civilOf(unit === 'week' ? i * 7 - 3 : i)
  return zonedInstant(d.year, d.month, d.day, 0).getTime()
}

// The rates of a line or a total: done (never above what was due) and done on time, of what was due.
export const adherenceRates = (expected: number, performed: number, onTime: number) => ({
  rate: expected ? Math.round((Math.min(performed, expected) / expected) * 100) : null,
  onTimeRate: expected ? Math.round((Math.min(onTime, expected) / expected) * 100) : null,
})

// Counted and on-time executions of one assignment's history within [start, end].
export function countAdherence(history: HistoryEntry[], frequency: ControlFrequency, start: Date, end: Date) {
  const marks = executionMarks(history, frequency).filter((mark) => mark.counted && new Date(mark.at) >= start && new Date(mark.at) <= end)
  return { performed: marks.length, onTime: marks.filter((mark) => mark.onTime).length }
}

// When an assignment's schedule starts: the later of the day the control was given to the department
// (control_assignments.created_at, owner 26/11/2026) and the day the control was created.
export function assignmentStart(assignment: { createdAt?: string | null } | null | undefined, item: { createdAt?: string | null } | null | undefined) {
  const times = [assignment?.createdAt, item?.createdAt].filter(Boolean).map((value) => new Date(value as string).getTime()).filter(Number.isFinite)
  return times.length ? new Date(Math.max(...times)).toISOString() : null
}

// One assignment (control × department) over [from, to]. `counts`
// ({ performed, onTime }) comes from the database (control_adherence_counts,
// which applies the same start, end and grace); without it the history is counted.
// `currentDone`: the entries of the unit not yet ended at the end (today, this week…), from the database's
// period progress while the period runs; without it the history is counted. Missed = expected − done.
export function assignmentAdherence({ frequency, history = [], startedAt = null, counts = null, currentDone = null }: { frequency: ControlFrequency, history?: HistoryEntry[], startedAt?: string | null, counts?: { performed: number, onTime: number } | null, currentDone?: number | null }, { from, to, now = new Date() }: { from: Instant, to: Instant, now?: Instant }) {
  const start = new Date(Math.max(new Date(from).getTime(), startedAt ? new Date(startedAt).getTime() : -Infinity))
  const end = new Date(Math.min(new Date(to).getTime(), new Date(now).getTime()))
  const { performed, onTime } = counts || countAdherence(history, frequency, start, end)
  let expected = expectedOccurrences(frequency, start, end, startedAt)
  // What was done ahead of its deadline in the unit not yet ended at the end is due too.
  if (end > start) {
    const unitFrom = new Date(Math.max(unitStartOf(frequency, end.getTime()), start.getTime()))
    const inUnit = currentDone ?? countAdherence(history, frequency, unitFrom, end).performed
    expected += doneAhead(frequency, start.getTime(), end.getTime(), Math.min(inUnit, performed))
  }
  const counted = Math.min(performed, expected)
  return {
    expected,
    performed,
    counted,
    onTime,
    late: performed - onTime,
    missed: Math.max(0, expected - performed),
    ...adherenceRates(expected, performed, onTime),
  }
}

// Inactive and archived controls, and departments where a control is paused, are left out of the adherence.
export const inAdherence = (item: Pick<ControlRecord, 'status'> | null | undefined, assignment: { status?: string } | null | undefined) => Boolean(assignment) && item?.status !== 'inactive' && item?.status !== 'archived' && assignment?.status !== 'paused'

// Rows for the programme: one per control and department, plus totals.
// countsByAssignment: Map(assignment id → { performed, onTime }) from the
// database; null counts each assignment's loaded history (the demo).
export function programmeAdherence(rows: ControlRow[] | null | undefined, period: { from: Instant, to: Instant, now?: Instant }, countsByAssignment: Counts | null = null) {
  const lines: AdherenceLine[] = []
  for (const { item, departments } of rows || []) {
    for (const department of departments) {
      const assignment = item.assignments?.[department]
      if (!inAdherence(item, assignment)) continue
      const counts = countsByAssignment ? countsByAssignment.get(assignment.dbId) || { performed: 0, onTime: 0 } : null
      // With the database's counts, the running unit's entries are its period progress while the period runs (the
      // history is partial); a closed period counts the loaded history.
      const running = new Date(period.to).getTime() >= new Date(period.now ?? Date.now()).getTime()
      const currentDone = countsByAssignment && running ? assignmentProgress(item, department, new Date(period.now ?? Date.now()))?.done ?? 0 : null
      const result = assignmentAdherence({ frequency: assignment.frequency || item.frequency, history: assignment.history || [], startedAt: assignmentStart(assignment, item), counts, currentDone }, period)
      if (!result.expected && !result.performed) continue
      lines.push({ item, department, frequency: assignment.frequency || item.frequency, ...result })
    }
  }
  return { lines, totals: adherenceTotals(lines) }
}

// The totals of lines: each line counts what it did of what it was due (never more), so the totals keep
// missed = expected − done and the rates of what was due.
export function linesTotals(lines: (Pick<AdherenceLine, 'expected' | 'performed' | 'onTime'> & { missed?: number })[]) {
  const expected = lines.reduce((sum, line) => sum + line.expected, 0)
  const counted = lines.reduce((sum, line) => sum + Math.min(line.performed, line.expected), 0)
  const performed = lines.reduce((sum, line) => sum + line.performed, 0)
  const onTime = lines.reduce((sum, line) => sum + line.onTime, 0)
  const onTimeCounted = lines.reduce((sum, line) => sum + Math.min(line.onTime, line.expected), 0)
  return {
    expected,
    performed,
    counted,
    onTime,
    late: performed - onTime,
    missed: lines.reduce((sum, line) => sum + (line.missed || 0), 0),
    rate: expected ? Math.round((counted / expected) * 100) : null,
    onTimeRate: expected ? Math.round((onTimeCounted / expected) * 100) : null,
  }
}
// The worst on-time adherence first.
const byHeadline = (a: { onTimeRate: number | null, title: string }, b: { onTimeRate: number | null, title: string }) => (a.onTimeRate ?? 101) - (b.onTimeRate ?? 101) || a.title.localeCompare(b.title, 'el')

// The totals of adherence lines (worst line first).
function adherenceTotals(lines: AdherenceLine[]): AdherenceTotals {
  lines.sort((a, b) => byHeadline({ onTimeRate: a.onTimeRate, title: String(a.item.title) }, { onTimeRate: b.onTimeRate, title: String(b.item.title) }))
  return linesTotals(lines)
}

// Today: the entries a daily control asks for today and how many are done
// (weekly, monthly and yearly controls have no share of a day; a weekdays-only
// control asks nothing at the weekend; an inactive control or a paused
// department nothing). `due`: what is due so far, the set times whose
// deadline has passed or that were done early; `later`: the rest of the day.
// null when the day asks nothing.
export function todayProgress(item: ControlRecord, department: string, now: Instant = new Date()) {
  const assignment = item.assignments?.[department]
  if (!inAdherence(item, assignment)) return null
  const frequency = assignment.frequency || item.frequency || {}
  if (periodUnit(frequency) !== 'day') return null
  const p = zonedParts(now)
  const weekday = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()
  if (isWeekdaysOnly(frequency) && (weekday === 0 || weekday === 6)) return null
  const progress = assignmentProgress(item, department, now)
  if (!progress?.required) return null
  const day = { year: p.year, month: p.month, day: p.day }
  const passed = Array.from({ length: progress.required }, (_, index) => slotDeadline(frequency, day, index)).filter((deadline) => deadline < new Date(now)).length
  const due = Math.max(passed, Math.min(progress.done, progress.required))
  return { required: progress.required, done: progress.done, passed, due, later: progress.required - due }
}

// «Today» in the adherence lines: due = what is due so far (the set times
// whose deadline has passed, or done early), done = what is recorded so far,
// on time from the day's counts.
export function todayAdherence(rows: ControlRow[] | null | undefined, countsByAssignment: Counts | null = null, now: Date = new Date()) {
  const lines: AdherenceLine[] = []
  const from = periodRange('today', now).from
  for (const { item, departments } of rows || []) {
    for (const department of departments) {
      const progress = todayProgress(item, department, now)
      if (!progress) continue
      const assignment = item.assignments[department]
      const frequency = assignment.frequency || item.frequency
      const counts = countsByAssignment ? countsByAssignment.get(assignment.dbId) || { performed: 0, onTime: 0 } : countAdherence(assignment.history || [], frequency, from, now)
      // Today asks only what is already due: a set time whose deadline has not
      // come yet is neither missed nor counted against the day.
      const p = zonedParts(now)
      const { passed, due: expected } = progress
      const performed = progress.done
      const missed = Math.max(0, expected - performed)
      const onTime = Math.min(counts.onTime, performed)
      const today = isoDay(p)
      const minutes = entryDaysFromHistory(assignment.history || []).get(today) || []
      const dueTimes = slotStarts(frequency).slice(0, passed)
      const times = missed ? uncoveredTimes({ ...frequency, times: dueTimes.map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`) }, minutes) : []
      lines.push({ item, department, frequency, expected, performed, counted: Math.min(performed, expected), onTime, late: performed - onTime, missed, missedDays: missed ? [{ day: today, missing: missed, times: times.length === missed ? times : [] }] : [], ...adherenceRates(expected, performed, onTime) })
    }
  }
  return { lines, totals: adherenceTotals(lines) }
}

// The adherence of any period the page offers: today as it stands, any other period up to its end (or now).
export function periodAdherence(rows: ControlRow[] | null | undefined, period: string, countsByAssignment: Counts | null = null, now: Date = new Date()) {
  return isToday(period) ? todayAdherence(rows, countsByAssignment, now) : programmeAdherence(rows, periodRange(period, now), countsByAssignment)
}

// The periods of the page (owner, 2/11/2026): a calendar day, month, quarter, half-year or year, stepped back with ‹ ›.
// A period is «unit» (the current one) or «unit@-n» (n back): «month@-1» is last month. The old rolling keys (30d, 60d,
// 6m, 12m) still read, for saved views and the internal reports.
export const ADHERENCE_PERIODS = ['day', 'month', 'quarter', 'half', 'year']
export const DEFAULT_PERIOD = 'month'
const LEGACY: Record<string, string> = { today: 'day', '30d': 'month', '60d': 'month', '6m': 'half', '12m': 'year' }
export function parsePeriod(key: string | null | undefined = DEFAULT_PERIOD): { unit: string, offset: number, legacy?: string } {
  const [unit, offset] = String(key || DEFAULT_PERIOD).split('@')
  if (ADHERENCE_PERIODS.includes(unit)) return { unit, offset: Math.min(0, Number(offset) || 0) }
  return { unit: LEGACY[unit] || DEFAULT_PERIOD, offset: 0, legacy: unit }
}
export const periodKey = (unit: string, offset = 0) => (offset ? `${unit}@${offset}` : unit)
export const isToday = (key: string | null | undefined) => { const { unit, offset, legacy } = parsePeriod(key); return unit === 'day' && offset === 0 && (!legacy || legacy === 'today') }
// Moves a period back (-1) or forward (+1), never past the current one.
export const stepPeriod = (key: string, delta: number) => { const { unit, offset } = parsePeriod(key); return periodKey(unit, Math.min(0, offset + delta)) }
export const normalizePeriod = (key: string | null | undefined) => { const { unit, offset } = parsePeriod(key); return periodKey(unit, offset) }

// [start, end) of a calendar period in Athens.
function calendarBounds(unit: string, offset: number, now: Instant) {
  const p = zonedParts(now)
  if (unit === 'day') { const s = zonedInstant(p.year, p.month, p.day + offset, 0); const e = zonedInstant(p.year, p.month, p.day + offset + 1, 0); return { from: s, end: e } }
  const months = ({ month: 1, quarter: 3, half: 6, year: 12 } as Record<string, number>)[unit]
  const index = Math.floor((p.year * 12 + p.month - 1) / months) + offset
  const startMonth = index * months
  const from = zonedInstant(Math.floor(startMonth / 12), (startMonth % 12) + 1, 1, 0)
  const next = startMonth + months
  return { from, end: zonedInstant(Math.floor(next / 12), (next % 12) + 1, 1, 0) }
}

const ROLLING: Record<string, Record<string, string>> = {
  el: { '30d': '30 ημ.', '60d': '60 ημ.', '6m': '6 μήνες', '12m': '12 μήνες', '90d': '90 ημ.' },
  en: { '30d': '30 days', '60d': '60 days', '6m': '6 months', '12m': '12 months', '90d': '90 days' },
}
const MONTHS: Record<string, string[]> = { el: ['Ιαν', 'Φεβ', 'Μαρ', 'Απρ', 'Μάι', 'Ιουν', 'Ιουλ', 'Αυγ', 'Σεπ', 'Οκτ', 'Νοε', 'Δεκ'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] }
// The units' names, for the period selector.
export const periodUnitLabel = (unit: string, language = 'el') => ({ el: { day: 'Ημέρα', month: 'Μήνας', quarter: 'Τρίμηνο', half: 'Εξάμηνο', year: 'Έτος' }, en: { day: 'Day', month: 'Month', quarter: 'Quarter', half: 'Half-year', year: 'Year' } } as Record<string, Record<string, string>>)[language === 'en' ? 'en' : 'el'][unit] || unit

// The short name of a period, for the chips and the column headings: «Σήμερα», «1/11», «Οκτ 2026», «3ο τρίμ. 2026», «2ο εξάμ. 2026», «2026».
export function periodShort(key: string, language = 'el', now: Instant = new Date()) {
  const en = language === 'en', lang = en ? 'en' : 'el'
  if (ROLLING[lang][key]) return ROLLING[lang][key]
  const { unit, offset } = parsePeriod(key)
  if (isToday(key)) return en ? 'Today' : 'Σήμερα'
  const { from } = calendarBounds(unit, offset, now)
  const p = zonedParts(from)
  if (unit === 'day') return `${p.day}/${p.month}/${p.year}`
  if (unit === 'month') return `${MONTHS[lang][p.month - 1]} ${p.year}`
  if (unit === 'quarter') { const q = Math.floor((p.month - 1) / 3) + 1; return en ? `Q${q} ${p.year}` : `${q}ο τρίμ. ${p.year}` }
  if (unit === 'half') { const h = p.month > 6 ? 2 : 1; return en ? `H${h} ${p.year}` : `${h}ο εξάμ. ${p.year}` }
  return String(p.year)
}

// Where the reports end: now, or, while the entries come in from elsewhere once a day
// (no entry at all in the hospital for 6 hours), the end of the last day with entries,
// so the day the import has not reached yet is not counted as missed.
export const REPORT_GAP_HOURS = 6
export function reportEnd(lastEntryAt: Instant | null | undefined, now: Date = new Date()) {
  if (!lastEntryAt) return new Date(now)
  const last = new Date(lastEntryAt)
  if (now.getTime() - last.getTime() <= REPORT_GAP_HOURS * HOUR) return new Date(now)
  const p = zonedParts(last)
  return new Date(zonedInstant(p.year, p.month, p.day + 1, 0).getTime() - 1000)
}

export function periodRange(key: string, now: Date = new Date()) {
  const to = new Date(now)
  const from = new Date(now)
  const calendar = parsePeriod(key)
  if (!calendar.legacy && !isToday(key)) {
    // The period's end, or now while it runs; the time it starts holds the whole first day.
    const bounds = calendarBounds(calendar.unit, calendar.offset, now)
    return { from: bounds.from, to: new Date(Math.min(bounds.end.getTime() - 1000, now.getTime())), now }
  }
  if (isToday(key)) { const p = zonedParts(now); return { from: zonedInstant(p.year, p.month, p.day, 0), to, now } }
  if (key === '60d') from.setDate(from.getDate() - 60)
  else if (key === '6m') from.setMonth(from.getMonth() - 6)
  else if (key === '90d') from.setDate(from.getDate() - 90)
  else if (key === '12m') from.setFullYear(from.getFullYear() - 1)
  else if (key === 'year') { from.setMonth(0, 1); from.setHours(0, 0, 0, 0) }
  else from.setDate(from.getDate() - 30)
  return { from, to, now }
}

export const adherenceTone = (rate: number | null | undefined) => (rate == null ? 'neutral' : rate >= ADHERENCE_TARGET ? 'good' : rate >= 75 ? 'fair' : 'low')

// The adherence rows grouped by control (worst first): each group carries the
// control's totals across its departments, counted like the programme totals.
export function groupAdherenceLines<L extends GroupedLine>(lines: L[] = []) {
  return groupLinesBy(lines, (line) => line.item.id, (line) => ({ item: line.item }))
}

// The same rows grouped by department (worst first): each group carries the
// department's totals and its controls.
export function groupAdherenceByDepartment<L extends GroupedLine>(lines: L[] = []) {
  return groupLinesBy(lines, (line) => line.department, (line) => ({ department: line.department, item: { id: line.department, title: line.department } }))
}

function groupLinesBy<L extends GroupedLine>(lines: L[], keyOf: (line: L) => string, headOf: (line: L) => { item: GroupHead, department?: string }) {
  const groups = new Map<string, LineGroup<L>>()
  for (const line of lines) {
    const key = keyOf(line)
    if (!groups.has(key)) groups.set(key, { ...headOf(line), key, lines: [] })
    groups.get(key)!.lines.push(line)
  }
  return [...groups.values()].map((group): AdherenceGroup<L> => ({ ...group, totals: linesTotals(group.lines) }))
    .sort((a, b) => byHeadline({ onTimeRate: a.totals.onTimeRate, title: String(a.item.title) }, { onTimeRate: b.totals.onTimeRate, title: String(b.item.title) }))
}

const isoDay = (d: LocalDay) => `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`

// The regular entries of a history per local day (Athens): Map('YYYY-MM-DD' →
// minutes after midnight of each entry).
export function entryDaysFromHistory(history: Partial<HistoryEntry>[] = []) {
  const days = new Map<string, number[]>()
  for (const row of history) {
    if (!row?.at || row.status === 'cancelled' || row.cancelledAt || row.isExtra || row.responseData?.isExtra) continue
    const p = zonedParts(row.at)
    const key = isoDay(p)
    if (!days.has(key)) days.set(key, [])
    days.get(key)!.push(p.hour * 60 + p.minute)
  }
  for (const list of days.values()) list.sort((a, b) => a - b)
  return days
}

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

// The set times a day's entries did not cover: each entry is paired with the
// nearest free set time; the set times left over were missed.
export function uncoveredTimes(frequency: ControlFrequency = {}, minutes: number[] = []) {
  const slots = slotStarts(frequency).map((at) => ({ at, taken: false }))
  const pairs: { entry: number, slot: { at: number, taken: boolean }, distance: number }[] = []
  for (const entry of minutes) for (const slot of slots) pairs.push({ entry, slot, distance: Math.abs(entry - slot.at) })
  pairs.sort((a, b) => a.distance - b.distance)
  const used = new Set()
  for (const pair of pairs) {
    if (pair.slot.taken || used.has(pair.entry)) continue
    pair.slot.taken = true
    used.add(pair.entry)
  }
  return slots.filter((slot) => !slot.taken).map((slot) => hhmm(slot.at))
}

const entriesOf = (value: unknown) => (Array.isArray(value) ? value.length : Number(value) || 0)

// The days of a period a daily control was short of its entries, with the
// set times missed, and the weeks a weekly one had none:
// [{ day: 'YYYY-MM-DD', missing, times?, week? }], oldest first. The same
// calendar as the expected count: a day names its set times whose deadline has
// passed (the last day of a closed period included; today only those already
// due), a week is named when its Sunday falls in the period. Monthly, yearly,
// «every N» ones name no days. entryDays: Map(day → minutes[] or a count).
export function missedDays(frequency: ControlFrequency = {}, entryDays: Map<string, number[] | number> = new Map(), { from, to }: { from: Instant, to: Instant }, startedAt: Instant | null = null) {
  const unit = periodUnit(frequency)
  if (unit !== 'day' && unit !== 'week') return []
  // «Every N days» is none of the two: it names no day (the days between its executions are not missed).
  if (unit === 'day' && !isDailyFrequency(frequency)) return []
  if (unit === 'week' && positive(frequency.interval) > 1) return []
  const start = Math.max(new Date(from).getTime(), startedAt ? new Date(startedAt).getTime() : -Infinity)
  const end = new Date(to).getTime()
  const out: MissedDay[] = []
  if (!(end > start)) return out
  if (unit === 'week') {
    for (let i = unitIndex('week', zonedParts(start)); i <= unitIndex('week', zonedParts(end)); i += 1) {
      const deadline = unitDeadline('week', i)
      if (deadline <= start || deadline > end) continue
      let entries = 0
      for (let n = i * 7 - 3; n < i * 7 + 4; n += 1) entries += entriesOf(entryDays.get(isoDay(civilOf(n))))
      if (!entries) out.push({ day: isoDay(civilOf(i * 7 - 3)), missing: 1, week: true })
    }
    return out
  }
  const starts = slotStarts(frequency)
  const n0 = civilNumber(zonedParts(start)), n1 = civilNumber(zonedParts(end))
  for (let n = n0; n <= n1; n += 1) {
    if (isWeekdaysOnly(frequency) && isWeekendNumber(n)) continue
    const d = civilOf(n)
    // The set times of the day due in the period: all of them, but on its first and last day.
    const due = n > n0 && n < n1 ? starts.map((_, i) => i) : starts.map((_, i) => i).filter((i) => { const t = slotDeadline(frequency, d, i).getTime(); return t > start && t <= end })
    if (!due.length) continue
    const value = entryDays.get(isoDay(d))
    const entries = entriesOf(value)
    if (entries >= due.length) continue
    const missing = due.length - entries
    const shown = due.length === starts.length ? frequency : { ...frequency, times: due.map((i) => hhmm(starts[i])) }
    const times = Array.isArray(value) || !value ? uncoveredTimes(shown, (value || []) as number[]) : []
    out.push({ day: isoDay(d), missing, times: times.length === missing ? times : [] })
  }
  return out
}

// The months of a 6- or 12-month period, oldest first, each clipped to the period.
export function monthRanges(period: string, now: Date = new Date()) {
  if (period !== '6m' && period !== '12m') return []
  const { from, to } = periodRange(period, now)
  const months: { key: string, from: Date, to: Date, now: Date }[] = []
  const p = zonedParts(from)
  for (let year = p.year, month = p.month; ; month += 1) {
    if (month > 12) { month = 1; year += 1 }
    const start = zonedInstant(year, month, 1, 0)
    if (start > to) break
    const next = month === 12 ? zonedInstant(year + 1, 1, 1, 0) : zonedInstant(year, month + 1, 1, 0)
    months.push({ key: `${year}-${String(month).padStart(2, '0')}`, from: new Date(Math.max(start.getTime(), from.getTime())), to: new Date(Math.min(next.getTime() - 1000, to.getTime())), now: to })
  }
  return months
}
