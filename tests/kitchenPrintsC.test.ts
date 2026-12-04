// Κουζίνα, φάση Γ (owner, 29/11/2026): the weekly menu, the HACCP plan, the orders and days-to-verify lists, and the
// defrosting / pureeing lists with their new columns.
import { describe, expect, it } from 'vitest'
import { buildReportHtml } from '../src/core/export/reportDocument'
import { haccpPlanDocument, kitchenListExport, weeklyMenuDocument } from '../src/features/kitchen/kitchenReports'
import { resolveLimits } from '../src/features/kitchen/kitchenLimits'
import { readSource } from './helpers/readSource'

describe('kitchen prints', () => {
  it('the weekly menu is one table: a line per active day with its lunch and dinner', () => {
    const doc = weeklyMenuDocument([
      { id: 'm2', name: 'Τρίτη', weekday: 2, active: true, menuText: 'Μεσημεριανό\nΜοσχάρι\nΣαλάτα\nΒραδινό\nΚοτόσουπα' },
      { id: 'm1', name: 'Δευτέρα', weekday: 1, active: true, menuText: 'Μεσημεριανό\nΚοτόπουλο\nΒραδινό\nΡύζι' },
      { id: 'x', name: 'Παλιό', weekday: 3, active: false, menuText: 'Τίποτα' },
    ])
    const rows = doc.sections?.[0].table?.rows || []
    expect(rows.map(row => [(row[0] as { text: string }).text, row[1], row[2]])).toEqual([['Δευτέρα', 'Κοτόπουλο', 'Ρύζι'], ['Τρίτη', 'Μοσχάρι\nΣαλάτα', 'Κοτόσουπα']])
    expect(buildReportHtml(doc)).toContain('Τυπικό μενού εβδομάδας')
  })

  it('the HACCP plan lists the active steps with their hazards, CCP and limit, the limits and three signatures', () => {
    const doc = haccpPlanDocument({
      settings: { haccpTeam: 'Ομάδα Α', haccpLastReviewOn: '2026-03-01', haccpReviewMonths: 12 },
      limits: resolveLimits([]),
      steps: [
        { id: 's2', position: 2, name: 'Μαγείρεμα', hazardBiological: true, isCcp: true, limitKey: 'cooking_core', controlMeasure: 'Θερμόμετρο πυρήνα', active: true },
        { id: 's1', position: 1, name: 'Παραλαβή', hazardBiological: true, hazardPhysical: true, isCcp: false, active: true },
        { id: 's3', position: 3, name: 'Παλιό βήμα', active: false },
      ],
    })
    const steps = doc.sections?.[0].table?.rows || []
    expect(steps.map(row => row[1])).toEqual(['Παραλαβή', 'Μαγείρεμα'])
    expect(steps[0][2]).toBe('Β Φ')
    expect(steps[1][3]).toEqual({ text: 'CCP', className: 'rd-strong' })
    expect(String(steps[1][5])).toMatch(/75/)
    expect(doc.signatures).toHaveLength(3)
    expect(doc.meta?.[3]).toEqual(['Βήματα / CCP', '2 / 1'])
  })

  it('every list row has as many cells as its headers', () => {
    for (const kind of ['orders', 'verification', 'defrosting', 'pureeing']) {
      const sheet = kitchenListExport(kind, [{ code: 'X', productName: 'Y', startedAt: '2026-11-27T18:00:00.000Z', endedAt: '2026-11-28T06:00:00.000Z', notes: 'οκ' }])
      expect(sheet.rows[0]).toHaveLength(sheet.headers.length)
    }
    expect(kitchenListExport('defrosting', [{ productName: 'Y', startedAt: '2026-11-27T18:00:00.000Z', endedAt: '2026-11-28T06:00:00.000Z' }]).headers).toContain('Χρήση έως')
    expect(kitchenListExport('pureeing', [{ productName: 'Y', notes: 'οκ' }]).rows[0]).toContain('οκ')
  })

  it('the page prints what each list shows, the menus, the HACCP plan and the days to verify', () => {
    const page = readSource('src/features/kitchen/KitchenPage.tsx')
    expect(page).toMatch(/defrostListRows\(state, filters\.defrosting, language\)/)
    expect(page).toMatch(/pureeingListRows\(state, filters\.pureeing, language\)/)
    expect(page).toMatch(/orderListRows\(state, filters\.orders\)/)
    expect(page).toMatch(/weeklyMenuDocument\(state\.menus/)
    expect(page).toMatch(/: reportExports\(\(\) => haccpPlanDocument/)
    expect(page).toContain('foodLegislationExport(filterFoodLegislation(')
    expect(page).toMatch(/kitchenListMenu\('verification'/)
  })
})
