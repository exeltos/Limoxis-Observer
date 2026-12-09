import './dialysis.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Activity, CalendarCheck, ListPlus, Plus, ShieldAlert, TriangleAlert, Users } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { Button } from '../../design-system/Button'
import { CanonicalTabs } from '../../design-system/CanonicalTabs'
import { ObserverDialog } from '../../design-system/ObserverDialog'
import { TableSkeleton } from '../../design-system/LoadingSkeleton'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { CAPABILITIES, can } from '../../core/permissions/roles'
import { emptyDialysisState, fullName, type DialysisEvent, type DialysisEventKind, type DialysisPatient, type DialysisState } from './dialysisModel'
import { loadDialysisDepartments, loadDialysisState, loadDialysisUnitChoices, markDialysisSession, reviewDialysisEvent, setDialysisUnit, suggestedDialysisUnit, type DialysisUnitChoice as UnitRow } from './dialysisService'
import { DialysisUnitChoice, LATER } from './DialysisUnitChoice'
import { DialysisEvents, DialysisIndicators, DialysisPatientCard, DialysisPatients, DialysisToday } from './DialysisViews'
import { DialysisAccessDialog, DialysisCensusDialog, DialysisEventDialog, DialysisPatientDialog, DialysisReviewDialog, DialysisScheduleDialog, DialysisUnitImportDialog } from './DialysisDialogs'

type DialogState =
  | { kind: 'patient' }
  | { kind: 'card', patientId: string }
  | { kind: 'schedule', patientId: string }
  | { kind: 'access', patientId: string }
  | { kind: 'event', patientId?: string, eventKind?: DialysisEventKind }
  | { kind: 'review', event: DialysisEvent }
  | { kind: 'census', month?: string }
  | { kind: 'unit' }
  | { kind: 'import' }
  | null

// Αιμοκάθαρση: τέσσερις καρτέλες. «Σήμερα» (οι συνεδρίες της ημέρας: Έγινε / Απουσία), «Ασθενείς & προσπελάσεις»
// (το πρόγραμμα και το ιστορικό αγγειακής προσπέλασης), «Συμβάντα αιμοκάθαρσης» (CDC/NHSN, με τις προτάσεις του
// Εργαστηρίου) και «Δείκτες» (ανά 100 μήνες-ασθενή, από τη μηνιαία μέτρηση).
export function DialysisPage() {
  const { language } = useLanguage()
  const en = language === 'en'
  const { notify, notifyError, confirm } = useFeedback()
  const { role, membership, tenant } = useTenant()
  const addOns = useMemo(() => membership?.capabilities ?? [], [membership?.capabilities])
  const custom = useMemo(() => membership?.customCapabilities ?? [], [membership?.customCapabilities])
  const canManage = can(role, CAPABILITIES.MANAGE_DIALYSIS, addOns, custom)
  const canRecord = canManage || can(role, CAPABILITIES.RECORD_DIALYSIS, addOns, custom)
  const canSetUnit = can(role, CAPABILITIES.MANAGE_LIBRARIES, addOns, custom)
  const rights = useMemo(() => ({ canRecord, canManage }), [canRecord, canManage])
  const organizationId = tenant?.id
  const [state, setState] = useState<DialysisState>(emptyDialysisState)
  const [departments, setDepartments] = useState<Array<{ id: string, name: string }> | null>(null)
  const [unitLater, setUnitLater] = useState(false)
  const [loading, setLoading] = useState(true)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [params, setParams] = useSearchParams()
  const suggested = state.events.filter(row => row.status === 'suggested').length
  const tabs = [
    { value: 'today', label: en ? 'Today' : 'Σήμερα', icon: CalendarCheck },
    { value: 'patients', label: en ? 'Patients & accesses' : 'Ασθενείς & προσπελάσεις', icon: Users },
    { value: 'events', label: en ? 'Dialysis events' : 'Συμβάντα αιμοκάθαρσης', icon: ShieldAlert, count: suggested || null, countTitle: en ? 'To review' : 'Προς έλεγχο' },
    { value: 'indicators', label: en ? 'Indicators' : 'Δείκτες', icon: Activity },
  ]
  const tab = tabs.some(item => item.value === params.get('tab')) ? params.get('tab') as string : 'today'
  const setTab = (next: string) => setParams(current => { const copy = new URLSearchParams(current); copy.set('tab', next); return copy }, { replace: true })

  const reload = useCallback(async () => {
    try { setState(await loadDialysisState(organizationId)) }
    catch (error) { notifyError(error, 'load', { operation: 'dialysis_load' }) }
    finally { setLoading(false) }
  }, [organizationId, notifyError])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => { if (canRecord) loadDialysisDepartments(organizationId).then(setDepartments).catch(() => setDepartments(null)) }, [organizationId, canRecord])
  const saved = () => { setDialog(current => current && 'patientId' in current && current.kind !== 'event' && current.patientId ? { kind: 'card', patientId: current.patientId } : null); void reload() }
  const closeToCard = () => setDialog(current => current && 'patientId' in current && current.patientId && current.kind !== 'card' && current.kind !== 'event' ? { kind: 'card', patientId: current.patientId } : null)

  async function mark(patient: DialysisPatient, date: string, status: 'done' | 'missed') {
    try { await markDialysisSession(organizationId, patient, date, status); await reload() }
    catch (error) { notifyError(error, 'save', { operation: 'dialysis_session' }) }
  }
  async function dismiss(event: DialysisEvent) {
    if (!await confirm({ title: en ? 'Dismiss the event' : 'Απόρριψη συμβάντος', message: en ? 'The event will not count in the rates. It stays in the list of dismissed events.' : 'Το συμβάν δεν θα μετρά στους δείκτες. Μένει στα απορριφθέντα.', confirmLabel: en ? 'Dismiss' : 'Απόρριψη' })) return
    try { await reviewDialysisEvent(organizationId, event.id, { status: 'dismissed' }); notify(en ? 'Event dismissed.' : 'Το συμβάν απορρίφθηκε.', 'success'); await reload() }
    catch (error) { notifyError(error, 'save', { operation: 'dialysis_event_review' }) }
  }
  const openPatient = (patient: DialysisPatient) => setDialog({ kind: 'card', patientId: patient.id })
  const patientOf = (id?: string) => state.patients.find(row => row.id === id)
  const base = { organizationId, en, onSaved: saved }

  const action = !canRecord ? null
    : tab === 'events' ? <Button onClick={() => setDialog({ kind: 'event' })}><Plus size={16} />{en ? 'Event' : 'Συμβάν'}</Button>
      : tab === 'indicators' ? null
        : <>{tab === 'patients' && Boolean(departments?.length) && <Button variant="secondary" onClick={() => setDialog({ kind: 'import' })}><ListPlus size={16} />{en ? 'From the department' : 'Από το τμήμα'}</Button>}
          <Button onClick={() => setDialog({ kind: 'patient' })}><Plus size={16} />{en ? 'Patient' : 'Ασθενής'}</Button></>
  const cardPatient = dialog?.kind === 'card' ? patientOf(dialog.patientId) : undefined
  const dialogPatient = dialog && 'patientId' in dialog ? patientOf(dialog.patientId) : undefined

  return <Page fill className="registry-fill-page dialysis-page" title={en ? 'Dialysis' : 'Αιμοκάθαρση'} actions={action}>
    {/* Η ενότητα άνοιξε χωρίς να οριστεί ποιο τμήμα είναι η μονάδα (π.χ. «Αργότερα» στο Πακέτο λειτουργίας). */}
    {departments?.length === 0 && !unitLater && <p className="dialysis-notice" role="status"><TriangleAlert size={15} aria-hidden="true" />
      {canSetUnit ? (en ? 'Which department is the dialysis unit has not been set yet.' : 'Δεν έχει οριστεί ακόμα ποιο τμήμα είναι η μονάδα αιμοκάθαρσης.') : (en ? 'The Administrator has not yet set which department is the dialysis unit.' : 'Ο Διαχειριστής δεν έχει ορίσει ακόμα ποιο τμήμα είναι η μονάδα αιμοκάθαρσης.')}
      {canSetUnit && <Button variant="secondary" onClick={() => setDialog({ kind: 'unit' })}>{en ? 'Set the unit' : 'Ορισμός μονάδας'}</Button>}
      <Button variant="ghost" onClick={() => setUnitLater(true)}>{en ? 'Later' : 'Αργότερα'}</Button></p>}
    <CanonicalTabs items={tabs} value={tab} onChange={setTab} ariaLabel={en ? 'Dialysis' : 'Αιμοκάθαρση'} />
    <section className={`surface registry-workspace workspace-column workspace-fill dialysis-workspace dialysis-tab-${tab}`}>
      {loading ? <TableSkeleton /> : <>
        {tab === 'today' && <DialysisToday state={state} en={en} rights={rights} onMark={mark} onEvent={(patient, kind) => setDialog({ kind: 'event', patientId: patient.id, eventKind: kind })} onOpenPatient={openPatient} onAddPatient={canRecord ? () => setDialog({ kind: 'patient' }) : undefined} onImport={canRecord && departments?.length ? () => setDialog({ kind: 'import' }) : undefined} />}
        {tab === 'patients' && <DialysisPatients state={state} en={en} onOpenPatient={openPatient} />}
        {tab === 'events' && <DialysisEvents state={state} en={en} rights={rights} onReview={event => setDialog({ kind: 'review', event })} onDismiss={dismiss} onOpenPatient={openPatient} />}
        {tab === 'indicators' && <DialysisIndicators state={state} en={en} rights={rights} onCensus={month => setDialog({ kind: 'census', month })} />}
      </>}
    </section>
    {dialog?.kind === 'patient' && <DialysisPatientDialog {...base} departments={departments || []} onClose={() => setDialog(null)} />}
    {cardPatient && <ObserverDialog width="wide" title={`${fullName(cardPatient)} · ${cardPatient.code}`} subtitle={cardPatient.status === 'ended' ? (en ? 'Left the programme' : 'Εκτός προγράμματος') : undefined} onClose={() => setDialog(null)}
      headerActions={canRecord && cardPatient.status === 'active' ? <span className="dialysis-card-actions">
        <Button variant="secondary" onClick={() => setDialog({ kind: 'access', patientId: cardPatient.id })}>{en ? 'New access' : 'Νέα προσπέλαση'}</Button>
        <Button variant="secondary" onClick={() => setDialog({ kind: 'event', patientId: cardPatient.id })}>{en ? 'Event' : 'Συμβάν'}</Button>
        <Button variant="secondary" onClick={() => setDialog({ kind: 'schedule', patientId: cardPatient.id })}>{en ? 'Programme' : 'Πρόγραμμα'}</Button>
      </span> : null}>
      <DialysisPatientCard state={state} patient={cardPatient} en={en} />
    </ObserverDialog>}
    {dialog?.kind === 'schedule' && dialogPatient && <DialysisScheduleDialog {...base} patient={dialogPatient} onClose={closeToCard} />}
    {dialog?.kind === 'access' && dialogPatient && <DialysisAccessDialog {...base} patient={dialogPatient} state={state} onClose={closeToCard} />}
    {dialog?.kind === 'event' && <DialysisEventDialog {...base} state={state} patientId={dialog.patientId} kind={dialog.eventKind} onSaved={() => { setDialog(null); void reload() }} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'review' && <DialysisReviewDialog {...base} event={dialog.event} patient={patientOf(dialog.event.dialysisPatientId)} onSaved={() => { setDialog(null); void reload() }} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'import' && <DialysisUnitImportDialog {...base} departments={departments || []} onSaved={() => { setDialog(null); void reload() }} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'unit' && <DialysisUnitDialog organizationId={organizationId} en={en} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); loadDialysisDepartments(organizationId).then(setDepartments).catch(() => setDepartments(null)) }} />}
    {dialog?.kind === 'census' && <DialysisCensusDialog {...base} state={state} month={dialog.month} onSaved={() => { setDialog(null); void reload() }} onClose={() => setDialog(null)} />}
  </Page>
}

// «Ορισμός μονάδας»: ποιο τμήμα του νοσοκομείου είναι η μονάδα αιμοκάθαρσης (ή νέο τμήμα).
function DialysisUnitDialog({ organizationId, en, onClose, onSaved }: { organizationId?: string, en: boolean, onClose: () => void, onSaved: () => void }) {
  const { notify, notifyError } = useFeedback()
  const [rows, setRows] = useState<UnitRow[] | null>(null)
  const [unit, setUnit] = useState(LATER)
  const [saving, setSaving] = useState(false)
  useEffect(() => { loadDialysisUnitChoices(organizationId).then(list => { setRows(list); setUnit(suggestedDialysisUnit(list)?.id || LATER) }).catch(() => setRows([])) }, [organizationId])
  async function save() {
    if (unit === LATER) { onClose(); return }
    setSaving(true)
    try { await setDialysisUnit(organizationId, unit, en); notify(en ? 'The dialysis unit was set.' : 'Η μονάδα αιμοκάθαρσης ορίστηκε.', 'success'); onSaved() }
    catch (error) { notifyError(error, 'save', { operation: 'dialysis_unit' }) }
    finally { setSaving(false) }
  }
  return <ObserverDialog title={en ? 'Dialysis unit' : 'Μονάδα αιμοκάθαρσης'} subtitle={en ? 'Dialysis patients are recorded there, and its Head and users get access from it.' : 'Εκεί γράφονται οι ασθενείς αιμοκάθαρσης και από εκεί παίρνουν πρόσβαση ο Προϊστάμενος και οι χρήστες του.'} onClose={onClose}
    footer={<><Button variant="secondary" onClick={onClose}>{en ? 'Cancel' : 'Ακύρωση'}</Button><Button loading={saving} disabled={!rows || saving} onClick={save}>{en ? 'Save' : 'Αποθήκευση'}</Button></>}>
    {rows ? <DialysisUnitChoice rows={rows} value={unit} onChange={setUnit} en={en} /> : <TableSkeleton />}
  </ObserverDialog>
}
