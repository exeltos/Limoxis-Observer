import './laboratoryScreens.css'
import { ExportMenu } from '../../design-system/ExportMenu'
import { registryMenu } from '../../core/export/registryExports'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTableSort } from '../../design-system/useTableSort'
import { EpiMiniQuestions, useEpiMini } from '../surveillance/epiQuestionnaire/EpiQuestionnaireViews'
import { isCultureSampleType } from '../surveillance/epiQuestionnaire/epiQuestionnaireModel'
import { AlertTriangle, Clock3, FlaskConical, Megaphone, Microscope, PackageCheck, Plus, Send, UserPlus, UserRound, UsersRound, Building2 } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CanonicalTabs } from '../../design-system/CanonicalTabs'
import { Button } from '../../design-system/Button'
import { NotifiableReportsPanel } from './NotifiableReportsPanel'
import { ReportingPanel } from '../reporting/ReportingPanel'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { ObserverDialog } from '../../design-system/ObserverDialog'
import { PlatesPanel } from './PlatesPanel'
import { labCanExport, labNewChoices, labNewLabel, labSampleSubjects, labShowsNotifiableTab, type LabSampleSubject } from './labRolePolicy'
import { Page } from '../../design-system/Page'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { FormSubmit, useFormValidation } from '../../design-system/FormValidation'
import { FilterBar, FilterSelect } from '../../design-system/FilterBar'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryTable } from '../../design-system/RegistryTable'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { UI_ACTIONS, canPerform } from '../../core/actions/actionPolicy'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { CAPABILITIES, can } from '../../core/permissions/roles'
import { useRegistryMemory } from '../../core/navigation/useRegistryMemory'
import { formatDateTime } from '../../core/i18n/formatDay'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { ENVIRONMENTAL_SAMPLE_TYPES, EMPLOYEE_SCREENING_TYPES, LAB_PRIORITIES, patientSampleSources, patientSampleTypeOptions, referenceOptions, sampleSourceCatalog, sampleSourceLabel } from './laboratoryReferenceData'
import { createPatient, findPatientMatches, loadPatients } from '../patients/patientsService'
import { DuplicatePatientDialog } from '../patients/DuplicatePatientDialog'
import { useEmployeesData } from '../employees/useEmployeesData'
import { libraryOptions, useLibraries } from '../management/useLibraries'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { SubjectChoiceStep } from '../../design-system/SubjectChoiceStep'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { ManualDateField } from '../../design-system/ManualDateField'
import { TimeField } from '../../design-system/TimeField'
import { Field } from '../../design-system/Field'
import { CheckboxField } from '../../design-system/CheckboxField'
import { getLaboratoryKpis, sampleTypeLabel } from './laboratoryCloudService'
import { computeTurnaroundHours, formatTurnaround, waitingHours } from './model/laboratoryModel'
import { recentSince, useLaboratoryRegistry } from './hooks/useLaboratoryRegistry'
import { LAB_STATUS_ORDER, LaboratoryStatus, labResultLabel, labSampleStatus, labStatusLabel } from './LaboratoryStatus'
import { OUTCOME_RESULTS } from './LaboratoryStatus'
import { PERIOD_DAYS, inPeriod, periodFromSearch, periodRange, periodRangeText } from '../surveillance/surveillanceOptions'
import { ChoiceField } from '../../design-system/ChoiceField'
import { environmentalPlateText } from '../surveillance/environmentalSamplingSheet'
import { LAB_RESULT_SCOPES, defaultLabScope, matchesLabScope, maskStaffSamples, reviewTag } from './sampleReviewModel'
import { SampleReviewTag } from '../surveillance/SampleReviewWorklist'
import './LaboratoryWorkspace.css'
import { useLabProposals } from './proposals/LabProposalContext'
import { LabProposalForm, LabProposalsPanel } from './proposals/LabProposalViews'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { InfectionReportDialog } from '../surveillance/InfectionReportDialog'
import type { InfectionPrintChoice } from '../surveillance/InfectionReportDialog'
import { infectionDocument, laboratoryItems, reachesBefore } from '../surveillance/infectionReport'
import type { PatientDaysEntry } from '../surveillance/infectionReport'
import { downloadReportWord, printReportLater } from '../../core/export/reportDocument'
import { demoPatientDayPeriods } from '../management/managementData'
import { loadPatientDayPeriods } from '../management/patientDayPeriodsCloudService'
import type { RefObject } from 'react'
import type { Translate } from '../../types/featureTypes'
import type { SubjectChoice } from '../../design-system/SubjectChoiceStep'
import type { SearchableOption } from '../../design-system/SearchableSelect'
import type { LabelLookup } from './LaboratorySampleViews'
import type { Patient } from '../patients/patientTypes'
import type { LibraryDepartment } from '../management/useLibraries'
import type { ClinicalContext, ExtraSampleDraft, LabSample, TabExport } from './laboratoryTypes'

// The new-sample form, every field as typed; and what it saves: the form, the questions' answers and the other samples of the visit.
interface NewSampleForm { subjectType: string, subjectName: string, subjectNameEn: string, subjectCode: string, newPatient: boolean, departmentId: string, department: string, departmentEn: string, type: string, specimenTypeId: string, source: string, sourceEn: string, sourceCode: string, environmentType: string, anatomicalSite: string, collectedAt: string, priority: string, admissionScreening?: boolean }
type NewSampleRequest = Omit<NewSampleForm, 'subjectName' | 'subjectNameEn'> & { subjectName?: string, subjectNameEn?: string, clinicalContext?: ClinicalContext, extraSamples?: ExtraSampleDraft[] }
// What the form reads of an employee (the employees' list).
interface LabEmployee { id: string, firstName?: string | null, lastName?: string | null, firstNameEn?: string | null, lastNameEn?: string | null, departmentId?: string | null, department?: string | null, departmentEn?: string | null, employmentStatus?: string | null }

const DuplicatePatientWindow = DuplicatePatientDialog

// Samples still on their way to a result (the «Pending» chip).
const LAB_PENDING_STATUSES: unknown[] = ['requested', 'collected', 'received', 'processing']


// What a sample row shows, for the search box (owner, 19/11/2026: the searches find everything).
export function labSampleSearchParts(sample: LabSample, t: (key: string) => string, language: string) {
  return [sample.id, sample.patient, sample.patientEn, sample.patientId, sample.department, sample.departmentEn, formatDateTime(sample.collectedAt, language), sampleTypeLabel(sample, t, language), sample.surveillanceCase, sample.employeeSurveillanceCase, sample.environmentalSurveillanceCase, sample.environmentalBatchId, environmentalPlateText(sample, t), sampleSourceLabel(language === 'el' ? sample.source : sample.sourceEn, language), sample.anatomicalSite, sample.organism, sample.resistance, labResultLabel(sample, t, language), labSampleStatus(sample, language).text, reviewTag(sample, language)]
}
// Under the origin: the code and the department, without repeating a department the name already starts with
// (an environmental point reads «Internal medicine · Room 12 shower»).
const originDetail = (sample: LabSample, language: string) => { const department = language === 'el' ? sample.department : sample.departmentEn, name = String((language === 'el' ? sample.patient : sample.patientEn) || ''); return [sample.patientId, department && !name.startsWith(String(department)) ? department : ''].filter(Boolean).join(' · ') }

export function LaboratoryWorkspace() {
  const { t, language } = useLanguage()
  const { notify } = useFeedback()
  const { canAccessRecord, tenant, isDemo, role, actualRole, membership } = useTenant()
  const { rows: registryRows, loading: samplesLoading, error: samplesError, repository: labRepository, reload: reloadSamples, createSample: createRepositorySample, recentOnly, showOlder } = useLaboratoryRegistry({ recent: !isDemo })
  // Staff-check samples show the employee's name only to the administrator and the head of infection control.
  const repositoryRows = useMemo(() => maskStaffSamples(registryRows, role || actualRole), [registryRows, role, actualRole])
  const { data: employees = [] } = useEmployeesData()
  const navigate = useNavigate()
  const registry = useRegistryMemory('laboratory')
  const defaults = { query: '', status: 'all', result: 'all', department: 'all', period: 'all', quick: 'all', scope: defaultLabScope(role || actualRole) }
  // A home figure (owner, 13/12/2026) opens the list on its own period (?from=&to=) and, with ?positive=1, the positives only.
  const [urlView] = useState(() => { const search = window.location.search, range = periodFromSearch(search); return range ? { ...defaults, period: range, scope: new URLSearchParams(search).get('positive') === '1' ? LAB_RESULT_SCOPES.POSITIVE_PATIENTS : defaults.scope } : null })
  const saved = urlView || registry.loadViewState(defaults)
  const [query, setQuery] = useState(saved.query)
  const [status, setStatus] = useState(saved.status)
  const [result, setResult] = useState(saved.result)
  const [department, setDepartment] = useState(saved.department)
  const [period, setPeriod] = useState(saved.period || 'all')
  // Production reads the last 12 months first; «All samples» in the period filter reads the older ones too (once).
  const recentFirst = !isDemo
  useEffect(() => { if (period === 'older' && recentOnly) showOlder() }, [period, recentOnly, showOlder])
  const [scope, setScope] = useState(saved.scope || defaultLabScope(role || actualRole))
  const [quick, setQuick] = useState(saved.quick || 'all')
  // «Νέο δείγμα» from the department's patients (owner 01/12/2026): /laboratory?new=1 opens the form, and closing it goes back.
  const [newOpen, setNewOpenState] = useState(() => new URLSearchParams(window.location.search).get('new') === '1')
  const fromDepartment = useRef(new URLSearchParams(window.location.search).get('new') === '1')
  const setNewOpen = (open: boolean) => { if (!open && fromDepartment.current) { fromDepartment.current = false; navigate(-1); return } setNewOpenState(open) }
  const [patients, setPatients] = useState<Patient[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  // Two categories: the samples and the notifiable diseases (only for the roles that see notifications;
  // not for the laboratory worker, owner 10/12/2026: the tab and its ?tab=notifiable link open «Δείγματα»).
  const [searchParams, setSearchParams] = useSearchParams()
  const showNotifiable = labShowsNotifiableTab(role || actualRole)
  // «Εξαγωγή» of every tab: not for the laboratory worker (owner 10/12/2026).
  const canExport = labCanExport(role || actualRole)
  const requestedTab = searchParams.get('tab')
  // «Προτάσεις θετικών» (owner 10/12/2026): the laboratory proposes positives to the departments; it no longer registers
  // patients. The laboratory sees what it sent; Infection Control and the administrator answer what was left.
  const labProposals = useLabProposals()
  const labProposer = labProposals.canPropose && !labProposals.canResolve
  const showProposals = labProposals.canPropose || (labProposals.canResolve && !labProposals.departmentScoped)
  const [proposalOpen, setProposalOpen] = useState(() => new URLSearchParams(window.location.search).get('propose') === '1')
  const tab = requestedTab === 'plates' || (showNotifiable && requestedTab === 'notifiable') || (showProposals && requestedTab === 'proposals') ? requestedTab : 'samples'
  const setTab = (value: string) => setSearchParams(current => { const next = new URLSearchParams(current); if (value === 'samples') next.delete('tab'); else next.set('tab', value); next.delete('status'); return next }, { replace: true })
  const [notifiableNew, setNotifiableNew] = useState(false)
  // The data checks and the EARS-Net export (formerly «Reporting & data quality» of the hospital overview), from «⋯».
  const [reportingPart, setReportingPart] = useState('')
  const [infectionPrint, setInfectionPrint] = useState(false)
  const [duplicate, setDuplicate] = useState<{ draft: NewSampleRequest, matches: Patient[] } | null>(null)

  useEffect(() => {
    if (!newOpen) return
    let alive = true
    loadPatients(tenant?.id, { isDemo }).then(patientRows => { if (alive) setPatients(patientRows) }).catch(() => {})
    return () => { alive = false }
  }, [newOpen, tenant?.id, isDemo])

  const k = getLaboratoryKpis(repositoryRows)
  const fmt = (value: string | null | undefined) => formatDateTime(value, language)
  const departments = [...new Set(repositoryRows.map(sample => language === 'el' ? sample.department : sample.departmentEn).filter(Boolean))]
  const isUuid = (value: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''))
  const surveillanceLabel = (sample: LabSample) => {
    const value = sample.surveillanceCase || sample.employeeSurveillanceCase || sample.employeeSurveillanceId || sample.environmentalSurveillanceCase || sample.environmentalBatchId
    if (!value) return '—'
    if (!isUuid(value)) return value
    if (sample.subjectType === 'employee') return language === 'el' ? 'Επιτήρηση εργαζομένου' : 'Employee surveillance'
    if (sample.subjectType === 'environment') return language === 'el' ? 'Περιβαλλοντική επιτήρηση' : 'Environmental surveillance'
    return language === 'el' ? 'Ενεργή επιτήρηση' : 'Active surveillance'
  }
  const sourceLabel = (sample: LabSample) => {
    const value = language === 'el' ? sample.source : sample.sourceEn
    if (!value) return '—'
    return sampleSourceLabel(value, language)
  }
  const displaySampleCode = (sample: LabSample) => /^LAB-EMP-[0-9a-f-]{20,}$/i.test(sample.id) ? (language === 'el' ? 'Δείγμα εργαζομένου' : 'Employee sample') : sample.id
  const rows = useMemo(() => repositoryRows
    .filter(sample => canAccessRecord(sample))
    .filter(sample => matchesSearch(query, labSampleSearchParts(sample, t, language)))
    .filter(sample => status === 'all' || sample.status === status)
    .filter(sample => result === 'all' || (result === 'critical' ? sample.critical : sample.result === result))
    .filter(sample => department === 'all' || (language === 'el' ? sample.department : sample.departmentEn) === department)
    .filter(sample => matchesLabScope(sample, scope))
    .filter(sample => quick === 'all' || (quick === 'today' ? String(sample.requestedAt || sample.collectedAt || '').slice(0, 10) === hospitalToday() : LAB_PENDING_STATUSES.includes(sample.status)))
    .filter(sample => inPeriod(sample.collectedAt || sample.requestedAt, period === 'older' ? 'all' : period)),
  [query, status, result, department, period, scope, quick, language, repositoryRows, canAccessRecord, t])

  const clearFilters = () => { setQuery(''); setStatus('all'); setResult('all'); setDepartment('all'); setPeriod('all'); setQuick('all'); setScope(LAB_RESULT_SCOPES.ALL) }
  // A department requests cultures for its own department; the laboratory manages all samples.
  const canRequestOnly = !can(role || actualRole, CAPABILITIES.MANAGE_LAB_SAMPLES, membership?.capabilities ?? [], membership?.customCapabilities ?? []) && can(role || actualRole, CAPABILITIES.REQUEST_LAB_SAMPLES, membership?.capabilities ?? [], membership?.customCapabilities ?? [])
  const canCreateByCapability = canPerform({ role: role || actualRole, addOns: membership?.capabilities ?? [], customCapabilities: membership?.customCapabilities ?? [], action: UI_ACTIONS.CREATE, resourceCapability: canRequestOnly ? CAPABILITIES.REQUEST_LAB_SAMPLES : CAPABILITIES.MANAGE_LAB_SAMPLES })
  // The departments register patient samples only; employee and environment samples are the laboratory's and Infection Control's.
  const sampleSubjects = labSampleSubjects({ role: role || actualRole, canManage: canCreateByCapability && !canRequestOnly, canRequest: canCreateByCapability && canRequestOnly, labProposer })
  const canCreate = sampleSubjects.length > 0
  const registerLabel = language === 'el' ? 'Καταχώριση δείγματος' : 'Register sample'
  const recorded = repositoryRows.filter(sample => canAccessRecord(sample))
  const empty = samplesLoading ? { title: language === 'el' ? 'Φόρτωση δειγμάτων…' : 'Loading samples…' }
    : samplesError ? { title: language === 'el' ? 'Τα δείγματα δεν φορτώθηκαν' : 'Samples could not be loaded', text: language === 'el' ? 'Ανανεώστε τη σελίδα ή δοκιμάστε ξανά σε λίγο.' : 'Refresh the page or try again shortly.' }
    : recorded.length ? { title: t('svEmptyFiltered'), text: t('svEmptyFilteredHint'), filtered: true, onClear: clearFilters }
    : { title: language === 'el' ? 'Δεν υπάρχουν εργαστηριακά δείγματα' : 'No laboratory samples', text: canCreate ? (language === 'el' ? 'Καταχωρίστε το πρώτο δείγμα για να ξεκινήσει η εργαστηριακή ροή.' : 'Register the first sample to start the laboratory flow.') : '', icon: FlaskConical, action: canCreate ? { label: registerLabel, icon: Plus, onClick: () => setNewOpen(true) } : null }
  useEffect(() => setPage(1), [query, status, result, department, period, scope, quick, pageSize])
  // The newest sample first by default; the arrows in the headers sort the whole list, then the page is cut.
  const { sorted: sortedRows, sort, onSort } = useTableSort(rows, {
    sample: sample => sample.collectedAt,
    subject: sample => language === 'el' ? sample.patient : sample.patientEn,
    type: sample => sampleTypeLabel(sample, t, language),
    source: sample => sourceLabel(sample),
    result: sample => labResultLabel(sample, t, language),
    status: sample => LAB_STATUS_ORDER.indexOf(sample.status as string),
  }, { key: 'sample', dir: 'desc' })
  useEffect(() => { setPage(1) }, [sort])
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize)

  async function createSample(draft: NewSampleRequest, confirmed = false) {
    // A «new» patient who is already registered: use the existing one instead (or continue as new).
    const found = draft.subjectType === 'patient' && draft.newPatient && !confirmed ? findPatientMatches(patients, { fullName: draft.subjectName }) : []
    if (found.length) return setDuplicate({ draft, matches: found })
    setDuplicate(null)
    try {
      let patient: Patient | null | undefined = null
      if (draft.subjectType === 'patient') {
        patient = patients.find(item => item.id === draft.subjectCode)
        if (draft.newPatient && !isDemo) {
          const names = String(draft.subjectName || draft.subjectNameEn || '').trim().split(/\s+/)
          const created = await createPatient(tenant?.id, patients, {
            patientCode: draft.subjectCode,
            firstName: names.shift() || '',
            lastName: names.join(' ') || '',
            departmentId: draft.departmentId || null,
            department: draft.department,
            departmentEn: draft.departmentEn,
            admissionDate: hospitalToday(),
            status: 'active',
          }, { isDemo: false })
          patient = created.record
          setPatients(created.list)
        }
      }
      const { extraSamples = [], ...baseDraft } = draft
      const shared = { patient: baseDraft.subjectName, patientEn: baseDraft.subjectNameEn, patientId: baseDraft.subjectCode }
      await createRepositorySample({ patientRecordId: patient?.recordId || null, draft: { ...baseDraft, ...shared } })
      // The other samples of the same visit share the patient, department, time and priority; the questions follow only the cultures.
      for (const extra of extraSamples) {
        const fields: Partial<ExtraSampleDraft> = { ...extra }
        delete fields.choice; delete fields.id
        const { clinicalContext, ...withoutContext } = baseDraft
        await createRepositorySample({ patientRecordId: patient?.recordId || null, draft: { ...withoutContext, ...fields, ...shared, ...(clinicalContext && (isCultureSampleType(fields.type as string) || clinicalContext.admissionScreening) ? { clinicalContext } : {}) } })
      }
      setNewOpen(false)
      notify(extraSamples.length ? t('labSampleFlow.createdMany').replace('{n}', String(extraSamples.length + 1)) : t('laboratoryRecords.sampleCreated'), 'success')
    } catch (error) { notify((error as Error)?.message || t('actionFailed'), 'error') }
  }

  function openSample(sample: LabSample) {
    registry.saveViewState({ query, status, result, department, period, scope, quick })
    registry.openRecord(navigate, `/laboratory/${sample.id}`, sample.id, rows.map(item => item.id))
  }

  // «Εξαγωγή» of the Plates and Notifiable tabs sits in the page header (as in the Samples tab); each panel tells here what it shows now.
  const tabExport = useRef<TabExport | null>(null)
  const tabExportRun = (key: 'onPrint' | 'onPdf' | 'onExcel') => () => {
    const current = tabExport.current
    if (!current) return
    registryMenu(current.build, { language, kind: current.kind, title: current.title, onBlocked: () => notify(language === 'el' ? 'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.' : 'Allow pop-ups to print.', 'error') })[key]()
  }
  const tabExportMenu = canExport && <ExportMenu onPrint={tabExportRun('onPrint')} onPdf={tabExportRun('onPdf')} onExcel={tabExportRun('onExcel')} />
  const tabs = <CanonicalTabs items={[{ value: 'samples', label: t('labNotifiable.samplesTab'), icon: FlaskConical }, { value: 'plates', label: t('labPlates.tab'), icon: PackageCheck }, ...(showNotifiable ? [{ value: 'notifiable', label: t('labNotifiable.tab'), icon: Megaphone }] : []), ...(showProposals ? [{ value: 'proposals', label: language === 'en' ? 'Positive proposals' : 'Προτάσεις θετικών', icon: Send }] : [])]} value={tab} onChange={setTab} ariaLabel={t('labNotifiable.tabsLabel')} />
  const proposeButton = labProposals.canPropose && <Button onClick={() => setProposalOpen(true)}><Send size={14} aria-hidden="true" />{language === 'en' ? 'Propose a positive' : 'Πρόταση θετικού'}</Button>
  if (proposalOpen) return <LabProposalForm onClose={() => setProposalOpen(false)} onSaved={() => setTab('proposals')} />
  if (tab === 'proposals') return <Page fill title={t('laboratory')} actions={proposeButton || null}>
    {tabs}
    <LabProposalsPanel />
  </Page>
  if (tab === 'plates') return <Page fill title={t('laboratory')} actions={tabExportMenu}>
    {tabs}
    <PlatesPanel exportRef={tabExport} samples={repositoryRows.filter(sample => canAccessRecord(sample))} loading={samplesLoading} canManage={canCreate} repository={labRepository} reload={reloadSamples} />
  </Page>
  if (tab === 'notifiable') return <Page fill title={t('laboratory')} actions={<>{tabExportMenu}<Button onClick={() => setNotifiableNew(true)}><Plus size={14} aria-hidden="true" />{t('episodeForms.notifiable.new')}</Button><OverflowMenu label={language === 'en' ? 'More actions' : 'Περισσότερες ενέργειες'} items={[{ label: language === 'en' ? 'Data quality checks' : 'Έλεγχος ποιότητας δεδομένων', onClick: () => setReportingPart('quality') }, { label: language === 'en' ? 'Export for EARS-Net' : 'Εξαγωγή για το EARS-Net', onClick: () => setReportingPart('ears') }]} /></>}>
    {tabs}
    {reportingPart && <ObserverDialog width="wide" title={reportingPart === 'quality' ? (language === 'en' ? 'Data quality checks' : 'Έλεγχος ποιότητας δεδομένων') : (language === 'en' ? 'Export for EARS-Net' : 'Εξαγωγή για το EARS-Net')} onClose={() => setReportingPart('')}>
      <ReportingPanel tenant={tenant} isDemo={isDemo} year={new Date().getFullYear()} tx={((el, enText) => (language === 'en' ? enText : el)) as Translate} en={language === 'en'} parts={[reportingPart]} />
    </ObserverDialog>}
    <NotifiableReportsPanel exportRef={tabExport} organizationId={tenant?.id} isDemo={isDemo} samples={repositoryRows.filter(sample => canAccessRecord(sample))} canCreate creating={notifiableNew} onCreatingChange={setNotifiableNew} />
  </Page>

  const duplicateDialog = duplicate && <DuplicatePatientWindow matches={duplicate.matches} onClose={() => setDuplicate(null)} onContinue={() => createSample(duplicate.draft, true)} actions={[
    { key: 'use', label: t('patientDuplicate.useExisting'), onClick: (patient: Patient) => createSample({ ...duplicate.draft, newPatient: false, subjectCode: patient.id, subjectName: patient.name, subjectNameEn: patient.nameEn || patient.name }, true) },
  ]} />
  if (newOpen) return <>
    <NewSampleCard subjects={sampleSubjects} scopedDepartmentIds={canRequestOnly ? membership?.departmentIds ?? [] : []} optionalQuestions={canRequestOnly} t={t} language={language} patients={patients} employees={employees as LabEmployee[]} recentSamples={repositoryRows} onClose={() => setNewOpen(false)} onSave={createSample}/>
    {duplicateDialog}
  </>
  // «Export» of the list as it is shown now (after the filters): print, PDF and Excel on the shared layout.
  const exportSamples = () => ({
    name: language === 'el' ? 'dimata-ergastiriou' : 'laboratory-samples',
    headers: language === 'el' ? ['Κωδικός', 'Υποκείμενο', 'Τμήμα', 'Τύπος δείγματος', 'Πηγή', 'Αποτέλεσμα', 'Κατάσταση'] : ['Code', 'Subject', 'Department', 'Sample type', 'Source', 'Result', 'Status'],
    rows: sortedRows.map(sample => [
      displaySampleCode(sample),
      language === 'el' ? sample.patient : sample.patientEn,
      language === 'el' ? sample.department : sample.departmentEn,
      sampleTypeLabel(sample, t, language),
      [sourceLabel(sample) !== '—' && sourceLabel(sample), sample.anatomicalSite].filter(Boolean).join(' · '),
      labResultLabel(sample, t, language) || '',
      labSampleStatus(sample, language)?.text || '',
    ]),
  })
  // «Αναφορά λοιμώξεων» (owner, 19/11/2026): the positive samples of patients that the list's filters keep (search,
  // department, status, result, the quick choice), at any date; the dialog sets the period and the comparison.
  const reportFilter = (samples: LabSample[]) => samples
    .filter(sample => canAccessRecord(sample) && sample.subjectType !== 'employee' && sample.subjectType !== 'environment')
    .filter(sample => matchesSearch(query, labSampleSearchParts(sample, t, language)))
    .filter(sample => status === 'all' || sample.status === status)
    .filter(sample => result === 'all' || (result === 'critical' ? sample.critical : sample.result === result))
    .filter(sample => department === 'all' || (language === 'el' ? sample.department : sample.departmentEn) === department)
    .filter(sample => quick === 'all' || (quick === 'today' ? String(sample.requestedAt || sample.collectedAt || '').slice(0, 10) === hospitalToday() : LAB_PENDING_STATUSES.includes(sample.status)))
  const printInfections = (choice: InfectionPrintChoice) => {
    setInfectionPrint(false)
    const en = language === 'en'
    const resultWords: Record<string, string> = { positive: t('positive'), negative: t('negative'), critical: t('criticalResult') }
    const words = [
      department !== 'all' && `${t('department')}: ${department}`,
      status !== 'all' && `${en ? 'Status' : 'Κατάσταση'}: ${labStatusLabel(status, language)}`,
      result !== 'all' && `${t('result')}: ${resultWords[result] || result}`,
      quick !== 'all' && (quick === 'today' ? t('laboratoryRecords.samplesToday') : t('laboratoryRecords.pendingResults')),
      query.trim() && `${en ? 'Search' : 'Αναζήτηση'}: «${query.trim()}»`,
    ].filter(Boolean) as string[]
    const failed = (error: unknown) => notify((error as Error)?.message || t('actionFailed'), 'error')
    const build = async () => {
      const periods = isDemo ? demoPatientDayPeriods : tenant?.id ? await loadPatientDayPeriods(tenant.id).catch(() => []) : []
      const patientDays: PatientDaysEntry[] = periods.map(row => ({ from: row.from, to: row.to, value: Number(row.value) || 0, department: row.scope === 'department' ? (en ? row.departmentEn || row.departmentEl : row.departmentEl) || row.departmentId : '' }))
      // The list holds the last 12 months first: a report that reaches earlier reads every sample (owner, 19/11/2026).
      const older = recentOnly && reachesBefore(recentSince(), { from: choice.from, to: choice.to }, choice.compare, { from: choice.compareFrom, to: choice.compareTo })
      const base = reportFilter(older ? maskStaffSamples((await labRepository.list(null, { since: null })).data, role || actualRole) : repositoryRows)
      return infectionDocument({ source: 'laboratory', items: laboratoryItems(base, { language, typeOf: sample => sampleTypeLabel(sample, t, language), statusOf: sample => labSampleStatus(sample, language)?.text || '', codeOf: sample => displaySampleCode(sample) }), period: { from: choice.from, to: choice.to }, compare: choice.compare, custom: { from: choice.compareFrom, to: choice.compareTo }, detail: choice.detail, language, filters: words, department: department === 'all' ? '' : department, patientDays })
    }
    if (choice.word) { build().then(doc => downloadReportWord(doc)).catch(failed); return }
    if (!printReportLater(build, { language, onError: failed })) notify(en ? 'Allow pop-ups to print.' : 'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.', 'error')
  }
  const periodFrom = period !== 'all' && period !== 'older' && Number(period) > 0 ? (() => { const day = new Date(`${hospitalToday()}T00:00:00Z`); day.setUTCDate(day.getUTCDate() - Number(period) + 1); return day.toISOString().slice(0, 10) })() : ''
  const exportActions = canExport && <ExportMenu {...registryMenu(exportSamples, { language, kind: language === 'el' ? 'Εργαστήριο' : 'Laboratory', title: language === 'el' ? 'Δείγματα εργαστηρίου' : 'Laboratory samples', onBlocked: () => notify(language === 'el' ? 'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.' : 'Allow pop-ups to print.', 'error') })} disabled={!sortedRows.length && !repositoryRows.length} items={[{ id: 'infection-report', kind: 'print', label: language === 'en' ? 'Infection report' : 'Αναφορά λοιμώξεων', onClick: () => setInfectionPrint(true) }]} />
  // The totals beside the search (owner, 8/11/2026: no cards): each one filters the list, a second click clears it;
  // short words in the line, the full name in the tooltip.
  const LAB_SHORT: Record<string, [string, string]> = { today: ['σήμερα', 'today'], pending: ['εκκρεμή', 'pending'], positive: ['θετικά 30 ημ.', 'positive 30 d'], critical: ['κρίσιμα', 'critical'] }
  const labTotals = <RegistryTotals label={t('laboratory')} items={[
      { key: 'today', icon: FlaskConical, label: t('laboratoryRecords.samplesToday'), value: k.today, active: quick === 'today', onToggle: () => setQuick(quick === 'today' ? 'all' : 'today') },
      { key: 'pending', icon: Clock3, label: t('laboratoryRecords.pendingResults'), value: k.pending, active: quick === 'pending', onToggle: () => setQuick(quick === 'pending' ? 'all' : 'pending') },
      { key: 'positive', icon: Microscope, label: t('laboratoryRecords.positiveResults30'), value: k.positive30, active: result === 'positive' && period === '30', onToggle: () => { const on = !(result === 'positive' && period === '30'); setResult(on ? 'positive' : 'all'); setPeriod(on ? '30' : 'all') } },
      { key: 'critical', icon: AlertTriangle, label: t('laboratoryRecords.uncommunicatedCritical'), value: k.critical, tone: k.critical > 0 ? 'danger' : '', active: result === 'critical', onToggle: () => setResult(result === 'critical' ? 'all' : 'critical') },
    ].map(item => ({ key: item.key, value: item.value, label: LAB_SHORT[item.key]?.[language === 'en' ? 1 : 0] || item.label, title: item.label, active: item.active, onClick: item.onToggle }))} />
  // «+ Νέο» (owner 10/12/2026): one primary button for «Καταχώριση δείγματος» and «Πρόταση θετικού», with a small menu;
  // only the choices the user is allowed, and with a single one the button carries that action's own name.
  const newChoices = labNewChoices({ canCreate, canPropose: labProposer, en: language === 'en' })
  const newAction = (id: string) => id === 'proposal' ? setProposalOpen(true) : setNewOpen(true)
  const newIcon = (id: string) => id === 'proposal' ? Send : Plus
  const newButton = newChoices.length > 1
    ? <OverflowMenu className="lab-new-menu" label={labNewLabel(language === 'en')} triggerTone="primary" width={240} trigger={<><Plus size={16} aria-hidden="true" />{labNewLabel(language === 'en')}</>} items={newChoices.map(choice => ({ id: choice.id, label: choice.label, icon: newIcon(choice.id), onClick: () => newAction(choice.id) }))} />
    : newChoices.length === 1 ? <Button variant="primary" onClick={() => newAction(newChoices[0].id)}>{(Icon => <Icon size={14} aria-hidden="true" />)(newIcon(newChoices[0].id))}{newChoices[0].label}</Button> : null
  return <Page fill title={t('laboratory')} actions={<>{exportActions}{newButton}</>}>
    {tabs}
    <section className="surface workspace-fill registry-workspace workspace-column canonical-paginated-registry laboratory-registry">
      <FilterBar query={query} onQueryChange={setQuery} placeholder={t('laboratoryRecords.searchLab')} activeAdvancedCount={(status !== 'all' ? 1 : 0) + (department !== 'all' ? 1 : 0) + (result !== 'all' ? 1 : 0) + (period !== 'all' ? 1 : 0) + (scope !== LAB_RESULT_SCOPES.ALL ? 1 : 0)} end={labTotals} activeFilters={[scope !== LAB_RESULT_SCOPES.ALL && { key: 'scope', label: scope === LAB_RESULT_SCOPES.POSITIVE_PATIENTS ? (language === 'en' ? 'Patients\' positives' : 'Θετικά ασθενών') : language === 'en' ? 'Positive only' : 'Μόνο θετικά', onRemove: () => setScope(LAB_RESULT_SCOPES.ALL) }, department !== 'all' && { key: 'department', label: `${t('department')}: ${department}`, onRemove: () => setDepartment('all') }, status !== 'all' && { key: 'status', label: `${t('status')}: ${labStatusLabel(status, language)}`, onRemove: () => setStatus('all') }, result !== 'all' && { key: 'result', label: `${t('result')}: ${result === 'critical' ? t('criticalResult') : t(result)}`, onRemove: () => setResult('all') }, period !== 'all' && { key: 'period', label: `${t('svPeriod')}: ${period === 'older' ? t('laboratoryRecords.periodEverything') : periodRange(period) ? periodRangeText(period) : t(`svPeriod${period}`)}`, onRemove: () => setPeriod('all') }].filter(Boolean)} onClear={clearFilters} advanced={<>
        <FilterSelect label={language === 'en' ? 'Show' : 'Εμφάνιση'} value={scope} onChange={setScope}><option value={LAB_RESULT_SCOPES.ALL}>{language === 'en' ? 'All' : 'Όλα'}</option><option value={LAB_RESULT_SCOPES.POSITIVE}>{language === 'en' ? 'Positive only' : 'Μόνο θετικά'}</option><option value={LAB_RESULT_SCOPES.POSITIVE_PATIENTS}>{language === 'en' ? 'Patients\' positives' : 'Θετικά ασθενών'}</option></FilterSelect>
        <FilterSelect label={t('department')} value={department} onChange={setDepartment}><option value="all">{t('allDepartments')}</option>{departments.map(item => <option key={item}>{item}</option>)}</FilterSelect>
        <FilterSelect label={t('status')} value={status} onChange={setStatus}><option value="all">{t('all')}</option>{LAB_STATUS_ORDER.map(item => <option key={item} value={item}>{labStatusLabel(item, language)}</option>)}</FilterSelect>
        <FilterSelect label={t('result')} value={result} onChange={setResult}><option value="all">{t('all')}</option><option value="positive">{t('positive')}</option><option value="negative">{t('negative')}</option><option value="critical">{t('criticalResult')}</option></FilterSelect>
        <FilterSelect label={t('svPeriod')} value={period} onChange={setPeriod}><option value="all">{recentFirst ? t('laboratoryRecords.periodRecent') : t('svPeriodAll')}</option>{PERIOD_DAYS.map(days => <option key={days} value={String(days)}>{t(`svPeriod${days}`)}</option>)}{recentFirst && <option value="older">{t('laboratoryRecords.periodEverything')}</option>}{periodRange(period) && <option value={period}>{periodRangeText(period)}</option>}</FilterSelect>
      </>}/>
      <div className="scroll-table" ref={registry.scrollRef as RefObject<HTMLDivElement>}>
      <RegistryTable bare className="lab-table" sort={sort} onSort={onSort} columns={[
        {key:'sample',label:t('sampleCode'),sortable:true},{key:'subject',label:t('laboratoryRecords.subject'),sortable:true},{key:'type',label:t('sampleType'),sortable:true},{key:'source',label:t('clinicalSource'),className:'lab-col-secondary',sortable:true},{key:'result',label:t('result'),sortable:true},{key:'status',label:t('status'),sortable:true}
      ]} rows={pagedRows} loading={samplesLoading} rowKey={sample => sample.id} rowProps={sample => { const rp = registry.rowProps(sample.id, () => openSample(sample)); return { ...rp, className: `${rp.className} clickable-row` } }} emptyTitle={empty.title} emptyText={empty.text} emptyFiltered={Boolean(empty.filtered)} onClearFilters={empty.onClear} emptyIcon={empty.icon} emptyAction={empty.action} renderRow={sample => <>
        <td><strong>{displaySampleCode(sample)}</strong><small>{[fmt(sample.collectedAt), computeTurnaroundHours(sample) != null && formatTurnaround(computeTurnaroundHours(sample), language)].filter(Boolean).join(' · ')}</small></td>
        <td><strong className={sample.staffMasked ? 'lab-staff-masked' : undefined}>{language === 'el' ? sample.patient : sample.patientEn}</strong><small>{originDetail(sample, language)}</small></td>
        <td>{sampleTypeLabel(sample,t,language)}{surveillanceLabel(sample) !== '—' && <small>{surveillanceLabel(sample)}</small>}{environmentalPlateText(sample, t) && <small>{environmentalPlateText(sample, t)}</small>}<small className="lab-inline-secondary">{[sourceLabel(sample) !== '—' && sourceLabel(sample), sample.anatomicalSite].filter(Boolean).join(' · ')}</small></td>
        <td className="lab-col-secondary">{sourceLabel(sample)}{sample.anatomicalSite && <small>{sample.anatomicalSite}</small>}</td>
        <td>{labResultLabel(sample, t, language) ? <LaboratoryStatus text={labResultLabel(sample, t, language)} kind={labResultLabel(sample, t, language) === 'Εντός αποδεκτών ορίων' || labResultLabel(sample, t, language) === 'Within acceptable limits' ? 'negative' : sample.result}/> : <span>—</span>}{!OUTCOME_RESULTS.includes(sample.result) && !(['rejected', 'cancelled'] as unknown[]).includes(sample.status) && waitingHours(sample) != null && <small>{formatTurnaround(waitingHours(sample), language)}</small>}{sample.critical && <span className="lab-critical-mark" role="img" title={language === 'el' ? 'Κρίσιμο εύρημα' : 'Critical finding'} aria-label={language === 'el' ? 'Κρίσιμο εύρημα' : 'Critical finding'}><AlertTriangle size={14} aria-hidden="true"/></span>}{reviewTag(sample, language) && <small className="lab-review-tag"><SampleReviewTag label={reviewTag(sample, language)}/></small>}</td>
        <td>{(status => <span className={`lab-status-text${status.tone === 'warning' ? ' is-pending' : ''}`}>{status.text}</span>)(labSampleStatus(sample, language))}</td>
      </>}/>
      </div>
      {rows.length > 0 && <RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={rows.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1) }}/>}
    </section>
    {duplicateDialog}
    {infectionPrint && <InfectionReportDialog language={language} laboratory from={periodFrom} to={periodFrom ? hospitalToday() : ''} onPrint={printInfections} onClose={() => setInfectionPrint(false)} />}
  </Page>
}


// The departments a user may choose: all, or only those in their scope.
function allowedDepartmentsFor(scopedIds: string[], departments: LibraryDepartment[]) { return scopedIds.length ? departments.filter(item => scopedIds.includes(item.id)) : departments }

interface NewSampleCardProps { subjects?: LabSampleSubject[], scopedDepartmentIds?: string[], optionalQuestions?: boolean, t: LabelLookup, language: string, patients: Patient[], employees: LabEmployee[], recentSamples: LabSample[], onClose: () => void, onSave: (draft: NewSampleRequest) => unknown }
function NewSampleCard({ subjects = ['patient', 'employee', 'environment'], scopedDepartmentIds = [], optionalQuestions = false, t, language, patients, employees, recentSamples, onClose, onSave }: NewSampleCardProps) {
  const en = language === 'en'
  const { libraries, departments } = useLibraries()
  const [typeChoice, setTypeChoice] = useState('')
  // With one kind allowed (a department: the patient) it is chosen already.
  const [subjectType, setSubjectType] = useState(subjects.length === 1 ? subjects[0] : '')
  const [patientMode, setPatientMode] = useState('')
  const emptyDraft = (type: string): NewSampleForm => ({ subjectType: type, subjectName: '', subjectNameEn: '', subjectCode: '', newPatient: false, departmentId: '', department: '', departmentEn: '', type: '', specimenTypeId: '', source: '', sourceEn: '', sourceCode: '', environmentType: '', anatomicalSite: '', collectedAt: '', priority: '' })
  const [draft, setDraft] = useState(emptyDraft(subjects.length === 1 ? subjects[0] : ''))
  const [extras, setExtras] = useState<ExtraSampleDraft[]>([])
  const set = (key: string, value: unknown) => setDraft(current => ({ ...current, [key]: value }))
  function switchSubject(type: string) { setSubjectType(type); setPatientMode(''); setExtras([]); setDraft(emptyDraft(type)) }
  function setDepartment(id: string) { const item = departments.find(value => value.id === id); setDraft(current => ({ ...current, departmentId: id, department: item?.name || '', departmentEn: item?.nameEn || item?.name || '' })) }
  function choosePatient(id: string) { const patient = patients.find(item => item.id === id); if (patient) { const inScope = !scopedDepartmentIds.length || scopedDepartmentIds.includes(patient.departmentId as string); setDraft(current => ({ ...current, subjectName: patient.name as string, subjectNameEn: patient.nameEn as string, subjectCode: patient.id, departmentId: inScope ? patient.departmentId || '' : '', department: inScope ? patient.department || '' : '', departmentEn: inScope ? patient.departmentEn || '' : '', newPatient: false })) } }
  function chooseEmployee(id: string) { const employee = employees.find(item => item.id === id); if (employee) setDraft(current => ({ ...current, subjectName: `${employee.lastName} ${employee.firstName}`, subjectNameEn: `${employee.firstNameEn || employee.firstName} ${employee.lastNameEn || employee.lastName}`, subjectCode: employee.id, departmentId: employee.departmentId || '', department: employee.department || '', departmentEn: employee.departmentEn || '' })) }
  const sourceFields = (code: string | null | undefined) => { const source = code ? sampleSourceCatalog[code] || { el: code, en: code } : null; return { sourceCode: code || '', source: source?.el || '', sourceEn: source?.en || '' } }
  function setType(value: string) { const option = typeOptions.find(item => item.value === value); setTypeChoice(option ? value : ''); setDraft(current => ({ ...current, type: option?.type || '', specimenTypeId: option?.specimenTypeId || '', ...sourceFields(option?.source), anatomicalSite: option?.type === current.type ? current.anatomicalSite : '' })) }
  function setSource(code: string) { setDraft(current => ({ ...current, ...sourceFields(code) })) }
  const patchExtra = (id: string, patch: Partial<ExtraSampleDraft>) => setExtras(current => current.map(item => item.id === id ? { ...item, ...patch } : item))
  const addExtra = () => setExtras(current => [...current, { id: `extra-${Date.now()}-${current.length}`, choice: '', type: '', specimenTypeId: '', sourceCode: '', source: '', sourceEn: '', anatomicalSite: '' }])
  const removeExtra = (id: string) => setExtras(current => current.filter(item => item.id !== id))
  function setExtraType(id: string, value: string) { const option = typeOptions.find(item => item.value === value); patchExtra(id, { choice: option ? value : '', type: option?.type || '', specimenTypeId: option?.specimenTypeId || '', ...sourceFields(option?.source), anatomicalSite: '' }) }
  function setEnvType(code: string) { const item = ENVIRONMENTAL_SAMPLE_TYPES.find(value => value.id === code); setDraft(current => ({ ...current, environmentType: code || '', type: code ? 'environmental' : '', specimenTypeId: '', source: item?.el || '', sourceEn: item?.en || '' })) }
  function setEmployeeSource(code: string) { const item = EMPLOYEE_SCREENING_TYPES.find(value => value.id === code); setDraft(current => ({ ...current, type: code ? 'surveillance' : '', specimenTypeId: '', sourceCode: code || '', source: item?.el || '', sourceEn: item?.en || '' })) }
  const subjectReady = subjectType === 'patient' ? Boolean(patientMode) : Boolean(subjectType)
  // A department user has their own department filled in (and fixed when it is the only one).
  const ownDepartmentId = allowedDepartmentsFor(scopedDepartmentIds, departments).length === 1 ? scopedDepartmentIds.find(id => departments.some(item => item.id === id)) : ''
  useEffect(() => { if (subjectReady && ownDepartmentId && !draft.departmentId) setDepartment(ownDepartmentId) }, [subjectReady, ownDepartmentId, draft.departmentId]) // eslint-disable-line react-hooks/exhaustive-deps
  // The laboratory no longer registers patients (owner 10/12/2026): a patient's positive goes as a proposal to the department.
  const subjectChoices: SubjectChoice[] = ([
    ['patient', UserRound, en ? 'Patient' : 'Ασθενής', en ? 'Clinical specimen linked to a patient' : 'Κλινικό δείγμα συνδεδεμένο με ασθενή'],
    ['employee', UsersRound, en ? 'Employee' : 'Εργαζόμενος', en ? 'Occupational screening specimen' : 'Προληπτικός έλεγχος εργαζομένου'],
    ['environment', Building2, en ? 'Environment' : 'Περιβάλλον', en ? 'Surface, equipment, water or air' : 'Επιφάνεια, εξοπλισμός, νερό ή αέρας'],
  ] as SubjectChoice[]).filter(choice => (subjects as string[]).includes(choice[0]))

  const collectedDate = draft.collectedAt.slice(0, 10), collectedTime = draft.collectedAt.slice(11, 16)
  const setCollected = (date: string, time: string) => set('collectedAt', date ? `${date}T${time || '00:00'}` : '')
  const patientOptions = patients.filter(item => item.status === 'active').map(patient => ({ value: patient.id, label: (language === 'el' ? patient.name : patient.nameEn || patient.name) as string, description: [patient.id, language === 'el' ? patient.department : patient.departmentEn || patient.department].filter(Boolean).join(' · ') }))
  const employeeOptions = employees.filter(item => item.employmentStatus === 'active').map(employee => ({ value: employee.id, label: language === 'el' ? `${employee.lastName} ${employee.firstName}` : `${employee.firstNameEn || employee.firstName} ${employee.lastNameEn || employee.lastName}`, description: [employee.id, language === 'el' ? employee.department : employee.departmentEn || employee.department].filter(Boolean).join(' · ') }))
  function choosePatientMode(mode: string) { setPatientMode(mode); setTypeChoice(''); setExtras([]); setDraft(current => ({ ...emptyDraft('patient'), newPatient: mode === 'new', collectedAt: current.collectedAt, priority: current.priority })) }
  const typeOptions = useMemo(() => patientSampleTypeOptions(libraries.sampleTypes, language, t), [libraries.sampleTypes, language, t])
  const allowedDepartments = allowedDepartmentsFor(scopedDepartmentIds, departments)
  const departmentChoices = allowedDepartments.map(item => ({ value: item.id, label: en ? item.nameEn || item.name : item.name, description: item.nameEn && item.nameEn !== item.name ? (en ? item.name : item.nameEn) : undefined, keywords: `${item.name} ${item.nameEn || ''}` }))
  const recentDepartments = [...new Set([...recentSamples].sort((a, b) => String(b.collectedAt || '').localeCompare(String(a.collectedAt || ''))).map(sample => sample.department).filter(Boolean))].map(name => departments.find(item => item.name === name)?.id).filter(Boolean)
  const pointOptions = useMemo(() => libraryOptions([...(libraries.environmentalLocations || []), ...(libraries.surfacePoints || [])], language) as SearchableOption[], [libraries.environmentalLocations, libraries.surfacePoints, language])
  const selectText = { emptyLabel: en ? 'No match' : 'Καμία αντιστοιχία', clearLabel: t('surveillanceList.clearSelection') }
  const selectablePatientSources = patientSampleSources(draft.type)
  const sourceLockedBySpecimen = Boolean(draft.sourceCode) && !selectablePatientSources.includes(draft.sourceCode)
  const miniOn = subjectType === 'patient' && Boolean(patientMode) && (isCultureSampleType(draft.type) || extras.some(item => isCultureSampleType(item.type)))
  const mini = useEpiMini({ enabled: true, optional: optionalQuestions })
  const form = useFormValidation(([
    ...(miniOn ? mini.rules : []),
    { key: 'subjectType', label: en ? 'Sample origin' : 'Προέλευση δείγματος', valid: Boolean(subjectType) },
    subjectType === 'patient' && { key: 'patientMode', label: en ? 'Existing or new patient' : 'Υπάρχων ή νέος ασθενής', valid: Boolean(patientMode) },
    subjectType === 'patient' && patientMode === 'existing' && { key: 'subjectCode', label: t('patient'), valid: Boolean(draft.subjectCode) },
    subjectType === 'patient' && patientMode === 'new' && { key: 'subjectName', label: t('patient'), valid: Boolean(draft.subjectName.trim()) },
    subjectType === 'patient' && patientMode === 'new' && { key: 'subjectCode', label: t('patientId'), valid: Boolean(draft.subjectCode.trim()) },
    subjectType === 'employee' && { key: 'subjectCode', label: en ? 'Employee' : 'Εργαζόμενος', valid: Boolean(draft.subjectCode) },
    subjectType === 'environment' && { key: 'environmentType', label: en ? 'Environmental sample type' : 'Τύπος περιβαλλοντικού δείγματος', valid: Boolean(draft.environmentType) },
    subjectType === 'environment' && { key: 'subjectName', label: en ? 'Sampling point' : 'Σημείο δειγματοληψίας', valid: Boolean(draft.subjectName) },
    subjectReady && { key: 'departmentId', label: t('department'), valid: Boolean(draft.departmentId) },
    subjectType === 'patient' && patientMode && { key: 'type', label: t('sampleType'), valid: Boolean(draft.type && draft.specimenTypeId) },
    subjectType === 'patient' && patientMode && selectablePatientSources.length > 0 && !sourceLockedBySpecimen && { key: 'sourceCode', label: t('collectionSource'), valid: Boolean(draft.sourceCode) },
    ...(subjectType === 'patient' && patientMode ? extras.flatMap(item => [
      { key: `${item.id}-type`, label: t('sampleType'), valid: Boolean(item.type && item.specimenTypeId) },
      patientSampleSources(item.type).length > 0 && !(Boolean(item.sourceCode) && !patientSampleSources(item.type).includes(item.sourceCode)) && { key: `${item.id}-source`, label: t('collectionSource'), valid: Boolean(item.sourceCode) },
    ]) : []),
    subjectType === 'employee' && { key: 'sourceCode', label: en ? 'Screening type' : 'Τύπος ελέγχου', valid: Boolean(draft.sourceCode) },
    subjectReady && { key: 'priority', label: t('priority'), valid: Boolean(draft.priority) },
    subjectReady && { key: 'collectedDate', label: t('clinicalRecords.collectionDate'), valid: Boolean(draft.collectedAt) },
  ] as Parameters<typeof useFormValidation>[0]))

  // «New sample» is a page of its own, like «New patient»: Back returns to the list, the flow runs top to bottom.
  return <Page fill><EntityRecordShell className="lab-create-shell workspace-fill" avatar={<FlaskConical size={19}/>} eyebrow={t('laboratory')} title={en ? 'Sample registration' : 'Καταχώριση δείγματος'} subtitle={t('labSampleFlow.pageHelp')} tabs={[]} activeTab="" onTabChange={() => {}} onBack={onClose}><section className="record-section lab-create-flow">
    <div className="lab-flow-body" ref={form.scopeRef}>
      <section className="lab-flow-section" data-field-key="subjectType"><SubjectChoiceStep compact step={1} title={en ? 'Where does the sample come from?' : 'Από πού προέρχεται το δείγμα;'} hint={en ? 'Choose one category to continue.' : 'Επιλέξτε μία κατηγορία για να συνεχίσετε.'} choices={subjectChoices} value={subjectType} onChoose={switchSubject}/>{form.errorFor('subjectType') && <span className="field-error">{form.errorFor('subjectType')}</span>}</section>

      {subjectType === 'patient' && <section className="lab-flow-section lab-flow-reveal"><div className="lab-flow-heading"><span>2</span><div><strong>{en ? 'Patient' : 'Ασθενής'}</strong><small>{en ? 'Choose an existing patient or register a new one.' : 'Επιλέξτε υπάρχοντα ασθενή ή καταχωρίστε νέο.'}</small></div></div><div data-field-key="patientMode"><div className="subject-choice-cards is-compact" role="group" aria-label={en ? 'Patient' : 'Ασθενής'}>{([['existing', UserRound, t('existingPatient')], ['new', UserPlus, t('laboratoryRecords.newPatientInline')]] as [string, typeof UserRound, string][]).map(([id, Icon, label]) => <button key={id} type="button" aria-pressed={patientMode === id} className={`subject-choice-card ${patientMode === id ? 'active' : ''}`.trim()} onClick={() => choosePatientMode(id)}><Icon size={16} aria-hidden="true"/><strong>{label}</strong></button>)}</div>{form.errorFor('patientMode') && <span className="field-error">{form.errorFor('patientMode')}</span>}</div></section>}

      {subjectReady && <section className="lab-flow-section lab-flow-reveal"><div className="lab-flow-heading"><span>{subjectType === 'patient' ? '3' : '2'}</span><div><strong>{en ? 'Sample details' : 'Στοιχεία δείγματος'}</strong><small>{en ? 'Complete the required information.' : 'Συμπληρώστε τα απαραίτητα στοιχεία.'}</small></div></div><div className="entry-grid lab-flow-grid">
        {subjectType === 'patient' && patientMode === 'existing' && <div className="lab-flow-full"><SearchableSelect label={t('patient')} {...form.field('subjectCode')} value={draft.subjectCode} onChange={choosePatient} options={patientOptions} placeholder={t('surveillanceList.patientSearchPlaceholder')} emptyLabel={t('surveillanceList.noPatientsFound')} clearLabel={t('surveillanceList.clearSelection')}/></div>}
        {subjectType === 'patient' && patientMode === 'new' && <><Field label={t('patient')} {...form.field('subjectName')}><input value={draft.subjectName} onChange={event => { set('subjectName', event.target.value); set('subjectNameEn', event.target.value) }}/></Field><Field label={t('patientId')} {...form.field('subjectCode')}><input value={draft.subjectCode} onChange={event => set('subjectCode', event.target.value)}/></Field></>}
        {subjectType === 'employee' && <div className="lab-flow-full"><SearchableSelect label={en ? 'Employee' : 'Εργαζόμενος'} {...form.field('subjectCode')} value={draft.subjectCode} onChange={chooseEmployee} options={employeeOptions} placeholder={en ? 'Search by name or code…' : 'Αναζήτηση με όνομα ή κωδικό…'} emptyLabel={en ? 'No employees found' : 'Δεν βρέθηκαν εργαζόμενοι'} clearLabel={t('surveillanceList.clearSelection')}/></div>}
        {subjectType === 'environment' && <><SearchableSelect label={en ? 'Environmental sample type' : 'Τύπος περιβαλλοντικού δείγματος'} {...form.field('environmentType')} value={draft.environmentType} onChange={setEnvType} options={referenceOptions(ENVIRONMENTAL_SAMPLE_TYPES, language)} placeholder={en ? 'Select type' : 'Επιλέξτε τύπο'} {...selectText}/><SearchableSelect label={draft.environmentType === 'water' ? (en ? 'Sampling point' : 'Σημείο υδροληψίας') : (en ? 'Sampling point / location' : 'Σημείο / χώρος δειγματοληψίας')} {...form.field('subjectName')} value={draft.subjectName} onChange={value => setDraft(current => ({ ...current, subjectName: value || '', subjectNameEn: value || '' }))} options={pointOptions} allowCustom customLabel={text => en ? `Use «${text}»` : `Χρήση «${text}»`} placeholder={en ? 'Search or type a point' : 'Αναζήτηση ή νέο σημείο'} {...selectText}/></>}
        <SearchableSelect label={t('department')} {...form.field('departmentId')} value={draft.departmentId} disabled={Boolean(ownDepartmentId)} onChange={setDepartment} options={departmentChoices} recentValues={recentDepartments} recentLabel={en ? 'Recent samples' : 'Πρόσφατα δείγματα'} placeholder={en ? 'Select department' : 'Επιλέξτε τμήμα'} {...selectText}/>
        {subjectType === 'employee' && <SearchableSelect label={en ? 'Screening type' : 'Τύπος ελέγχου'} {...form.field('sourceCode')} value={draft.sourceCode} onChange={setEmployeeSource} options={referenceOptions(EMPLOYEE_SCREENING_TYPES, language)} placeholder={en ? 'Select screening type' : 'Επιλέξτε τύπο ελέγχου'} {...selectText}/>}
        <ChoiceField className="lab-flow-priority" label={t('priority')} {...form.field('priority')} placeholder={en ? 'Select priority' : 'Επιλέξτε προτεραιότητα'} value={draft.priority} onChange={value => set('priority', value)} options={LAB_PRIORITIES.map(id => ({ value: id, label: t(id) }))}/>
        {subjectType === 'patient' && patientMode && <div className="lab-flow-full"><CheckboxField label={t('labSampleFlow.screening')} hint={t('labSampleFlow.screeningHint')} checked={Boolean(draft.admissionScreening)} onChange={checked => set('admissionScreening', checked)}/></div>}
        <div className="lab-collected-pair"><ManualDateField label={t('clinicalRecords.collectionDate')} {...form.field('collectedDate')} value={collectedDate} onChange={value => setCollected(value, collectedTime)}/><TimeField label={t('copy.clinicalRecordCopy.collectionTime')} value={collectedTime} onChange={value => setCollected(collectedDate, value)} disabled={!collectedDate}/></div>
      </div></section>}
      {subjectType === 'patient' && patientMode && <section className="lab-flow-section lab-flow-reveal lab-samples"><div className="lab-flow-heading"><span>4</span><div><strong>{t('labSampleFlow.samplesTitle')}</strong><small>{t('labSampleFlow.samplesHint')}</small></div></div>
        <div className="lab-sample-row"><b className="lab-sample-n">{t('labSampleFlow.sampleN').replace('{n}', '1')}</b><SearchableSelect label={t('sampleType')} {...form.field('type')} value={draft.type ? typeChoice : ''} onChange={setType} options={typeOptions} placeholder={en ? 'Select sample type' : 'Επιλέξτε τύπο δείγματος'} {...selectText}/>{selectablePatientSources.length > 0 && !sourceLockedBySpecimen ? <SearchableSelect label={t('collectionSource')} {...form.field('sourceCode')} value={draft.sourceCode} disabled={!draft.type} onChange={setSource} options={selectablePatientSources.map(code => ({ value: code, label: t(sampleSourceCatalog[code]?.label || code) }))} placeholder={en ? 'Select source' : 'Επιλέξτε πηγή'} {...selectText}/> : <span/>}<Field label={t('anatomicalSite')}><input value={draft.anatomicalSite} onChange={event => set('anatomicalSite', event.target.value)}/></Field><span/></div>
        {extras.map((item, index) => { const sources = patientSampleSources(item.type), locked = Boolean(item.sourceCode) && !sources.includes(item.sourceCode); return <div className="lab-sample-row" key={item.id}><b className="lab-sample-n">{t('labSampleFlow.sampleN').replace('{n}', String(index + 2))}</b><SearchableSelect label={t('sampleType')} {...form.field(`${item.id}-type`)} value={item.type ? item.choice : ''} onChange={value => setExtraType(item.id, value)} options={typeOptions} placeholder={en ? 'Select sample type' : 'Επιλέξτε τύπο δείγματος'} {...selectText}/>{sources.length > 0 && !locked ? <SearchableSelect label={t('collectionSource')} {...form.field(`${item.id}-source`)} value={item.sourceCode} disabled={!item.type} onChange={code => patchExtra(item.id, sourceFields(code))} options={sources.map(code => ({ value: code, label: t(sampleSourceCatalog[code]?.label || code) }))} placeholder={en ? 'Select source' : 'Επιλέξτε πηγή'} {...selectText}/> : <span/>}<Field label={t('anatomicalSite')}><input value={item.anatomicalSite} onChange={event => patchExtra(item.id, { anatomicalSite: event.target.value })}/></Field><Button variant="secondary" type="button" className="lab-sample-remove" onClick={() => removeExtra(item.id)} aria-label={t('labSampleFlow.removeSample')}>{t('labSampleFlow.removeSample')}</Button></div> })}
        <Button variant="secondary" type="button" className="lab-sample-add" onClick={addExtra}><Plus size={14} aria-hidden="true"/>{t('labSampleFlow.addSample')}</Button></section>}
      {miniOn && <EpiMiniQuestions mini={mini} form={form}/>}
    </div>
    <div className="inline-edit-footer"><FormSubmit form={form} onSubmit={() => onSave({ ...draft, ...(miniOn || draft.admissionScreening ? { clinicalContext: { ...(miniOn ? mini.context() : {}), ...(draft.admissionScreening ? { admissionScreening: true } : {}) } } : {}), extraSamples: extras })}>{t('save')}</FormSubmit></div>
  </section></EntityRecordShell></Page>
}