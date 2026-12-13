// Αιμοκάθαρση: οι κανόνες της ενότητας, χωρίς οθόνη (τους ελέγχουν τα τεστ).
// - Ποιος έχει συνεδρία μια ημέρα: ο ενεργός ασθενής του οποίου οι ημέρες προγράμματος περιέχουν την ημέρα.
// - Συμβάντα αιμοκάθαρσης κατά CDC/NHSN (Dialysis Event): θετική αιμοκαλλιέργεια, έναρξη ενδοφλέβιου αντιμικροβιακού,
//   σημεία λοίμωξης στην προσπέλαση (πύον, ερυθρότητα, οίδημα). Κανόνας 21 ημερών: μια νέα θετική αιμοκαλλιέργεια ή μια
//   νέα έναρξη ενδοφλέβιου αντιμικροβιακού μετρά ως νέο συμβάν μόνο αν έχουν περάσει 21 ημέρες από την προηγούμενη
//   που μετρήθηκε (ίδιος ασθενής, ίδιο είδος).
// - Δείκτες ανά 100 μήνες-ασθενή: συμβάντα του μήνα / ασθενείς της μηνιαίας μέτρησης × 100, ανά τύπο προσπέλασης.

export type DialysisAccessType = 'avf' | 'avg' | 'tunneled_cvc' | 'nontunneled_cvc' | 'other'
export type DialysisEventKind = 'positive_blood_culture' | 'iv_antimicrobial' | 'access_signs'
export type DialysisEventStatus = 'suggested' | 'confirmed' | 'dismissed'
export type DialysisBsiSource = 'access' | 'other_site' | 'contamination' | 'uncertain'
export type DialysisSessionStatus = 'done' | 'missed'
export type DialysisSchedule = 'mwf' | 'tts' | 'other'

export interface DialysisPatient {
  id: string
  patientId: string
  code: string
  firstName: string
  lastName: string
  dateOfBirth?: string | null
  departmentId?: string | null
  startedOn: string
  schedule: DialysisSchedule
  scheduleDays: number[]
  shift: number
  station?: string | null
  machine?: string | null
  dedicatedMachine: boolean
  hbsagPositive: boolean
  status: 'active' | 'ended'
  endedOn?: string | null
  endReason?: string | null
  notes?: string | null
  // Ανοιχτή νοσηλεία στο ίδιο νοσοκομείο (από τη βάση, public.dialysis_inpatients): ένδειξη «Νοσηλεύεται».
  inpatient?: { department: string | null, since: string } | null
}

export interface DialysisAccess {
  id: string
  dialysisPatientId: string
  accessType: DialysisAccessType
  site?: string | null
  placedOn: string
  endedOn?: string | null
  endReason?: string | null
  notes?: string | null
}

export interface DialysisSession {
  id: string
  dialysisPatientId: string
  sessionDate: string
  shift?: number | null
  station?: string | null
  machine?: string | null
  status: DialysisSessionStatus
  notes?: string | null
}

export interface DialysisEvent {
  id: string
  dialysisPatientId: string
  eventDate: string
  kind: DialysisEventKind
  accessType?: DialysisAccessType | null
  organism?: string | null
  antimicrobial?: string | null
  bsiSource?: DialysisBsiSource | null
  accessSigns: string[]
  status: DialysisEventStatus
  notes?: string | null
  microbiologyResultId?: string | null
}

export type DialysisCensusCounts = Record<DialysisAccessType, number>

export interface DialysisCensus extends DialysisCensusCounts {
  id: string
  month: string
  censusDate: string
  notes?: string | null
}

export interface DialysisState {
  patients: DialysisPatient[]
  accesses: DialysisAccess[]
  sessions: DialysisSession[]
  events: DialysisEvent[]
  census: DialysisCensus[]
}

export const emptyDialysisState = (): DialysisState => ({ patients: [], accesses: [], sessions: [], events: [], census: [] })

export const ACCESS_TYPES: readonly DialysisAccessType[] = Object.freeze(['avf', 'avg', 'tunneled_cvc', 'nontunneled_cvc', 'other'])
export const CATHETER_TYPES: readonly DialysisAccessType[] = Object.freeze(['tunneled_cvc', 'nontunneled_cvc'])
export const SCHEDULE_DAYS: Readonly<Record<DialysisSchedule, number[]>> = Object.freeze({ mwf: [1, 3, 5], tts: [2, 4, 6], other: [] })
export const SAME_EVENT_DAYS = 21

type Label = { el: string, en: string }
const pick = (label: Label | undefined, en: boolean, fallback = '—') => label ? (en ? label.en : label.el) : fallback

export const ACCESS_LABELS: Readonly<Record<DialysisAccessType, Label>> = Object.freeze({
  avf: { el: 'Φίστουλα', en: 'Fistula' },
  avg: { el: 'Μόσχευμα', en: 'Graft' },
  tunneled_cvc: { el: 'Καθετήρας με σήραγγα', en: 'Tunneled catheter' },
  nontunneled_cvc: { el: 'Καθετήρας χωρίς σήραγγα', en: 'Non-tunneled catheter' },
  other: { el: 'Άλλη', en: 'Other' },
})
// Το χρώμα της ετικέτας: η φίστουλα και το μόσχευμα είναι ο στόχος, ο καθετήρας ο κίνδυνος.
export const ACCESS_TONES: Readonly<Record<DialysisAccessType, string>> = Object.freeze({ avf: 'success', avg: 'success', tunneled_cvc: 'warning', nontunneled_cvc: 'danger', other: 'neutral' })
export const EVENT_LABELS: Readonly<Record<DialysisEventKind, Label>> = Object.freeze({
  positive_blood_culture: { el: 'Θετική αιμοκαλλιέργεια', en: 'Positive blood culture' },
  iv_antimicrobial: { el: 'Έναρξη ενδοφλέβιου αντιβιοτικού', en: 'IV antimicrobial start' },
  access_signs: { el: 'Σημεία λοίμωξης στην προσπέλαση', en: 'Signs of access infection' },
})
export const BSI_SOURCE_LABELS: Readonly<Record<DialysisBsiSource, Label>> = Object.freeze({
  access: { el: 'Από την προσπέλαση', en: 'From the access' },
  other_site: { el: 'Από άλλη εστία', en: 'From another site' },
  contamination: { el: 'Επιμόλυνση', en: 'Contamination' },
  uncertain: { el: 'Αβέβαιη πηγή', en: 'Uncertain source' },
})
export const ACCESS_SIGN_LABELS: Readonly<Record<string, Label>> = Object.freeze({
  pus: { el: 'Πύον', en: 'Pus' },
  redness: { el: 'Ερυθρότητα', en: 'Redness' },
  swelling: { el: 'Οίδημα', en: 'Swelling' },
})
export const EVENT_STATUS_LABELS: Readonly<Record<DialysisEventStatus, Label>> = Object.freeze({
  suggested: { el: 'Προς έλεγχο', en: 'To review' },
  confirmed: { el: 'Επιβεβαιωμένο', en: 'Confirmed' },
  dismissed: { el: 'Απορρίφθηκε', en: 'Dismissed' },
})
export const SCHEDULE_LABELS: Readonly<Record<DialysisSchedule, Label>> = Object.freeze({
  mwf: { el: 'Δευτέρα–Τετάρτη–Παρασκευή', en: 'Monday–Wednesday–Friday' },
  tts: { el: 'Τρίτη–Πέμπτη–Σάββατο', en: 'Tuesday–Thursday–Saturday' },
  other: { el: 'Άλλο πρόγραμμα', en: 'Other schedule' },
})
export const END_REASON_LABELS: Readonly<Record<string, Label>> = Object.freeze({
  transplant: { el: 'Μεταμόσχευση', en: 'Transplant' },
  transfer: { el: 'Μεταφορά σε άλλη μονάδα', en: 'Transfer to another unit' },
  death: { el: 'Θάνατος', en: 'Death' },
  recovered: { el: 'Ανάκαμψη νεφρικής λειτουργίας', en: 'Recovered kidney function' },
  modality: { el: 'Αλλαγή μεθόδου (περιτοναϊκή)', en: 'Changed modality (peritoneal)' },
  other: { el: 'Άλλο', en: 'Other' },
})
export const ACCESS_END_LABELS: Readonly<Record<string, Label>> = Object.freeze({
  thrombosis: { el: 'Θρόμβωση', en: 'Thrombosis' },
  infection: { el: 'Λοίμωξη', en: 'Infection' },
  dysfunction: { el: 'Δυσλειτουργία', en: 'Dysfunction' },
  replaced: { el: 'Αντικαταστάθηκε', en: 'Replaced' },
  other: { el: 'Άλλο', en: 'Other' },
})
export const WEEKDAY_LABELS: readonly Label[] = Object.freeze([
  { el: 'Δευτέρα', en: 'Monday' }, { el: 'Τρίτη', en: 'Tuesday' }, { el: 'Τετάρτη', en: 'Wednesday' }, { el: 'Πέμπτη', en: 'Thursday' },
  { el: 'Παρασκευή', en: 'Friday' }, { el: 'Σάββατο', en: 'Saturday' }, { el: 'Κυριακή', en: 'Sunday' },
])

export const accessLabel = (type: string | null | undefined, en: boolean) => pick(ACCESS_LABELS[type as DialysisAccessType], en)
export const eventLabel = (kind: string | null | undefined, en: boolean) => pick(EVENT_LABELS[kind as DialysisEventKind], en)
export const scheduleLabel = (patient: Pick<DialysisPatient, 'schedule' | 'scheduleDays'>, en: boolean) => patient.schedule === 'other'
  ? (patient.scheduleDays.length ? patient.scheduleDays.map(day => pick(WEEKDAY_LABELS[day - 1], en).slice(0, 3)).join(', ') : pick(SCHEDULE_LABELS.other, en))
  : pick(SCHEDULE_LABELS[patient.schedule], en)
export const initials = (patient: Pick<DialysisPatient, 'firstName' | 'lastName'>) => [patient.firstName, patient.lastName].map(part => String(part || '').trim().charAt(0)).filter(Boolean).map(letter => `${letter.toUpperCase()}.`).join(' ')
// A name that is no name: a part missing, a placeholder word («Ασθενής», «Patient») or a code (digits, the patient's code).
// Then the patient is shown by the code, not by initials that would be the same for everyone («Α. Α.»).
const PLACEHOLDER_NAME = /^(ασθενής|ασθενης|ασθ\.?|patient|άγνωστος|αγνωστος|unknown|n\/?a|—|-)$/i
export const hasRealName = (patient: Pick<DialysisPatient, 'firstName' | 'lastName'> & { code?: string | null }) => [patient.firstName, patient.lastName]
  .map(part => String(part || '').trim()).every(part => part && !PLACEHOLDER_NAME.test(part) && !/\d/.test(part) && part !== String(patient.code || '').trim())
export const shortLabel = (patient: Pick<DialysisPatient, 'firstName' | 'lastName'> & { code?: string | null }) => hasRealName(patient) || !String(patient.code || '').trim() ? initials(patient) : String(patient.code).trim()
export const fullName = (patient: Pick<DialysisPatient, 'firstName' | 'lastName'>) => [patient.lastName, patient.firstName].filter(Boolean).join(' ')
// Without a real name the code is the name: shown once, never as «Patient AIM-0001 · AIM-0001».
export const patientName = (patient: Pick<DialysisPatient, 'firstName' | 'lastName'> & { code?: string | null }) => hasRealName(patient) || !String(patient.code || '').trim() ? fullName(patient) : String(patient.code).trim()
export const patientTitle = (patient: Pick<DialysisPatient, 'firstName' | 'lastName'> & { code?: string | null }) => [patientName(patient), hasRealName(patient) ? patient.code : ''].filter(Boolean).join(' · ')

// ISO ημέρα της εβδομάδας (Δευτέρα 1 … Κυριακή 7) μιας ημερομηνίας 'YYYY-MM-DD', χωρίς ζώνη ώρας.
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return day === 0 ? 7 : day
}
export function daysBetween(from: string, to: string): number {
  const at = (value: string) => { const [y, m, d] = value.split('-').map(Number); return Date.UTC(y, m - 1, d) }
  return Math.round((at(to) - at(from)) / 86400000)
}
export const monthOf = (date: string) => `${date.slice(0, 7)}-01`

export function scheduledOn(patient: DialysisPatient, date: string): boolean {
  if (patient.status !== 'active' || patient.startedOn > date) return false
  const days = patient.scheduleDays?.length ? patient.scheduleDays : SCHEDULE_DAYS[patient.schedule] || []
  return days.includes(isoWeekday(date))
}

// Η τρέχουσα προσπέλαση ενός ασθενή σε μια ημερομηνία (σήμερα αν λείπει): αυτή που έχει τοποθετηθεί και δεν έχει κλείσει.
export function accessOn(accesses: readonly DialysisAccess[], dialysisPatientId: string, date?: string): DialysisAccess | null {
  const rows = accesses.filter(row => row.dialysisPatientId === dialysisPatientId && (!date || row.placedOn <= date) && (!row.endedOn || (date ? row.endedOn > date : false)))
  return rows.sort((a, b) => b.placedOn.localeCompare(a.placedOn))[0] || null
}

export interface DialysisDayRow { patient: DialysisPatient, access: DialysisAccess | null, session: DialysisSession | null }

// Οι συνεδρίες μιας ημέρας: οι ασθενείς του προγράμματος, ανά βάρδια και θέση, με ό,τι έχει σημειωθεί.
export function dayRows(state: DialysisState, date: string): DialysisDayRow[] {
  const sessions = new Map(state.sessions.filter(row => row.sessionDate === date).map(row => [row.dialysisPatientId, row]))
  const station = (value?: string | null) => { const n = Number.parseInt(String(value || ''), 10); return Number.isFinite(n) ? n : 999 }
  return state.patients
    .filter(patient => scheduledOn(patient, date) || sessions.has(patient.id))
    .map(patient => ({ patient, access: accessOn(state.accesses, patient.id, date), session: sessions.get(patient.id) || null }))
    .sort((a, b) => a.patient.shift - b.patient.shift || station(a.patient.station) - station(b.patient.station) || fullName(a.patient).localeCompare(fullName(b.patient), 'el'))
}

// Τα νούμερα μιας ημέρας: συνεδρίες, με καθετήρα, απουσίες, και τα συμβάντα που περιμένουν έλεγχο (όλα, όχι μόνο της ημέρας).
// Τα ίδια στην καρτέλα «Σήμερα» και στην κάρτα «Αιμοκάθαρση σήμερα» της αρχικής της μονάδας.
export function dayCounts(state: Pick<DialysisState, 'events'>, rows: readonly DialysisDayRow[]): { sessions: number, catheters: number, missed: number, suggested: number } {
  return {
    sessions: rows.length,
    catheters: rows.filter(row => row.access && (row.access.accessType === 'tunneled_cvc' || row.access.accessType === 'nontunneled_cvc')).length,
    missed: rows.filter(row => row.session?.status === 'missed').length,
    suggested: state.events.filter(row => row.status === 'suggested').length,
  }
}

// Κανόνας 21 ημερών: ποια επιβεβαιωμένα συμβάντα μετρούν. Η θετική αιμοκαλλιέργεια και η έναρξη ενδοφλέβιου
// αντιμικροβιακού μετρούν μόνο αν απέχουν 21 ημέρες ή περισσότερο από το προηγούμενο που μετρήθηκε (ίδιος ασθενής,
// ίδιο είδος). Τα σημεία λοίμωξης στην προσπέλαση μετρούν κάθε φορά. Η επιμόλυνση δεν είναι θετική αιμοκαλλιέργεια.
export function countedEvents(events: readonly DialysisEvent[]): DialysisEvent[] {
  const confirmed = events
    .filter(row => row.status === 'confirmed' && !(row.kind === 'positive_blood_culture' && row.bsiSource === 'contamination'))
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate) || a.id.localeCompare(b.id))
  const last = new Map<string, string>()
  return confirmed.filter(row => {
    if (row.kind === 'access_signs') return true
    const key = `${row.dialysisPatientId}|${row.kind}`
    const previous = last.get(key)
    if (previous && daysBetween(previous, row.eventDate) < SAME_EVENT_DAYS) return false
    last.set(key, row.eventDate)
    return true
  })
}

// Για ένα συμβάν: το προηγούμενο της ίδιας σειράς μέσα σε 21 ημέρες (τότε είναι «ίδιο συμβάν» και δεν μετρά ξανά).
export function sameEventAs(events: readonly DialysisEvent[], event: DialysisEvent): DialysisEvent | null {
  if (event.kind === 'access_signs' || event.status !== 'confirmed') return null
  const counted = countedEvents(events)
  if (counted.some(row => row.id === event.id)) return null
  return counted.filter(row => row.dialysisPatientId === event.dialysisPatientId && row.kind === event.kind && row.eventDate <= event.eventDate)
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate))[0] || null
}

// Η μηνιαία μέτρηση από τις τρέχουσες προσπελάσεις των ενεργών ασθενών σε μια ημερομηνία.
export function censusCounts(state: Pick<DialysisState, 'patients' | 'accesses'>, date: string): DialysisCensusCounts {
  const counts: DialysisCensusCounts = { avf: 0, avg: 0, tunneled_cvc: 0, nontunneled_cvc: 0, other: 0 }
  for (const patient of state.patients) {
    if (patient.startedOn > date || (patient.status === 'ended' && (!patient.endedOn || patient.endedOn <= date))) continue
    const access = accessOn(state.accesses, patient.id, date)
    counts[access?.accessType || 'other'] += 1
  }
  return counts
}
export const censusTotal = (counts: Partial<DialysisCensusCounts>) => ACCESS_TYPES.reduce((sum, type) => sum + Number(counts[type] || 0), 0)

// Οι 2 πρώτες εργάσιμες ημέρες ενός μήνα (Δευτέρα–Παρασκευή): η μέτρηση γίνεται τότε.
export function firstWorkingDays(month: string, count = 2): string[] {
  const days: string[] = []
  const [y, m] = month.split('-').map(Number)
  for (let d = 1; days.length < count && d <= 7; d += 1) {
    const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    if (isoWeekday(date) <= 5) days.push(date)
  }
  return days
}

export type DialysisRateKey = 'bsi' | 'accessBsi' | 'localAccess' | 'ivStart'
export const RATE_KEYS: readonly DialysisRateKey[] = Object.freeze(['bsi', 'accessBsi', 'localAccess', 'ivStart'])
export const RATE_LABELS: Readonly<Record<DialysisRateKey, Label>> = Object.freeze({
  bsi: { el: 'Λοίμωξη αίματος', en: 'Bloodstream infection' },
  accessBsi: { el: 'Λοίμωξη αίματος από την προσπέλαση', en: 'Access-related bloodstream infection' },
  localAccess: { el: 'Τοπική λοίμωξη προσπέλασης', en: 'Local access infection' },
  ivStart: { el: 'Έναρξη ενδοφλέβιου αντιβιοτικού', en: 'IV antimicrobial start' },
})

export interface DialysisRateRow { accessType: DialysisAccessType | 'all', patientMonths: number, counts: Record<DialysisRateKey, number>, rates: Record<DialysisRateKey, number | null> }

// Δείκτες περιόδου (από–έως, μήνες 'YYYY-MM-01'): μήνες-ασθενή από τη μηνιαία μέτρηση, συμβάντα που μετρούν, ανά τύπο
// προσπέλασης τη στιγμή του συμβάντος. Ρυθμός = συμβάντα / μήνες-ασθενή × 100 (κενό χωρίς μέτρηση). Μετρούν μόνο τα
// συμβάντα των μηνών που έχουν μέτρηση, ώστε αριθμητής και παρονομαστής να καλύπτουν τους ίδιους μήνες.
export function rateRows(state: Pick<DialysisState, 'events' | 'census'>, fromMonth: string, toMonth: string): DialysisRateRow[] {
  const months = state.census.filter(row => row.month >= fromMonth && row.month <= toMonth)
  const measured = new Set(months.map(row => row.month))
  const events = countedEvents(state.events).filter(row => measured.has(monthOf(row.eventDate)))
  const make = (accessType: DialysisAccessType | 'all'): DialysisRateRow => {
    const patientMonths = accessType === 'all' ? months.reduce((sum, row) => sum + censusTotal(row), 0) : months.reduce((sum, row) => sum + Number(row[accessType] || 0), 0)
    const mine = accessType === 'all' ? events : events.filter(row => (row.accessType || 'other') === accessType)
    const counts: Record<DialysisRateKey, number> = {
      bsi: mine.filter(row => row.kind === 'positive_blood_culture').length,
      accessBsi: mine.filter(row => row.kind === 'positive_blood_culture' && (row.bsiSource === 'access' || row.bsiSource === 'uncertain' || !row.bsiSource)).length,
      localAccess: mine.filter(row => row.kind === 'access_signs').length,
      ivStart: mine.filter(row => row.kind === 'iv_antimicrobial').length,
    }
    const rates = Object.fromEntries(RATE_KEYS.map(key => [key, patientMonths ? Math.round(counts[key] / patientMonths * 1000) / 10 : null])) as Record<DialysisRateKey, number | null>
    return { accessType, patientMonths, counts, rates }
  }
  return [...ACCESS_TYPES.map(make), make('all')]
}

// Οι μήνες της περιόδου (έως και τον τελευταίο που έχει ξεκινήσει) χωρίς μηνιαία μέτρηση: τα συμβάντα τους δεν μετρούν.
export function missingCensusMonths(census: readonly DialysisCensus[], fromMonth: string, toMonth: string): string[] {
  const have = new Set(census.map(row => row.month))
  const missing: string[] = []
  for (let month = fromMonth; month <= toMonth; month = nextMonth(month)) if (!have.has(month)) missing.push(month)
  return missing
}
const nextMonth = (month: string) => { const [y, m] = month.split('-').map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01` }

// Ποσοστό ασθενών με καθετήρα σε μια μέτρηση: ο ισχυρότερος παράγοντας κινδύνου.
export const catheterShare = (counts: Partial<DialysisCensusCounts>) => { const total = censusTotal(counts); return total ? Math.round(CATHETER_TYPES.reduce((sum, type) => sum + Number(counts[type] || 0), 0) / total * 100) : null }
