// PEWS and MEWS as clinical scales (owner, 06/12/2026): the engine scores each value the way the hospital's pocket
// card prints it, the response under the score is the card's, and both are in the catalogue and the risk flags.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { PEWS_AGE_BANDS, calculateClinicalScale, pewsAgeBand, scoreMews, scorePews } from '../src/features/clinical-scales/clinicalScaleEngine'
import { buildScaleReportRows, scoreBand } from '../src/features/clinical-scales/clinicalScaleForms'
import { clinicalRiskFlags, scaleShortName } from '../src/features/clinical-scales/ClinicalRiskFlags'
import { demoClinicalScaleDefinitions } from '../src/features/clinical-scales/clinicalScaleDemoDefinitions'
import { isClinicalScaleEligible } from '../src/features/clinical-scales/clinicalScaleContext'
import { pocketCard, pocketResponse } from '../src/features/training/pocketCards'
import type { ScaleDefinition } from '../src/features/clinical-scales/clinicalScaleTypes'

const first = (cell: string) => Number(cell.replace(',', '.').match(/\d+(\.\d+)?/)?.[0])
const calm = { respiratoryRate: 25, systolicBp: 90, pulse: 110, temperature: 37, spo2: 98 }
const pews = (band: number, values: Record<string, unknown>) => scorePews({ ageBand: band, ...calm, ...values } as never)
const mewsCalm = { respiratoryRate: 16, spo2: 98, temperature: 36.8, pulse: 80, systolicBp: 120, diastolicBp: 70, urineOutput: '' }
const mews = (values: Record<string, unknown>) => scoreMews({ ...mewsCalm, ...values } as never)

describe('PEWS and MEWS scales', () => {
  it('scores PEWS breaths, BP and pulse at every printed border of the card, by age', () => {
    const card = pocketCard('pews')!
    const keys: Record<string, 'respiratoryRate' | 'systolicBp' | 'pulse'> = { 'Αναπνοές': 'respiratoryRate', 'Συστολική ΑΠ': 'systolicBp', 'Σφύξεις': 'pulse' }
    const part: Record<string, string> = { respiratoryRate: 'respiratory', systolicBp: 'systolicBp', pulse: 'pulse' }
    let checked = 0
    for (const row of card.score!.filter(r => r.age)) {
      const key = keys[row.param.el], band = ['0–11 μηνών', '12–23 μηνών', '2–4 ετών', '5–11 ετών', '12–14 ετών'].indexOf(row.age!.el)
      const [low3, , low1, normal, high1, , high3] = row.cells
      const at = (value: number) => pews(band, { [key]: value }).parts[part[key]]
      expect(at(first(low3)), `${key} ${row.age!.el} ${low3}`).toBe(3)
      expect(at(first(low1)), `${key} ${row.age!.el} ${low1}`).toBe(1)
      expect(at(first(normal)), `${key} ${row.age!.el} ${normal}`).toBe(0)
      expect(at(first(high1)), `${key} ${row.age!.el} ${high1}`).toBe(1)
      expect(at(first(high3)), `${key} ${row.age!.el} ${high3}`).toBe(3)
      checked++
    }
    expect(checked).toBe(15)
  })

  it('scores the rest of PEWS and reads the age group from the date of birth (15–17 years as 12–14)', () => {
    expect(pews(2, { temperature: 34.9 }).parts.temperature).toBe(3)
    expect(pews(2, { temperature: 35.5 }).parts.temperature).toBe(2)
    expect(pews(2, { temperature: 38 }).parts.temperature).toBe(0)
    expect(pews(2, { temperature: 38.1 }).parts.temperature).toBe(1)
    expect(pews(2, { spo2: 91 }).parts.oxygenSaturation).toBe(3)
    expect(pews(2, { spo2: 93 }).parts.oxygenSaturation).toBe(1)
    expect(pews(2, { spo2: 94 }).parts.oxygenSaturation).toBe(0)
    expect(pews(2, { supplementalOxygen: true }).parts.supplementalOxygen).toBe(1)
    expect(pews(2, { notAlert: true }).parts.consciousness).toBe(3)
    expect(pews(2, {})).toMatchObject({ score: 0, complete: true, risk: 'baseline' })
    expect(scorePews({ ...calm })).toMatchObject({ complete: false, score: null })
    expect([0.5, 1.5, 3, 8, 13, 16.9].map(pewsAgeBand)).toEqual([0, 1, 2, 3, 4, 4])
    expect(PEWS_AGE_BANDS).toHaveLength(5)
    // A child of 3 with a pulse of 155: 3 points, and the card's response for 3 in one parameter.
    const result = calculateClinicalScale('pews', { ageBand: pewsAgeBand(3), ...calm, pulse: 155 })
    expect(result).toMatchObject({ score: 3, risk: 'medium' })
    expect(pocketResponse(pocketCard('pews'), 3, true)?.band.el).toContain('Σύνολο 3–4')
  })

  it('scores MEWS at the printed borders of the card; an empty urine output counts 0, 30 ml/h is normal', () => {
    const card = pocketCard('mews')!
    const at = (key: string, value: number) => mews({ [key]: value })
    expect(card.score!.find(r => r.param.el === 'Αναπνοές')!.cells).toEqual(['≤9', '', '', '10–20', '', '21–24', '≥25'])
    expect([9, 10, 20, 21, 24, 25].map(v => at('respiratoryRate', v).parts.respiratory)).toEqual([3, 0, 0, 2, 2, 3])
    expect([94, 95].map(v => at('spo2', v).parts.oxygenSaturation)).toEqual([3, 0])
    expect([35.9, 36, 37.4, 37.5, 37.9, 38].map(v => at('temperature', v).parts.temperature)).toEqual([3, 0, 0, 2, 2, 3])
    expect([50, 51, 60, 61, 99, 100, 109, 110].map(v => at('pulse', v).parts.pulse)).toEqual([3, 2, 2, 0, 0, 2, 2, 3])
    expect([90, 91, 99, 100, 139, 140, 149, 150].map(v => at('systolicBp', v).parts.systolicBp)).toEqual([3, 2, 2, 0, 0, 2, 2, 3])
    expect([89, 90, 99, 100].map(v => at('diastolicBp', v).parts.diastolicBp)).toEqual([0, 2, 2, 3])
    expect([29, 30, 31].map(v => at('urineOutput', v).parts.urineOutput)).toEqual([2, 0, 0])
    expect(mews({})).toMatchObject({ score: 0, complete: true })
    expect(mews({ looksUnwell: true, notAlert: true })).toMatchObject({ score: 6, risk: 'high' })
    const report = buildScaleReportRows('mews', { ...mewsCalm }, mews({}).parts)
    expect(report.rows.find(r => r.key === 'urineOutput')?.value).toBe('Δεν μετρήθηκε')
    expect(scoreBand('mews', 5)?.[3]).toBe('danger')
  })

  it('offers PEWS to children and MEWS in maternity, flags them as deterioration, and is in the catalogue', () => {
    const def = (key: string) => demoClinicalScaleDefinitions.find(d => d.scale_key === key) as unknown as ScaleDefinition
    const ward = (name: string) => ({ department_name: name })
    expect(isClinicalScaleEligible(def('pews'), { age: 3, admission: ward('Παιδιατρική κλινική') })).toBe(true)
    expect(isClinicalScaleEligible(def('pews'), { age: 40, admission: ward('Παιδιατρική κλινική') })).toBe(false)
    expect(isClinicalScaleEligible(def('mews'), { age: 30, admission: ward('Μαιευτική κλινική') })).toBe(true)
    expect(isClinicalScaleEligible(def('mews'), { age: 30, admission: ward('Αίθουσα τοκετών') })).toBe(true)
    expect(isClinicalScaleEligible(def('mews'), { age: 30, admission: ward('Ορθοπαιδική κλινική') })).toBe(false)
    expect(clinicalRiskFlags([{ scale_key: 'mews', score: 6, interpretation: 'high' }])[0]).toMatchObject({ kind: 'deterioration', tone: 'danger' })
    expect(clinicalRiskFlags([{ scale_key: 'pews', score: 2, interpretation: 'low' }])[0].kind).toBe('deterioration')
    expect(scaleShortName('mews')).toBe('MEWS')
    const sql = readSource('supabase/migrations/20261231648600_pews_mews_scales.sql')
    expect(sql).toContain("'pews', 'PEWS-CARD-1'")
    expect(sql).toContain("'mews', 'MEWS-CARD-1'")
    expect(sql).toContain("set status = 'retired' where scale_key = 'pews' and version = 'PEWS-GOVERNED'")
  })
})
