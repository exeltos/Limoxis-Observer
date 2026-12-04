import { describe, expect, it } from 'vitest'
import { FOOD_LEGISLATION } from '../src/features/legislation/foodLegislationCatalogue'
import { demoLegislation } from '../src/features/legislation/legislationDemoData'
import { buildRegister, isFoodText } from '../src/features/legislation/legislationModel'
import { filterFoodLegislation, foodComplianceText, foodLegislationExport } from '../src/features/kitchen/KitchenLegislation'
import { KITCHEN_VIEWS, resolveKitchenLocation } from '../src/features/kitchen/kitchenModel'
import { readSource } from './helpers/readSource'

const read = (path: string) => readSource(new URL(`../${path}`, import.meta.url))

// Owner, 04/12/2026: the food, kitchen, HACCP and ISO 22000 legislation inside the Kitchen
// (Σχέδιο HACCP › Νομοθεσία), each text with requirements to mark, kept by the kitchen manager too.
describe('Kitchen: food legislation', () => {
  it('the catalogue: checked texts, 3–6 requirements each, unique codes and requirement ids', () => {
    const codes = FOOD_LEGISLATION.map(item => item.code)
    expect(new Set(codes).size).toBe(codes.length)
    expect(codes).toEqual(expect.arrayContaining(['LEG-004', 'LEG-009', 'LEG-022', 'LEG-025', 'LEG-026']))
    for (const item of FOOD_LEGISLATION) {
      expect(item.requirements.length).toBeGreaterThanOrEqual(3)
      expect(item.requirements.length).toBeLessThanOrEqual(6)
      expect(item.url).toMatch(/^https:\/\//)
      expect(item.titleEn).not.toMatch(/[Α-Ωα-ω]/)
      for (const requirement of item.requirements) expect(requirement.id.startsWith(`${item.code.toLowerCase()}-r`)).toBe(true)
    }
    const references = FOOD_LEGISLATION.map(item => item.reference).join(' | ')
    // What the check of the sources changed: the 2012 decision is repealed, the TS is replaced.
    expect(references).toContain('47829/2017')
    expect(references).not.toContain('96967/2012 ·')
    expect(references).toContain('ISO 22002-2:2025')
    expect(references).toContain('2021/382')
    expect(references).toContain('2024/2895')
  })

  it('the Kitchen lists only the food texts, with compliance as «x από y»', () => {
    const state = demoLegislation()
    const entries = buildRegister(state.versions, state.rows).filter(entry => isFoodText(entry.text))
    expect(entries.length).toBe(20)
    const hygiene = entries.find(entry => entry.text.code === 'LEG-003')!
    expect(foodComplianceText(hygiene, 'el')).toBe('4 από 6')
    expect(foodComplianceText(hygiene, 'en')).toBe('4 of 6')
    expect(filterFoodLegislation(entries, '', 'non_compliant', 'el').map(entry => entry.text.code)).toEqual(['LEG-018'])
    expect(filterFoodLegislation(entries, 'ακρυλαμ', 'all', 'el').map(entry => entry.text.code)).toEqual(['LEG-014'])
    // The guidelines and standards were on a second page (owner, 04/12/2026): all on one page, with a «Kind» filter.
    expect(filterFoodLegislation(entries, '', 'all', 'el', 'guideline').map(entry => entry.text.code).sort()).toEqual(['LEG-016', 'LEG-021', 'LEG-024', 'LEG-025'])
    expect(read('src/features/kitchen/KitchenLegislation.tsx')).toContain('initialPageSize={25}')
    expect(foodLegislationExport(entries, 'el')).toMatchObject({ name: 'nomothesia-kouzinas' })
  })

  it('the HACCP plan tab has the views Plan · Legislation; a text opens in the Kitchen', () => {
    expect(KITCHEN_VIEWS.haccp).toEqual(['plan', 'legislation'])
    expect(resolveKitchenLocation('haccp', 'legislation')).toEqual({ tab: 'haccp', view: 'legislation' })
    const page = read('src/features/kitchen/KitchenPage.tsx')
    expect(page).toContain("viewSwitch('haccp', [{ value: 'plan'")
    expect(page).toContain('navigate(`/kitchen/legislation/${id}`)')
    const app = read('src/app/App.tsx')
    expect(app).toContain('<Route path="kitchen/legislation/:textId" element={gateAny(KITCHEN_CAPABILITIES,<LegislationRecordPage kitchen/>)}/>')
  })

  it('the kitchen manager marks a food text without Quality; corrective actions stay with Quality', () => {
    const record = read('src/features/legislation/LegislationRecordPage.tsx')
    expect(record).toContain('const locked = !(access.canManage || (kitchen && access.canManageKitchen && isFoodText(text)))')
    expect(record).toContain("kitchen ? '/kitchen?tab=haccp&view=legislation' : '/documents?tab=legislation'")
    expect(record).toContain('access.canManage && ([')
    expect(record).toContain('access.canViewQuality && <LinkedActionsView')
    const access = read('src/features/legislation/legislationAccess.ts')
    expect(access).toContain('CAPABILITIES.MANAGE_KITCHEN')
  })

  it('the database: published without e-mails, kitchen policies only for food texts and an open kitchen module', () => {
    const sql = read('supabase/migrations/20261231647800_kitchen_food_legislation.sql')
    expect(sql).not.toContain('notification_outbox')
    expect(sql).toContain("update public.legislation_texts set version = 1, published_at = now() where version = 0;")
    for (const policy of ['organization_legislation_kitchen_read', 'organization_legislation_kitchen_insert', 'organization_legislation_kitchen_update']) expect(sql).toContain(`create policy ${policy}`)
    expect(sql.match(/v\.snapshot->'topics' \? 'food'/g)?.length).toBe(4)
    expect(sql.match(/current_user_locked_module_orgs\('\{kitchen\}'/g)?.length).toBe(4)
    for (const item of FOOD_LEGISLATION) expect(sql).toContain(`('${item.code}', `)
  })
})
