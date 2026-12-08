import { useEffect, useState } from 'react'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { FormGrid } from '../../design-system/FormCard'
import { Field } from '../../design-system/Field'
import { ChoiceField } from '../../design-system/ChoiceField'
import { ChoiceChips } from '../../design-system/ChoiceChips'
import { CheckboxField } from '../../design-system/CheckboxField'
import { ManualDateField } from '../../design-system/ManualDateField'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { hospitalToday } from '../../core/dates/hospitalDate'
import {
  ACCESS_END_LABELS, ACCESS_LABELS, ACCESS_SIGN_LABELS, ACCESS_TYPES, BSI_SOURCE_LABELS, END_REASON_LABELS, EVENT_LABELS, SCHEDULE_LABELS, WEEKDAY_LABELS,
  accessOn, censusCounts, censusTotal, firstWorkingDays, fullName, monthOf,
  type DialysisAccessType, type DialysisBsiSource, type DialysisCensusCounts, type DialysisEvent, type DialysisEventKind, type DialysisPatient, type DialysisSchedule, type DialysisState,
} from './dialysisModel'
import { addDialysisAccess, addDialysisEvent, enrollDialysisCandidates, loadDialysisUnitCandidates, registerDialysisPatient, reviewDialysisEvent, saveDialysisCensus, updateDialysisPatient, type DialysisPatientDraft, type DialysisUnitCandidate } from './dialysisService'
import { fmtDay } from './DialysisViews'

type Label = { el: string, en: string }
const choices = <K extends string>(labels: Readonly<Record<K, Label>>, en: boolean) => (Object.keys(labels) as K[]).map(value => ({ value, label: en ? labels[value].en : labels[value].el }))
const SHIFTS = [1, 2, 3, 4]
interface DialogBase { organizationId?: string | null, en: boolean, onClose: () => void, onSaved: () => void }

// Νέος ασθενής στο πρόγραμμα: στοιχεία, πρόγραμμα (ημέρες, βάρδια, θέση, μηχάνημα) και η προσπέλαση που έχει σήμερα.
export function DialysisPatientDialog({ organizationId, en, onClose, onSaved, departments }: DialogBase & { departments: Array<{ id: string, name: string }> }) {
  const { notify, notifyError } = useFeedback()
  const today = hospitalToday()
  const [draft, setDraft] = useState<DialysisPatientDraft>({ firstName: '', lastName: '', startedOn: today, schedule: 'mwf', scheduleDays: [1, 3, 5], shift: 1, dedicatedMachine: false, hbsagPositive: false, accessType: 'avf', departmentId: departments[0]?.id || null })
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<DialysisPatientDraft>) => setDraft(current => ({ ...current, ...patch }))
  const ready = draft.firstName.trim() && draft.lastName.trim() && draft.startedOn && (draft.schedule !== 'other' || draft.scheduleDays.length > 0)
  async function save() {
    if (!ready || saving) return
    setSaving(true)
    try { await registerDialysisPatient(organizationId, draft); notify(en ? 'The patient joined the programme.' : 'Ο ασθενής μπήκε στο πρόγραμμα.', 'success'); onSaved() }
    catch (error) { notifyError(error, 'save', { operation: 'dialysis_register_patient' }) }
    finally { setSaving(false) }
  }
  return <ObserverDialog width="wide" title={en ? 'New dialysis patient' : 'Νέος ασθενής αιμοκάθαρσης'} subtitle={en ? 'Gets a code (ΑΙΜ-…) without an admission.' : 'Παίρνει κωδικό (ΑΙΜ-…) χωρίς νοσηλεία.'} onClose={onClose} footer={<DialogActions onSave={save} disabled={!ready || saving} />}>
    <FormGrid columns={3}>
      <Field label={en ? 'Surname' : 'Επώνυμο'} required><input autoFocus value={draft.lastName} onChange={e => set({ lastName: e.target.value })} /></Field>
      <Field label={en ? 'First name' : 'Όνομα'} required><input value={draft.firstName} onChange={e => set({ firstName: e.target.value })} /></Field>
      <ManualDateField label={en ? 'Date of birth' : 'Ημερομηνία γέννησης'} optional value={draft.dateOfBirth || ''} onChange={value => set({ dateOfBirth: value })} />
      <ManualDateField label={en ? 'In the programme since' : 'Στο πρόγραμμα από'} required value={draft.startedOn} onChange={value => set({ startedOn: value })} />
      <ChoiceField label={en ? 'Days' : 'Ημέρες'} value={draft.schedule} options={choices(SCHEDULE_LABELS, en)} onChange={value => set({ schedule: value as DialysisSchedule })} />
      <ChoiceField label={en ? 'Shift' : 'Βάρδια'} value={String(draft.shift)} options={SHIFTS.map(n => ({ value: String(n), label: `${en ? 'Shift' : 'Βάρδια'} ${n}` }))} onChange={value => set({ shift: Number(value) || 1 })} />
    </FormGrid>
    {draft.schedule === 'other' && <ChoiceChips label={en ? 'Days of the week' : 'Ημέρες της εβδομάδας'} required options={WEEKDAY_LABELS.map((day, index) => ({ value: String(index + 1), label: en ? day.en : day.el }))} selected={draft.scheduleDays.map(String)} onToggle={value => set({ scheduleDays: draft.scheduleDays.includes(Number(value)) ? draft.scheduleDays.filter(day => day !== Number(value)) : [...draft.scheduleDays, Number(value)].sort() })} />}
    <FormGrid columns={3}>
      <Field label={en ? 'Station' : 'Θέση'}><input value={draft.station || ''} onChange={e => set({ station: e.target.value })} /></Field>
      <Field label={en ? 'Machine' : 'Μηχάνημα'}><input value={draft.machine || ''} onChange={e => set({ machine: e.target.value })} /></Field>
      {departments.length > 1 ? <ChoiceField label={en ? 'Unit' : 'Μονάδα'} value={draft.departmentId || ''} options={departments.map(row => ({ value: row.id, label: row.name }))} onChange={value => set({ departmentId: value || null })} /> : <span />}
      <ChoiceField label={en ? 'Current access' : 'Τρέχουσα προσπέλαση'} value={draft.accessType} options={choices(ACCESS_LABELS, en)} onChange={value => set({ accessType: value as DialysisAccessType })} />
      <Field label={en ? 'Access site' : 'Θέση προσπέλασης'}><input value={draft.accessSite || ''} placeholder={en ? 'e.g. left forearm' : 'π.χ. αριστερό αντιβράχιο'} onChange={e => set({ accessSite: e.target.value })} /></Field>
      <ManualDateField label={en ? 'Access since' : 'Προσπέλαση από'} optional value={draft.accessPlacedOn || ''} onChange={value => set({ accessPlacedOn: value })} />
    </FormGrid>
    <div className="dialysis-dialog-flags">
      <CheckboxField label={en ? 'HBsAg positive' : 'HBsAg θετικός'} checked={draft.hbsagPositive} onChange={value => set({ hbsagPositive: value, dedicatedMachine: value || draft.dedicatedMachine })} />
      <CheckboxField label={en ? 'Dedicated machine' : 'Αποκλειστικό μηχάνημα'} checked={draft.dedicatedMachine} onChange={value => set({ dedicatedMachine: value })} />
    </div>
  </ObserverDialog>
}

// Αλλαγή προγράμματος ή λήξη συμμετοχής.
export function DialysisScheduleDialog({ organizationId, en, onClose, onSaved, patient }: DialogBase & { patient: DialysisPatient }) {
  const { notify, notifyError } = useFeedback()
  const [draft, setDraft] = useState({ schedule: patient.schedule, scheduleDays: patient.scheduleDays, shift: patient.shift, station: patient.station || '', machine: patient.machine || '', dedicatedMachine: patient.dedicatedMachine, hbsagPositive: patient.hbsagPositive, ending: false, endedOn: hospitalToday(), endReason: '' })
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<typeof draft>) => setDraft(current => ({ ...current, ...patch }))
  const ready = !draft.ending || (draft.endedOn && draft.endReason)
  async function save() {
    if (!ready || saving) return
    setSaving(true)
    try {
      const { ending, endedOn, endReason, ...rest } = draft
      await updateDialysisPatient(organizationId, patient.id, ending ? { ...rest, status: 'ended', endedOn, endReason } : rest)
      notify(en ? 'Saved.' : 'Αποθηκεύτηκε.', 'success'); onSaved()
    } catch (error) { notifyError(error, 'save', { operation: 'dialysis_patient_update' }) }
    finally { setSaving(false) }
  }
  return <ObserverDialog title={`${en ? 'Programme' : 'Πρόγραμμα'} · ${fullName(patient)}`} onClose={onClose} footer={<DialogActions onSave={save} disabled={!ready || saving} />}>
    <FormGrid columns={2}>
      <ChoiceField label={en ? 'Days' : 'Ημέρες'} value={draft.schedule} options={choices(SCHEDULE_LABELS, en)} onChange={value => set({ schedule: value as DialysisSchedule })} />
      <ChoiceField label={en ? 'Shift' : 'Βάρδια'} value={String(draft.shift)} options={SHIFTS.map(n => ({ value: String(n), label: `${en ? 'Shift' : 'Βάρδια'} ${n}` }))} onChange={value => set({ shift: Number(value) || 1 })} />
      <Field label={en ? 'Station' : 'Θέση'}><input value={draft.station} onChange={e => set({ station: e.target.value })} /></Field>
      <Field label={en ? 'Machine' : 'Μηχάνημα'}><input value={draft.machine} onChange={e => set({ machine: e.target.value })} /></Field>
    </FormGrid>
    {draft.schedule === 'other' && <ChoiceChips label={en ? 'Days of the week' : 'Ημέρες της εβδομάδας'} options={WEEKDAY_LABELS.map((day, index) => ({ value: String(index + 1), label: en ? day.en : day.el }))} selected={draft.scheduleDays.map(String)} onToggle={value => set({ scheduleDays: draft.scheduleDays.includes(Number(value)) ? draft.scheduleDays.filter(day => day !== Number(value)) : [...draft.scheduleDays, Number(value)].sort() })} />}
    <div className="dialysis-dialog-flags">
      <CheckboxField label={en ? 'HBsAg positive' : 'HBsAg θετικός'} checked={draft.hbsagPositive} onChange={value => set({ hbsagPositive: value })} />
      <CheckboxField label={en ? 'Dedicated machine' : 'Αποκλειστικό μηχάνημα'} checked={draft.dedicatedMachine} onChange={value => set({ dedicatedMachine: value })} />
      <CheckboxField label={en ? 'Leaves the programme' : 'Βγαίνει από το πρόγραμμα'} checked={draft.ending} onChange={value => set({ ending: value })} />
    </div>
    {draft.ending && <FormGrid columns={2}>
      <ManualDateField label={en ? 'Date' : 'Ημερομηνία'} required value={draft.endedOn} onChange={value => set({ endedOn: value })} />
      <ChoiceField label={en ? 'Reason' : 'Λόγος'} required value={draft.endReason} options={choices(END_REASON_LABELS, en)} onChange={value => set({ endReason: String(value) })} />
    </FormGrid>}
  </ObserverDialog>
}

// Νέα προσπέλαση: η τρέχουσα κλείνει την ίδια ημέρα.
export function DialysisAccessDialog({ organizationId, en, onClose, onSaved, patient, state }: DialogBase & { patient: DialysisPatient, state: DialysisState }) {
  const { notify, notifyError } = useFeedback()
  const current = accessOn(state.accesses, patient.id)
  const [draft, setDraft] = useState({ accessType: (current?.accessType === 'avf' ? 'tunneled_cvc' : 'avf') as DialysisAccessType, site: '', placedOn: hospitalToday(), previousEndReason: 'replaced' })
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<typeof draft>) => setDraft(value => ({ ...value, ...patch }))
  async function save() {
    if (!draft.placedOn || saving) return
    setSaving(true)
    try { await addDialysisAccess(organizationId, patient.id, draft); notify(en ? 'Access saved.' : 'Η προσπέλαση αποθηκεύτηκε.', 'success'); onSaved() }
    catch (error) { notifyError(error, 'save', { operation: 'dialysis_access' }) }
    finally { setSaving(false) }
  }
  return <ObserverDialog title={`${en ? 'New access' : 'Νέα προσπέλαση'} · ${fullName(patient)}`} onClose={onClose} footer={<DialogActions onSave={save} disabled={!draft.placedOn || saving} />}>
    <FormGrid columns={2}>
      <ChoiceField label={en ? 'Type' : 'Τύπος'} value={draft.accessType} options={choices(ACCESS_LABELS, en)} onChange={value => set({ accessType: value as DialysisAccessType })} />
      <ManualDateField label={en ? 'Since' : 'Από'} required value={draft.placedOn} onChange={value => set({ placedOn: value })} />
      <Field label={en ? 'Site' : 'Θέση'}><input value={draft.site} placeholder={en ? 'e.g. right internal jugular' : 'π.χ. δεξιά έσω σφαγίτιδα'} onChange={e => set({ site: e.target.value })} /></Field>
      {current && <ChoiceField label={en ? `Why the ${ACCESS_LABELS[current.accessType].en.toLowerCase()} ends` : `Γιατί κλείνει: ${ACCESS_LABELS[current.accessType].el.toLowerCase()}`} value={draft.previousEndReason} options={choices(ACCESS_END_LABELS, en)} onChange={value => set({ previousEndReason: String(value) })} />}
    </FormGrid>
  </ObserverDialog>
}

// Νέο συμβάν: ο ασθενής (ή ο δοσμένος), η ημερομηνία, το είδος και ό,τι χρειάζεται κάθε είδος.
export function DialysisEventDialog({ organizationId, en, onClose, onSaved, state, patientId, kind }: DialogBase & { state: DialysisState, patientId?: string, kind?: DialysisEventKind }) {
  const { notify, notifyError } = useFeedback()
  const [draft, setDraft] = useState({ dialysisPatientId: patientId || '', eventDate: hospitalToday(), kind: kind || 'iv_antimicrobial' as DialysisEventKind, organism: '', antimicrobial: '', bsiSource: '' as DialysisBsiSource | '', accessSigns: [] as string[], notes: '' })
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<typeof draft>) => setDraft(value => ({ ...value, ...patch }))
  const ready = draft.dialysisPatientId && draft.eventDate && (draft.kind !== 'access_signs' || draft.accessSigns.length > 0) && (draft.kind !== 'positive_blood_culture' || draft.bsiSource)
  async function save() {
    if (!ready || saving) return
    setSaving(true)
    try {
      const accessType = accessOn(state.accesses, draft.dialysisPatientId, draft.eventDate)?.accessType || 'other'
      await addDialysisEvent(organizationId, { ...draft, accessType, bsiSource: draft.kind === 'positive_blood_culture' ? draft.bsiSource || null : null, accessSigns: draft.kind === 'access_signs' ? draft.accessSigns : [] })
      notify(en ? 'Event saved.' : 'Το συμβάν αποθηκεύτηκε.', 'success'); onSaved()
    } catch (error) { notifyError(error, 'save', { operation: 'dialysis_event' }) }
    finally { setSaving(false) }
  }
  const patients = state.patients.filter(row => row.status === 'active' || row.id === patientId)
  return <ObserverDialog title={en ? 'New dialysis event' : 'Νέο συμβάν αιμοκάθαρσης'} subtitle={en ? 'CDC/NHSN Dialysis Event.' : 'Συμβάν αιμοκάθαρσης κατά CDC/NHSN.'} onClose={onClose} footer={<DialogActions onSave={save} disabled={!ready || saving} />}>
    <FormGrid columns={2}>
      <SearchableSelect label={en ? 'Patient' : 'Ασθενής'} required value={draft.dialysisPatientId} options={patients.map(row => ({ value: row.id, label: `${fullName(row)} · ${row.code}` }))} onChange={value => set({ dialysisPatientId: String(value) })} placeholder={en ? 'Search…' : 'Αναζήτηση…'} />
      <ManualDateField label={en ? 'Date' : 'Ημερομηνία'} required value={draft.eventDate} onChange={value => set({ eventDate: value })} />
      <ChoiceField label={en ? 'Event' : 'Συμβάν'} value={draft.kind} options={choices(EVENT_LABELS, en)} onChange={value => set({ kind: value as DialysisEventKind })} />
      {draft.kind === 'iv_antimicrobial' && <Field label={en ? 'Antimicrobial' : 'Αντιβιοτικό'}><input value={draft.antimicrobial} onChange={e => set({ antimicrobial: e.target.value })} /></Field>}
      {draft.kind === 'positive_blood_culture' && <Field label={en ? 'Organism' : 'Μικροοργανισμός'}><input value={draft.organism} onChange={e => set({ organism: e.target.value })} /></Field>}
      {draft.kind === 'positive_blood_culture' && <ChoiceField label={en ? 'Source of the infection' : 'Πηγή της λοίμωξης'} required value={draft.bsiSource} options={choices(BSI_SOURCE_LABELS, en)} onChange={value => set({ bsiSource: value as DialysisBsiSource })} />}
    </FormGrid>
    {draft.kind === 'access_signs' && <ChoiceChips label={en ? 'Signs at the access' : 'Σημεία στην προσπέλαση'} required options={choices(ACCESS_SIGN_LABELS, en)} selected={draft.accessSigns} onToggle={value => set({ accessSigns: draft.accessSigns.includes(value) ? draft.accessSigns.filter(item => item !== value) : [...draft.accessSigns, value] })} />}
    <Field label={en ? 'Notes' : 'Σημειώσεις'}><textarea rows={2} value={draft.notes} onChange={e => set({ notes: e.target.value })} /></Field>
  </ObserverDialog>
}

// Πρόταση από το Εργαστήριο: επιβεβαίωση με την πηγή της λοίμωξης.
export function DialysisReviewDialog({ organizationId, en, onClose, onSaved, event, patient }: DialogBase & { event: DialysisEvent, patient?: DialysisPatient }) {
  const { notify, notifyError } = useFeedback()
  const [source, setSource] = useState<DialysisBsiSource | ''>(event.bsiSource || '')
  const [saving, setSaving] = useState(false)
  async function save() {
    if (!source || saving) return
    setSaving(true)
    try { await reviewDialysisEvent(organizationId, event.id, { status: 'confirmed', bsiSource: source }); notify(en ? 'Event confirmed.' : 'Το συμβάν επιβεβαιώθηκε.', 'success'); onSaved() }
    catch (error) { notifyError(error, 'save', { operation: 'dialysis_event_review' }) }
    finally { setSaving(false) }
  }
  return <ObserverDialog width="compact" title={en ? 'Confirm the event' : 'Επιβεβαίωση συμβάντος'} subtitle={[patient ? fullName(patient) : '', event.organism].filter(Boolean).join(' · ')} onClose={onClose} footer={<DialogActions onSave={save} saveLabel={en ? 'Confirm' : 'Επιβεβαίωση'} disabled={!source || saving} />}>
    <ChoiceField label={en ? 'Source of the infection' : 'Πηγή της λοίμωξης'} required value={source} options={choices(BSI_SOURCE_LABELS, en)} onChange={value => setSource(value as DialysisBsiSource)} />
    <p className="dialysis-dialog-note">{en ? 'Contamination does not count as a bloodstream infection. An uncertain source counts as access-related.' : 'Η επιμόλυνση δεν μετρά ως λοίμωξη αίματος. Η αβέβαιη πηγή μετρά ως λοίμωξη από την προσπέλαση.'}</p>
  </ObserverDialog>
}

// Μηνιαία μέτρηση: προτείνεται από τις τρέχουσες προσπελάσεις· ο χρήστης τη διορθώνει αν χρειάζεται.
export function DialysisCensusDialog({ organizationId, en, onClose, onSaved, state, month }: DialogBase & { state: DialysisState, month?: string }) {
  const { notify, notifyError } = useFeedback()
  const today = hospitalToday()
  const target = month || monthOf(today)
  const existing = state.census.find(row => row.month === target)
  const defaultDay = existing?.censusDate || (firstWorkingDays(target).find(day => day >= today) || today)
  const [date, setDate] = useState(defaultDay)
  const [counts, setCounts] = useState<DialysisCensusCounts>(() => existing ? { avf: existing.avf, avg: existing.avg, tunneled_cvc: existing.tunneled_cvc, nontunneled_cvc: existing.nontunneled_cvc, other: existing.other } : censusCounts(state, date > today ? today : date))
  const [saving, setSaving] = useState(false)
  async function save() {
    if (!date || saving) return
    setSaving(true)
    try { await saveDialysisCensus(organizationId, monthOf(date), date, counts); notify(en ? 'Census saved.' : 'Η μέτρηση αποθηκεύτηκε.', 'success'); onSaved() }
    catch (error) { notifyError(error, 'save', { operation: 'dialysis_census' }) }
    finally { setSaving(false) }
  }
  return <ObserverDialog title={en ? 'Monthly census' : 'Μηνιαία μέτρηση'} subtitle={en ? 'Chronic patients by access type, on the first 2 working days of the month.' : 'Χρόνιοι ασθενείς ανά τύπο προσπέλασης, στις 2 πρώτες εργάσιμες του μήνα.'} onClose={onClose} footer={<DialogActions onSave={save} disabled={!date || saving} />}>
    <FormGrid columns={3}>
      <ManualDateField label={en ? 'Census date' : 'Ημερομηνία μέτρησης'} required value={date} onChange={value => { setDate(value); if (!existing && value && value <= today) setCounts(censusCounts(state, value)) }} />
      {ACCESS_TYPES.map(type => <Field key={type} label={en ? ACCESS_LABELS[type].en : ACCESS_LABELS[type].el}><input type="number" min={0} value={counts[type]} onChange={e => setCounts(current => ({ ...current, [type]: Math.max(0, Number(e.target.value) || 0) }))} /></Field>)}
    </FormGrid>
    <p className="dialysis-dialog-note">{en ? `Total: ${censusTotal(counts)} patients. Filled in from the current accesses; correct it if needed.` : `Σύνολο: ${censusTotal(counts)} ασθενείς. Συμπληρώθηκε από τις τρέχουσες προσπελάσεις· διορθώστε αν χρειάζεται.`}</p>
  </ObserverDialog>
}

// «Προσθήκη από το τμήμα»: οι ασθενείς με καταγραφή στη μονάδα τους τελευταίους 3 μήνες που δεν είναι στο πρόγραμμα.
// Μπαίνουν με την καρτέλα που έχουν ήδη· ημέρες και βάρδια για όλους μαζί (αλλάζουν μετά στον καθένα).
export function DialysisUnitImportDialog({ organizationId, en, onClose, onSaved, departments }: DialogBase & { departments: Array<{ id: string, name: string }> }) {
  const { notify, notifyError } = useFeedback()
  const [rows, setRows] = useState<DialysisUnitCandidate[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [plan, setPlan] = useState<{ schedule: DialysisSchedule, shift: number }>({ schedule: 'mwf', shift: 1 })
  const [departmentId, setDepartmentId] = useState(departments[0]?.id || '')
  const [saving, setSaving] = useState(false)
  useEffect(() => { loadDialysisUnitCandidates(organizationId).then(list => { setRows(list); setPicked(list.map(row => row.patientId)) }).catch(error => { setRows([]); notifyError(error, 'load', { operation: 'dialysis_unit_candidates' }) }) }, [organizationId, notifyError])
  const toggle = (id: string) => setPicked(list => list.includes(id) ? list.filter(item => item !== id) : [...list, id])
  const all = Boolean(rows?.length) && picked.length === rows?.length
  async function save() {
    if (!rows || !picked.length) return
    setSaving(true)
    try {
      const { added, failed } = await enrollDialysisCandidates(organizationId, departmentId || null, rows.filter(row => picked.includes(row.patientId)), plan)
      notify(failed ? (en ? `${added} added, ${failed} could not be added.` : `Προστέθηκαν ${added}· ${failed} δεν προστέθηκαν.`) : (en ? `${added} patients added to the programme.` : `Προστέθηκαν ${added} ασθενείς στο πρόγραμμα.`), failed ? 'warning' : 'success')
      onSaved()
    } catch (error) { notifyError(error, 'save', { operation: 'dialysis_unit_import' }) }
    finally { setSaving(false) }
  }
  return <ObserverDialog width="wide" title={en ? 'Add from the unit' : 'Προσθήκη από το τμήμα'} subtitle={en ? 'Patients recorded in the dialysis unit in the last 3 months who are not in the programme yet. They keep their existing record.' : 'Ασθενείς με καταγραφή στη μονάδα τους τελευταίους 3 μήνες που δεν είναι ακόμα στο πρόγραμμα. Κρατούν την καρτέλα που έχουν.'} onClose={onClose}
    footer={<DialogActions onSave={save} saveLabel={en ? `Add ${picked.length}` : `Προσθήκη ${picked.length}`} disabled={!picked.length || saving} />}>
    {!rows ? <p className="dialysis-dialog-note">{en ? 'Loading…' : 'Φόρτωση…'}</p> : !rows.length ? <p className="dialysis-dialog-note">{en ? 'No patients of the unit are waiting to be added.' : 'Δεν υπάρχουν ασθενείς της μονάδας που περιμένουν να προστεθούν.'}</p> : <>
      <FormGrid>
        <ChoiceField label={en ? 'Days' : 'Ημέρες'} value={plan.schedule} options={choices(SCHEDULE_LABELS, en).filter(option => option.value !== 'other')} onChange={value => setPlan(current => ({ ...current, schedule: value as DialysisSchedule }))} />
        <ChoiceField label={en ? 'Shift' : 'Βάρδια'} value={String(plan.shift)} options={SHIFTS.map(n => ({ value: String(n), label: `${en ? 'Shift' : 'Βάρδια'} ${n}` }))} onChange={value => setPlan(current => ({ ...current, shift: Number(value) || 1 }))} />
        {departments.length > 1 && <ChoiceField label={en ? 'Unit' : 'Μονάδα'} value={departmentId} options={departments.map(row => ({ value: row.id, label: row.name }))} onChange={value => setDepartmentId(String(value))} />}
      </FormGrid>
      <p className="dialysis-dialog-note">{en ? 'Days and shift apply to everyone; change them later per patient. Add the vascular access from each patient’s card.' : 'Ημέρες και βάρδια ισχύουν για όλους· αλλάζουν μετά στον καθένα. Την αγγειακή προσπέλαση τη βάζετε από την καρτέλα του κάθε ασθενή.'}</p>
      <div className="dialysis-import-list">
        <CheckboxField label={en ? `All (${rows.length})` : `Όλοι (${rows.length})`} checked={all} onChange={value => setPicked(value ? rows.map(row => row.patientId) : [])} />
        {rows.map(row => <CheckboxField key={row.patientId} checked={picked.includes(row.patientId)} onChange={() => toggle(row.patientId)}
          label={`${row.lastName} ${row.firstName} · ${row.code}`} hint={`${en ? 'Last record' : 'Τελευταία καταγραφή'} ${fmtDay(row.lastSeen)} · ${row.visits} ${en ? (row.visits === 1 ? 'record' : 'records') : (row.visits === 1 ? 'καταγραφή' : 'καταγραφές')}${row.openNow ? (en ? ' · open' : ' · ανοιχτή') : ''}`} />)}
      </div>
    </>}
  </ObserverDialog>
}
