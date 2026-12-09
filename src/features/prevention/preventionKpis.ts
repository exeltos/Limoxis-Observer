// The key figures of each Prevention tab, with their period and target:
// hand hygiene and bundles over the last 30 days, waste and antiseptics for the
// latest month with records against the month before.
export const HAND_HYGIENE_TARGET = 80
// Alcohol-based hand rub use, L per 1.000 patient days (owner's target, 28/10/2026).
export const ABHR_TARGET = 20
import type { BundleAssessment, HandHygieneSession, PreventionRecord } from './preventionTypes'
import { handHygieneCompliance } from './whoHandHygieneStats'
import { hospitalDate } from '../../core/dates/hospitalDate'

// What the key figures read of each record (the tabs' rows have more).
type MonthlyRow = Pick<PreventionRecord, 'period' | 'periodStart' | 'date' | 'departmentEl'> & { patientDays?: number | string | null }
type WasteKpiRow = MonthlyRow & { weight?: number | string }
type AntisepticKpiRow = MonthlyRow & { litres?: number | string, indicatorEligible?: boolean }

const DAY = 86400000
const inLastDays = (value: unknown, days: number, now: number) => {
  const time = Date.parse(String(value || '').length <= 10 ? `${value}T12:00:00` : (value as string))
  return Number.isFinite(time) && now - time <= days * DAY && time <= now + DAY
}
const monthOf = (row: Pick<PreventionRecord, 'periodStart' | 'period' | 'date'>) => String(row.periodStart || row.period || row.date || '').slice(0, 7)
const previousMonth = (month: string) => {
  const [year, value] = month.split('-').map(Number)
  return value === 1 ? `${year - 1}-12` : `${year}-${String(value - 1).padStart(2, '0')}`
}
const round1 = (value: number | null) => (value == null ? null : Math.round(value * 10) / 10)
const sum = <T>(rows: T[], key: keyof T) => rows.reduce((total: number, row) => total + (Number(row[key]) || 0), 0)

// WHO method: pooled compliant actions over all observed opportunities
// (handHygieneCompliance, as Home, Indicators and the Executive view), over the
// last 30 days up to today (handHygieneWindow).
export const handHygieneWindow = (now: number = Date.now()) => ({ from: hospitalDate(now - 29 * DAY), to: hospitalDate(now) })
export function handHygieneKpis(rows: Pick<HandHygieneSession, 'date' | 'departmentEl' | 'observations' | 'compliant' | 'lifecycleStatus'>[] = [], { now = Date.now() }: { now?: number } = {}) {
  const period = handHygieneWindow(now)
  const all = handHygieneCompliance(rows, period)
  const recent = rows.filter(row => handHygieneCompliance([row], period).sessions)
  const byDepartment = new Map<string | undefined, typeof rows>()
  for (const row of recent) byDepartment.set(row.departmentEl, [...(byDepartment.get(row.departmentEl) || []), row])
  const below = [...byDepartment.values()].filter(list => {
    const value = handHygieneCompliance(list).compliance
    return value != null && value < HAND_HYGIENE_TARGET
  }).length
  // latest: the newest observation of all, so an empty window can say when the last one was.
  const latest = rows.map(row => String(row.date || '').slice(0, 10)).filter(Boolean).sort().at(-1) || null
  return { rate: all.compliance, opportunities: all.opportunities, sessions: all.sessions, departments: byDepartment.size, below, latest, ...period }
}

// The latest month with records against the month before: total and per 1.000 patient days.
function monthly<T extends MonthlyRow>(rows: T[], valueKey: keyof T, eligible: (row: T) => boolean = () => true) {
  const months = [...new Set(rows.map(monthOf).filter(Boolean))].sort()
  const month = months.at(-1) || null
  if (!month) return { month: null, current: null, before: null, allDepartments: 0 }
  const figures = (list: T[]) => {
    const counted = list.filter(row => eligible(row) && Number(row.patientDays) > 0)
    const days = sum(counted, 'patientDays')
    return {
      total: round1(sum(list, valueKey)),
      perThousand: days ? Math.round((sum(counted, valueKey) / days) * 100000) / 100 : null,
      departments: new Set(list.map(row => row.departmentEl).filter(Boolean)).size,
    }
  }
  const before = rows.filter(row => monthOf(row) === previousMonth(month))
  return {
    month,
    current: figures(rows.filter(row => monthOf(row) === month)),
    before: before.length ? figures(before) : null,
    allDepartments: new Set(rows.map(row => row.departmentEl).filter(Boolean)).size,
  }
}

export const wasteKpis = (rows: WasteKpiRow[] = []) => monthly(rows, 'weight')
// Only alcohol-based hand rubs count towards the ABHR indicator.
export const antisepticKpis = (rows: AntisepticKpiRow[] = []) => monthly(rows, 'litres', row => row.indicatorEligible !== false)

// All-or-none compliance over the last 30 days.
export function bundleKpis(rows: Pick<BundleAssessment, 'date' | 'allOrNone' | 'failedCount' | 'findings'>[] = [], { now = Date.now() }: { now?: number } = {}) {
  const recent = rows.filter(row => inLastDays(row.date, 30, now))
  const full = recent.filter(row => row.allOrNone).length
  return {
    rate: recent.length ? round1((full / recent.length) * 100) : null,
    assessments: recent.length,
    deviations: recent.reduce((total, row) => total + (Number(row.failedCount ?? row.findings?.length) || 0), 0),
  }
}
