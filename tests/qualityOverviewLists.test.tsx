// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { hospitalToday } from '../src/core/dates/hospitalDate'
import { QualityOverview } from '../src/features/quality/QualityOverview'
import { filterRegister, registerCounts, registerRows } from '../src/features/quality/qualityRegister'
import type { QualityRecord, ReportRow } from '../src/features/quality/qualityTypes'
import { readSource } from './helpers/readSource'

afterEach(cleanup)

// The Quality Center overview (owner, 02/12/2026): «Next 30 days» only what has not fallen due; late checks and audits in
// «Needs a decision now», once; what is over six months late in one «Old pending items» line.
const shift = (days: number) => { const d = new Date(`${hospitalToday()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10) }
const capa = (id: string, extra: Partial<QualityRecord>) => ({ id, displayId: id, title: id, status: 'inProgress', lifecycleStatus: 'active', ...extra }) as QualityRecord
const panel = (name: RegExp) => screen.getByRole('heading', { name }).closest('section') as HTMLElement

describe('Quality Center overview lists', () => {
  it('keeps late items out of «Next 30 days» and lists each once in «Needs a decision now»', () => {
    const capas = [
      capa('CAPA-LATE', { dueDate: shift(-52), effectivenessDue: shift(-22) }),
      capa('CAPA-CHECK', { status: 'closed', effectivenessDue: shift(-5) }),
      capa('CAPA-SOON', { dueDate: shift(10) }),
      capa('CAPA-OLD', { dueDate: shift(-1068) }),
    ]
    const audits = [{ id: 'AUD-LATE', displayId: 'AUD-LATE', title: 'late audit', status: 'planned', plannedDate: shift(-3) }, { id: 'AUD-NEXT', displayId: 'AUD-NEXT', title: 'next audit', status: 'planned', plannedDate: shift(12) }] as QualityRecord[]
    render(<QualityOverview reports={[] as ReportRow[]} capas={capas} audits={audits} language="el" categories={[]} onOpen={() => {}} onGo={() => {}} onMeetings={() => {}} />)
    const decide = panel(/Θέλει απόφαση τώρα/), next = panel(/Επόμενες 30 ημέρες/)
    expect(within(next).queryByText(/ημέρες καθυστέρηση/)).toBeNull()
    expect(within(next).getByText(/ΔΕ-SOON/)).toBeInTheDocument()
    expect(within(next).getByText(/AUD-NEXT/)).toBeInTheDocument()
    expect(within(decide).getAllByText(/ΔΕ-LATE/)).toHaveLength(1)
    expect(within(decide).getByText(/ΔΕ-CHECK/)).toBeInTheDocument()
    expect(within(decide).getByText(/AUD-LATE/)).toBeInTheDocument()
    // Over six months late: one line, opened on a click.
    expect(within(decide).queryByText(/ΔΕ-OLD/)).toBeNull()
    fireEvent.click(within(decide).getByText(/Παλιές εκκρεμότητες/))
    expect(within(decide).getByText(/ΔΕ-OLD/)).toBeInTheDocument()
  })

  it('counts and opens only the open serious adverse events', () => {
    const rows = registerRows([
      { id: 'a', status: 'underReview', reportKind: 'clinical', sentinel: true, date: shift(-2) },
      { id: 'b', status: 'closed', reportKind: 'clinical', sentinel: true, date: shift(-90) },
    ] as QualityRecord[])
    expect(registerCounts(rows).sentinel).toBe(1)
    expect(filterRegister(rows, { quick: 'sentinel' }).map(row => row.id)).toEqual(['a'])
  })

  it('the term, the tiles and the assessment rule', () => {
    const page = readSource('src/features/quality/QualityPage.tsx')
    expect(page).toContain("label:L('Ανοιχτά σοβαρά ανεπιθύμητα συμβάντα','Open serious adverse events')")
    expect(page).toContain("value:toAssessReports,label:L('Νέες αναφορές προς αξιολόγηση','New reports to assess')")
    expect(page).toContain('audits:auditCount.open,')
    const record = readSource('src/features/quality/QualityRecordPage.tsx')
    expect(record).toContain("status:kind!=='report'&&record.status==='reported'?'underReview':record.status")
    expect(record).toContain("if(recordType==='incidents'&&draft.status!=='reported'&&reportKindOf(draft)==='report')")
    expect(record).toContain("goTo('/quality/findings/new'")
    expect(readSource('src/features/quality/QualityLists.tsx')).toContain('const SOON_DAYS=30')
    // Tab names say before and after the assessment; each figure says on hover what it counts.
    expect(page).toContain("label:['Νέες αναφορές','New reports']")
    expect(page).toContain("label:['Συμβάντα σε διερεύνηση','Incidents under investigation']")
    expect(page).toContain('countTitle:item.countTitle?.[en?1:0]')
    expect(readSource('src/design-system/CanonicalTabs.tsx')).toContain('title={countOf(item)>0?countHint(item):undefined}')
    for (const file of ['QualityOverview.tsx', 'QualityPage.tsx', 'QualityReportRegister.tsx', 'incidentReports.ts', 'QualityRecordDocument.tsx']) expect(readSource(`src/features/quality/${file}`)).not.toMatch(/φρουρ|ριζικής/)
  })
})

describe('EN 15224 wording on incidents', () => {
  it('harm in plain words, the never events and whether the patient was told', async () => {
    const { IMPACTS, NEVER_EVENTS, NEVER_EVENT_GROUPS, PATIENT_INFORMED, neverEventGroupOf } = await import('../src/features/quality/qualityVocabulary')
    expect(IMPACTS.find(item => item.value === 'moderate')?.label[0]).toBe('Προσωρινή βλάβη: χρειάστηκε νοσηλεία ή παράτασή της')
    expect(NEVER_EVENT_GROUPS).toHaveLength(7)
    expect(NEVER_EVENTS).toHaveLength(29)
    expect(NEVER_EVENTS.every(item => /^[1-7][a-i]?$/.test(item.value))).toBe(true)
    expect(neverEventGroupOf('4e')?.label[0]).toBe('Φροντίδα ασθενών')
    expect(PATIENT_INFORMED.map(item => item.value)).toEqual(['yes', 'no', 'notApplicable'])
    for (const file of ['QualityGlance.tsx', 'QualityRecordPage.tsx', 'QualityRecordDocument.tsx', 'QualityOverview.tsx']) expect(readSource(`src/features/quality/${file}`)).not.toContain('(WHO)')
    const service = readSource('src/features/quality/qualityService.ts')
    expect(service).toContain('never_event:record.sentinel&&record.neverEvent||null')
    expect(service).toContain("patient_informed_on:record.patientInformed==='yes'&&record.patientInformedOn||null")
    expect(readSource('supabase/migrations/20261231647700_quality_incident_never_event_disclosure.sql')).toContain("check (never_event is null or never_event ~ '^[1-7][a-i]?$')")
  })
})
