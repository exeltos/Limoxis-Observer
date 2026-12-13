import { describe, expect, it } from 'vitest'
import { formatIndicatorEvidence, formatIndicatorNumber } from '../src/features/indicators/indicatorFormat'
import { indicatorDefinitionRows } from '../src/features/indicators/indicatorDemoData'
import { RATE_LABELS } from '../src/features/dialysis/dialysisModel'
import { currentSeasonFluVaccinations, fluSeasonOf } from '../src/features/employees/employeeDemoBulk'
import { employeeRows, employeeVaccinations } from '../src/features/employees/employeeDemoData'
import { readSource } from './helpers/readSource'

// Owner, 09/12/2026 (category 4): Greek labels in the Greek UI, numbers in the reader's format, a current flu season.
describe('The Greek UI writes «ΠΟΥ», not «WHO»', () => {
  it('the Greek strings, the indicator titles and the screens', () => {
    const el = readSource('src/core/i18n/stringsEl.ts')
    expect(el).not.toMatch(/'[^']*[Α-Ωα-ω][^']*\bWHO\b[^']*'/)
    expect(el).toContain("whoCompliance:'Συμμόρφωση ΠΟΥ'")
    for (const row of indicatorDefinitionRows) expect(row.title_el, row.indicator_key).not.toMatch(/\bWHO\b/)
    expect(indicatorDefinitionRows.find(row => row.indicator_key === 'who-hh')?.title_en).toContain('WHO')
    expect(readSource('src/features/prevention/PreventionRecordDetails.tsx')).toContain("label: en ? 'WHO indication' : 'Ένδειξη ΠΟΥ'")
    expect(readSource('src/features/pharmacy/PharmacyPage.tsx')).toContain("label: en ? 'WHO AWaRe' : 'AWaRe (ΠΟΥ)'")
  })

  it('the database title is changed by a new migration that only updates', () => {
    const sql = readSource('supabase/migrations/20261231659200_greek_who_to_pou.sql')
    expect(sql).toContain('update public.indicator_definitions')
    expect(sql).not.toMatch(/\b(drop|delete|revoke|alter)\b/i)
  })
})

describe('Libraries: the English name has a Greek label', () => {
  it('no hard-coded «Name EN» and the source in the reader’s language', () => {
    const panel = readSource('src/features/management/LibrariesPanel.tsx')
    expect(panel).not.toContain('Name EN')
    expect(panel).toContain("t('librariesPanel.nameEnLabel')")
    expect(readSource('src/core/i18n/stringsEl.ts')).toContain("nameEnLabel:'Ονομασία (αγγλικά)'")
    expect(readSource('src/core/i18n/stringsEn.ts')).toContain("nameEnLabel:'Name (English)'")
  })
})

describe('Indicator numerator / denominator in the reader’s number format', () => {
  it('Greek: thousands dot, decimal comma, one decimal; English the other way round', () => {
    expect(formatIndicatorEvidence('13920 / 45497.62', 'el')).toBe('13.920 / 45.497,6')
    expect(formatIndicatorEvidence('13920 / 45497.62', 'en')).toBe('13,920 / 45,497.6')
    expect(formatIndicatorEvidence('— / —', 'el')).toBe('— / —')
    expect(formatIndicatorEvidence('7', 'el')).toBe('7')
    expect(formatIndicatorEvidence('manual', 'el')).toBe('manual')
    expect(formatIndicatorNumber(null, 'el')).toBe('—')
  })
})

describe('Dialysis rates: a full column title', () => {
  it('no title starts with an ellipsis', () => {
    expect(RATE_LABELS.accessBsi).toEqual({ el: 'Λοίμωξη αίματος από την προσπέλαση', en: 'Access-related bloodstream infection' })
    for (const label of Object.values(RATE_LABELS)) expect(label.el.startsWith('…') || label.en.startsWith('…')).toBe(false)
  })
})

describe('Demo: the current flu season', () => {
  it('a season runs from 1 October to the next 1 October', () => {
    expect(fluSeasonOf('2026-12-09')).toEqual({ start: 2026, label: '2026/27', from: '2026-10-01', validUntil: '2027-10-01' })
    expect(fluSeasonOf('2026-08-29').label).toBe('2025/26')
  })

  it('about 55% of the active staff, given in October–November and never after today', () => {
    const active = employeeRows.filter(x => x.employmentStatus === 'active')
    const records = currentSeasonFluVaccinations(employeeRows, employeeVaccinations, '2026-12-09', Math.round(active.length * 0.55))
    expect(records.length / active.length).toBeGreaterThan(0.5)
    expect(records.length / active.length).toBeLessThan(0.6)
    expect(new Set(records.map(x => x.employeeId)).size).toBe(records.length)
    for (const record of records) {
      expect(active.some(x => x.id === record.employeeId)).toBe(true)
      expect(record.dose).toBe('2026/27')
      expect(record.date >= '2026-10-01' && record.date <= '2026-11-30').toBe(true)
      expect(record.validUntil).toBe('2027-10-01')
    }
    const early = currentSeasonFluVaccinations(employeeRows, employeeVaccinations, '2026-10-05', 10)
    for (const record of early) expect(record.date <= '2026-10-05').toBe(true)
  })

  it('the Demo keeps the older seasons as history next to the current one', () => {
    expect(employeeVaccinations.some(x => x.dose === '2025/26')).toBe(true)
    expect(employeeVaccinations.some(x => x.id.startsWith('VAC-S'))).toBe(true)
  })
})
