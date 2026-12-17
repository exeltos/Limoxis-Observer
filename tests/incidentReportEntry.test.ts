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
  it('offers one «Νέα αναφορά» on «Συμβάντα», named, confidential or anonymous chosen at the top of the form (owner 12/12/2026)', () => {
    const page = readSource('src/features/quality/MyReportsPage.tsx')
    expect(page).toContain("newReport('named')")
    expect(page).not.toContain("newReport('anonymous')")
    const form = readSource('src/features/quality/IncidentReportPage.tsx')
    expect(form).toContain("location.state?.privacy === 'anonymous' ? { privacy: 'anonymous', anonymous: true }")
    expect(form).toContain('<SegmentedControl className="quality-report-privacy"')
    expect(form.indexOf('quality-report-privacy')).toBeLessThan(form.indexOf('<InvolvedPeopleField'))
  })
  it('keeps an anonymous report anonymous: no department filled in, no attachments (they keep the uploader)', () => {
    const form = readSource('src/features/quality/IncidentReportPage.tsx')
    expect(form).toContain("if (!departments.length || draft.privacy === 'anonymous') return")
    expect(form).toContain("useEffect(() => { if (draft.privacy === 'anonymous') setFiles([]) }, [draft.privacy])")
    expect(form).toContain("privacy !== 'anonymous' && !showFiles && !files.length")
  })
  it('opens the optional parts with buttons and starts the category group empty', () => {
    const form = readSource('src/features/quality/IncidentReportPage.tsx')
    expect(form).toContain('className="quality-report-extras"')
    expect(form).toContain("(showPeople || draft.involvedPeople) && <InvolvedPeopleField")
    expect(form).toContain("useState(() => (isOdipyCategory(draft.category) ? odipyGroupOf(draft.category)?.key || '' : ''))")
  })
  it('finds an anonymous report by its code, showing only its status', () => {
    const page = readSource('src/features/quality/MyReportsPage.tsx')
    expect(page).toContain('<AnonymousReportLookup organizationId={tenant?.id}')
    const service = readSource('src/features/quality/qualityService.ts')
    expect(service).toContain("supabase.rpc('quality_anonymous_report_status',{p_organization_id:organizationId,p_code:wanted})")
    const sql = readSource('supabase/migrations/20261231671500_quality_anonymous_report_status.sql')
    expect(sql).toContain('and i.is_anonymous')
    expect(sql).toContain('not public.is_org_member(p_organization_id)')
  })
})

describe('the ΟΔΙΠΥ fields on the report (owner 02/12/2026)', () => {
  const form = readSource('src/features/quality/IncidentReportPage.tsx')
  it('asks whom it concerns and the category, both required, and keeps them on the record', () => {
    expect(form).toContain('draft.affects && isOdipyCategory(draft.category)')
    expect(form).toContain("category: !isIncident ? subject : isOdipyCategory(draft.category) ? draft.category : 'other',")
    expect(form).toContain('...odipyGroupOptions(language)]}')
  })
  it('lets the employee report a death or a blue code with its details, in the same incident (owner 15/12/2026)', () => {
    expect(form).toContain("onChange={value => patch({ category: String(value), eventType: odipyEventType(String(value)) })}")
    expect(form).toContain('{draft.eventType && <IncidentEventFields record={draft}')
    expect(form).toContain("eventType: isIncident ? odipyEventType(draft.category) : '',")
  })
  it('asks for the people involved, the patient of the department, and shows the form’s notes', () => {
    expect(form).toContain("value={draft.involvedPeople} onChange={value => set('involvedPeople', value)} employees={employeeRows}")
    expect(form).toContain("draft.affects === 'patient' ? draft.patientReference || '' : ''")
    expect(form).toContain('className="quality-report-notice"')
  })
})

describe('actions after the incident and the kind (owner 02/12/2026)', () => {
  it('asks «Συμβάν ή παρ’ ολίγον συμβάν», required', () => {
    const form = readSource('src/features/quality/IncidentReportPage.tsx')
    expect(form).toContain('draft.incidentClass && draft.affects && isOdipyCategory(draft.category)')
    expect(form).toContain("incidentClass: isIncident ? draft.incidentClass || 'nearMiss' : '',")
  })
  it('stamps each action with its author in the database; anonymous reports only for Quality and the division', () => {
    const sql = readSource('supabase/migrations/20261231647500_quality_incident_actions.sql')
    expect(sql).toContain("(target_privacy = 'anonymous' and public.current_user_has_org_role(target_org, array['quality_manager', 'division_director']::public.app_role[]))")
    expect(sql).toContain("(target_privacy <> 'anonymous' and public.current_user_has_org_role(target_org, array['hospital_admin']::public.app_role[]))")
    expect(sql).toContain('insert into public.quality_incident_actions (organization_id, incident_id, body, author_id, author_name, author_role, author_department)')
    expect(sql).toContain('= any (private.current_user_division_scope_keys())')
    expect(sql).not.toMatch(/\b(drop|alter) policy\b/i)
  })
  it('lists the department’s incidents for the manager and the division director, with the actions', () => {
    const page = readSource('src/features/quality/MyReportsPage.tsx')
    expect(page).toContain('const teamRole = role === ROLES.DEPARTMENT_MANAGER || role === ROLES.DIVISION_DIRECTOR')
    expect(page).toContain('<IncidentActionsSection incidentId={open.dbId || open.id}')
    // One list (owner 02/12/2026): the scope switch, the totals as filters, the actions column, pages.
    expect(page).toContain("useState<'team' | 'mine'>(() => (teamRole ? 'team' : 'mine'))")
    expect(page).toContain('<RegistryPagination ')
    expect(page).toContain("total('noAction'")
    expect(readSource('src/features/quality/QualityRecordDocument.tsx')).toContain('actions.length ? actions.map(row =>')
  })
})

describe('automatic classification of a report (owner 12/12/2026)', () => {
  it('asks what is reported and gives the report its kind from that and the category', async () => {
    const form = readSource('src/features/quality/IncidentReportPage.tsx')
    expect(form).toContain("const [subject, setSubject] = useState<'incident' | 'complaint' | 'suggestion'>('incident')")
    expect(form).toContain("suggestedKind: isIncident ? '' : subject,")
    const { suggestedReportKind, deviationSuggested } = await import('../src/features/quality/qualityVocabulary')
    expect(suggestedReportKind({ category: 'complaint', suggestedKind: 'complaint' })).toBe('complaint')
    expect(suggestedReportKind({ category: 'other' })).toBe('nonClinical')
    expect(deviationSuggested({ category: 'other', incidentClass: 'harmful' })).toBe(true)
    expect(deviationSuggested({ category: 'other', incidentClass: 'noHarm' })).toBe(false)
    expect(deviationSuggested({ category: 'odipy-procedure', incidentClass: 'nearMiss' })).toBe(true)
  })
  it('stores a classified kind with «awaiting classification» (the database refuses «report»)', () => {
    const service = readSource('src/features/quality/qualityService.ts')
    expect(service).toContain("kind==='report'?{report_kind:suggestedReportKind(record),awaiting_classification:true}:{report_kind:kind,awaiting_classification:false}")
    expect(service).toContain("reportKind:row.awaiting_classification?'report':row.report_kind||''")
    expect(readSource('src/features/quality/IncidentFlowBar.tsx')).toContain("const suggested = deviationSuggested(record) && !hasDeviation")
  })
})

describe('people involved: from the staff or by hand (owner 12/12/2026)', () => {
  it('keeps one person per line, as text', async () => {
    const { involvedPeopleList, involvedPeopleText } = await import('../src/features/quality/InvolvedPeopleField')
    expect(involvedPeopleList('Α · Νοσηλεύτρια\n\n Συνοδός ')).toEqual(['Α · Νοσηλεύτρια', 'Συνοδός'])
    expect(involvedPeopleText(['Α', ' Β '])).toBe('Α\nΒ')
    expect(readSource('src/features/quality/InvolvedPeopleField.tsx')).toContain('allowCustom')
    expect(readSource('src/features/quality/InvolvedPeopleField.tsx')).toContain("employee.employmentStatus === 'leave'")
    expect(readSource('src/features/quality/InvolvedPeopleField.tsx')).not.toContain('limit={30}')
    expect(readSource('src/features/quality/QualityRecordPage.tsx')).toContain('<InvolvedPeopleField')
  })
})
