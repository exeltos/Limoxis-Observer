// Αναφορά συμβάντος από κάθε οθόνη (ιδιοκτήτης 02/12/2026): κουμπί στο κάτω μέρος του μενού, «Συμβάντα» με επώνυμη και
// ανώνυμη αναφορά.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('incident report entry', () => {
  it('puts the button at the foot of the menu for every role that may report', () => {
    const shell = readSource('src/app/AppShell.tsx')
    expect(shell).toContain('canAny(role,[CAPABILITIES.REPORT_INCIDENT,CAPABILITIES.MANAGE_QUALITY]')
    expect(shell).toContain("<SidebarIncidentReport label={t('sidebarNav.reportIncident')}")
    expect(readSource('src/features/quality/SidebarIncidentReport.tsx')).toContain("navigate('/quality/my-reports')")
  })
  it('offers a named and an anonymous report on «Συμβάντα», the form opening with that choice', () => {
    const page = readSource('src/features/quality/MyReportsPage.tsx')
    expect(page).toContain("newReport('named')")
    expect(page).toContain("newReport('anonymous')")
    expect(readSource('src/features/quality/IncidentReportPage.tsx')).toContain("location.state?.privacy === 'anonymous' ? { privacy: 'anonymous', anonymous: true }")
  })
})

describe('the ΟΔΙΠΥ fields on the report (owner 02/12/2026)', () => {
  const form = readSource('src/features/quality/IncidentReportPage.tsx')
  it('asks whom it concerns and the category, both required, and keeps them on the record', () => {
    expect(form).toContain('draft.affects && isOdipyCategory(draft.category)')
    expect(form).toContain("category: isOdipyCategory(draft.category) ? draft.category : 'other',")
    expect(form).toContain("odipyGroupOptions(language).filter(group => group.value !== 'outcome')")
  })
  it('asks for the people involved, the patient of the department, and shows the form’s notes', () => {
    expect(form).toContain("set('involvedPeople', event.target.value)")
    expect(form).toContain("draft.affects === 'patient' ? draft.patientReference || '' : ''")
    expect(form).toContain('className="quality-report-notice"')
  })
})
