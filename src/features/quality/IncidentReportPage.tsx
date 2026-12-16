import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ClipboardList, FileText, Paperclip, Plus, ShieldCheck, Users, Wrench, X } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { Button } from '../../design-system/Button'
import { SaveButton } from '../../design-system/SaveButton'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { FormCard, FormGrid } from '../../design-system/FormCard'
import { Field } from '../../design-system/Field'
import { ChoiceField } from '../../design-system/ChoiceField'
import { ManualDateField } from '../../design-system/ManualDateField'
import { TimeField } from '../../design-system/TimeField'
import { MoreSection } from '../../design-system/MoreSection'
import { SegmentedControl } from '../../design-system/SegmentedControl'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useAuth } from '../../core/auth/AuthContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { can, CAPABILITIES, ROLES } from '../../core/permissions/roles'
import { useContextualNavigation } from '../../core/navigation/useContextualNavigation'
import { auditActorFromAuth, auditEvent, type AuditActor } from '../../core/audit/actor'
import { useEmployeesData } from '../employees/useEmployeesData'
import { resolveSelfEmployee } from '../employees/employeeIdentity'
import { useLibraries } from '../management/useLibraries'
import { cloudAttachmentsEnabled, uploadAttachment } from '../../core/attachments/attachmentService'
import { prepareUploadFiles } from '../../core/attachments/uploadLimits'
import { createQualityRecord } from './qualityService'
import { INCIDENT_CLASSES, severityOptions } from './qualityVocabulary'
import { QualityDepartmentField, QualityOwnerField, QualityVisiblePersonField, departmentRef } from './QualityFields'
import { PrefilledList } from '../surveillance/forms/PrefilledList'
import { InvolvedPeopleField } from './InvolvedPeopleField'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { loadPatients } from '../patients/patientsService'
import { AFFECTS, isOdipyCategory, odipyEventType, odipyGroupOf, odipyGroupOptions, odipyItemOptions } from './odipyCategories'
import { IncidentEventFields } from './IncidentEventDetails'
import './quality.css'
import { hospitalToday } from '../../core/dates/hospitalDate'
import type { IncidentReportDraft, QualityRecord, ReportPrefillState } from './qualityTypes'

const today = () => hospitalToday()
const MAX_FILES = 10
const MAX_FILE_MB = 15
const MAX_FILE_BYTES = MAX_FILE_MB * 1048576

// Staff submit a neutral report. They do not have to decide whether the event
// is an incident, a deviation, a complaint or something else; Quality does
// that during assessment. The database stores report_kind='report' until then.
export function emptyIncidentReport() {
  return {
    title: '', titleEn: '', departmentId: '', department: '', departmentEn: '',
    status: 'reported', severity: 'medium', incidentClass: '',
    reachedPatient: false, harmOccurred: false, category: 'other', impact: 'none',
    date: today(), eventTime: '', description: '', descriptionEn: '',
    immediateActions: '', immediateActionsEn: '', owners: [], owner: '', ownerId: null,
    anonymous: false, privacy: 'named', visibility: 'admin', visibleTo: '', reportKind: 'report', sentinel: false, rcaDueDate: '', eventType: '',
    affects: '', involvedPeople: '', patientReference: '',
    fall: null, sharp: null, blueCode: null, obstetric: null, death: null,
  }
}

// A report may start from another workflow (episode/control). It is still a
// report first; its source only pre-fills context for Quality to assess later.
export function incidentPrefill(state: ReportPrefillState | null | undefined, language = 'el') {
  const en = language === 'en'
  const episode = state?.episodeSource
  if (episode) return {
    reportKind: 'report', category: 'other', departmentId: episode.departmentId || '',
    department: episode.department || '', departmentEn: episode.department || '', date: today(),
    linkedPatient: episode.linkedPatient || '', linkedSurveillance: episode.linkedSurveillance || '',
    linkedAdmission: episode.linkedAdmission || '', episodeSource: episode,
  }
  const control = state?.controlSource
  if (control) {
    const lines = [
      control.controlTitle && `${en ? 'Check' : 'Έλεγχος'}: ${control.controlTitle}`,
      control.value !== undefined && control.value !== '' && control.value !== null && `${en ? 'Recorded value' : 'Καταγεγραμμένη τιμή'}: ${typeof control.value === 'object' ? JSON.stringify(control.value) : control.value}`,
      control.notes && `${en ? 'Notes' : 'Σημειώσεις'}: ${control.notes}`,
    ].filter(Boolean)
    const title = `${en ? 'Report from check' : 'Αναφορά από έλεγχο'}: ${control.controlTitle || ''}`.trim()
    const description = lines.join('\n')
    return { reportKind: 'report', category: 'other', title, titleEn: title, department: control.department || '', departmentId: control.departmentId || '', description, descriptionEn: description, date: String(control.scheduledAt || '').slice(0, 10) || today() }
  }
  const source = state?.qualitySource
  if (!source) return null
  return { reportKind: 'report', category: 'other', title: source.title || '', titleEn: source.title || '', departmentId: source.departmentId || '', department: source.department || '', description: source.description || '', descriptionEn: source.description || '', date: source.date || today() }
}

export function IncidentReportPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { t, language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const { user, profile } = useAuth()
  const { role, membership, tenant, actualRole, isRolePreview, isDemo } = useTenant()
  const { data: employeeRows = [] } = useEmployeesData()
  const { departments } = useLibraries()
  const addOns = membership?.capabilities ?? [], custom = membership?.customCapabilities ?? []
  const ownerFullAccess = !isRolePreview && actualRole === ROLES.PLATFORM_OWNER
  const canManage = ownerFullAccess || can(role, CAPABILITIES.MANAGE_QUALITY, addOns, custom)
  const canViewQuality = ownerFullAccess || can(role, CAPABILITIES.VIEW_QUALITY, addOns, custom)
  const { goBack } = useContextualNavigation(canViewQuality ? '/quality' : '/quality/my-reports')
  const fromEpisode = location.state?.episodeSource || null
  const [files, setFiles] = useState<File[]>([])
  const fileInput = useRef<HTMLInputElement>(null)
  // «Επώνυμη» or «Ανώνυμη αναφορά» from «Συμβάντα» (owner 02/12/2026) opens the form with that choice made.
  const [draft, setDraft] = useState<IncidentReportDraft>(() => ({ ...emptyIncidentReport(), ...(location.state?.privacy === 'anonymous' ? { privacy: 'anonymous', anonymous: true } : location.state?.privacy === 'confidential' ? { privacy: 'confidential' } : {}), ...(incidentPrefill(location.state, language) || {}) }))
  const [saving, setSaving] = useState(false)
  // «Τι θέλετε να αναφέρετε;» (owner, 12/12/2026): an incident follows the ΟΔΙΠΥ form; a complaint or an improvement
  // idea needs only where, when and what. The kind the system gives the report comes from this and the category.
  const [subject, setSubject] = useState<'incident' | 'complaint' | 'suggestion'>('incident')
  const isIncident = subject === 'incident'
  const [showPeople, setShowPeople] = useState(false)
  const [showActions, setShowActions] = useState(false)
  const [showFiles, setShowFiles] = useState(false)
  const [sent, setSent] = useState<QualityRecord | null>(null)
  const set = (key: string, value: unknown) => setDraft(current => ({ ...current, [key]: value }))
  const patch = (next: Partial<IncidentReportDraft>) => setDraft(current => ({ ...current, ...next }))

  const self = useMemo(() => resolveSelfEmployee({ employeeRows, membership, profile, user, isDemo }), [employeeRows, membership, profile, user, isDemo])
  // An anonymous report is not filled with the reporter's own department (owner, 12/12/2026): it could point to them.
  useEffect(() => {
    if (!departments.length || draft.privacy === 'anonymous') return
    setDraft(current => {
      if (current.departmentId && departments.some(dep => (dep.id || dep.name) === current.departmentId)) return current
      const name = current.department || self?.department || ''
      const dep = departments.find(item => item.name === name || item.nameEn === name)
      return dep ? { ...current, departmentId: dep.id || dep.name, department: dep.name, departmentEn: dep.nameEn || dep.name } : current
    })
  }, [departments, self, draft.privacy === 'anonymous']) // eslint-disable-line react-hooks/exhaustive-deps

  const reporterName = auditActorFromAuth({ profile, user }).name
  const reporterLine = [reporterName, en ? self?.positionEn || self?.position : self?.position, draft.department || self?.department].filter(Boolean).join(' · ')
  const titleKey = en ? 'titleEn' : 'title'
  const descriptionKey = en ? 'descriptionEn' : 'description'
  const actionsKey = en ? 'immediateActionsEn' : 'immediateActions'
  const isPrivate = draft.privacy !== 'named'
  // The ΟΔΙΠΥ form (owner 02/12/2026, «για να υπάρχει κατηγοριοποίηση»): whom it concerns and the category are required.
  const [categoryGroup, setCategoryGroup] = useState(() => (isOdipyCategory(draft.category) ? odipyGroupOf(draft.category)?.key || '' : ''))
  const valid = Boolean(departmentRef(draft) && draft.date && draft[titleKey].trim() && draft[descriptionKey].trim() && (!isIncident || (draft.incidentClass && draft.affects && isOdipyCategory(draft.category))) && (draft.privacy !== 'confidential' || draft.visibility !== 'person' || draft.visibleTo))
  // A patient of the department (the list the account may read), or a record number typed in.
  const [patientOptions, setPatientOptions] = useState<{ value: string, label: string }[]>([])
  useEffect(() => {
    if (draft.affects !== 'patient') return undefined
    let alive = true
    loadPatients(tenant?.id, { isDemo }).then(list => { if (alive) setPatientOptions(list.map(p => { const code = String(p.hospitalRecordNumber || p.id || ''); return { value: code, label: `${en ? p.nameEn || p.name : p.name} · ${code}` } })) }).catch(() => { if (alive) setPatientOptions([]) })
    return () => { alive = false }
  }, [draft.affects, tenant?.id, isDemo, en])
  const attachmentsOn = cloudAttachmentsEnabled()
  // Anonymous: the reporter's own department, filled in for them, is taken out; the files are dropped (they carry the uploader).
  const choosePrivacy = (value: string) => setDraft(current => {
    const next = { ...current, privacy: value, anonymous: value === 'anonymous' }
    if (value !== 'anonymous') return next
    const own = self?.department && (current.department === self.department || current.departmentEn === self.department)
    return own ? { ...next, departmentId: '', department: '', departmentEn: '' } : next
  })
  useEffect(() => { if (draft.privacy === 'anonymous') setFiles([]) }, [draft.privacy])
  const privacy = draft.privacy
  // Photos are made smaller first; a file still over the limit is left out with its size and a tip (uploadLimits).
  const addFiles = async (list: FileList | File[]) => {
    const { accepted, message } = await prepareUploadFiles([...list], MAX_FILE_BYTES, en ? 'en' : 'el')
    if (message) notify(message, 'error')
    setFiles(current => [...current, ...accepted].slice(0, MAX_FILES))
  }

  async function send() {
    if (!valid || saving) return
    setSaving(true)
    try {
      const actor = privacy === 'anonymous' ? { id: null, name: en ? 'Anonymous report' : 'Ανώνυμη αναφορά' } : auditActorFromAuth({ profile, user })
      const created = await createQualityRecord('incidents', tenant?.id, {
        ...draft,
        anonymous: privacy === 'anonymous',
        // An anonymous report: only Quality and the responsible division (owner 02/12/2026), whatever was chosen before.
        ...(privacy === 'anonymous' ? { visibility: 'quality', visibleTo: '' } : {}),
        reportKind: 'report',
        // A complaint or an improvement idea is its own category and the kind the system gives it.
        suggestedKind: isIncident ? '' : subject,
        category: !isIncident ? subject : isOdipyCategory(draft.category) ? draft.category : 'other',
        affects: isIncident ? draft.affects || '' : '',
        involvedPeople: subject === 'suggestion' ? '' : draft.involvedPeople || '',
        patientReference: isIncident && draft.affects === 'patient' ? draft.patientReference || '' : '',
        // A clinical outcome (death, blue code…) is its event type, with the details filled in the report.
        eventType: isIncident ? odipyEventType(draft.category) : '',
        sentinel: false,
        rcaDueDate: '',
        // «Συμβάν ή παρ’ ολίγον συμβάν» (owner 02/12/2026), as the reporter saw it; Quality may correct it.
        incidentClass: isIncident ? draft.incidentClass || 'nearMiss' : '',
        reachedPatient: isIncident && draft.incidentClass !== 'nearMiss' && draft.affects === 'patient',
        harmOccurred: isIncident && draft.incidentClass === 'harmful',
        impact: 'none',
        title: draft.title || draft.titleEn,
        titleEn: draft.titleEn || draft.title,
        description: draft.description || draft.descriptionEn,
        descriptionEn: draft.descriptionEn || draft.description,
        immediateActions: subject === 'suggestion' ? '' : draft.immediateActions || draft.immediateActionsEn,
        // «Η αναφορά έγινε από · Ιδιότητα · Τμήμα εργασίας» of the form, for a named report only.
        reportedByLabel: privacy !== 'named' ? '' : [actor.name, self?.position, self?.department].filter(Boolean).join(' · '),
        // An anonymous report has no actor id (null), which the actor type does not know.
        history: [auditEvent('recordCreated', { actor: actor as unknown as AuditActor })],
      }, profile?.id || user?.id)
      const recordId = created?.dbId
      let failed = 0
      // An anonymous report sends no files: the file store keeps who uploaded each file (owner, 12/12/2026).
      if (attachmentsOn && privacy !== 'anonymous' && files.length && recordId) {
        for (const file of files) {
          try { await uploadAttachment(tenant?.id, 'quality_incidents', recordId, file, { category: file.type.startsWith('image/') ? 'photo' : 'other' }) } catch (uploadError) { console.error(uploadError); failed += 1 }
        }
      }
      notify(en ? 'The report was sent.' : 'Η αναφορά στάλθηκε.', 'success')
      if (failed) notify(en ? `${failed} of ${files.length} files could not be attached. Add them from the report's «Documents» tab.` : `${failed} από ${files.length} αρχεία δεν επισυνάφθηκαν. Προσθέστε τα από την καρτέλα «Έγγραφα» της αναφοράς.`, 'error')
      if (fromEpisode) { goBack(); return }
      const code = created?.id || created?.code
      if (canViewQuality && code && privacy === 'named') navigate(`/quality/incidents/${code}`, { replace: true, state: { limoxisFrom: { pathname: '/quality', search: '', hash: '', state: null, tab: 'reports', registry: null } } })
      else setSent(created)
    } catch (error) {
      console.error(error)
      notify(en ? 'The report could not be sent.' : 'Δεν ήταν δυνατή η αποστολή της αναφοράς.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const shell = (children: ReactNode) => <Page fill><EntityRecordShell
    className="quality-record-shell workspace-fill"
    avatar={<AlertTriangle size={19} />}
    eyebrow={t('quality')}
    title={en ? 'New report' : 'Νέα αναφορά'}
    subtitle={en ? 'Tell us what happened or what you observed. Quality will assess and classify it.' : 'Καταγράψτε τι συνέβη ή τι παρατηρήσατε. Η Ποιότητα θα αξιολογήσει και θα ταξινομήσει την αναφορά.'}
    tabs={[]} activeTab="" onTabChange={() => {}} onBack={goBack}>{children}</EntityRecordShell></Page>

  if (sent) return shell(<div className="record-section quality-report-done">
    <CheckCircle2 size={34} aria-hidden="true" />
    <strong>{en ? 'Thank you, your report was sent.' : 'Ευχαριστούμε, η αναφορά σας στάλθηκε.'}</strong>
    <span>{en ? 'Code' : 'Κωδικός'}: <b>{sent.displayId || sent.id}</b>{sent.anonymous ? ` · ${en ? 'anonymous' : 'ανώνυμη'}` : ''}</span>
    <p>{en ? 'Quality will assess it and decide whether it is an incident, a deviation, a complaint or another quality issue.' : 'Η Ποιότητα θα την αξιολογήσει και θα αποφασίσει αν πρόκειται για συμβάν, απόκλιση, παράπονο ή άλλο θέμα ποιότητας.'}</p>
    <div className="row-actions">
      <Button variant="secondary" onClick={() => navigate('/quality/my-reports')}>{en ? 'My reports' : 'Οι αναφορές μου'}</Button>
      <Button onClick={() => { setSent(null); setFiles([]); setDraft({ ...emptyIncidentReport(), privacy: draft.privacy, visibility: draft.visibility, visibleTo: draft.visibleTo, departmentId: draft.departmentId, department: draft.department, departmentEn: draft.departmentEn }) }}><Plus size={15} />{en ? 'New report' : 'Νέα αναφορά'}</Button>
    </div>
  </div>)

  const fileSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
  return shell(<div className="record-section quality-report-form">
    <div className="lo-form-cards quality-report-body">
      {draft.episodeSource && <PrefilledList items={[{ label: t('episodeForms.prefill.patient'), value: draft.episodeSource.patientLabel }, { label: t('episodeForms.prefill.admission'), value: draft.episodeSource.admissionLabel }, { label: t('episodeForms.prefill.episode'), value: draft.episodeSource.episodeLabel }].filter(item => item.value) as never[]} />}
      <FormCard title={en ? 'What do you want to report?' : 'Τι θέλετε να αναφέρετε;'} icon={FileText} wide hint={isIncident ? (en ? 'Something that happened or nearly happened. The system classifies it from its category; Quality confirms it.' : 'Κάτι που συνέβη ή παραλίγο να συμβεί. Το σύστημα το ταξινομεί από την κατηγορία του· η Ποιότητα το επιβεβαιώνει.') : subject === 'complaint' ? (en ? 'A complaint of a patient or a relative: care, communication, waiting, cleanliness.' : 'Παράπονο ασθενούς ή συνοδού: φροντίδα, επικοινωνία, αναμονή, καθαριότητα.') : (en ? 'An idea to make something better or safer.' : 'Μια ιδέα για να γίνει κάτι καλύτερα ή πιο ασφαλές.')}>
        <FormGrid columns={1} className="quality-report-pair">
          <SegmentedControl className="quality-report-privacy quality-report-subject" ariaLabel={en ? 'What do you want to report?' : 'Τι θέλετε να αναφέρετε;'} value={subject} options={[{ value: 'incident', label: en ? 'Incident' : 'Συμβάν' }, { value: 'complaint', label: en ? 'Complaint' : 'Παράπονο' }, { value: 'suggestion', label: en ? 'Improvement idea' : 'Πρόταση βελτίωσης' }]} onChange={value => setSubject(value as 'incident' | 'complaint' | 'suggestion')} />
        </FormGrid>
      </FormCard>
      {/* The notes of the ΟΔΙΠΥ form «Αναφορά Συμβάντος». */}
      {isIncident && <p className="quality-report-notice">{en ? 'Filling in the report is not an acceptance of responsibility of any kind for anyone. Any material or equipment involved must be kept for examination.' : 'Η συμπλήρωση της αναφοράς δεν αποτελεί αποδοχή ευθύνης οποιουδήποτε είδους για οποιοδήποτε άτομο. Οποιοδήποτε υλικό ή εξοπλισμός ενεπλάκη στο συμβάν πρέπει να κρατηθεί για εξέταση.'}</p>}
      {/* How the report is sent, chosen once and first (owner, 12/12/2026). */}
      <FormCard title={en ? 'Report as' : 'Αναφορά ως'} icon={ShieldCheck} wide hint={privacy === 'named' ? (en ? `The report is recorded with your details: ${reporterLine}. You can follow it in «My reports».` : `Η αναφορά καταγράφεται με τα στοιχεία σας: ${reporterLine}. Την παρακολουθείτε στις «Αναφορές μου».`) : privacy === 'confidential' ? (en ? 'Your name is kept privately and is not shown to those who handle the report. You follow it in «My reports».' : 'Το όνομά σας φυλάσσεται ιδιωτικά και δεν εμφανίζεται σε όσους χειρίζονται την αναφορά. Την παρακολουθείτε στις «Αναφορές μου».') : (en ? 'No name is stored. Keep the code you get after sending: it is the only way to refer to the report. Quality cannot ask you for details. Only the Quality Manager and the director of the responsible division can see it.' : 'Δεν καταγράφεται κανένα όνομα. Κρατήστε τον κωδικό που θα πάρετε μετά την αποστολή: είναι ο μόνος τρόπος να αναφερθείτε στην αναφορά. Η Ποιότητα δεν θα μπορεί να σας ζητήσει διευκρινίσεις. Τη βλέπουν μόνο ο Υπεύθυνος Ποιότητας και ο Διευθυντής της αρμόδιας Διεύθυνσης.')}>
        <FormGrid columns={privacy === 'confidential' ? 2 : 1} className="quality-report-pair">
          <SegmentedControl className="quality-report-privacy" ariaLabel={en ? 'Report as' : 'Αναφορά ως'} value={privacy || 'named'} options={[{ value: 'named', label: en ? 'Named' : 'Επώνυμη' }, { value: 'confidential', label: en ? 'Confidential' : 'Εμπιστευτική' }, { value: 'anonymous', label: en ? 'Anonymous' : 'Ανώνυμη' }]} onChange={value => choosePrivacy(String(value))} />
          {privacy === 'confidential' && <ChoiceField label={en ? 'Who can see it' : 'Ποιος μπορεί να την δει'} value={draft.visibility} options={[{ value: 'admin', label: en ? (privacy === 'confidential' ? 'Hospital administrator and me' : 'Hospital administrator only') : (privacy === 'confidential' ? 'Διαχειριστής και εγώ' : 'Μόνο ο διαχειριστής') }, { value: 'quality', label: en ? 'Administrator and Quality' : 'Διαχειριστής και Ποιότητα' }, { value: 'person', label: en ? 'Administrator and someone else' : 'Διαχειριστής και κάποιος άλλος' }]} onChange={value => patch({ visibility: value, visibleTo: value === 'person' ? draft.visibleTo : '' })} />}
        </FormGrid>
        {privacy === 'confidential' && draft.visibility === 'person' && <QualityVisiblePersonField label={`${en ? 'Person who can see it' : 'Πρόσωπο που μπορεί να την δει'} *`} value={draft.visibleTo} onChange={value => set('visibleTo', value)} />}
      </FormCard>
      <FormCard title={en ? 'Where and when' : 'Πού και πότε'} icon={ClipboardList} wide>
        <FormGrid columns={3}>
          <QualityDepartmentField required value={departmentRef(draft)} onChange={patch} />
          <ManualDateField label={en ? 'Date *' : 'Ημερομηνία *'} value={draft.date} onChange={value => set('date', value)} />
          <TimeField label={en ? 'Time' : 'Ώρα'} value={draft.eventTime} onChange={value => set('eventTime', value)} />
        </FormGrid>
      </FormCard>
      {isIncident && <FormCard title={en ? 'The incident' : 'Το συμβάν'} icon={AlertTriangle} wide>
        <FormGrid columns={2}>
          <ChoiceField label={en ? 'Kind *' : 'Είδος *'} value={draft.incidentClass || ''} options={[{ value: '', label: en ? 'Choose…' : 'Επιλέξτε…' }, ...INCIDENT_CLASSES.map(item => ({ value: item.value, label: item.value === 'nearMiss' ? (en ? 'Near miss (did not happen or did not reach anyone)' : 'Παρ’ ολίγον συμβάν (δεν συνέβη ή δεν έφτασε σε κανέναν)') : item.value === 'noHarm' ? (en ? 'Incident without harm' : 'Συμβάν χωρίς βλάβη') : (en ? 'Incident with harm' : 'Συμβάν με βλάβη') }))]} onChange={value => set('incidentClass', String(value))} />
          <ChoiceField label={en ? 'Concerns *' : 'Αφορά σε *'} value={draft.affects || ''} options={[{ value: '', label: en ? 'Choose…' : 'Επιλέξτε…' }, ...AFFECTS.map(item => ({ value: item.value, label: en ? item.label[1] : item.label[0] }))]} onChange={value => set('affects', String(value))} />
          <ChoiceField label={en ? 'Category group *' : 'Ομάδα κατηγορίας *'} value={categoryGroup} options={[{ value: '', label: en ? 'Choose…' : 'Επιλέξτε…' }, ...odipyGroupOptions(language)]} onChange={value => { setCategoryGroup(String(value)); patch({ category: '', eventType: '' }) }} />
          <ChoiceField label={en ? 'Incident category *' : 'Κατηγορία συμβάντος *'} value={isOdipyCategory(draft.category) ? draft.category : ''} disabled={!categoryGroup} options={[{ value: '', label: en ? 'Choose…' : 'Επιλέξτε…' }, ...odipyItemOptions(categoryGroup, language)]} onChange={value => patch({ category: String(value), eventType: odipyEventType(String(value)) })} />
        </FormGrid>
        {draft.eventType && <IncidentEventFields record={draft} onChange={next => setDraft(current => ({ ...current, ...next }))} language={language} />}
        {draft.affects === 'patient' && <SearchableSelect label={en ? 'Patient (record no.)' : 'Ασθενής (αριθμός μητρώου)'} value={draft.patientReference || ''} options={patientOptions} allowCustom onChange={value => set('patientReference', String(value))} placeholder={en ? 'Search the department’s patients or type the record no.' : 'Αναζήτηση στους ασθενείς του τμήματος ή αριθμός μητρώου'} emptyLabel={en ? 'No match' : 'Καμία αντιστοιχία'} customLabel={(text: string) => en ? `Use «${text}»` : `Χρήση «${text}»`} />}
      </FormCard>}
      <FormCard title={subject === 'complaint' ? (en ? 'The complaint' : 'Το παράπονο') : subject === 'suggestion' ? (en ? 'The idea' : 'Η πρόταση') : (en ? 'What happened' : 'Τι συνέβη')} icon={FileText} wide>
        <Field label={en ? 'Short title *' : 'Σύντομος τίτλος *'}><input value={draft[titleKey]} onChange={event => set(titleKey, event.target.value)} placeholder={en ? 'Short description of the issue' : 'Σύντομη περιγραφή του θέματος'} /></Field>
        <Field label={en ? 'Description *' : 'Περιγραφή *'} hint={subject === 'suggestion' ? (en ? 'What could be done better, and how.' : 'Τι θα μπορούσε να γίνει καλύτερα και πώς.') : subject === 'complaint' ? (en ? 'Who complained, about what and when. Record facts, not opinions.' : 'Ποιος παραπονέθηκε, για τι και πότε. Καταγράψτε γεγονότα και όχι απόψεις.') : en ? 'Who, what, where, when, why and how; who was involved and who witnessed it; what impact it had. Record facts, not opinions.' : 'Σε ποιους, τι, πού, πότε, γιατί και πώς συνέβη· ποιοι ενεπλάκησαν και ποιοι το μαρτυρούν· τι αντίκτυπο είχε. Καταγράψτε γεγονότα και όχι απόψεις.'}><textarea rows={3} value={draft[descriptionKey]} onChange={event => set(descriptionKey, event.target.value)} /></Field>
        {subject !== 'suggestion' && (showPeople || draft.involvedPeople) && <InvolvedPeopleField label={en ? 'People involved and their roles' : 'Ονοματεπώνυμο και ιδιότητες εμπλεκομένων'} hint={en ? 'Pick from the staff, or type a name and role. For a patient: name, sex and record number.' : 'Επιλέξτε από το προσωπικό ή γράψτε όνομα και ιδιότητα. Για ασθενή: ονοματεπώνυμο, φύλο και αριθμός μητρώου.'} value={draft.involvedPeople} onChange={value => set('involvedPeople', value)} employees={employeeRows} en={en} />}
        {subject !== 'suggestion' && (showActions || draft[actionsKey]) && <Field label={en ? 'Immediate actions taken' : 'Άμεσες ενέργειες'}><textarea rows={2} value={draft[actionsKey]} onChange={event => set(actionsKey, event.target.value)} placeholder={en ? 'Anything you did immediately…' : 'Τυχόν άμεσες ενέργειες που έγιναν…'} /></Field>}
        {/* The optional parts open with a button (owner, 12/12/2026: less scrolling). */}
        <div className="quality-report-extras">
          {subject !== 'suggestion' && !showPeople && !draft.involvedPeople && <Button variant="secondary" onClick={() => setShowPeople(true)}><Users size={15} />{en ? 'People involved' : 'Εμπλεκόμενοι'}</Button>}
          {subject !== 'suggestion' && !showActions && !draft[actionsKey] && <Button variant="secondary" onClick={() => setShowActions(true)}><Wrench size={15} />{en ? 'Immediate actions' : 'Άμεσες ενέργειες'}</Button>}
          {privacy !== 'anonymous' && !showFiles && !files.length && <Button variant="secondary" onClick={() => setShowFiles(true)}><Paperclip size={15} />{en ? 'Attachments' : 'Επισυνάψεις'}</Button>}
        </div>
        {privacy === 'anonymous' && <p className="quality-report-extras-note">{en ? 'An anonymous report has no attachments: each file keeps who uploaded it. Choose «Confidential» to send photos or documents.' : 'Η ανώνυμη αναφορά δεν έχει επισυνάψεις: κάθε αρχείο κρατά ποιος το ανέβασε. Για φωτογραφίες ή έγγραφα επιλέξτε «Εμπιστευτική».'}</p>}
      </FormCard>
      {privacy !== 'anonymous' && (showFiles || files.length > 0) && <FormCard title={en ? 'Attachments' : 'Επισυνάψεις'} icon={Paperclip} wide hint={!cloudAttachmentsEnabled() ? (en ? 'Files are not stored in the demo.' : 'Στο demo δεν αποθηκεύονται αρχεία.') : (en ? `Optional. Photos or documents, up to ${MAX_FILES} files of ${MAX_FILE_MB} MB.` : `Προαιρετικά. Φωτογραφίες ή έγγραφα, έως ${MAX_FILES} αρχεία των ${MAX_FILE_MB} MB.`) + (isPrivate ? (en ? ' Do not include details that identify you, in the file or its name.' : ' Μην περιλαμβάνετε στοιχεία που σας αναγνωρίζουν, ούτε στο αρχείο ούτε στο όνομά του.') : '')}>
        <input ref={fileInput} type="file" multiple hidden accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={event => { void addFiles([...(event.target.files || [])]); event.target.value = '' }} />
        {files.length > 0 && <ul className="quality-report-files">{files.map((file: File, index: number) => <li key={`${file.name}-${index}`}><Paperclip size={14} aria-hidden="true" /><span>{file.name}</span><small>{fileSize(file.size)}</small><button type="button" aria-label={en ? `Remove ${file.name}` : `Αφαίρεση ${file.name}`} onClick={() => setFiles(current => current.filter((_, at) => at !== index))}><X size={14} /></button></li>)}</ul>}
        <div><Button variant="secondary" disabled={!attachmentsOn || files.length >= MAX_FILES || saving} onClick={() => fileInput.current?.click()}><Plus size={15} />{en ? 'Add files' : 'Προσθήκη αρχείων'}</Button></div>
      </FormCard>}
      {canManage && <div className="quality-report-wide"><MoreSection moreLabel={en ? 'For Quality' : 'Για την Ποιότητα'} lessLabel={en ? 'Less' : 'Λιγότερα'}>
        <FormGrid columns={2} className="quality-report-pair">
          <ChoiceField label={t('severity')} value={draft.severity} options={severityOptions(t)} onChange={value => set('severity', value)} />
          <QualityOwnerField record={draft} onChange={patch} />
        </FormGrid>
      </MoreSection></div>}
    </div>
    <div className="inline-edit-footer quality-report-footer">
      <Button variant="secondary" disabled={saving} onClick={goBack}>{t('cancel')}</Button>
      <SaveButton loading={saving} disabled={!valid || saving} onClick={send}>{en ? 'Send report' : 'Αποστολή αναφοράς'}</SaveButton>
    </div>
  </div>)
}
