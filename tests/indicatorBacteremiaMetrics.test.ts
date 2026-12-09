import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { collectIndicatorMetrics } from '../src/features/indicators/indicatorEngine'
import { INDICATOR_METRICS, INDICATOR_RATIO_RULES } from '../src/features/indicators/indicatorDefinitionService'
import { laboratorySamples } from '../src/features/laboratory/laboratoryDemoData'

function storage() {
  const values = new Map()
  return {
    get length() { return values.size },
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    key: index => [...values.keys()][index] ?? null,
    values,
  }
}

describe('bacteremia incidence metrics (ΥΑ Υ1.Γ.Π.114971/ΦΕΚ Β 388/2014)', () => {
  const originalLength = laboratorySamples.length
  beforeEach(() => vi.stubGlobal('localStorage', storage()))
  afterEach(() => laboratorySamples.splice(0, laboratorySamples.length - originalLength))

  it('registers total and per-reference-pathogen metrics against patient_days', () => {
    const keys = ['bacteremia_total', 'bacteremia_ecoli', 'bacteremia_proteus', 'bacteremia_acinetobacter', 'bacteremia_klebsiella', 'bacteremia_enterobacter', 'bacteremia_pseudomonas', 'bacteremia_saureus', 'bacteremia_enterococcus']
    for (const key of keys) {
      expect(INDICATOR_METRICS).toContain(key)
      expect(INDICATOR_RATIO_RULES[key]).toEqual({ patient_days: { multiplier: 1000, unit: '/1.000 patient-days' } })
    }
  })

  it('counts only positive blood cultures with a recorded organism', () => {
    const metrics: Record<string, unknown> = collectIndicatorMetrics()
    // Demo seed's blood cultures (2025-01 … 2026-08): twelve Klebsiella pneumoniae (incl.
    // the seeded ICU cluster and the PDR one), seven S. aureus (two in Paediatrics and the
    // dialysis unit), four E. coli, two Acinetobacter,
    // one Pseudomonas and one Enterococcus positive; the negative/organism-less
    // blood cultures and the non-blood-culture positives (wound/urine) are excluded.
    expect(metrics.bacteremia_total).toBe(27)
  })

  it('attributes each demo bacteremia to its own reference pathogen', () => {
    const metrics: Record<string, unknown> = collectIndicatorMetrics()
    expect(metrics.bacteremia_klebsiella).toBe(12)
    expect(metrics.bacteremia_acinetobacter).toBe(2)
    expect(metrics.bacteremia_pseudomonas).toBe(1)
    expect(metrics.bacteremia_enterococcus).toBe(1)
    expect(metrics.bacteremia_ecoli).toBe(4)
    expect(metrics.bacteremia_proteus).toBe(0)
    expect(metrics.bacteremia_enterobacter).toBe(0)
    expect(metrics.bacteremia_saureus).toBe(7)
  })

  it('excludes unvalidated draft results from the total', () => {
    laboratorySamples.unshift({ id: 'LAB-TEST-DRAFT', type: 'bloodCulture', result: 'positive', organism: 'Escherichia coli', resultStatus: 'draft' })
    const metrics: Record<string, unknown> = collectIndicatorMetrics()
    expect(metrics.bacteremia_total).toBe(27)
    expect(metrics.bacteremia_ecoli).toBe(4)
  })

  it('excludes non-reference-pathogen organisms (e.g. Candida spp.) from the total', () => {
    laboratorySamples.unshift({ id: 'LAB-TEST-CANDIDA', type: 'bloodCulture', result: 'positive', organism: 'Candida auris', resultStatus: 'validated' })
    const metrics: Record<string, unknown> = collectIndicatorMetrics()
    expect(metrics.bacteremia_total).toBe(27)
  })
})
