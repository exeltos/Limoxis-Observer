import './surveillanceScreens.css'
import { useEffect, useMemo, useState } from 'react'
import {
  admissionWindowEnd,
  episodeBelongsToPatient,
  episodesForAdmission,
  episodesOutsideAdmissions,
  hospitalDay,
  samplesForAdmission,
  samplesForEpisode,
  samplesOutsideAdmissions,
  samplesOfPatient,
} from './patientRecordScope'
import { patientStaysEnabled } from '../../core/tenant/menuFlags'
import { ClipboardList, FileClock, FolderOpen, ListTree, UserRound } from 'lucide-react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { RouteLoading } from '../../design-system/RouteLoading'
import { Page } from '../../design-system/Page'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { ExportMenu } from '../../design-system/ExportMenu'
import { EmptyState } from '../../design-system/EmptyState'
import { SectionHeader } from '../../design-system/SectionHeader'
import { StatusBadge } from '../../design-system/StatusBadge'
import { formatDateTime, formatDay } from '../../core/i18n/formatDay'
import { useLanguage, translate } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useAuditActor } from '../../core/audit/useAuditActor'
import { useContextualNavigation } from '../../core/navigation/useContextualNavigation'
import { useRecordSequenceNavigation } from '../../core/navigation/useRecordSequenceNavigation'
import { downloadRecordJson } from '../../core/export/recordExport'
import { can, CAPABILITIES, isProfileDisabled } from '../../core/permissions/roles'
import { loadAdmissions, loadPatients, loadPatientsByKeys } from '../patients/patientsService'
import { useDepartments } from '../management/useLibraries'
import { loadManagementLibraries } from '../management/managementCloudService'
import { demoLibrarySeed } from '../management/managementData'
import { useLaboratoryRegistry } from '../laboratory/hooks/useLaboratoryRegistry'
import { linkLaboratorySampleToSurveillance } from '../laboratory/laboratoryLinkService'
import { canReviewSamples } from '../laboratory/sampleReviewModel'
import { NewSurveillanceFlow } from './NewSurveillanceFlow'
import { PatientWithoutAdmission } from './PatientWithoutAdmission'
import { createClinicalRepository } from './clinicalRepository'
import { EpisodeFormsTab } from './forms/EpisodeFormsTab'
import { useEpisodeFormsData } from './forms/useEpisodeFormsData'
import { episodeFormSections } from './forms/formsRegistry'
import { makeDeviceBundles } from './forms/deviceBundles'
import { epiRows } from './forms/sections/epiQuestionnaireSection'
import { ClinicalRiskFlags, scaleShortName } from '../clinical-scales/ClinicalRiskFlags'
import { loadLatestPatientRiskFlags, type RiskFlagRow } from '../clinical-scales/patientRiskFlagsService'
import {
  AdmissionPicker,
  NewAdmissionDialog,
  PatientDetailsSection,
} from './ClinicalAdmissions'
import { Timeline } from './ClinicalRecordViews'
import { statusTone } from './surveillanceOptions'
import { printSurveillanceReport } from './clinicalRecordLabels'
import { buildSurveillanceReport } from './surveillanceReport'
import { sampleTypeLabel } from '../laboratory/laboratoryCloudService'
import './surveillanceEpisode.css'
import { canDeleteRecord } from '../../core/recycleBin/recycleBinService'
import { useRecordDelete } from '../recycle-bin/useRecordDelete'
export {
  timelineLabel,
  withCriteriaKeys,
  orderCriteriaForAge,
  criteriaAgeWarning,
  SURVEILLANCE_OUTCOMES,
} from './clinicalRecordLabels'
import { renderPatientRecordTab } from './PatientClinicalRecordTabs'
import type { ClinicalCase, ClinicalCaseDraft, ClinicalTimelineEvent } from './clinicalTypes'
import type { LabSample, SampleDraft } from '../laboratory/laboratoryTypes'
import type { ClinicalLibraries, EpiEntry, NewSampleDraft, ProtocolRequest, RecordAdmission, RecordPatient, RecordSample, TimelineEntry } from './clinicalScreenTypes'
import type { RecordNavigation } from '../../design-system/EntityRecordShell'
import type { DateValue } from './surveillanceTypes'
import type { AttachmentFile } from '../../design-system/AttachmentField'
import { currentBrand } from '../../core/brand/brand'

// The former clinical assessments tab is now the scales section of the forms tab:
// an old link or a stored tab name lands on the new tab.
// A laboratory row read as an episode's sample (the laboratory keeps nulls where the episode view leaves fields out).
type LabRow = RecordSample & LabSample
const legacyTab = (id: string) => (id === 'clinicalScales' ? 'episodeForms' : id)
const deepLinkTab = (location: { search: string }) => new URLSearchParams(location.search).get('tab')

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// /patients/:patientId carries the patient code, or the record id when the page is
// reached from a surveillance row: both open the same patient.
const isPatientKey = (row: RecordPatient, key: string | undefined) => String(row.id) === String(key) || String(row.recordId) === String(key)

interface PatientClinicalCanonicalPageProps {
  patientMode?: boolean
}
export function PatientClinicalCanonicalPage({ patientMode = false }: PatientClinicalCanonicalPageProps) {
  const actor = useAuditActor()
  // The patient route (patientMode) always carries patientId; the episode route carries caseId.
  const { caseId, patientId } = useParams() as { caseId?: string, patientId: string }
  const location = useLocation()
  const navigate = useNavigate()
  const { t, language } = useLanguage()
  const { notify } = useFeedback()
  const { tenant, isDemo, role, actualRole, membership, canAccessRecord } = useTenant()
  const { goBack, goTo, restored } = useContextualNavigation(patientMode ? '/surveillance?tab=registry' : '/surveillance')
  const repository = useMemo(
    () => createClinicalRepository({ isDemo, organizationId: tenant?.id, actor }),
    [isDemo, tenant?.id, actor],
  )
  // The organization's active departments, one shape for every dialog of the record.
  const { departments } = useDepartments()
  const [patients, setPatients] = useState<RecordPatient[]>([]),
    [episodes, setEpisodes] = useState<ClinicalCase[]>([]),
    [admissions, setAdmissions] = useState<RecordAdmission[]>([]),
    [clinicalLibraries, setClinicalLibraries] = useState<ClinicalLibraries>(demoLibrarySeed as ClinicalLibraries)
  // Demo has no cloud attachment store; keep documents per episode in memory.
  const [demoDocuments, setDemoDocuments] = useState<Record<string, AttachmentFile[]>>({})
  const [riskFlagRows, setRiskFlagRows] = useState<Record<string, RiskFlagRow[]>>({})
  const [selectedAdmissionId, setSelectedAdmissionId] = useState(() =>
    patientMode ? location.state?.admissionId || '' : '',
  )
  const [selectedEpisodeId, setSelectedEpisodeId] = useState(caseId || ''),
    [loading, setLoading] = useState(true),
    // The record the episodes and admissions on hand belong to (see `stale` below).
    [loadedFor, setLoadedFor] = useState(''),
    [error, setError] = useState(''),
    [createOpen, setCreateOpen] = useState(false)
  const [sampleToLink, setSampleToLink] = useState<RecordSample | null>(null)
  // A surveillance started with «new sample request»: its sample dialog opens as soon as it is created.
  const [askSampleFor, setAskSampleFor] = useState<string | null>(() => location.state?.askSampleFor || null)
  // "Open episode" from the worklist or the sample record: this page opens the
  // new-episode flow once, with the patient and the sample already chosen.
  const fromSample = location.state?.createFromSample || null
  const fromSampleOpened = useMemo(() => ({ current: false }), [])
  useEffect(() => {
    if (!fromSample || loading || fromSampleOpened.current) return
    fromSampleOpened.current = true
    setSampleToLink(fromSample)
    setCreateOpen(true)
  }, [fromSample, loading, fromSampleOpened])
  // «New admission for the existing patient» (from a would-be duplicate patient) opens the new admission at once.
  const [newAdmissionOpen, setNewAdmissionOpen] = useState(() => Boolean(location.state?.openNewAdmission))
  // The header's NEWS2 / Braden / GCS chips (and ?tab=clinicalScales) open the scales
  // section of the forms tab.
  const [formsOpenRequest, setFormsOpenRequest] = useState<{ id: string, nonce: unknown } | null>(() =>
    deepLinkTab(location) === 'clinicalScales' ? { id: 'scales', nonce: 0 } : null,
  )
  const creatingAdmissionSampleRef = useMemo(() => ({ current: false }), [])
  const [tab, setTab] = useState(() => legacyTab(deepLinkTab(location) || location.state?.openTab || restored?.tab || 'summary'))
  // Stage the surveillance tab opens on, e.g. when the summary sends the user to an overdue reassessment.
  const [journeyStage, setJourneyStage] = useState<string | null>(null)
  // N3: a qSOFA / SOFA prompt asks the surveillance tab to open the protocol picker.
  const [protocolRequest, setProtocolRequest] = useState<ProtocolRequest | null>(null)
  const has = (cap: string) =>
    can(role, cap, membership?.capabilities ?? [], membership?.customCapabilities ?? [])
  const deleteItem = useRecordDelete()
  const patient = useMemo(
    () =>
      patientMode
        ? patients.find(row => isPatientKey(row, patientId)) || null
        : patients.find(row => episodes.some(ep => episodeBelongsToPatient(ep, row))) || null,
    [patients, patientMode, patientId, episodes],
  )
  // Production reads the samples of this patient and of its episodes only,
  // once they are known; the demo keeps its whole in-memory list.
  const labScopeKey =
    isDemo || !tenant?.id
      ? ''
      : [patient?.recordId || '', ...episodes.map(row => row.recordId || row.id)].join(',')
  const labScope = useMemo(() => {
    if (!labScopeKey.replaceAll(',', '')) return null
    const [patientRecordId, ...caseIds] = labScopeKey.split(',')
    return { patientRecordId: patientRecordId || null, caseIds }
  }, [labScopeKey])
  const laboratory = useLaboratoryRegistry({ enabled: isDemo || !tenant?.id || Boolean(labScope), scope: labScope })
  // The patient record opens straight on an admission: the chosen one, else the
  // active one, else the latest. Older admissions are picked in the header.
  const orderedAdmissions = useMemo(
    () =>
      [...admissions].sort(
        (a, b) =>
          Number(b.status === 'active') - Number(a.status === 'active') ||
          String(b.admissionDate || '').localeCompare(String(a.admissionDate || '')),
      ),
    [admissions],
  )
  const selectedAdmission = patientMode
    ? admissions.find(row => String(row.id) === String(selectedAdmissionId)) ||
      orderedAdmissions[0] ||
      null
    : null
  // A hospital without admissions and discharges: the record shows every episode and sample of the patient together.
  const staysOn = patientStaysEnabled(tenant)
  const admissionEpisodes = useMemo(
    // patientRecordScope hands back the episodes it was given, filtered.
    () => (staysOn ? episodesForAdmission(episodes, selectedAdmission, { admissions }) : selectedAdmission ? episodes : []) as ClinicalCase[],
    [staysOn, episodes, selectedAdmission, admissions],
  )
  const admissionSamples = useMemo(
    () => staysOn
      ? samplesForAdmission((laboratory.rows || []) as LabRow[], patient, selectedAdmission, { admissions, episodes })
      : selectedAdmission ? samplesOfPatient((laboratory.rows || []) as LabRow[], patient, { episodes }) : [],
    [staysOn, laboratory.rows, selectedAdmission, patient, admissions, episodes],
  )
  // Samples and episodes of the patient that belong to none of their admissions
  // (e.g. dated before an imported admission): shown apart, never hidden.
  const outsideSamples = useMemo(
    () => (patientMode && (staysOn || !admissions.length) ? samplesOutsideAdmissions((laboratory.rows || []) as LabRow[], patient, admissions, { episodes }) : []),
    [patientMode, staysOn, laboratory.rows, patient, admissions, episodes],
  )
  const outsideEpisodes = useMemo(
    () => (patientMode && (staysOn || !admissions.length) ? episodesOutsideAdmissions(episodes, admissions) as ClinicalCase[] : []),
    [patientMode, staysOn, episodes, admissions],
  )
  const outsideTimeline = useMemo(() => {
    const rows: TimelineEntry[] = []
    for (const episode of outsideEpisodes)
      rows.push({ type: 'clinicalRecords.outsideEpisode', at: episode.startedAt, detail: [episode.reason, episode.department].filter(Boolean).join(' · ') })
    for (const sample of outsideSamples)
      rows.push({
        type: 'clinicalRecords.outsideSample',
        at: sample.collectedAt || sample.requestedAt,
        detail: [sample.typeLabel || sample.type, sample.source, sample.department, sample.organism].filter(Boolean).join(' · '),
      })
    return rows.filter((row): row is ClinicalTimelineEvent => Boolean(row.at))
  }, [outsideSamples, outsideEpisodes])
  // History of an admission without surveillance: admission, clinical scales,
  // samples and discharge, so the tab is never empty for a hospitalised patient.
  const admissionTimeline = useMemo(() => {
    if (!selectedAdmission) return []
    const from = hospitalDay(selectedAdmission.admissionDate)
    const to = admissionWindowEnd(selectedAdmission, admissions) || '9999-12-31'
    const within = (value: unknown) => {
      const day = hospitalDay(value)
      return day && (!from || day >= from) && day <= to
    }
    const rows: TimelineEntry[] = [
      { type: 'clinicalRecords.timelineAdmission', at: selectedAdmission.admissionDate, detail: selectedAdmission.department },
    ]
    const scales = patient ? riskFlagRows[String(patient.recordId)] || riskFlagRows[String(patient.id)] || [] : []
    for (const row of scales)
      if (within(row.assessed_at))
        rows.push({ type: 'clinicalRecords.timelineScale', at: row.assessed_at, detail: `${scaleShortName(row.scale_key)} ${row.score ?? '—'}` })
    for (const sample of admissionSamples) {
      const what = [sample.typeLabel || sample.type, sample.source].filter(Boolean).join(' · ')
      if (sample.collectedAt) rows.push({ type: 'sample_collected', at: sample.collectedAt, detail: what })
      if (sample.resultedAt)
        rows.push({ type: 'sample_result', at: sample.resultedAt, detail: [sample.organism, sample.resistance].filter(Boolean).join(' · ') || what })
    }
    if (selectedAdmission.dischargeDate)
      rows.push({ type: 'clinicalRecords.timelineDischarge', at: selectedAdmission.dischargeDate, detail: selectedAdmission.department })
    return rows.filter((row): row is ClinicalTimelineEvent => Boolean(row.at))
  }, [selectedAdmission, admissions, patient, riskFlagRows, admissionSamples])
  const record = patientMode
    ? selectedAdmission
      ? admissionEpisodes.find(row => String(row.id) === String(selectedEpisodeId)) ||
        admissionEpisodes[0] ||
        null
      : null
    : episodes.find(row => String(row.id) === String(selectedEpisodeId)) || episodes[0] || null
  // Episode route (/surveillance/:id): the episode's own samples plus any laboratory
  // rows recorded for it afterwards (e.g. a follow-up sample), so new entries show up.
  const recordSamples = useMemo(
    () => (patientMode ? [] : samplesForEpisode(record, (laboratory.rows || []) as LabRow[])),
    [patientMode, record, laboratory.rows],
  )
  // A patient opened from the surveillance list arrives by its episode (/surveillance/:caseId
  // leads here): the arrows then walk that list, whose rows are episodes, not the patient list.
  const fromEpisodeList = patientMode && Boolean(location.state?.fromCaseId) && location.state?.limoxisFrom?.registry === 'surveillance-patients'
  const sequenceId = fromEpisodeList ? location.state.fromCaseId : patientMode ? patientId : caseId
  const recordNavigation = useRecordSequenceNavigation({
    registry: fromEpisodeList
      ? 'surveillance-patients'
      : patientMode
        ? 'patients'
        : typeof location.state?.limoxisFrom?.registry === 'string'
          ? location.state.limoxisFrom.registry
          : 'surveillance-patients',
    currentId: sequenceId,
    pathForId: id => (patientMode && !fromEpisodeList ? `/patients/${id}` : `/surveillance/${id}`),
  })

  // Moving to another record (sequence, link) keeps this page mounted: until its
  // own read ends, the previous patient's episodes and admissions are never shown.
  const recordKey = `${patientMode ? 'patient' : 'case'}:${patientMode ? patientId : caseId}`
  const stale = loadedFor !== recordKey
  async function load(preferred = '') {
    setLoading(true)
    setError('')
    try {
      // A production record reads its own patient, not the whole roster.
      const cloud = !isDemo && Boolean(tenant?.id)
      let roster = !cloud
        ? await loadPatients(tenant?.id, { isDemo })
        : patientMode
          ? await loadPatientsByKeys(tenant!.id, UUID_PATTERN.test(patientId) ? { recordIds: [patientId] } : { codes: [patientId] })
          : []
      const selectedPatient = patientMode
        ? roster.find(row => isPatientKey(row, patientId))
        : null
      let rows: ClinicalCase[] = []
      if (patientMode && selectedPatient) rows = await repository.loadForPatient(selectedPatient)
      else if (caseId) {
        const one = await repository.loadCase(caseId)
        rows = one ? [one] : []
      }
      if (cloud && !patientMode)
        roster = await loadPatientsByKeys(tenant!.id, { recordIds: rows.map((row: ClinicalCase) => row.patientRecordId) })
      setPatients(roster)
      // Surveillance switched off by the operating profile: its episodes are hidden, not deleted.
      if (isProfileDisabled(CAPABILITIES.VIEW_SURVEILLANCE)) rows = []
      setEpisodes(rows)
      const current = preferred || selectedEpisodeId || caseId || rows[0]?.id || ''
      if (!patientMode)
        setSelectedEpisodeId(
          rows.some((row: ClinicalCase) => String(row.id) === String(current)) ? current : rows[0]?.id || '',
        )
      const patientForAdmissions =
        selectedPatient || roster.find(row => rows.some(ep => episodeBelongsToPatient(ep, row)))
      // The admissions and the libraries are read together.
      const [admissionRows, libraries] = await Promise.all([
        isDemo
          ? patientForAdmissions
            ? loadAdmissions(patientForAdmissions, { isDemo: true })
            : []
          : patientForAdmissions?.recordId
            ? loadAdmissions(patientForAdmissions.recordId).catch(() => [])
            : [],
        !isDemo && tenant?.id
          ? // The record still opens; the dialogs fall back to their built-in lists.
            loadManagementLibraries(tenant.id).catch(() => null)
          : demoLibrarySeed,
      ])
      setAdmissions(admissionRows)
      if (libraries) setClinicalLibraries(libraries as ClinicalLibraries)
    } catch (err) {
      setError((err as Error)?.message || t('actionFailed'))
    } finally {
      setLoadedFor(recordKey)
      setLoading(false)
    }
  }
  // `load` reads `selectedEpisodeId`/`repository` to decide what to reselect after fetching,
  // and calling it updates that same state — depending on `load` here would refire it on
  // every completed load, an infinite loop. Re-run only when the identity being viewed changes.
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant?.id, isDemo, patientMode, patientId, caseId])

  // Clinical-scale risk flags in the header; reloaded on tab change so a new assessment appears at once.
  useEffect(() => {
    let alive = true
    if (!patient) return
    loadLatestPatientRiskFlags(tenant?.id, { isDemo })
      .then(value => {
        if (alive) setRiskFlagRows(value)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [tenant?.id, isDemo, patient, tab, formsOpenRequest])
  // Forms tab: what every registered section needs (forms/formsRegistry.js).
  // Read here, not in the tab, so the device row of the surveillance stage, the header and the
  // printed report see the same rows.
  const formsEpisodes = patientMode ? admissionEpisodes : record ? [record] : []
  const formsAdmission =
    selectedAdmission ||
    admissions.find(row => record?.admissionId && String(row.id) === String(record.admissionId)) ||
    null
  const formsSamples = patientMode ? (selectedAdmission ? admissionSamples : outsideSamples) : recordSamples
  const formsCtx = {
    enabled: !loading && !stale && Boolean(patient || record),
    scopeKey: [tenant?.id, isDemo, role, patient?.recordId || patient?.id, ...formsEpisodes.map(ep => ep.recordId || ep.id), formsSamples.map(sample => sample.recordId || sample.id).join(',')].join('|'),
    organizationId: tenant?.id,
    isDemo,
    language,
    t,
    role,
    has,
    patient,
    admission: formsAdmission,
    record,
    episodes: formsEpisodes,
    // The laboratory samples of this record: the episode's, the admission's, or those outside any admission.
    samples: formsSamples,
    patientMode,
    // «Delete» of a record of a form section: the item for its «…» menu, or null when not allowed.
    deleteItem,
    canDelete: (createdBy: string) => canDeleteRecord({ role, actualRole, userId: actor?.id, createdBy }),
    scaleRows: patient ? riskFlagRows[String(patient.recordId)] || riskFlagRows[String(patient.id)] || [] : [],
    returnPath: `${location.pathname}${location.search}`,
    // A scale saved or deleted in the forms tab refreshes the header chips at once.
    onScalesChanged: () =>
      loadLatestPatientRiskFlags(tenant?.id, { isDemo })
        .then(setRiskFlagRows)
        .catch(() => {}),
    goTo,
    fmtDate: (value: unknown) => formatDay(value, language),
    fmtDateTime: (value: unknown) => formatDateTime(value as DateValue, language),
    // A qSOFA / SOFA prompt of the scales section asks the surveillance tab for a protocol.
    startProtocol: (prompt: { kind?: string, assessmentId?: string | null } | null) => {
      const episode = admissionEpisodes.find(ep => ep.status === 'active') || formsEpisodes.find(ep => ep.status === 'active')
      if (episode) {
        setSelectedEpisodeId(episode.id)
        setProtocolRequest({ nonce: Date.now(), episodeId: episode.id, source: prompt?.kind || 'clinical', assessmentId: prompt?.assessmentId || null })
      }
      setTab('surveillanceJourney')
    },
  }
  const forms = useEpisodeFormsData(formsCtx)
  const deviceBundles = makeDeviceBundles(formsCtx, forms.data.bundles?.value, forms.reload)
  // The epidemiological questionnaire of the selected episode: the header line and the safety signal.
  const epiEntry =
    record && forms.data.epiQuestionnaire?.value
      ? epiRows(formsCtx, forms.data.epiQuestionnaire.value).find((item: EpiEntry) => String(item.episode.id) === String(record.id)) || null
      : null
  // The record's first read: the page placeholder, not a generic «patient record» page.
  // A reload after a save keeps the screen as it is, inside the open surveillance (owner, 8/11/2026); only the first
  // load of a record shows the loading screen.
  if (stale || (loading && !(patient || record))) return <RouteLoading />
  if (error)
    return (
      <Page title={t('clinicalRecords.patientRecord')}>
        <EmptyState title={t('actionFailed')} description={error} />
      </Page>
    )
  if (!patient && !record)
    return (
      <Page title={t('clinicalRecords.patientRecord')}>
        <EmptyState title={t('noData')} description={t('clinicalRecords.noClinicalData')} />
      </Page>
    )
  const subject = record || patient
  if (subject && !canAccessRecord(subject))
    return (
      <Page title={t('clinicalRecords.patientRecord')}>
        <EmptyState
          title={t('scopeAccessDeniedTitle')}
          description={t('scopeAccessDeniedDescription')}
        />
      </Page>
    )

  const name =
    language === 'el'
      ? patient?.name || record?.patient
      : patient?.nameEn || record?.patientEn || patient?.name || record?.patient
  const code = patient?.id || record?.patientId
  const department =
    selectedAdmission?.department ||
    (language === 'el'
      ? record?.department || patient?.department
      : record?.departmentEn || patient?.departmentEn || record?.department || patient?.department)
  const fmtDate = (value: unknown) => formatDay(value, language)
  const fmtDateTime = (value: unknown) => formatDateTime(value as DateValue, language)
  const canSurveillance = has(CAPABILITIES.VIEW_SURVEILLANCE)
  const canLab = has(CAPABILITIES.VIEW_LAB) || canSurveillance
  const canCreateLabSample = has(CAPABILITIES.MANAGE_LAB_SAMPLES)
  const canTherapy = has(CAPABILITIES.MANAGE_ANTIMICROBIAL_THERAPY)
  const tabs =
    patientMode && !selectedAdmission
      ? []
      : [
          { id: 'summary', label: t('summary'), icon: UserRound },
          {
            id: 'surveillanceJourney',
            label: translate(
              'copy.clinicalRecordCopy.surveillanceSamples',
              language === 'el' ? 'el' : 'en',
            ),
            icon: ListTree,
          },
          // One tab for every form of the episode; the former clinical assessments tab is its scales section.
          ...(episodeFormSections().some(section => !section.canSee || section.canSee(formsCtx)) &&
          (selectedAdmission || record)
            ? [{ id: 'episodeForms', label: t('episodeForms.title'), icon: ClipboardList }]
            : []),
          { id: 'documents', label: t('documents'), icon: FolderOpen },
          { id: 'history', label: t('history'), icon: FileClock },
        ]
  const activeTab = tabs.some(item => item.id === tab) ? tab : 'summary'
  // A header scale chip: the patient record has the scales as a tab; the
  // surveillance episode opens the same scales panel (history included) over the page.
  function openClinicalScales() {
    setTab('episodeForms')
    setFormsOpenRequest({ id: 'scales', nonce: Date.now() })
  }

  function openAdmission(id: string) {
    const scoped = episodes.filter(ep => String(ep.admissionId || '') === String(id))
    setSelectedAdmissionId(id)
    setSelectedEpisodeId(scoped[0]?.id || '')
    setTab('summary')
  }

  async function createEpisode(draft: ClinicalCaseDraft & { sampleChoice?: RecordSample | 'new' | null }, targetPatient: RecordPatient) {
    const scopedDraft = selectedAdmission
      ? {
          ...draft,
          admissionId: selectedAdmission.id,
          admissionDate: selectedAdmission.admissionDate,
          departmentId: selectedAdmission.departmentId || draft.departmentId,
          department: selectedAdmission.department || draft.department,
          departmentEn: selectedAdmission.department || draft.departmentEn,
        }
      : draft
    // The sample the surveillance starts from (owner, 8/11/2026): one of the patient's samples, or a new request
    // asked right after the start.
    const { sampleChoice = null, ...caseDraft } = scopedDraft
    const created = await repository.createCase(targetPatient || patient, caseDraft)
    const linkTo = sampleToLink || (sampleChoice && sampleChoice !== 'new' ? sampleChoice : null)
    if (sampleChoice === 'new') setAskSampleFor(created.id)
    if (linkTo) {
      try {
        // The infection-control roles cannot update a sample: the review function links it.
        if (isDemo || canReviewSamples(role))
          await laboratory.repository.review(linkTo, { status: 'episode_opened', caseId: created.id })
        else await linkLaboratorySampleToSurveillance(tenant?.id, linkTo.recordId, created.id)
        await laboratory.reload()
      } catch (linkError) {
        notify(
          (linkError as Error)?.message ||
            translate(
              'copy.clinicalRecordCopy.surveillanceWasCreatedButTheSample',
              language === 'el' ? 'el' : 'en',
            ),
          'error',
        )
      }
    }
    setEpisodes(current => [
      ...current.filter(row => String(row.id) !== String(created.id)),
      created,
    ])
    setSelectedEpisodeId(created.id)
    notify(t('surveillanceCreated'), 'success')
    return created
  }

  async function createAdmissionSample(draft: NewSampleDraft) {
    if (!patient || creatingAdmissionSampleRef.current) return null
    // Outside the patient route (/surveillance/:id) there is no selected admission:
    // the episode's own department is used instead, so follow-up samples still save.
    const admission = selectedAdmission || {
      departmentId: record?.departmentId || null,
      department: record?.department || '',
    }
    creatingAdmissionSampleRef.current = true
    try {
      const created = await laboratory.createSample({
        patientRecordId: patient.recordId || null,
        draft: {
          ...draft,
          patient: patient.name,
          patientEn: patient.nameEn || patient.name,
          patientId: patient.id,
          departmentId: admission.departmentId || null,
          department: admission.department || patient.department || '',
          departmentEn: admission.department || patient.departmentEn || patient.department || '',
          subjectType: 'patient',
          subjectName: patient.name,
          subjectNameEn: patient.nameEn || patient.name,
          subjectCode: patient.id,
        } as SampleDraft,
      })
      notify(
        translate('copy.clinicalRecordCopy.sampleRecorded', language === 'el' ? 'el' : 'en'),
        'success',
      )
      if (!patientMode) await load()
      return created
    } finally {
      creatingAdmissionSampleRef.current = false
    }
  }

  // "Outside admissions": the patient's samples and episodes of no admission, with
  // their date and department, under the samples tab and the history.
  const outsideSection = outsideTimeline.length ? (
    <Timeline
      record={{ timeline: outsideTimeline }}
      title={t('clinicalRecords.outsideAdmissions')}
      subtitle={t('clinicalRecords.outsideAdmissionsHint')}
      t={t}
      language={language}
      fmtDateTime={value =>
        /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? fmtDate(value) : fmtDateTime(value)
      }
    />
  ) : null
  const shellSubtitle = selectedAdmission
    ? `${selectedAdmission.department || '—'} · ${t('clinicalRecords.admission')}: ${fmtDate(selectedAdmission.admissionDate)}`
    : patientMode
      ? patient?.hospitalRecordNumber || t('clinicalRecords.patientRecord')
      : `${department || '—'} · ${t('clinicalRecords.admission')}: ${fmtDate(record?.admissionDate || patient?.admissionDate)}`
  const documentsScope = record
    ? isDemo || record.recordId
      ? { key: record.id, entityType: 'clinical_case', entityId: record.recordId }
      : null
    : patientMode && selectedAdmission && (isDemo || selectedAdmission.id)
      ? {
          key: `admission:${selectedAdmission.id}`,
          entityType: 'patient_admission',
          entityId: selectedAdmission.id,
        }
      : null
  const shellStatus = selectedAdmission?.status || record?.status || patient?.status || 'active'
  // One tab of the record: on screen the active one; when the record is printed
  // (EntityRecordShell renderTab) every tab, one after the other.
  const renderTab = (tabId: string) =>
    renderPatientRecordTab(tabId, { actor, actualRole, admissionEpisodes, admissions, admissionSamples, admissionTimeline, askSampleFor, canCreateLabSample, canLab, canTherapy, caseId, clinicalLibraries, createAdmissionSample, demoDocuments, departments, deviceBundles, documentsScope, epiEntry, fmtDate, fmtDateTime, forms, formsCtx, formsOpenRequest, goBack, has, isDemo, journeyStage, laboratory, language, load, navigate, outsideTimeline, patient, patientMode, protocolRequest, record, recordSamples, repository, riskFlagRows, role, selectedAdmission, setAskSampleFor, setClinicalLibraries, setCreateOpen, setDemoDocuments, setJourneyStage, setSampleToLink, setSelectedAdmissionId, setSelectedEpisodeId, setTab, t, tenant })
  // The report window of the open episode, from the single Export menu in the header.
  const printEpisodeReport = () => {
    if (!record) return
    if (!printSurveillanceReport(record, { language, fmtDate, fmtDateTime, t, libraries: clinicalLibraries }))
      notify(t('clinicalRecords.reportPopupBlocked').replace('Limoxis Observer', currentBrand().name), 'error')
  }
  // The printed report (EntityRecordShell printReport): a document built from what this user can see.
  const printReport = () =>
    buildSurveillanceReport({
      language,
      t,
      fmtDate,
      fmtDateTime,
      record,
      patient,
      admission: selectedAdmission,
      patientMode,
      admissionEpisodes,
      samples: patientMode ? admissionSamples : recordSamples,
      admissionTimeline,
      outsideTimeline,
      libraries: clinicalLibraries,
      documents: documentsScope
        ? isDemo
          ? { value: demoDocuments[documentsScope.key] ?? repository.demoDocuments() }
          : { organizationId: tenant?.id, entityType: documentsScope.entityType, entityId: documentsScope.entityId }
        : null,
      department,
      status: shellStatus,
      sampleLabel: sample => sample.typeLabel || sampleTypeLabel(sample.type, t),
      can: { surveillance: canSurveillance, lab: canLab },
      // The sections of the forms tab this user can see, as printed sections.
      formSections: episodeFormSections()
        .filter(section => !section.canSee || section.canSee(formsCtx))
        .map(section => section.buildReport?.(formsCtx, forms.data[section.id] || {}))
        .filter(Boolean),
    })
  return (
    <Page fill title={name} subtitle={code}>
      <EntityRecordShell
        printReport={printReport}
        className={`patient-record-shell${patientMode && !selectedAdmission ? '' : ' workspace-fill'}${activeTab === 'episodeForms' ? ' record-secondary-tab-active' : ''}`}
        avatar={name
          ?.split(' ')
          .map((x: string) => x?.[0])
          .slice(0, 2)
          .join('')}
        eyebrow={code}
        title={name}
        subtitle={patientMode && patient ? null : shellSubtitle}
        context={
          patientMode && patient && staysOn ? (
            <AdmissionPicker
              admissions={orderedAdmissions}
              selected={selectedAdmission}
              onSelect={openAdmission}
              onNew={has(CAPABILITIES.EDIT_PATIENT) ? () => setNewAdmissionOpen(true) : null}
              t={t}
              fmtDate={fmtDate}
            />
          ) : null
        }
        status={
          <>
            {/* The same status badge on every record (active, discharged, completed). */}
            <StatusBadge tone={statusTone(shellStatus)}>{t(shellStatus)}</StatusBadge>
            {record?.resistance && <StatusBadge tone="danger">{record.resistance}</StatusBadge>}
            {patient && (
              <ClinicalRiskFlags
                rows={riskFlagRows[String(patient.recordId)] || riskFlagRows[String(patient.id)] || []}
                language={language}
                compact
                named
                onSelect={openClinicalScales}
              />
            )}
          </>
        }
        recordNavigation={recordNavigation as RecordNavigation}
        headerActions={
          selectedAdmission || !patientMode ? (
            <>
            <ExportMenu onPrint={()=>window.print()} items={[...(record ? [{id:'episode-report',kind:'print',label:t('clinicalRecords.episodeReport'),onClick:printEpisodeReport}] : []),{id:'json',kind:'data',label:'JSON',onClick:() =>
                downloadRecordJson(
                  {
                    patient,
                    admission: selectedAdmission,
                    record,
                    episodes: admissionEpisodes,
                    admissions,
                  },
                  { filename: record?.id || code },
                )}]} />
            </>
          ) : null
        }
        tabs={tabs}
        activeTab={activeTab}
        renderTab={renderTab}
        onTabChange={setTab}
        onBack={goBack}
        backLabel={
          patientMode ? t('clinicalRecords.backToPatients') : t('clinicalRecords.backToSurveillance')
        }
      >
        {/* No admission: one frame, sections one under the other (details, one line + button, the
            notifiable reports and what lies outside admissions), never an empty page. */}
        {patientMode && !selectedAdmission && patient && (
          <div className="patient-no-admission-view">
          {/* The same two cards as a patient with an admission: the patient on the left, the admission on the right. */}
          <div className="record-summary-grid">
          <PatientDetailsSection
            compact
            title={t('patient')}
            stayFields={patient?.department ? [[translate('copy.clinicalRecordCopy.currentDepartment', language === 'el' ? 'el' : 'en'), patient.department]] : null}
            patient={patient}
            tenantId={tenant?.id}
            isDemo={isDemo}
            departments={departments}
            t={t}
            language={language}
            fmtDate={fmtDate}
            onChanged={() => load()}
            onDeleted={goBack}
          />
          <section className="clinical-panel patient-summary-card record-summary-card">
            <SectionHeader title={t('clinicalRecords.admission')} />
          <PatientWithoutAdmission
            patient={patient}
            tenantId={tenant?.id}
            isDemo={isDemo}
            canAdmit={has(CAPABILITIES.EDIT_PATIENT)}
            onNewAdmission={() => setNewAdmissionOpen(true)}
            episodesCount={outsideEpisodes.length}
            samplesCount={outsideSamples.length}
            t={t}
          />
          </section>
          </div>
          <EpisodeFormsTab ctx={formsCtx} forms={forms} withoutAdmission />
          {outsideSection}
          </div>
        )}
        {renderTab(activeTab)}
        {createOpen && (
          <NewSurveillanceFlow
            patient={patient}
            patients={patients}
            onPatientsChange={setPatients}
            sample={sampleToLink}
            sampleOptions={(patientMode ? admissionSamples : recordSamples).filter(item => !(item.surveillanceCase || item.surveillanceCaseId))}
            onClose={() => {
              setCreateOpen(false)
              setSampleToLink(null)
              void load(selectedEpisodeId)
            }}
            onCreate={createEpisode}
          />
        )}
      </EntityRecordShell>
      {newAdmissionOpen && patient && (
        <NewAdmissionDialog
          patient={patient}
          activeAdmission={admissions.find(row => row.status === 'active') || null}
          tenantId={tenant?.id}
          isDemo={isDemo}
          departments={departments}
          t={t}
          onClose={() => setNewAdmissionOpen(false)}
          onAdmitted={async (row, discharged) => {
            setNewAdmissionOpen(false)
            if (isDemo)
              setAdmissions(list => [
                row,
                ...list.map(item => (discharged && item.id === discharged.id ? discharged : item)),
              ])
            else await load()
            openAdmission(row.id)
          }}
        />
      )}
    </Page>
  )
}
