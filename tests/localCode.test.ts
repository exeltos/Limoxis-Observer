import { describe, expect, it } from 'vitest'
import { localCode } from '../src/core/i18n/localCode'

// Codes in Greek screens carry a Greek prefix; English and the stored code stay as they are (owner, 13/12/2026).
describe('localCode', () => {
  it('shows Greek prefixes in Greek', () => {
    expect(localCode('SUP-006', 'el')).toBe('ΠΡΜ-006')
    expect(localCode('QO-2026-01', 'el')).toBe('ΣΤΧ-2026-01')
    expect(localCode('SRV-2026-04', 'el')).toBe('ΕΡΩ-2026-04')
    expect(localCode('COM-002', 'el')).toBe('ΕΠΙ-002')
    expect(localCode('DM-2026-11', 'el')).toBe('ΣΥΝ-2026-11')
    expect(localCode('MR-2026-03', 'el')).toBe('ΑΝΔ-2026-03')
  })
  it('keeps English and other codes unchanged', () => {
    expect(localCode('QO-2026-01', 'en')).toBe('QO-2026-01')
    expect(localCode('REG-ICU', 'el')).toBe('REG-ICU')
    expect(localCode(null, 'el')).toBe('')
  })
})
