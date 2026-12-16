import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('A register with no entry yet (owner, 16/12/2026)', () => {
  it('shows a line instead of its indicators without values', () => {
    const page = readSource('src/features/registers/RegisterIndicators.tsx')
    expect(page).toContain('const listed = report.length > 0 && allEntries.length > 0')
    expect(page).toContain('Το μητρώο δεν έχει ακόμη καταχωρίσεις. Οι ${report.length} δείκτες του θα υπολογίζονται')
    expect(page).not.toContain('!open && report.length > 0 &&')
  })
})

describe('«Ο μήνας με μια ματιά» of the Calendar', () => {
  it('writes the word in the singular for one', () => {
    const page = readSource('src/features/calendar/CalendarPage.tsx')
    expect(page).toContain("overdueCount===1?'εκπρόθεσμο':'εκπρόθεσμα'")
    expect(page).toContain("glance.training===1?(en?'training':'εκπαίδευση')")
    expect(page).toContain("glance.expiries===1?(en?'expiry':'λήξη')")
  })
})
