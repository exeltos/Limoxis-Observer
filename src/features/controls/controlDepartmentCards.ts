// One card per department on the Controls «Departments» tab: how many controls
// it runs, how many are overdue, today's entries done of those due so far (and
// how many are still to come later today), its
// programme adherence over the chosen period and when it last recorded. Built from the same scoped rows as the list, so a card and
// the list it opens always count the same controls.
import { assignmentFrequency, assignmentStatus, getAssignment } from './controlScheduling'
import { linesTotals, todayProgress } from './controlAdherence'
import { isDailyFrequency, isWeekdaysOnly, zonedParts } from './controlDueRules'
import type { ControlRow } from './controlTypes'
import type { AdherenceLine } from './controlAdherence'

// «Today» on a Saturday or Sunday (owner, 7/11/2026): the departments whose daily controls all run Monday–Friday have
// nothing to do and leave the view. Empty on working days.
export function weekendClosedDepartments(rows: ControlRow[] = [], now: Date = new Date()): Set<string> {
  const { year, month, day } = zonedParts(now)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  if (weekday !== 0 && weekday !== 6) return new Set()
  const daily = new Map<string, boolean>()
  for (const { item, departments } of rows) {
    for (const department of departments) {
      const frequency = assignmentFrequency(item, department)
      if (!isDailyFrequency(frequency)) continue
      daily.set(department, (daily.get(department) ?? true) && isWeekdaysOnly(frequency))
    }
  }
  return new Set([...daily].filter(([, closed]) => closed).map(([department]) => department))
}

const latest = (values: (string | null | undefined)[]) => values.filter(Boolean).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null

// A department's card: its controls, overdue ones, today's entries (done, due so far, later today, the whole day and
// the done rate of what is due so far), last entry and adherence (done, and the headline: on time of what was due).
export interface DepartmentCard { department: string, controls: number, overdue: number, todayDone: number, todayRequired: number, todayDue: number, todayLater: number, todayRate?: number | null, lastAt: string | null, expected: number, counted: number, onTime: number, missed: number, rate?: number | null, onTimeRate?: number | null }
// The adherence of a line, as the cards and the rates add it up.
type LineCounts = Pick<AdherenceLine, 'department' | 'expected' | 'performed' | 'onTime' | 'missed'> & { item: { id: string } }
export function departmentCards(rows: ControlRow[] = [], adherenceLines: LineCounts[] = [], now: Date = new Date(), language = 'el') {
  const cards = new Map<string, DepartmentCard>()
  for (const { item, departments } of rows) {
    for (const department of departments) {
      if (!cards.has(department)) cards.set(department, { department, controls: 0, overdue: 0, todayDone: 0, todayRequired: 0, todayDue: 0, todayLater: 0, lastAt: null, expected: 0, counted: 0, onTime: 0, missed: 0 })
      const card = cards.get(department)!
      const assignment = getAssignment(item, department)
      card.controls += 1
      if (assignmentStatus(item, department, now) === 'overdue') card.overdue += 1
      const today = todayProgress(item, department, now)
      if (today) { card.todayRequired += today.required; card.todayDone += Math.min(today.done, today.due); card.todayDue += today.due; card.todayLater += today.later }
      card.lastAt = latest([card.lastAt, assignment?.summary?.lastPerformedAt, assignment?.lastCompletedAt])
    }
  }
  for (const line of adherenceLines) {
    const card = cards.get(line.department)
    if (!card) continue
    card.expected += line.expected
    card.counted += Math.min(line.performed, line.expected)
    card.onTime += Math.min(line.onTime || 0, line.expected)
    card.missed += line.missed
  }
  // The lowest on-time adherence first (owner, 7/11/2026), then those with overdue controls; without a rate last.
  return [...cards.values()]
    .map((card): DepartmentCard => ({ ...card, todayRate: todayRate(card), rate: card.expected ? Math.round((card.counted / card.expected) * 100) : null, onTimeRate: card.expected ? Math.round((card.onTime / card.expected) * 100) : null }))
    .sort((a, b) => (a.onTimeRate ?? 101) - (b.onTimeRate ?? 101) || Number(b.overdue > 0) - Number(a.overdue > 0) || a.department.localeCompare(b.department, language === 'en' ? 'en' : 'el'))
}

// «Today» on a card: the entries done of those due so far, as a rate (the same fraction the card shows).
export const todayRate = (card: Pick<DepartmentCard, 'todayDone' | 'todayDue'>) => (card.todayDue ? Math.round((card.todayDone / card.todayDue) * 100) : null)

// The adherence of each control over the departments the list shows (one bar per row): done and on time, of what was due.
export function controlRates(adherenceLines: Pick<LineCounts, 'item' | 'expected' | 'performed' | 'onTime'>[] = []) {
  const lines = new Map<string, typeof adherenceLines>()
  for (const line of adherenceLines) lines.set(line.item.id, [...(lines.get(line.item.id) || []), line])
  return new Map([...lines].map(([id, list]) => { const { rate, onTimeRate } = linesTotals(list); return [id, { rate, onTimeRate }] }))
}
