// Occupational health › Visits (newest first, a tone per status, pages) and Dialysis › Today (a code, not «Α. Α.»).
import { describe, expect, it } from 'vitest'
import { hasRealName, shortLabel } from '../src/features/dialysis/dialysisModel'
import { dialysisDemoState } from '../src/features/dialysis/dialysisDemoData'
import { visitStatusTone } from '../src/features/occupational-health/occupationalVisitModel'
import { readSource } from './helpers/readSource'

describe('dialysis: a patient without a real name is shown by the code', () => {
  it('initials for a real name, the code for a placeholder or a code', () => {
    expect(shortLabel({ firstName: 'Μαρία', lastName: 'Παππά', code: 'ΑΙΜ-0001' })).toBe('Μ. Π.')
    expect(shortLabel({ firstName: 'ΑΙΜ-0003', lastName: 'Ασθενής', code: 'ΑΙΜ-0003' })).toBe('ΑΙΜ-0003')
    expect(shortLabel({ firstName: 'Patient', lastName: '12', code: 'HD-12' })).toBe('HD-12')
    expect(shortLabel({ firstName: '', lastName: 'Παππά', code: 'ΑΙΜ-0009' })).toBe('ΑΙΜ-0009')
    // No code to show: the initials stay.
    expect(shortLabel({ firstName: 'Ασθενής', lastName: 'Α', code: '' })).toBe('Α. Α.')
    expect(hasRealName({ firstName: 'Νίκος', lastName: 'Ζέρβας', code: 'ΑΙΜ-0002' })).toBe(true)
  })

  it('the demo unit shows each patient by a different label', () => {
    const labels = dialysisDemoState().patients.map(patient => shortLabel(patient))
    expect(new Set(labels).size).toBe(labels.length)
    expect(readSource('src/features/dialysis/DialysisViews.tsx')).toContain('shortLabel(patient)')
  })
})

describe('occupational health visits register', () => {
  it('one tone per visit status, shared with the visit record', () => {
    expect(['completed', 'scheduled', 'cancelled', 'other'].map(visitStatusTone)).toEqual(['success', 'info', 'danger', 'neutral'])
    expect(readSource('src/features/occupational-health/OccupationalVisitPage.tsx')).toContain('tone={visitStatusTone(visit.status)}')
  })

  it('newest first, a page at a time, the empty message kept', () => {
    const page = readSource('src/features/occupational-health/OccupationalHealthPage.tsx')
    expect(page).toContain(".sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))")
    expect(page).toContain('<StatusBadge tone={visitStatusTone(x.status)}>')
    expect(page).not.toContain('<span className="status-badge active">{t(x.status)}</span>')
    expect(page).toMatch(/<RegistryPagination language=\{en\?'en':'el'\} page=\{safePage\}/)
    expect(page).toContain("noOccupationalVisitsRecorded")
  })
})
