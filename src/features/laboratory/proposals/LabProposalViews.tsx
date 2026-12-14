import './labProposals.css'
import { useEffect, useMemo, useState } from 'react'
import { Building2, CheckCircle2, FlaskConical, Send, UserRound } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Page } from '../../../design-system/Page'
import { EntityRecordShell } from '../../../design-system/EntityRecordShell'
import { FormSubmit, useFormValidation } from '../../../design-system/FormValidation'
import { SubjectChoiceStep } from '../../../design-system/SubjectChoiceStep'
import { SearchableSelect } from '../../../design-system/SearchableSelect'
import { ManualDateField } from '../../../design-system/ManualDateField'
import { TimeField } from '../../../design-system/TimeField'
import { Field } from '../../../design-system/Field'
import { ChoiceField } from '../../../design-system/ChoiceField'
import { FilterBar, FilterSelect } from '../../../design-system/FilterBar'
import { RegistryTable } from '../../../design-system/RegistryTable'
import { StatusBadge } from '../../../design-system/StatusBadge'
import { Button } from '../../../design-system/Button'
import { ObserverDialog } from '../../../design-system/ObserverDialog'
import { SegmentedControl } from '../../../design-system/SegmentedControl'
import { useLanguage } from '../../../core/i18n/LanguageContext'
import { useFeedback } from '../../../core/feedback/FeedbackContext'
import { useTenant } from '../../../core/tenant/TenantContext'
import { formatDateTime, formatDay } from '../../../core/i18n/formatDay'
import { hospitalToday } from '../../../core/dates/hospitalDate'
import { libraryOptions, useLibraries } from '../../management/useLibraries'
import { ENVIRONMENTAL_SAMPLE_TYPES, patientSampleTypeOptions, referenceOptions } from '../laboratoryReferenceData'
import { findPatientMatches, loadPatients } from '../../patients/patientsService'
import { sampleTypeLabel } from '../laboratoryCloudService'
import { useLabProposals } from './LabProposalContext'
import { proposalErrorMessage } from './labProposalService'
import { LAB_PROPOSAL_STATUSES, PROPOSAL_RESISTANCE_CODES, filterProposals, isProposalOverdue, proposalStatusLabel, proposalStatusTone, proposalSubjectLabel, splitFullName } from './labProposalModel'
import type { SubjectChoice } from '../../../design-system/SubjectChoiceStep'
import type { SearchableOption } from '../../../design-system/SearchableSelect'
import type { ValidationRule } from '../../../design-system/FormValidation'
import type { Patient } from '../../patients/patientTypes'
import type { LabProposal, LabProposalCompletion, LabProposalDraft, LabProposalSubject } from './labProposalModel'

// The screens of the laboratory's positive proposals (owner 10/12/2026, phase 2): the laboratory's form and list,
// and the department's two answers (complete the registration, or «Not for this department» with a reason).

const EMPTY_DRAFT: LabProposalDraft = { departmentId: '', subjectKind: 'patient', patientFullName: '', patientIdentifier: '', patientBirthDate: '', labNumber: '', environmentLocation: '', sampleType: '', specimenTypeId: null, sourceSite: '', collectedAt: '', organism: '', resistance: '', notes: '' }

// «Πρόταση θετικού»: the laboratory sends a positive sample to a department. Only positives: the organism is required.
export function LabProposalForm({ onClose, onSaved }: { onClose: () => void, onSaved?: (proposal: LabProposal) => void }) {
  const { t, language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const { create } = useLabProposals()
  const { libraries, departments } = useLibraries()
  const [subject, setSubject] = useState<LabProposalSubject | ''>('')
  const [draft, setDraft] = useState<LabProposalDraft>(EMPTY_DRAFT)
  const [typeChoice, setTypeChoice] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<LabProposalDraft>) => setDraft(current => ({ ...current, ...patch }))
  const typeOptions = useMemo(() => patientSampleTypeOptions(libraries.sampleTypes, language, t), [libraries.sampleTypes, language, t])
  const organismOptions = useMemo(() => libraryOptions(libraries.microorganisms, language) as SearchableOption[], [libraries.microorganisms, language])
  const departmentChoices = departments.map(item => ({ value: item.id, label: en ? item.nameEn || item.name : item.name, keywords: `${item.name} ${item.nameEn || ''}` }))
  const selectText = { emptyLabel: en ? 'No match' : 'Καμία αντιστοιχία', clearLabel: t('surveillanceList.clearSelection') }
  const collectedDate = String(draft.collectedAt || '').slice(0, 10), collectedTime = String(draft.collectedAt || '').slice(11, 16)
  const setCollected = (date: string, time: string) => set({ collectedAt: date ? `${date}T${time || '00:00'}` : '' })
  function chooseSubject(kind: string) { setSubject(kind as LabProposalSubject); setTypeChoice(''); setDraft(current => ({ ...EMPTY_DRAFT, subjectKind: kind as LabProposalSubject, departmentId: current.departmentId, collectedAt: current.collectedAt, organism: current.organism, resistance: current.resistance })) }
  function setType(value: string) { const option = typeOptions.find(item => item.value === value); setTypeChoice(option ? value : ''); set({ sampleType: option?.type || '', specimenTypeId: option?.specimenTypeId || null }) }
  const choices: SubjectChoice[] = [
    ['patient', UserRound, en ? 'Patient' : 'Ασθενής', en ? 'Positive clinical sample of a patient' : 'Θετικό κλινικό δείγμα ασθενή'],
    ['environment', Building2, en ? 'Environment' : 'Περιβάλλον', en ? 'Positive environmental sample' : 'Θετικό περιβαλλοντικό δείγμα'],
  ]
  const form = useFormValidation(([
    { key: 'subjectKind', label: en ? 'Sample origin' : 'Προέλευση δείγματος', valid: Boolean(subject) },
    subject && { key: 'departmentId', label: t('department'), valid: Boolean(draft.departmentId) },
    subject === 'patient' && { key: 'patientFullName', label: en ? 'Patient full name' : 'Ονοματεπώνυμο ασθενή', valid: Boolean(String(draft.patientFullName || '').trim()) },
    subject === 'environment' && { key: 'environmentLocation', label: en ? 'Sampling point' : 'Σημείο δειγματοληψίας', valid: Boolean(String(draft.environmentLocation || '').trim()) },
    subject && { key: 'sampleType', label: t('sampleType'), valid: Boolean(draft.sampleType) },
    subject && { key: 'collectedDate', label: t('clinicalRecords.collectionDate'), valid: Boolean(draft.collectedAt) },
    subject && { key: 'organism', label: en ? 'Microorganism' : 'Μικροοργανισμός', valid: Boolean(String(draft.organism || '').trim()), message: en ? 'A proposal is only for a positive sample: choose the microorganism.' : 'Η πρόταση αφορά μόνο θετικό δείγμα: επιλέξτε τον μικροοργανισμό.' },
  ] as (ValidationRule | false | '')[]).filter(Boolean) as ValidationRule[])
  async function save() {
    setSaving(true)
    try {
      const department = departments.find(item => item.id === draft.departmentId)
      const created = await create(draft, department?.name)
      notify(en ? 'The proposal was sent to the department.' : 'Η πρόταση στάλθηκε στο τμήμα.', 'success')
      onSaved?.(created)
      onClose()
    } catch (error) {
      notify(proposalErrorMessage(error, language), 'error')
    } finally { setSaving(false) }
  }
  return <Page fill><EntityRecordShell className="lab-create-shell workspace-fill" avatar={<Send size={19}/>} eyebrow={t('laboratory')} title={en ? 'Propose a positive' : 'Πρόταση θετικού'} subtitle={en ? 'The department completes the patient and the admission; Infection Control sees what is left unanswered.' : 'Το τμήμα συμπληρώνει τον ασθενή και τη νοσηλεία· ο Έλεγχος Λοιμώξεων βλέπει ό,τι μένει αναπάντητο.'} tabs={[]} activeTab="" onTabChange={() => {}} onBack={onClose}><section className="record-section lab-create-flow lab-proposal-form">
    <div className="lab-flow-body" ref={form.scopeRef}>
      <section className="lab-flow-section" data-field-key="subjectKind"><SubjectChoiceStep compact step={1} title={en ? 'Where does the positive sample come from?' : 'Από πού προέρχεται το θετικό δείγμα;'} hint={en ? 'Only positive samples are proposed; negatives stay in the laboratory.' : 'Προτείνονται μόνο θετικά δείγματα· τα αρνητικά μένουν στο εργαστήριο.'} choices={choices} value={subject} onChoose={chooseSubject}/>{form.errorFor('subjectKind') && <span className="field-error">{form.errorFor('subjectKind')}</span>}</section>
      {subject && <section className="lab-flow-section lab-flow-reveal"><div className="lab-flow-heading"><span>2</span><div><strong>{subject === 'patient' ? (en ? 'Patient and department' : 'Ασθενής και τμήμα') : (en ? 'Point and department' : 'Σημείο και τμήμα')}</strong><small>{subject === 'patient' ? (en ? 'As written on the request; the department links it to its patient.' : 'Όπως γράφεται στο παραπεμπτικό· το τμήμα το συνδέει με τον ασθενή του.') : (en ? 'The department the point belongs to.' : 'Το τμήμα στο οποίο ανήκει το σημείο.')}</small></div></div><div className="entry-grid lab-flow-grid">
        <SearchableSelect label={t('department')} {...form.field('departmentId')} value={draft.departmentId} onChange={value => set({ departmentId: String(value || '') })} options={departmentChoices} placeholder={en ? 'Select department' : 'Επιλέξτε τμήμα'} {...selectText}/>
        {subject === 'patient' && <>
          <Field label={en ? 'Patient full name' : 'Ονοματεπώνυμο ασθενή'} {...form.field('patientFullName')}><input value={draft.patientFullName || ''} autoComplete="off" onChange={event => set({ patientFullName: event.target.value })}/></Field>
          <Field label={en ? 'Social security no. or ID' : 'ΑΜΚΑ ή αριθμός ταυτότητας'}><input value={draft.patientIdentifier || ''} autoComplete="off" onChange={event => set({ patientIdentifier: event.target.value })}/></Field>
          <ManualDateField label={en ? 'Date of birth' : 'Ημερομηνία γέννησης'} optional value={draft.patientBirthDate || ''} onChange={value => set({ patientBirthDate: value })}/>
        </>}
        {subject === 'environment' && <Field label={en ? 'Sampling point' : 'Σημείο δειγματοληψίας'} {...form.field('environmentLocation')}><input value={draft.environmentLocation || ''} onChange={event => set({ environmentLocation: event.target.value })}/></Field>}
        <Field label={en ? 'Laboratory number' : 'Αριθμός εργαστηρίου'}><input value={draft.labNumber || ''} onChange={event => set({ labNumber: event.target.value })}/></Field>
      </div></section>}
      {subject && <section className="lab-flow-section lab-flow-reveal"><div className="lab-flow-heading"><span>3</span><div><strong>{en ? 'Positive result' : 'Θετικό αποτέλεσμα'}</strong><small>{en ? 'The sample, the date it was taken and the microorganism found.' : 'Το δείγμα, η ημερομηνία λήψης και ο μικροοργανισμός που βρέθηκε.'}</small></div></div><div className="entry-grid lab-flow-grid">
        {subject === 'patient'
          ? <SearchableSelect label={t('sampleType')} {...form.field('sampleType')} value={draft.sampleType ? typeChoice : ''} onChange={value => setType(String(value || ''))} options={typeOptions} placeholder={en ? 'Select sample type' : 'Επιλέξτε τύπο δείγματος'} {...selectText}/>
          : <SearchableSelect label={en ? 'Environmental sample type' : 'Τύπος περιβαλλοντικού δείγματος'} {...form.field('sampleType')} value={typeChoice} onChange={value => { setTypeChoice(String(value || '')); set({ sampleType: value ? 'environmental' : '', sourceSite: String(value || '') }) }} options={referenceOptions(ENVIRONMENTAL_SAMPLE_TYPES, language)} placeholder={en ? 'Select type' : 'Επιλέξτε τύπο'} {...selectText}/>}
        <div className="lab-collected-pair"><ManualDateField label={t('clinicalRecords.collectionDate')} {...form.field('collectedDate')} value={collectedDate} onChange={value => setCollected(value, collectedTime)}/><TimeField label={t('copy.clinicalRecordCopy.collectionTime')} value={collectedTime} onChange={value => setCollected(collectedDate, value)} disabled={!collectedDate}/></div>
        <SearchableSelect label={en ? 'Microorganism' : 'Μικροοργανισμός'} {...form.field('organism')} value={draft.organism} allowCustom onChange={value => set({ organism: String(value || '') })} options={organismOptions} placeholder={en ? 'Search microorganism' : 'Αναζήτηση μικροοργανισμού'} {...selectText}/>
        <ChoiceField label={en ? 'Resistance' : 'Αντοχή'} value={draft.resistance || ''} placeholder={en ? 'None noted' : 'Χωρίς σημείωση'} onChange={value => set({ resistance: String(value || '') })} options={PROPOSAL_RESISTANCE_CODES.map(code => ({ value: code, label: code }))}/>
        <Field label={en ? 'Notes for the department' : 'Σημειώσεις για το τμήμα'} className="lab-flow-full"><textarea rows={2} value={draft.notes || ''} onChange={event => set({ notes: event.target.value })}/></Field>
      </div></section>}
    </div>
    <div className="inline-edit-footer"><FormSubmit form={form} loading={saving} onSubmit={() => void save()}>{en ? 'Send to the department' : 'Αποστολή στο τμήμα'}</FormSubmit></div>
  </section></EntityRecordShell></Page>
}

const proposalDateTime = (value: string | null | undefined, language: string) => formatDateTime(value, language)

// «Προτάσεις θετικών»: what the laboratory has sent and what became of it; Infection Control and the administrator
// see the same list for the whole hospital and answer what the departments left (from the department's ⋯ in the row).
export function LabProposalsPanel() {
  const { t, language } = useLanguage()
  const en = language === 'en'
  const { proposals, loading, canResolve, departmentScoped } = useLabProposals()
  const [params, setParams] = useSearchParams()
  const status = LAB_PROPOSAL_STATUSES.includes(params.get('status') as never) ? String(params.get('status')) : 'all'
  const setStatus = (value: string) => setParams(current => { const next = new URLSearchParams(current); if (value === 'all') next.delete('status'); else next.set('status', value); return next }, { replace: true })
  const [department, setDepartment] = useState('all')
  const [query, setQuery] = useState('')
  const [answer, setAnswer] = useState<{ proposal: LabProposal, kind: 'complete' } | null>(null)
  const departments = [...new Map(proposals.map(item => [item.departmentId, en ? item.departmentNameEn || item.departmentName : item.departmentName])).entries()]
  const rows = filterProposals(proposals, { status, department, query })
  const answerable = canResolve && !departmentScoped
  const counts = Object.fromEntries(LAB_PROPOSAL_STATUSES.map(key => [key, proposals.filter(item => item.status === key).length]))
  const filtered = status !== 'all' || department !== 'all' || Boolean(query.trim())
  return <section className="surface workspace-fill registry-workspace workspace-column lab-proposals-panel">
    <FilterBar query={query} onQueryChange={setQuery} placeholder={en ? 'Search microorganism, department, number…' : 'Αναζήτηση μικροοργανισμού, τμήματος, αριθμού…'} activeAdvancedCount={department !== 'all' ? 1 : 0} activeFilters={[department !== 'all' && { key: 'department', label: departments.find(([id]) => id === department)?.[1] || department, onRemove: () => setDepartment('all') }].filter(Boolean) as never} advanced={<>
      <FilterSelect label={en ? 'Department' : 'Τμήμα'} value={department} onChange={setDepartment}><option value="all">{en ? 'All departments' : 'Όλα τα τμήματα'}</option>{departments.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</FilterSelect>
    </>}/>
    <div className="lab-proposal-status-strip"><SegmentedControl ariaLabel={en ? 'Status' : 'Κατάσταση'} value={status} onChange={setStatus} options={[{ value: 'all', label: `${en ? 'All' : 'Όλες'} (${proposals.length})` }, ...LAB_PROPOSAL_STATUSES.map(key => ({ value: key, label: `${proposalStatusLabel(key, language)} (${counts[key]})` }))]}/></div>
    <div className="scroll-table">
      <RegistryTable bare className="lab-proposal-table" columns={[{ key: 'sent', label: en ? 'Sent' : 'Αποστολή' }, { key: 'subject', label: en ? 'Subject' : 'Υποκείμενο' }, { key: 'organism', label: en ? 'Microorganism' : 'Μικροοργανισμός' }, { key: 'department', label: en ? 'Department' : 'Τμήμα' }, { key: 'status', label: en ? 'Status' : 'Κατάσταση' }, ...(answerable ? [{ key: 'actions', label: en ? 'Answer' : 'Απάντηση' }] : [])]}
        rows={rows} loading={loading && !proposals.length} rowKey={item => item.id}
        emptyTitle={filtered ? (en ? 'No proposals match the filters' : 'Καμία πρόταση με αυτά τα φίλτρα') : (en ? 'No positive proposals yet' : 'Δεν υπάρχουν ακόμη προτάσεις θετικών')}
        emptyText={filtered ? '' : (en ? 'A positive sample proposed to a department appears here with its status.' : 'Ένα θετικό δείγμα που προτείνεται σε τμήμα εμφανίζεται εδώ με την κατάστασή του.')}
        emptyFiltered={filtered} onClearFilters={() => { setStatus('all'); setDepartment('all'); setQuery('') }} emptyIcon={FlaskConical}
        renderRow={item => <>
          <td><strong>{proposalDateTime(item.createdAt, language)}</strong><small>{[item.labNumber, item.createdByName].filter(Boolean).join(' · ')}</small></td>
          <td><strong>{proposalSubjectLabel(item, { fullName: !departmentScoped, language })}</strong><small>{[item.sampleType && sampleTypeLabel(item.sampleType, t, language), item.collectedAt && `${en ? 'taken' : 'λήψη'} ${formatDay(item.collectedAt, language)}`].filter(Boolean).join(' · ')}</small></td>
          <td><strong><i>{item.organism}</i></strong>{item.resistance && <small>{item.resistance}</small>}</td>
          <td>{en ? item.departmentNameEn || item.departmentName : item.departmentName}</td>
          <td><StatusBadge tone={proposalStatusTone(item.status)}>{proposalStatusLabel(item.status, language)}</StatusBadge>{item.status === 'pending' && isProposalOverdue(item) && <small className="lab-proposal-overdue">{en ? 'over 24 hours' : 'πάνω από 24 ώρες'}</small>}{item.resolutionNote && <small>{item.resolutionNote}</small>}{item.resolvedByName && <small>{[item.resolvedByName, proposalDateTime(item.resolvedAt, language)].filter(Boolean).join(' · ')}</small>}</td>
          {answerable && <td>{item.status !== 'completed' && <div className="lab-proposal-row-actions"><Button variant="secondary" onClick={() => setAnswer({ proposal: item, kind: 'complete' })}><CheckCircle2 size={14} aria-hidden="true"/>{en ? 'Complete' : 'Ολοκλήρωση'}</Button></div>}</td>}
        </>}/>
    </div>
    {answer?.kind === 'complete' && <LabProposalCompleteDialog proposal={answer.proposal} onClose={() => setAnswer(null)}/>}
  </section>
}

// «Ολοκλήρωση καταχώρησης»: the department links the proposal to its patient (existing, or new with the usual
// fields), says whether the patient is already admitted, and the sample with its positive result is recorded.
export function LabProposalCompleteDialog({ proposal, onClose, onDone }: { proposal: LabProposal, onClose: () => void, onDone?: () => void }) {
  const { t, language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const { tenant, isDemo } = useTenant()
  const { complete, departmentScoped } = useLabProposals()
  const { departments } = useLibraries()
  const environment = proposal.subjectKind === 'environment'
  const [patients, setPatients] = useState<Patient[]>([])
  useEffect(() => { if (environment) return undefined; let alive = true; loadPatients(tenant?.id, { isDemo: Boolean(isDemo) }).then(list => { if (alive) setPatients(list) }).catch(() => {}); return () => { alive = false } }, [environment, tenant?.id, isDemo])
  const matches = useMemo(() => findPatientMatches(patients, { fullName: proposal.patientFullName || '', dateOfBirth: proposal.patientBirthDate || '' }), [patients, proposal.patientFullName, proposal.patientBirthDate])
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  useEffect(() => { if (patients.length && !matches.length) setMode('new') }, [patients.length, matches.length])
  const [patientId, setPatientId] = useState('')
  useEffect(() => { if (matches.length === 1) setPatientId(matches[0].id) }, [matches])
  const names = splitFullName(proposal.patientFullName)
  const [newPatient, setNewPatient] = useState({ firstName: names.firstName, lastName: names.lastName, patientCode: '', dateOfBirth: proposal.patientBirthDate || '' })
  const [admission, setAdmission] = useState<'existing' | 'new'>('existing')
  const [admissionDate, setAdmissionDate] = useState(hospitalToday())
  const [departmentId, setDepartmentId] = useState(proposal.departmentId)
  const [saving, setSaving] = useState(false)
  const patientOptions = patients.filter(item => item.status !== 'archived').map(patient => ({ value: patient.id, label: String(en ? patient.nameEn || patient.name : patient.name), description: [patient.id, patient.dateOfBirth && formatDay(patient.dateOfBirth, language), en ? patient.departmentEn || patient.department : patient.department].filter(Boolean).join(' · ') }))
  const form = useFormValidation(([
    !environment && mode === 'existing' && { key: 'patientId', label: en ? 'Patient' : 'Ασθενής', valid: Boolean(patientId) },
    !environment && mode === 'new' && { key: 'firstName', label: en ? 'First name' : 'Όνομα', valid: Boolean(newPatient.firstName.trim()) },
    !environment && mode === 'new' && { key: 'lastName', label: en ? 'Last name' : 'Επώνυμο', valid: Boolean(newPatient.lastName.trim()) },
    !environment && mode === 'new' && { key: 'patientCode', label: t('patientId'), valid: Boolean(newPatient.patientCode.trim()) },
    !environment && admission === 'new' && { key: 'admissionDate', label: en ? 'Admission date' : 'Ημερομηνία εισαγωγής', valid: Boolean(admissionDate) },
  ] as (ValidationRule | false)[]).filter(Boolean) as ValidationRule[])
  async function save() {
    setSaving(true)
    const completion: LabProposalCompletion = environment
      ? { admission: 'existing', departmentId: departmentScoped ? null : departmentId }
      : { patientId: mode === 'existing' ? patientId : null, newPatient: mode === 'new' ? { ...newPatient, firstName: newPatient.firstName.trim(), lastName: newPatient.lastName.trim(), patientCode: newPatient.patientCode.trim() } : null, admission: mode === 'new' ? 'existing' : admission, admissionDate: admission === 'new' ? admissionDate : null, departmentId: departmentScoped ? null : departmentId }
    try {
      await complete(proposal, completion)
      notify(en ? 'The sample was recorded in the department.' : 'Το δείγμα καταχωρίστηκε στο τμήμα.', 'success')
      onDone?.()
      onClose()
    } catch (error) {
      notify(proposalErrorMessage(error, language), 'error')
    } finally { setSaving(false) }
  }
  const departmentChoices = departments.map(item => ({ value: item.id, label: en ? item.nameEn || item.name : item.name }))
  return <ObserverDialog width="standard" fixedHeight className="lab-proposal-dialog" eyebrow={en ? 'Laboratory positive' : 'Θετικό εργαστηρίου'} title={en ? 'Complete the registration' : 'Ολοκλήρωση καταχώρησης'} subtitle={<ProposalSummary proposal={proposal} fullName/>} onClose={onClose}
    footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><FormSubmit form={form} loading={saving} onSubmit={() => void save()}>{en ? 'Record the sample' : 'Καταχώριση δείγματος'}</FormSubmit></>}>
    <div className="lab-proposal-complete" ref={form.scopeRef}>
      {!departmentScoped && <SearchableSelect label={en ? 'Department' : 'Τμήμα'} value={departmentId} onChange={value => setDepartmentId(String(value || proposal.departmentId))} options={departmentChoices} placeholder={en ? 'Select department' : 'Επιλέξτε τμήμα'}/>}
      {environment ? <p className="lab-proposal-note">{en ? 'An environmental sample: it is recorded for the department without a patient.' : 'Περιβαλλοντικό δείγμα: καταχωρίζεται στο τμήμα χωρίς ασθενή.'}</p> : <>
        <SegmentedControl ariaLabel={en ? 'Patient' : 'Ασθενής'} value={mode} onChange={value => setMode(value as 'existing' | 'new')} options={[{ value: 'existing', label: en ? 'Existing patient' : 'Υπάρχων ασθενής' }, { value: 'new', label: en ? 'New patient' : 'Νέος ασθενής' }]}/>
        {mode === 'existing' && <>
          {matches.length > 0 && <div className="lab-proposal-matches" role="group" aria-label={en ? 'Patients with the same details' : 'Ασθενείς με ίδια στοιχεία'}><small>{en ? 'Same name in the hospital:' : 'Ίδιο όνομα στο νοσοκομείο:'}</small>{matches.slice(0, 4).map(patient => <button type="button" key={patient.id} aria-pressed={patientId === patient.id} className={patientId === patient.id ? 'is-selected' : ''} onClick={() => setPatientId(patient.id)}><strong>{String(en ? patient.nameEn || patient.name : patient.name)}</strong><small>{[patient.id, patient.dateOfBirth && formatDay(patient.dateOfBirth, language)].filter(Boolean).join(' · ')}</small></button>)}</div>}
          <SearchableSelect label={en ? 'Patient' : 'Ασθενής'} {...form.field('patientId')} value={patientId} onChange={value => setPatientId(String(value || ''))} options={patientOptions} placeholder={t('surveillanceList.patientSearchPlaceholder')} emptyLabel={t('surveillanceList.noPatientsFound')} clearLabel={t('surveillanceList.clearSelection')}/>
          <SegmentedControl ariaLabel={en ? 'Admission' : 'Νοσηλεία'} value={admission} onChange={value => setAdmission(value as 'existing' | 'new')} options={[{ value: 'existing', label: en ? 'Already admitted' : 'Νοσηλεύεται ήδη' }, { value: 'new', label: en ? 'New admission' : 'Νέα εισαγωγή' }]}/>
          {admission === 'new' && <ManualDateField label={en ? 'Admission date' : 'Ημερομηνία εισαγωγής'} {...form.field('admissionDate')} value={admissionDate} onChange={setAdmissionDate}/>}
        </>}
        {mode === 'new' && <div className="entry-grid">
          <Field label={en ? 'Last name' : 'Επώνυμο'} {...form.field('lastName')}><input value={newPatient.lastName} onChange={event => setNewPatient(current => ({ ...current, lastName: event.target.value }))}/></Field>
          <Field label={en ? 'First name' : 'Όνομα'} {...form.field('firstName')}><input value={newPatient.firstName} onChange={event => setNewPatient(current => ({ ...current, firstName: event.target.value }))}/></Field>
          <Field label={t('patientId')} {...form.field('patientCode')}><input value={newPatient.patientCode} onChange={event => setNewPatient(current => ({ ...current, patientCode: event.target.value }))}/></Field>
          <ManualDateField label={en ? 'Date of birth' : 'Ημερομηνία γέννησης'} optional value={newPatient.dateOfBirth} onChange={value => setNewPatient(current => ({ ...current, dateOfBirth: value }))}/>
          <p className="lab-proposal-note lab-proposal-wide">{en ? 'The new patient is admitted to the department today.' : 'Ο νέος ασθενής εισάγεται στο τμήμα με σημερινή ημερομηνία.'}</p>
        </div>}
      </>}
    </div>
  </ObserverDialog>
}

// «Δεν αφορά το τμήμα»: the reason is required; the proposal goes to Infection Control.
export function LabProposalDismissDialog({ proposal, onClose, onDone }: { proposal: LabProposal, onClose: () => void, onDone?: () => void }) {
  const { t, language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const { dismiss } = useLabProposals()
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const form = useFormValidation([{ key: 'reason', label: en ? 'Reason' : 'Αιτιολογία', valid: Boolean(reason.trim()) }])
  async function save() {
    setSaving(true)
    try {
      await dismiss(proposal, reason.trim())
      notify(en ? 'Infection Control will see the proposal.' : 'Ο Έλεγχος Λοιμώξεων θα δει την πρόταση.', 'success')
      onDone?.()
      onClose()
    } catch (error) {
      notify(proposalErrorMessage(error, language), 'error')
    } finally { setSaving(false) }
  }
  return <ObserverDialog width="compact" className="lab-proposal-dialog" eyebrow={en ? 'Laboratory positive' : 'Θετικό εργαστηρίου'} title={en ? 'Not for this department' : 'Δεν αφορά το τμήμα'} subtitle={<ProposalSummary proposal={proposal} fullName/>} onClose={onClose}
    footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><FormSubmit form={form} loading={saving} onSubmit={() => void save()}>{en ? 'Send to Infection Control' : 'Αποστολή στον Έλεγχο Λοιμώξεων'}</FormSubmit></>}>
    <div ref={form.scopeRef}><Field label={en ? 'Reason' : 'Αιτιολογία'} {...form.field('reason')}><textarea rows={3} value={reason} placeholder={en ? 'e.g. the patient was transferred to another department' : 'π.χ. ο ασθενής μεταφέρθηκε σε άλλο τμήμα'} onChange={event => setReason(event.target.value)}/></Field></div>
  </ObserverDialog>
}

// One line about the proposal: subject, sample, microorganism, date of collection.
export function ProposalSummary({ proposal, fullName = false }: { proposal: LabProposal, fullName?: boolean }) {
  const { t, language } = useLanguage()
  const en = language === 'en'
  return <span className="lab-proposal-summary"><strong>{proposalSubjectLabel(proposal, { fullName, language })}</strong>{[sampleTypeLabel(proposal.sampleType, t, language), proposal.organism, proposal.resistance, `${en ? 'taken' : 'λήψη'} ${formatDay(proposal.collectedAt, language)}`, en ? proposal.departmentNameEn || proposal.departmentName : proposal.departmentName].filter(Boolean).map((part, index) => <span key={index}>{part}</span>)}</span>
}
