import { useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, ClipboardList, Droplets, ListPlus, Pencil, Plus, UserX } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { RegistryTable } from '../../design-system/RegistryTable'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { RegistryEmptyState } from '../../design-system/RegistryEmptyState'
import { StatusBadge } from '../../design-system/StatusBadge'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { FilterBar, FilterSelect } from '../../design-system/FilterBar'
import { SegmentedControl } from '../../design-system/SegmentedControl'
import { PeriodStepper } from '../../design-system/PeriodStepper'
import { SectionHeader } from '../../design-system/SectionHeader'
import { ExportMenu } from '../../design-system/ExportMenu'
import { reportExports } from '../../core/export/reportDocument'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { departmentNameLabel, useDepartments } from '../management/useLibraries'
import {
  ACCESS_END_LABELS, ACCESS_SIGN_LABELS, ACCESS_TONES, ACCESS_TYPES, BSI_SOURCE_LABELS, EVENT_STATUS_LABELS, RATE_KEYS, RATE_LABELS, WEEKDAY_LABELS,
  accessLabel, accessOn, catheterShare, countedEvents, dayCounts, dayRows, eventLabel, firstWorkingDays, fullName, hasRealName, isoWeekday, patientName, shortLabel, missingCensusMonths, monthOf, rateRows, sameEventAs, scheduleLabel,
  type DialysisAccessType, type DialysisEvent, type DialysisEventKind, type DialysisPatient, type DialysisState,
} from './dialysisModel'

export interface DialysisAccessRights { canRecord: boolean, canManage: boolean }
export const fmtDay = (value?: string | null) => { if (!value) return '—'; const [y, m, d] = value.slice(0, 10).split('-'); return `${d}/${m}/${y}` }
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}
const addMonths = (month: string, months: number) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 10) }
const monthName = (month: string, en: boolean) => new Intl.DateTimeFormat(en ? 'en-GB' : 'el-GR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month.slice(0, 7)}-15T12:00:00Z`))
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const number = (value: number | null, en: boolean) => value == null ? '—' : new Intl.NumberFormat(en ? 'en-GB' : 'el-GR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)

export function AccessBadge({ type, en }: { type?: DialysisAccessType | null, en: boolean }) {
  if (!type) return <span className="dialysis-muted">—</span>
  return <StatusBadge tone={ACCESS_TONES[type]}>{accessLabel(type, en)}</StatusBadge>
}
// Νοσηλεύεται: ο ασθενής της μονάδας έχει ανοιχτή νοσηλεία σε τμήμα του νοσοκομείου (π.χ. ΜΕΘ).
export const inpatientLabel = (patient: DialysisPatient, en: boolean, departmentName: (name: string) => string = name => name) => patient.inpatient ? `${en ? 'Inpatient' : 'Νοσηλεύεται'}${patient.inpatient.department ? ` · ${departmentName(patient.inpatient.department)}` : ''}` : ''
const PatientCell = ({ patient, en, full = false }: { patient: DialysisPatient, en: boolean, full?: boolean }) => { const { departments } = useDepartments(); return <span className="dialysis-patient-cell">
  <strong>{full ? patientName(patient) : shortLabel(patient)}</strong>{hasRealName(patient) && <span className="dialysis-code">{patient.code}</span>}
  {patient.hbsagPositive && <StatusBadge tone="warning">HBsAg+</StatusBadge>}
  {patient.inpatient && <span title={`${en ? 'Admitted on' : 'Εισαγωγή στις'} ${fmtDay(patient.inpatient.since)}`}><StatusBadge tone="info">{inpatientLabel(patient, en, name => departmentNameLabel(departments, name, en ? 'en' : 'el'))}</StatusBadge></span>}
</span> }

// --- Σήμερα -----------------------------------------------------------------------------
export function DialysisToday({ state, en, rights, onMark, onEvent, onOpenPatient, onAddPatient, onImport }: { state: DialysisState, en: boolean, rights: DialysisAccessRights, onMark: (patient: DialysisPatient, date: string, status: 'done' | 'missed') => void, onEvent: (patient: DialysisPatient, kind: DialysisEventKind) => void, onOpenPatient: (patient: DialysisPatient) => void, onAddPatient?: () => void, onImport?: () => void }) {
  const today = hospitalToday()
  const [date, setDate] = useState(today)
  const [shift, setShift] = useState('all')
  const rows = useMemo(() => dayRows(state, date), [state, date])
  const shifts = [...new Set(rows.map(row => row.patient.shift))].sort()
  const shown = shift === 'all' ? rows : rows.filter(row => String(row.patient.shift) === shift)
  const { catheters, missed, suggested } = dayCounts(state, rows)
  // Χωρίς κανέναν ασθενή στο πρόγραμμα: το άδειο μήνυμα προσθέτει τον πρώτο, «Από το τμήμα» ή «Νέος ασθενής».
  const firstPatient = !state.patients.length && rights.canRecord
  const dayLabel = `${en ? WEEKDAY_LABELS[isoWeekday(date) - 1].en : WEEKDAY_LABELS[isoWeekday(date) - 1].el} ${fmtDay(date)}`
  return <>
    <FilterBar compact end={<RegistryTotals label={en ? 'Today' : 'Σήμερα'} items={[
      { key: 'sessions', always: true, value: rows.length, label: en ? 'sessions' : 'συνεδρίες' },
      { key: 'catheters', always: true, value: catheters, label: en ? 'with a catheter' : 'με καθετήρα', tone: catheters ? 'warning' : undefined },
      { key: 'suggested', always: true, value: suggested, label: en ? 'events to review' : 'συμβάντα προς έλεγχο', tone: suggested ? 'danger' : undefined },
      { key: 'missed', always: true, value: missed, label: en ? 'absent' : 'απουσίες' },
    ]} />}>
      <PeriodStepper label={dayLabel} onPrevious={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} nextDisabled={date >= today} />
      {shifts.length > 1 && <SegmentedControl ariaLabel={en ? 'Shift' : 'Βάρδια'} value={shift} onChange={setShift} options={[{ value: 'all', label: en ? 'All shifts' : 'Όλες οι βάρδιες' }, ...shifts.map(n => ({ value: String(n), label: `${en ? 'Shift' : 'Βάρδια'} ${n}` }))]} />}
    </FilterBar>
    {!rows.length ? <RegistryEmptyState icon={Droplets} language={en ? 'en' : 'el'} title={en ? 'No sessions on this day.' : 'Καμία συνεδρία αυτή την ημέρα.'} text={state.patients.length ? (en ? 'No patient of the programme dialyses on this day.' : 'Κανένας ασθενής του προγράμματος δεν κάνει αιμοκάθαρση αυτή την ημέρα.') : (en ? 'Add the first patient of the programme.' : 'Προσθέστε τον πρώτο ασθενή του προγράμματος.')}
        action={firstPatient && onAddPatient ? { label: en ? 'New patient' : 'Νέος ασθενής', icon: Plus, onClick: onAddPatient } : null}
        secondaryAction={firstPatient && onImport ? { label: en ? 'From the department' : 'Από το τμήμα', icon: ListPlus, onClick: onImport } : null} />
      : <div className="scroll-table" tabIndex={0} role="region" aria-label={en ? 'Sessions' : 'Συνεδρίες'}>
        <RegistryTable bare columns={[
          { key: 'shift', label: en ? 'Shift' : 'Βάρδια' }, { key: 'station', label: en ? 'Station' : 'Θέση' }, { key: 'patient', label: en ? 'Patient' : 'Ασθενής' },
          { key: 'access', label: en ? 'Access' : 'Προσπέλαση' }, { key: 'machine', label: en ? 'Machine' : 'Μηχάνημα' }, { key: 'status', label: en ? 'Status' : 'Κατάσταση' }, { key: 'menu', label: '', ariaLabel: en ? 'Actions' : 'Ενέργειες' },
        ]} rows={shown} rowKey={row => row.patient.id}
        rowProps={row => ({ className: 'clickable-row', tabIndex: 0, onClick: () => onOpenPatient(row.patient), onKeyDown: event => { if (event.key === 'Enter' && event.target === event.currentTarget) onOpenPatient(row.patient) } })}
        renderRow={row => <>
          <td>{row.patient.shift}</td>
          <td>{row.patient.station || '—'}</td>
          <td><PatientCell patient={row.patient} en={en} /></td>
          <td><AccessBadge type={row.access?.accessType} en={en} /></td>
          <td>{row.patient.machine || '—'}{row.patient.dedicatedMachine && <span className="dialysis-muted"> · {en ? 'dedicated' : 'αποκλειστικό'}</span>}</td>
          <td onClick={event => event.stopPropagation()}>{row.session ? <StatusBadge tone={row.session.status === 'done' ? 'success' : 'danger'}>{row.session.status === 'done' ? (en ? 'Done' : 'Έγινε') : (en ? 'Absent' : 'Απουσία')}</StatusBadge>
            : rights.canRecord && date <= today ? <span className="dialysis-mark"><Button variant="secondary" onClick={() => onMark(row.patient, date, 'done')}><CheckCircle2 size={14} />{en ? 'Done' : 'Έγινε'}</Button><Button variant="secondary" onClick={() => onMark(row.patient, date, 'missed')}><UserX size={14} />{en ? 'Absent' : 'Απουσία'}</Button></span>
              : <span className="dialysis-muted">{en ? 'Scheduled' : 'Προγραμματισμένη'}</span>}</td>
          <td className="dialysis-menu-cell" onClick={event => event.stopPropagation()}><OverflowMenu label={en ? 'Actions' : 'Ενέργειες'} items={[
            rights.canRecord && row.session && { label: row.session.status === 'done' ? (en ? 'Mark absent' : 'Σήμανση απουσίας') : (en ? 'Mark done' : 'Σήμανση «Έγινε»'), onClick: () => onMark(row.patient, date, row.session?.status === 'done' ? 'missed' : 'done') },
            rights.canRecord && { label: en ? 'Signs of access infection' : 'Σημεία λοίμωξης στην προσπέλαση', icon: AlertTriangle, onClick: () => onEvent(row.patient, 'access_signs') },
            rights.canRecord && { label: en ? 'IV antimicrobial start' : 'Έναρξη ενδοφλέβιου αντιβιοτικού', onClick: () => onEvent(row.patient, 'iv_antimicrobial') },
            { label: en ? 'Patient card' : 'Καρτέλα ασθενή', icon: ClipboardList, separatorBefore: rights.canRecord, onClick: () => onOpenPatient(row.patient) },
          ]} /></td>
        </>} />
      </div>}
  </>
}

// --- Ασθενείς & προσπελάσεις ----------------------------------------------------------------
export function DialysisPatients({ state, en, onOpenPatient }: { state: DialysisState, en: boolean, onOpenPatient: (patient: DialysisPatient) => void }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('active')
  const [access, setAccess] = useState('')
  const since = addDays(hospitalToday(), -90)
  const counted = useMemo(() => countedEvents(state.events), [state.events])
  const rows = state.patients
    .map(patient => ({ patient, access: accessOn(state.accesses, patient.id), events: counted.filter(row => row.dialysisPatientId === patient.id && row.eventDate >= since).length }))
    .filter(row => (status === 'all' || row.patient.status === status) && (!access || (row.access?.accessType || '') === access))
    .filter(row => !query.trim() || `${fullName(row.patient)} ${row.patient.code}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => fullName(a.patient).localeCompare(fullName(b.patient), 'el'))
  const active = state.patients.filter(row => row.status === 'active')
  const share = catheterShare(Object.fromEntries(ACCESS_TYPES.map(type => [type, active.filter(patient => accessOn(state.accesses, patient.id)?.accessType === type).length])))
  return <>
    <FilterBar query={query} onQueryChange={setQuery} placeholder={en ? 'Name or code…' : 'Όνομα ή κωδικός…'} activeAdvancedCount={(status !== 'active' ? 1 : 0) + (access ? 1 : 0)} onClear={() => { setStatus('active'); setAccess('') }}
      end={<RegistryTotals label={en ? 'Patients' : 'Ασθενείς'} items={[{ key: 'active', always: true, value: active.length, label: en ? 'in the programme' : 'στο πρόγραμμα' }, share != null && { key: 'catheter', always: true, value: 0, display: `${share}%`, label: en ? 'with a catheter' : 'με καθετήρα', tone: share > 20 ? 'warning' : 'good' }]} />}>
      <FilterSelect label={en ? 'Status' : 'Κατάσταση'} value={status} onChange={setStatus}><option value="active">{en ? 'In the programme' : 'Στο πρόγραμμα'}</option><option value="ended">{en ? 'Left' : 'Αποχώρησαν'}</option><option value="all">{en ? 'All' : 'Όλοι'}</option></FilterSelect>
      <FilterSelect label={en ? 'Access' : 'Προσπέλαση'} value={access} onChange={setAccess}><option value="">{en ? 'All' : 'Όλες'}</option>{ACCESS_TYPES.map(type => <option key={type} value={type}>{accessLabel(type, en)}</option>)}</FilterSelect>
    </FilterBar>
    {!state.patients.length ? <RegistryEmptyState icon={Droplets} language={en ? 'en' : 'el'} title={en ? 'No patients in the programme yet.' : 'Δεν υπάρχουν ακόμη ασθενείς στο πρόγραμμα.'} text={en ? 'Each patient gets a code, a schedule and a vascular access.' : 'Κάθε ασθενής παίρνει κωδικό, πρόγραμμα και αγγειακή προσπέλαση.'} />
      : <div className="scroll-table" tabIndex={0} role="region" aria-label={en ? 'Patients' : 'Ασθενείς'}>
        <RegistryTable bare columns={[
          { key: 'patient', label: en ? 'Patient' : 'Ασθενής' }, { key: 'schedule', label: en ? 'Schedule' : 'Πρόγραμμα' }, { key: 'shift', label: en ? 'Shift / station' : 'Βάρδια / θέση' },
          { key: 'access', label: en ? 'Access' : 'Προσπέλαση' }, { key: 'since', label: en ? 'Since' : 'Από' }, { key: 'events', label: en ? 'Events (90 days)' : 'Συμβάντα (90 ημ.)' },
        ]} rows={rows} rowKey={row => row.patient.id}
        rowProps={row => ({ className: 'clickable-row', tabIndex: 0, onClick: () => onOpenPatient(row.patient), onKeyDown: event => { if (event.key === 'Enter') onOpenPatient(row.patient) } })}
        renderRow={row => <>
          <td><PatientCell patient={row.patient} en={en} full />{row.patient.status === 'ended' && <span className="dialysis-muted"> · {en ? 'left' : 'αποχώρησε'} {fmtDay(row.patient.endedOn)}</span>}</td>
          <td>{scheduleLabel(row.patient, en)}</td>
          <td>{row.patient.shift} / {row.patient.station || '—'}</td>
          <td><AccessBadge type={row.access?.accessType} en={en} /></td>
          <td>{fmtDay(row.access?.placedOn)}</td>
          <td>{row.events || '—'}</td>
        </>} />
        {!rows.length && <RegistryEmptyState filtered onClearFilters={() => { setQuery(''); setStatus('active'); setAccess('') }} language={en ? 'en' : 'el'} />}
      </div>}
  </>
}

// Η καρτέλα ενός ασθενή: πρόγραμμα, ιστορικό προσπελάσεων, συμβάντα.
export function DialysisPatientCard({ state, patient, en, actions }: { state: DialysisState, patient: DialysisPatient, en: boolean, actions?: ReactNode }) {
  const accesses = state.accesses.filter(row => row.dialysisPatientId === patient.id).sort((a, b) => b.placedOn.localeCompare(a.placedOn))
  const events = state.events.filter(row => row.dialysisPatientId === patient.id).sort((a, b) => b.eventDate.localeCompare(a.eventDate))
  return <div className="dialysis-card">
    <p className="dialysis-card-line">{[`${en ? 'In the programme since' : 'Στο πρόγραμμα από'} ${fmtDay(patient.startedOn)}`, scheduleLabel(patient, en), `${en ? 'Shift' : 'Βάρδια'} ${patient.shift}`, patient.station && `${en ? 'Station' : 'Θέση'} ${patient.station}`, patient.machine && `${en ? 'Machine' : 'Μηχάνημα'} ${patient.machine}${patient.dedicatedMachine ? (en ? ' (dedicated)' : ' (αποκλειστικό)') : ''}`].filter(Boolean).join(' · ')}</p>
    {actions}
    <div className="dialysis-card-grid">
      <section>
        <SectionHeader title={en ? 'Vascular access' : 'Αγγειακή προσπέλαση'} />
        <RegistryTable bare columns={[{ key: 'type', label: en ? 'Type' : 'Τύπος' }, { key: 'site', label: en ? 'Site' : 'Θέση' }, { key: 'from', label: en ? 'From' : 'Από' }, { key: 'to', label: en ? 'To' : 'Έως' }]} rows={accesses} rowKey={row => row.id}
          empty={!accesses.length} emptyTitle={en ? 'No access recorded.' : 'Δεν έχει καταγραφεί προσπέλαση.'}
          renderRow={row => <><td><AccessBadge type={row.accessType} en={en} /></td><td>{row.site || '—'}</td><td>{fmtDay(row.placedOn)}</td><td>{row.endedOn ? `${fmtDay(row.endedOn)}${row.endReason ? ` · ${en ? ACCESS_END_LABELS[row.endReason]?.en : ACCESS_END_LABELS[row.endReason]?.el}` : ''}` : (en ? 'current' : 'τρέχουσα')}</td></>} />
      </section>
      <section>
        <SectionHeader title={en ? 'Dialysis events' : 'Συμβάντα αιμοκάθαρσης'} />
        <RegistryTable bare columns={[{ key: 'date', label: en ? 'Date' : 'Ημ/νία' }, { key: 'event', label: en ? 'Event' : 'Συμβάν' }, { key: 'status', label: en ? 'Outcome' : 'Έκβαση' }]} rows={events} rowKey={row => row.id}
          empty={!events.length} emptyTitle={en ? 'No events.' : 'Κανένα συμβάν.'}
          renderRow={row => <><td>{fmtDay(row.eventDate)}</td><td>{eventLabel(row.kind, en)}<EventDetail event={row} en={en} /></td><td><EventOutcome events={state.events} event={row} en={en} /></td></>} />
      </section>
    </div>
  </div>
}

function EventDetail({ event, en }: { event: DialysisEvent, en: boolean }) {
  const text = event.kind === 'positive_blood_culture' ? [event.organism, event.microbiologyResultId && (en ? 'from the Laboratory' : 'από το Εργαστήριο')].filter(Boolean).join(' · ')
    : event.kind === 'iv_antimicrobial' ? event.antimicrobial || ''
      : event.accessSigns.map(sign => en ? ACCESS_SIGN_LABELS[sign]?.en : ACCESS_SIGN_LABELS[sign]?.el).join(', ')
  return text ? <span className="dialysis-detail">{text}</span> : null
}
function EventOutcome({ events, event, en }: { events: DialysisEvent[], event: DialysisEvent, en: boolean }) {
  if (event.status !== 'confirmed') return <StatusBadge tone={event.status === 'suggested' ? 'danger' : 'neutral'}>{en ? EVENT_STATUS_LABELS[event.status].en : EVENT_STATUS_LABELS[event.status].el}</StatusBadge>
  const same = sameEventAs(events, event)
  if (same) return <StatusBadge tone="neutral" title={`${en ? 'Counted on' : 'Μετρήθηκε στις'} ${fmtDay(same.eventDate)}`}>{en ? 'Same event (21 days)' : 'Ίδιο συμβάν (21 ημέρες)'}</StatusBadge>
  if (event.kind === 'positive_blood_culture') return <StatusBadge tone={event.bsiSource === 'contamination' ? 'neutral' : 'danger'}>{event.bsiSource === 'contamination' ? (en ? 'Contamination' : 'Επιμόλυνση') : event.bsiSource === 'other_site' ? (en ? 'BSI · other site' : 'Λοίμωξη αίματος · άλλη εστία') : (en ? 'Access-related BSI' : 'Λοίμωξη αίματος από την προσπέλαση')}</StatusBadge>
  if (event.kind === 'access_signs') return <StatusBadge tone="warning">{en ? 'Local access infection' : 'Τοπική λοίμωξη προσπέλασης'}</StatusBadge>
  return <StatusBadge tone="info">{en ? 'Counted' : 'Μετρά'}</StatusBadge>
}

// --- Συμβάντα αιμοκάθαρσης ------------------------------------------------------------------
export function DialysisEvents({ state, en, rights, onReview, onDismiss, onOpenPatient }: { state: DialysisState, en: boolean, rights: DialysisAccessRights, onReview: (event: DialysisEvent) => void, onDismiss: (event: DialysisEvent) => void, onOpenPatient: (patient: DialysisPatient) => void }) {
  const [status, setStatus] = useState(() => state.events.some(row => row.status === 'suggested') ? 'suggested' : 'all')
  const [kind, setKind] = useState('')
  const patients = new Map(state.patients.map(row => [row.id, row]))
  const rows = state.events.filter(row => (status === 'all' ? row.status !== 'dismissed' : row.status === status) && (!kind || row.kind === kind)).sort((a, b) => b.eventDate.localeCompare(a.eventDate))
  const counts = { suggested: state.events.filter(row => row.status === 'suggested').length, confirmed: state.events.filter(row => row.status === 'confirmed').length }
  return <>
    <FilterBar compact activeAdvancedCount={kind ? 1 : 0} onClear={() => setKind('')}
      end={<RegistryTotals label={en ? 'Events' : 'Συμβάντα'} items={[
        { key: 'suggested', value: counts.suggested, label: en ? 'to review' : 'προς έλεγχο', tone: counts.suggested ? 'danger' : undefined, active: status === 'suggested', onClick: () => setStatus(status === 'suggested' ? 'all' : 'suggested') },
        { key: 'confirmed', value: counts.confirmed, label: en ? 'confirmed' : 'επιβεβαιωμένα', active: status === 'confirmed', onClick: () => setStatus(status === 'confirmed' ? 'all' : 'confirmed') },
      ]} />}>
      <FilterSelect label={en ? 'Event' : 'Συμβάν'} value={kind} onChange={setKind}><option value="">{en ? 'All' : 'Όλα'}</option>{(['positive_blood_culture', 'iv_antimicrobial', 'access_signs'] as const).map(value => <option key={value} value={value}>{eventLabel(value, en)}</option>)}</FilterSelect>
    </FilterBar>
    {!state.events.length ? <RegistryEmptyState icon={Droplets} language={en ? 'en' : 'el'} title={en ? 'No dialysis events.' : 'Κανένα συμβάν αιμοκάθαρσης.'} text={en ? 'A positive blood culture of a programme patient comes here from the Laboratory by itself.' : 'Μια θετική αιμοκαλλιέργεια ασθενή του προγράμματος έρχεται εδώ μόνη της από το Εργαστήριο.'} />
      : <div className="scroll-table" tabIndex={0} role="region" aria-label={en ? 'Dialysis events' : 'Συμβάντα αιμοκάθαρσης'}>
        <RegistryTable bare columns={[{ key: 'date', label: en ? 'Date' : 'Ημ/νία' }, { key: 'patient', label: en ? 'Patient' : 'Ασθενής' }, { key: 'event', label: en ? 'Event' : 'Συμβάν' }, { key: 'access', label: en ? 'Access' : 'Προσπέλαση' }, { key: 'outcome', label: en ? 'Outcome' : 'Έκβαση' }, { key: 'menu', label: '', ariaLabel: en ? 'Actions' : 'Ενέργειες' }]}
          rows={rows} rowKey={row => row.id}
          renderRow={row => { const patient = patients.get(row.dialysisPatientId); return <>
            <td>{fmtDay(row.eventDate)}</td>
            <td>{patient ? <button type="button" className="dialysis-link" onClick={() => onOpenPatient(patient)}><PatientCell patient={patient} en={en} full /></button> : '—'}</td>
            <td>{eventLabel(row.kind, en)}<EventDetail event={row} en={en} /></td>
            <td><AccessBadge type={row.accessType} en={en} /></td>
            <td>{row.status === 'suggested' && rights.canRecord ? <span className="dialysis-mark"><Button onClick={() => onReview(row)}>{en ? 'Confirm' : 'Επιβεβαίωση'}</Button></span> : <EventOutcome events={state.events} event={row} en={en} />}{row.bsiSource && row.status === 'confirmed' && row.kind === 'positive_blood_culture' && <span className="dialysis-detail">{en ? BSI_SOURCE_LABELS[row.bsiSource].en : BSI_SOURCE_LABELS[row.bsiSource].el}</span>}</td>
            <td className="dialysis-menu-cell">{rights.canRecord && row.status !== 'dismissed' && <OverflowMenu label={en ? 'Actions' : 'Ενέργειες'} items={[
              row.kind === 'positive_blood_culture' && { label: row.status === 'suggested' ? (en ? 'Confirm' : 'Επιβεβαίωση') : (en ? 'Change source' : 'Αλλαγή πηγής'), onClick: () => onReview(row) },
              { label: en ? 'Dismiss' : 'Απόρριψη', tone: 'danger', onClick: () => onDismiss(row) },
            ]} />}</td>
          </> }} />
        {!rows.length && <RegistryEmptyState filtered onClearFilters={() => { setStatus('all'); setKind('') }} language={en ? 'en' : 'el'} />}
      </div>}
  </>
}

// --- Δείκτες -----------------------------------------------------------------------------
export function DialysisIndicators({ state, en, rights, onCensus }: { state: DialysisState, en: boolean, rights: DialysisAccessRights, onCensus: (month?: string) => void }) {
  const today = hospitalToday()
  const months = state.census.map(row => row.month).sort()
  const [span, setSpan] = useState('1')
  const [end, setEnd] = useState(() => months[months.length - 1] || monthOf(today))
  const from = addMonths(end, -(Number(span) - 1))
  const rows = useMemo(() => rateRows(state, from, end), [state, from, end])
  const census = state.census.filter(row => row.month >= from && row.month <= end)
  const lastCensus = state.census.find(row => row.month === end)
  const missing = span === '1' ? [] : missingCensusMonths(state.census, from, end < monthOf(hospitalToday()) ? end : monthOf(hospitalToday()))
  const share = lastCensus ? catheterShare(lastCensus) : null
  const thisMonth = monthOf(today)
  const due = rights.canRecord && !state.census.some(row => row.month === thisMonth) && today >= firstWorkingDays(thisMonth)[0]
  const periodLabel = span === '1' ? capital(monthName(end, en)) : `${capital(monthName(from, en))} – ${capital(monthName(end, en))}`
  const total = rows[rows.length - 1]
  const build = () => ({ title: en ? 'Dialysis event rates' : 'Δείκτες συμβάντων αιμοκάθαρσης', subtitle: `${periodLabel} · ${en ? 'per 100 patient-months (CDC/NHSN)' : 'ανά 100 μήνες-ασθενή (CDC/NHSN)'}`, language: en ? 'en' : 'el', orientation: 'landscape',
    sections: [{ table: { columns: [en ? 'Access type' : 'Τύπος προσπέλασης', en ? 'Patient-months' : 'Μήνες-ασθενή', ...RATE_KEYS.map(key => en ? RATE_LABELS[key].en : RATE_LABELS[key].el)], rows: rows.map(row => [row.accessType === 'all' ? (en ? 'Total' : 'Σύνολο') : accessLabel(row.accessType, en), row.patientMonths, ...RATE_KEYS.map(key => `${number(row.rates[key], en)} (${row.counts[key]})`)]) } },
      { text: en ? 'Rate = events / patient-months × 100; in brackets the number of events. 21-day rule for positive blood cultures and IV antimicrobial starts.' : 'Δείκτης = συμβάντα / μήνες-ασθενή × 100· σε παρένθεση ο αριθμός των συμβάντων. Κανόνας 21 ημερών για θετικές αιμοκαλλιέργειες και ενάρξεις ενδοφλέβιου αντιβιοτικού.' }] })
  return <>
    <FilterBar compact end={<>{rights.canRecord && <Button variant="secondary" onClick={() => onCensus(lastCensus && span === '1' ? end : undefined)}>{lastCensus && span === '1' ? <Pencil size={15} /> : <Plus size={15} />}{lastCensus && span === '1' ? (en ? 'Correct census' : 'Διόρθωση μέτρησης') : (en ? 'Monthly census' : 'Μηνιαία μέτρηση')}</Button>}<ExportMenu {...reportExports(build)} disabled={!census.length} /></>}>
      <PeriodStepper label={periodLabel} onPrevious={() => setEnd(addMonths(end, -1))} onNext={() => setEnd(addMonths(end, 1))} nextDisabled={end >= thisMonth} />
      <SegmentedControl ariaLabel={en ? 'Period' : 'Περίοδος'} value={span} onChange={setSpan} options={[{ value: '1', label: en ? 'Month' : 'Μήνας' }, { value: '3', label: en ? '3 months' : '3 μήνες' }, { value: '12', label: en ? '12 months' : '12 μήνες' }]} />
    </FilterBar>
    {due && <div className="dialysis-notice" role="status"><AlertTriangle size={15} />{en ? `The census of ${monthName(thisMonth, en)} is due (first 2 working days of the month).` : `Εκκρεμεί η μηνιαία μέτρηση: ${capital(monthName(thisMonth, en))} (2 πρώτες εργάσιμες του μήνα).`}<Button onClick={() => onCensus()}>{en ? 'Census' : 'Μέτρηση'}</Button></div>}
    {!census.length ? <RegistryEmptyState icon={Droplets} language={en ? 'en' : 'el'} title={en ? 'No census for this period.' : 'Δεν υπάρχει μέτρηση για αυτή την περίοδο.'} text={en ? 'The rates need the monthly census of patients by access type.' : 'Οι δείκτες χρειάζονται τη μηνιαία μέτρηση ασθενών ανά τύπο προσπέλασης.'} />
      : <>
        <p className="dialysis-period-line"><strong>{periodLabel}</strong> · {span === '1' && lastCensus ? (en ? `${total.patientMonths} patients in the census (${fmtDay(lastCensus.censusDate)})` : `${total.patientMonths} ασθενείς στη μηνιαία μέτρηση (${fmtDay(lastCensus.censusDate)})`) : (en ? `${total.patientMonths} patient-months` : `${total.patientMonths} μήνες-ασθενή`)}{share != null && <> · {en ? 'with a catheter' : 'με καθετήρα'} <strong>{share}%</strong></>}</p>
        {missing.length > 0 && <div className="dialysis-notice" role="status"><AlertTriangle size={15} />{en ? `No census for ${missing.map(month => monthName(month, en)).join(', ')}: the events of ${missing.length === 1 ? 'that month are' : 'those months are'} not counted.` : `Λείπει η μέτρηση για ${missing.length === 1 ? 'έναν μήνα' : `${missing.length} μήνες`} (${missing.map(month => monthName(month, en)).join(', ')}): τα συμβάντα ${missing.length === 1 ? 'του' : 'τους'} δεν μετρούν.`}</div>}
        <div className="scroll-table" tabIndex={0} role="region" aria-label={en ? 'Rates' : 'Δείκτες'}>
          <RegistryTable bare className="dialysis-rates" columns={[{ key: 'type', label: en ? 'Access type' : 'Τύπος προσπέλασης' }, { key: 'pm', label: span === '1' ? (en ? 'Patients' : 'Ασθενείς') : (en ? 'Patient-months' : 'Μήνες-ασθενή') }, ...RATE_KEYS.map(key => ({ key, label: en ? RATE_LABELS[key].en : RATE_LABELS[key].el }))]}
            rows={rows} rowKey={row => row.accessType}
            rowProps={row => row.accessType === 'all' ? { className: 'dialysis-total-row' } : null}
            renderRow={row => <>
              <td>{row.accessType === 'all' ? <strong>{en ? 'Total' : 'Σύνολο'}</strong> : <AccessBadge type={row.accessType} en={en} />}</td>
              <td>{row.patientMonths}</td>
              {RATE_KEYS.map(key => <td key={key} title={`${row.counts[key]} ${en ? 'event(s)' : 'συμβάν(τα)'}`}>{number(row.rates[key], en)}</td>)}
            </>} />
        </div>
        <p className="dialysis-note">{en ? 'Per 100 patient-months. Hover a value for the number of events. A positive blood culture or an IV antimicrobial start within 21 days of the previous one is the same event.' : 'Τιμές ανά 100 μήνες-ασθενή. Περάστε πάνω από μια τιμή για τον αριθμό των συμβάντων. Θετική αιμοκαλλιέργεια ή έναρξη ενδοφλέβιου αντιβιοτικού μέσα σε 21 ημέρες από την προηγούμενη είναι το ίδιο συμβάν.'}</p>
      </>}
  </>
}
