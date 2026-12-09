// Hand hygiene has one calculation (handHygieneCompliance, WHO: actions performed
// over opportunities observed): Home, Prevention, Indicators and the Executive
// view give the same figure for the same period (owner, 9/12/2026: 80%, 73,6% and
// 86,6% for the same hospital).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handHygieneCompliance } from '../src/features/prevention/whoHandHygieneStats'
import { handHygieneKpis, handHygieneWindow } from '../src/features/prevention/preventionKpis'
import { loadHandHygieneLocal } from '../src/features/prevention/preventionStore'
import { collectIndicatorMetrics } from '../src/features/indicators/indicatorEngine'
import { collectDemoDomainMetrics } from '../src/features/analysis/analysisDomains'
import { collectDemoDepartmentHome } from '../src/features/dashboard/demoDashboardMetrics'
import { departmentHomeWindow } from '../src/features/dashboard/departmentHomeModel'
import { hospitalDate, hospitalToday } from '../src/core/dates/hospitalDate'
import { readSource } from './helpers/readSource'
import { configureDataEnvironment } from '../src/core/data/dataEnvironment'

function storage() {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
    key: (index: number) => [...values.keys()][index] ?? null,
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', storage())
  configureDataEnvironment({ mode: 'demo', organizationId: 'demo-hospital', demoAccountId: 'demo-user-1' })
})

describe('hand hygiene: one calculation', () => {
  it('pools actions over opportunities within the period, without voided sessions', () => {
    const rows = [
      { date: '2026-03-01', observations: 10, compliant: 8 },
      { date: '2026-06-15', observations: '20', compliant: '11' },
      { date: '2026-06-16', observations: 50, compliant: 0, lifecycleStatus: 'voided' },
      { date: '2027-01-02', observations: 10, compliant: 10 },
    ]
    expect(handHygieneCompliance(rows, { from: '2026-01-01', to: '2026-12-09' })).toEqual({ sessions: 2, opportunities: 30, compliant: 19, compliance: 63.3 })
    expect(handHygieneCompliance(rows)).toMatchObject({ sessions: 3, opportunities: 40 })
    expect(handHygieneCompliance([], { from: '2026-01-01' }).compliance).toBeNull()
  })

  it('Indicators and the Executive view give the same figure for the same period', () => {
    const range = { from: `${hospitalToday().slice(0, 4)}-01-01`, to: hospitalToday() }
    const expected = handHygieneCompliance(loadHandHygieneLocal(), range)
    expect(expected.opportunities).toBeGreaterThan(0)
    const indicators = collectIndicatorMetrics(range)
    expect([indicators.hh_compliant_actions, indicators.hh_opportunities]).toEqual([expected.compliant, expected.opportunities])
    const executive = collectDemoDomainMetrics(range).handHygiene
    expect([executive.compliant, executive.observations]).toEqual([expected.compliant, expected.opportunities])
    // A different period gives a different denominator: the Indicators read the period they are asked for.
    const lastMonth = { from: hospitalDate(Date.now() - 30 * 86400000), to: hospitalToday() }
    expect(collectIndicatorMetrics(lastMonth).hh_opportunities).toBe(handHygieneCompliance(loadHandHygieneLocal(), lastMonth).opportunities)
  })

  it('Prevention (last 30 days) and Home (the month) read the same calculation', () => {
    const now = Date.now()
    const period = handHygieneWindow(now)
    expect(period.to).toBe(hospitalDate(now))
    const k = handHygieneKpis(loadHandHygieneLocal(), { now })
    const expected = handHygieneCompliance(loadHandHygieneLocal(), period)
    expect([k.rate, k.opportunities, k.sessions]).toEqual([expected.compliance, expected.opportunities, expected.sessions])
    const window = departmentHomeWindow('month', hospitalDate(now))
    const home = collectDemoDepartmentHome({ department: null, now: new Date(now), window })
    const month = handHygieneCompliance(loadHandHygieneLocal(), { from: window.period.from, to: window.period.to < hospitalToday() ? window.period.to : hospitalToday() })
    expect([home.handHygienePct, home.handHygieneObservations]).toEqual([month.compliance, month.opportunities])
  })

  it('the Prevention chip names its period', () => {
    const source = readSource('src/features/prevention/PreventionTables.tsx')
    expect(source).toContain("`${tr('whoCompliance')} · ${tr('last30')}`")
  })
})
