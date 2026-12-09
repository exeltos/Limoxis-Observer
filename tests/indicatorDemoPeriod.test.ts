// Demo indicators follow the selected period and department, as the database snapshot does: events by their day in
// from–to, monthly records wholly inside, «as of the end» counts at to; a department keeps its own rows.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { collectIndicatorMetrics } from '../src/features/indicators/indicatorEngine'
import { configureDataEnvironment } from '../src/core/data/dataEnvironment'
import { bundleRows } from '../src/features/prevention/preventionDemoData'
import { qualityIncidents } from '../src/features/quality/qualityDemoData'
import { readSource } from './helpers/readSource'

function storage() {
  const values = new Map()
  return { get length() { return values.size }, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, String(value)), removeItem: (key: string) => values.delete(key), key: (index: number) => [...values.keys()][index] ?? null }
}
const YEAR = { from: '2025-01-01', to: '2025-12-31' }
const months = Array.from({ length: 12 }, (_, index) => {
  const month = String(index + 1).padStart(2, '0')
  return { from: `2025-${month}-01`, to: `2025-${month}-${new Date(Date.UTC(2025, index + 1, 0)).getUTCDate()}` }
})
// Additive metrics: the twelve months add up to the year.
const ADDITIVE = ['bundle_executions', 'bundle_all_or_none_pass', 'training_assignments', 'incidents_recorded', 'bacteremia_total', 'patient_days', 'pps_patients_total', 'kitchen_receipts', 'patient_rating_answers', 'hh_opportunities']

describe('demo indicators respect the period and the department', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', storage())
    configureDataEnvironment({ mode: 'demo', organizationId: 'demo-hospital', demoAccountId: 'demo-user-1' })
  })

  it('a month is part of the year and the months add up to the year', () => {
    const year = collectIndicatorMetrics(YEAR) as Record<string, number>
    const all = collectIndicatorMetrics() as Record<string, number>
    const byMonth = months.map(range => collectIndicatorMetrics(range) as Record<string, number>)
    for (const key of ADDITIVE) {
      expect(byMonth.reduce((sum, row) => sum + Number(row[key] || 0), 0), key).toBe(Number(year[key] || 0))
      expect(Number(year[key] || 0), key).toBeLessThanOrEqual(Number(all[key] || 0))
    }
    // The whole seeded history is more than one year: the year is no longer the sum of everything.
    expect(year.bundle_executions).toBeLessThan(all.bundle_executions)
    expect(byMonth[5].bundle_executions).toBeLessThan(year.bundle_executions)
  })

  it('counts the bundles and incidents of the period by their date', () => {
    const range = months[7]
    const metrics = collectIndicatorMetrics(range) as Record<string, number>
    const inRange = (day: string) => day >= range.from && day <= range.to
    expect(metrics.bundle_executions).toBe(bundleRows.filter(row => inRange(String(row.date))).length)
    expect(metrics.incidents_recorded).toBe(qualityIncidents.filter(row => inRange(String(row.date))).length)
  })

  it('a department keeps its own rows; the hospital-wide sources are not counted for it', () => {
    const icu = collectIndicatorMetrics({ ...YEAR, departmentId: 'ΜΕΘ' }) as Record<string, number | undefined>
    const year = collectIndicatorMetrics(YEAR) as Record<string, number | undefined>
    expect(icu.bundle_executions).toBe(bundleRows.filter(row => row.departmentEl === 'ΜΕΘ' && String(row.date) >= YEAR.from && String(row.date) <= YEAR.to).length)
    expect(Number(icu.active_staff)).toBeLessThan(Number(year.active_staff))
    expect(icu.kitchen_receipts).toBe(0)
    expect(icu.quality_risks_high).toBeUndefined()
  })

  it('point-in-time counts do not grow with a longer period', () => {
    const month = collectIndicatorMetrics(months[11]) as Record<string, number>
    const year = collectIndicatorMetrics(YEAR) as Record<string, number>
    expect(month.active_staff).toBe(year.active_staff)
    expect(month.active_staff_with_vaccination).toBe(year.active_staff_with_vaccination)
  })

  it('the demo passes the department through, as the database call does', () => {
    expect(readSource('src/features/indicators/indicatorCloudService.ts')).toContain('collectIndicatorMetrics({from,to,departmentId})')
  })
})
