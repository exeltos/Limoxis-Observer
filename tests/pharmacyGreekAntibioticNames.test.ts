import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { antimicrobialName } from '../src/features/surveillance/therapyEntries'

describe('pharmacy approvals show the antibiotic in the reader language', () => {
  it('translates a library antibiotic and keeps an unknown name as written', () => {
    expect(antimicrobialName('Meropenem', 'el')).toBe('Μεροπενέμη')
    expect(antimicrobialName('Daptomycin', 'el')).toBe('Δαπτομυκίνη')
    expect(antimicrobialName('Μεροπενέμη', 'en')).toBe('Meropenem')
    expect(antimicrobialName('Unknown drug', 'el')).toBe('Unknown drug')
  })
  it('uses it in the list, the sort and the search', () => {
    const page = readSource('src/features/pharmacy/PharmacyApprovals.tsx')
    expect(page).toContain("<td><strong>{antimicrobialName(row.antimicrobial, en ? 'en' : 'el')}</strong></td>")
    expect(page).toContain("antibiotic: row => antimicrobialName(row.antimicrobial, en ? 'en' : 'el'),")
    expect(page).toContain("antimicrobialName(row.antimicrobial, 'el'), row.p")
  })
  it('sorts the pharmacy indicators by numerator too', () => {
    expect(readSource('src/features/pharmacy/PharmacyIndicators.tsx')).toContain("label: en ? 'Numerator / denominator' : 'Αριθμητής / παρονομαστής', sortable: true }")
  })
})
