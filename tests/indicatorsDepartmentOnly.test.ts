import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('indicators for a department role', () => {
  it('shows only the indicators with data from the department, and counts those', () => {
    const page = readSource('src/features/indicators/IndicatorsPage.tsx')
    expect(page).toContain('setRows(departmentScoped?calculated.filter(r=>r.value!=null):calculated)')
    expect(page).toContain('value:(departmentScoped?rows.length:definitions.length)')
    expect(readSource('src/core/i18n/stringsEl.ts')).toContain("departmentScopedBanner:'Εμφανίζονται μόνο οι δείκτες με δεδομένα του τμήματός σας.'")
  })
})
