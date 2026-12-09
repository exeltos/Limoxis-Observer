// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { countNeonatalCentralLineCasesMissingBirthWeight } from '../src/features/surveillance/deviceDayIndicators'
import { collectIndicatorMetrics } from '../src/features/indicators/indicatorEngine'
import { readSource } from './helpers/readSource'

const centralLine = { name: 'Central venous catheter', nameEn: 'Central venous catheter', insertedAt: '2026-08-20' }

describe('neonates missing a birth weight are surfaced, not silently dropped', () => {
  it('counts infants ≤1 year with a central line and no birth weight', () => {
    const cases = [
      { dateOfBirth: '2026-08-10', startedAt: '2026-08-24', devices: [centralLine] },
      { dateOfBirth: '2026-08-10', startedAt: '2026-08-24', devices: [centralLine], birthWeightGrams: 900 },
      { dateOfBirth: '2026-08-10', startedAt: '2026-08-24', devices: [] },
      { dateOfBirth: '1960-01-01', startedAt: '2026-08-24', devices: [centralLine] },
      { startedAt: '2026-08-24', devices: [centralLine] },
    ] as never
    expect(countNeonatalCentralLineCasesMissingBirthWeight(cases)).toBe(1)
  })

  it('reports the count next to the birth-weight-band CLABSI variables', () => {
    const metrics = collectIndicatorMetrics()
    expect(Number.isInteger(metrics.neonatal_central_line_cases_missing_birth_weight)).toBe(true)
    expect(metrics.neonatal_central_line_cases_missing_birth_weight).toBe(countNeonatalCentralLineCasesMissingBirthWeight())
    const engine = readSource('src/features/indicators/indicatorEngine.js')
    // The count of the period's cases (all of them without a period).
    expect(engine).toContain('neonatal_central_line_cases_missing_birth_weight:countNeonatalCentralLineCasesMissingBirthWeight(')
  })
})
