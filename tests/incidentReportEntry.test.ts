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
