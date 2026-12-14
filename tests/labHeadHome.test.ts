import { describe, expect, it } from 'vitest'
import { labHeadDemoFigures, labHeadTiles, labHeadWeekStart } from '../src/features/dashboard/labHeadHomeModel'
import { readSource } from './helpers/readSource'

describe('Laboratory head home figures', () => {
  it('shows the four figures in order, «…» while loading and «—» when not read', () => {
    const tiles = labHeadTiles({ samplesToday: 4, positivesWeek: 2, pendingProposals: undefined, criticalUncommunicated: null }, 'el')
    expect(tiles.map(tile => tile.label)).toEqual(['Δείγματα σήμερα', 'Θετικά εβδομάδας', 'Προτάσεις σε αναμονή', 'Κρίσιμα αποτελέσματα χωρίς επικοινωνία'])
    expect(tiles.map(tile => tile.value)).toEqual(['4', '2', '…', '—'])
    expect(labHeadTiles({}, 'en').map(tile => tile.label)).toEqual(['Samples today', 'Positives this week', 'Proposals waiting', 'Critical results not communicated'])
    expect(tiles[2].to).toBe('/laboratory?tab=proposals&status=pending')
  })
  it('marks the critical results and the waiting proposals only above zero', () => {
    const tiles = labHeadTiles({ samplesToday: 0, positivesWeek: 0, pendingProposals: 3, criticalUncommunicated: 1 }, 'el')
    expect(tiles.map(tile => tile.tone)).toEqual([null, null, 'warning', 'danger'])
    expect(labHeadTiles({ pendingProposals: 0, criticalUncommunicated: 0 }, 'el').map(tile => tile.tone)).toEqual([null, null, null, null])
  })
  it('counts the Demo records by the hospital day (Athens): today, and the positives of the last 7 days', () => {
    expect(labHeadWeekStart('2026-12-10')).toBe('2026-12-04')
    const samples = [
      { requestedAt: '2026-12-09T23:30:00Z', result: null }, // 01:30 on 10/12 in Athens
      { collectedAt: '2026-12-10T08:00:00+02:00', result: 'positive', resultedAt: '2026-12-10T12:00:00+02:00' },
      { collectedAt: '2026-12-01T08:00:00+02:00', result: 'positive', resultedAt: '2026-12-04T09:00:00+02:00' },
      { collectedAt: '2026-11-20T08:00:00+02:00', result: 'positive', resultedAt: '2026-12-03T09:00:00+02:00' },
    ]
    expect(labHeadDemoFigures(samples, '2026-12-10')).toEqual({ samplesToday: 2, positivesWeek: 2 })
    expect(labHeadDemoFigures([], '2026-12-10')).toEqual({ samplesToday: 0, positivesWeek: 0 })
  })
  it('only the Laboratory head gets the row, and the database counts use the hospital day', () => {
    const page = readSource('src/features/dashboard/DashboardPage.tsx')
    expect(page).toContain("const labHeadHome=role===ROLES.LABORATORY_HEAD&&showKpis&&!department&&moduleEnabled('laboratory')")
    expect(page).toContain('{labHeadHome&&<PeriodTiles tiles={labHeadTiles(labHeadFigures,language)}')
    const service = readSource('src/features/dashboard/labHeadHomeService.ts')
    expect(service).toContain('hospitalToday()')
    expect(service).toContain("hospitalInstant(day, '00:00')")
  })
})
