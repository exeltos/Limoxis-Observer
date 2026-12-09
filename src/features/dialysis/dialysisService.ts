// Αιμοκάθαρση: ανάγνωση και εγγραφή των πινάκων dialysis_* (20261231648900_dialysis_module.sql).
// Η βάση κρατά την ασφάλεια (RLS ανά οργανισμό, κλείδωμα ενότητας, δικαιώματα ρόλων). Το demo του φυλλομετρητή
// κρατά τα πάντα τοπικά (dialysis_local_state) και το άδειο νοσοκομείο (?helpEmpty=1) ξεκινά χωρίς εγγραφές.
import { supabase } from '../../core/supabase/client'
import { isDemoDataEnvironment } from '../../core/data/dataEnvironment'
import { isOwnerPreview } from '../../core/preview/ownerPreview'
import { isEmptyPreview } from '../../core/preview/emptyPreview'
import { loadSnapshot, saveSnapshot } from '../../core/data/repository'
import { selectAllPages } from '../../core/data/inChunks'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { dialysisDemoCandidates, dialysisDemoState } from './dialysisDemoData'
import { emptyDialysisState, SCHEDULE_DAYS, type DialysisAccess, type DialysisAccessType, type DialysisCensus, type DialysisCensusCounts, type DialysisEvent, type DialysisPatient, type DialysisSchedule, type DialysisSession, type DialysisSessionStatus, type DialysisState } from './dialysisModel'
import type { Database } from '../../core/supabase/database.types'

type Tables = Database['public']['Tables']
type PatientRow = Tables['dialysis_patients']['Row'] & { patient?: { patient_code: string, first_name: string | null, last_name: string | null, date_of_birth: string | null } | null }

const LOCAL_KEY = 'dialysis_local_state'
const isLocal = () => isDemoDataEnvironment() || isOwnerPreview()
const localId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
const must = <T>({ data, error }: { data: T | null, error: unknown }): T => { if (error) throw error; return data as T }
function client() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  return supabase
}
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

// --- Το demo του φυλλομετρητή -------------------------------------------------------------
function loadLocal(): DialysisState {
  const saved = loadSnapshot(LOCAL_KEY, null) as DialysisState | null
  if (saved && Array.isArray(saved.patients) && Array.isArray(saved.census)) return saved
  const state = isEmptyPreview() ? emptyDialysisState() : dialysisDemoState()
  saveSnapshot(LOCAL_KEY, state)
  return state
}
const saveLocal = (state: DialysisState) => { saveSnapshot(LOCAL_KEY, state); return state }

// --- Μετατροπή γραμμών --------------------------------------------------------------------
const toPatient = (row: PatientRow): DialysisPatient => ({
  id: row.id, patientId: row.patient_id, code: row.patient?.patient_code || '', firstName: row.patient?.first_name || '', lastName: row.patient?.last_name || '',
  dateOfBirth: row.patient?.date_of_birth || null, departmentId: row.department_id, startedOn: row.started_on, schedule: row.schedule as DialysisSchedule,
  scheduleDays: (row.schedule_days || []).map(Number), shift: Number(row.shift) || 1, station: row.station, machine: row.machine,
  dedicatedMachine: Boolean(row.dedicated_machine), hbsagPositive: Boolean(row.hbsag_positive), status: row.status === 'ended' ? 'ended' : 'active',
  endedOn: row.ended_on, endReason: row.end_reason, notes: row.notes,
})
const toAccess = (row: Tables['dialysis_accesses']['Row']): DialysisAccess => ({ id: row.id, dialysisPatientId: row.dialysis_patient_id, accessType: row.access_type as DialysisAccessType, site: row.site, placedOn: row.placed_on, endedOn: row.ended_on, endReason: row.end_reason, notes: row.notes })
const toSession = (row: Tables['dialysis_sessions']['Row']): DialysisSession => ({ id: row.id, dialysisPatientId: row.dialysis_patient_id, sessionDate: row.session_date, shift: row.shift, station: row.station, machine: row.machine, status: row.status as DialysisSessionStatus, notes: row.notes })
const toEvent = (row: Tables['dialysis_events']['Row']): DialysisEvent => ({
  id: row.id, dialysisPatientId: row.dialysis_patient_id, eventDate: row.event_date, kind: row.kind as DialysisEvent['kind'], accessType: row.access_type as DialysisAccessType | null,
  organism: row.organism, antimicrobial: row.antimicrobial, bsiSource: row.bsi_source as DialysisEvent['bsiSource'], accessSigns: row.access_signs || [],
  status: row.status as DialysisEvent['status'], notes: row.notes, microbiologyResultId: row.microbiology_result_id,
})
const toCensus = (row: Tables['dialysis_census']['Row']): DialysisCensus => ({ id: row.id, month: row.month, censusDate: row.census_date, avf: row.avf, avg: row.avg, tunneled_cvc: row.tunneled_cvc, nontunneled_cvc: row.nontunneled_cvc, other: row.other, notes: row.notes })

// Όλη η ενότητα ενός οργανισμού: οι συνεδρίες των τελευταίων 120 ημερών (αρκούν για τη σημερινή εικόνα και την ιστορία
// του ασθενή), τα υπόλοιπα ολόκληρα.
export async function loadDialysisState(organizationId: string | null | undefined): Promise<DialysisState> {
  if (isLocal()) return loadLocal()
  if (!organizationId) return emptyDialysisState()
  const db = client()
  const since = addDays(hospitalToday(), -120)
  const [patients, accesses, sessions, events, census, inpatients, identities] = await Promise.all([
    selectAllPages(() => db.from('dialysis_patients').select('*').eq('organization_id', organizationId).order('started_on')),
    selectAllPages(() => db.from('dialysis_accesses').select('*').eq('organization_id', organizationId).order('placed_on')),
    selectAllPages(() => db.from('dialysis_sessions').select('*').eq('organization_id', organizationId).gte('session_date', since).order('session_date')),
    selectAllPages(() => db.from('dialysis_events').select('*').eq('organization_id', organizationId).order('event_date')),
    selectAllPages(() => db.from('dialysis_census').select('*').eq('organization_id', organizationId).order('month')),
    db.rpc('dialysis_inpatients', { p_organization_id: organizationId }).then(result => result.error ? [] : result.data || []),
    // Κωδικός και όνομα από ασφαλή ανάγνωση της Αιμοκάθαρσης: ο ασθενής που νοσηλεύεται σε άλλο τμήμα δεν φαίνεται
    // πια στον πίνακα των ασθενών για τον χρήστη της μονάδας, αλλά η μονάδα πρέπει να ξέρει ποιον αιμοκαθαίρει.
    db.rpc('dialysis_patient_identities', { p_organization_id: organizationId }).then(result => must(result) || []),
  ])
  // Όσοι της μονάδας νοσηλεύονται τώρα: μόνο η ένδειξη, όχι η νοσηλεία (ο χρήστης της μονάδας μπορεί να μη βλέπει τα άλλα τμήματα).
  const inpatientOf = new Map(inpatients.map(row => [row.dialysis_patient_id, { department: row.department_name, since: row.admission_date }]))
  const identityOf = new Map(identities.map(row => [row.dialysis_patient_id, row]))
  return {
    patients: (patients as PatientRow[]).map(row => ({ ...toPatient({ ...row, patient: identityOf.get(row.id) || null }), inpatient: inpatientOf.get(row.id) || null })),
    accesses: (accesses as Tables['dialysis_accesses']['Row'][]).map(toAccess),
    sessions: (sessions as Tables['dialysis_sessions']['Row'][]).map(toSession),
    events: (events as Tables['dialysis_events']['Row'][]).map(toEvent),
    census: (census as Tables['dialysis_census']['Row'][]).map(toCensus),
  }
}

// Τα τμήματα αιμοκάθαρσης του οργανισμού (departments.is_dialysis): εκεί γράφεται ένας νέος ασθενής.
export async function loadDialysisDepartments(organizationId: string | null | undefined): Promise<Array<{ id: string, name: string }>> {
  if (isLocal()) return [{ id: 'dialysis-unit', name: 'Μονάδα αιμοκάθαρσης' }]
  if (!organizationId) return []
  const rows = must(await client().from('departments').select('id, name').eq('organization_id', organizationId).eq('is_dialysis', true).eq('is_active', true).order('name'))
  return rows || []
}

// --- Προσθήκη από το τμήμα ----------------------------------------------------------------------------
// Ασθενείς με καταγραφή στη μονάδα τους τελευταίους 3 μήνες που δεν είναι ακόμα στο πρόγραμμα
// (public.dialysis_unit_candidates). Μπαίνουν με την υπάρχουσα καρτέλα τους, χωρίς νέο κωδικό.
export interface DialysisUnitCandidate { patientId: string, code: string, firstName: string, lastName: string, firstSeen: string, lastSeen: string, visits: number, openNow: boolean }
export async function loadDialysisUnitCandidates(organizationId: string | null | undefined): Promise<DialysisUnitCandidate[]> {
  // Το demo δείχνει τους ασθενείς της μονάδας που δεν έχουν μπει ακόμα στο πρόγραμμα (κανέναν στο άδειο νοσοκομείο).
  if (isLocal()) { const enrolled = new Set(loadLocal().patients.map(row => row.patientId)); return isEmptyPreview() ? [] : dialysisDemoCandidates().filter(row => !enrolled.has(row.patientId)) }
  if (!organizationId) return []
  const rows = must(await client().rpc('dialysis_unit_candidates', { p_organization_id: organizationId }))
  return (rows || []).map(row => ({ patientId: row.patient_id, code: row.patient_code, firstName: row.first_name || '', lastName: row.last_name || '', firstSeen: row.first_seen, lastSeen: row.last_seen, visits: Number(row.visits) || 0, openNow: Boolean(row.open_now) }))
}
// Γράφει τους επιλεγμένους στο πρόγραμμα, έναν-έναν· η προσπέλαση συμπληρώνεται μετά στην καρτέλα του καθενός.
export async function enrollDialysisCandidates(organizationId: string | null | undefined, departmentId: string | null, candidates: DialysisUnitCandidate[], plan: { schedule: DialysisSchedule, shift: number }): Promise<{ added: number, failed: number }> {
  let added = 0, failed = 0
  if (isLocal()) {
    const state = loadLocal()
    for (const candidate of candidates) {
      state.patients.push({ id: localId('dp'), patientId: candidate.patientId, code: candidate.code, firstName: candidate.firstName, lastName: candidate.lastName, departmentId: departmentId || null, startedOn: candidate.firstSeen, schedule: plan.schedule, scheduleDays: SCHEDULE_DAYS[plan.schedule], shift: plan.shift, dedicatedMachine: false, hbsagPositive: false, status: 'active' })
      added += 1
    }
    saveLocal(state)
    return { added, failed }
  }
  for (const candidate of candidates) {
    const { error } = await client().rpc('dialysis_register_patient', {
      p_organization_id: organizationId as string, p_department_id: departmentId as string, p_patient_id: candidate.patientId,
      p_first_name: '', p_last_name: '', p_father_name: '', p_date_of_birth: null as unknown as string, p_sex: '', p_record_number: '',
      p_started_on: candidate.firstSeen, p_schedule: plan.schedule, p_schedule_days: SCHEDULE_DAYS[plan.schedule], p_shift: plan.shift,
      p_station: '', p_machine: '', p_dedicated_machine: false, p_hbsag_positive: false,
      p_access_type: null as unknown as string, p_access_site: '', p_access_placed_on: null as unknown as string,
    })
    if (error) failed += 1; else added += 1
  }
  return { added, failed }
}

// --- Ποιο τμήμα είναι η μονάδα αιμοκάθαρσης ---------------------------------------------------------
// Όταν ανοίγει η ενότητα σε ένα νοσοκομείο, ορίζεται ποιο τμήμα είναι η μονάδα (departments.is_dialysis): εκεί
// γράφονται οι ασθενείς και από εκεί παίρνουν δικαίωμα ο Προϊστάμενος και οι χρήστες του. Μπορεί να γίνει και αργότερα.
export const NEW_DIALYSIS_UNIT = 'new'
export type DialysisUnitChoice = { id: string, name: string, isDialysis: boolean }
const UNIT_NAME = /νεφρ|αιμοκ|μτν|τεχνητ|dialys|nephro|renal/i
// Το τμήμα που μοιάζει με μονάδα αιμοκάθαρσης από το όνομα (π.χ. «Μονάδα Τεχνητού Νεφρού»).
export const suggestedDialysisUnit = (rows: DialysisUnitChoice[]) => rows.find(row => row.isDialysis) || rows.find(row => UNIT_NAME.test(row.name)) || null

export async function loadDialysisUnitChoices(organizationId: string | null | undefined): Promise<DialysisUnitChoice[]> {
  if (isLocal() || !organizationId) return []
  const rows = must(await client().from('departments').select('id, name, is_dialysis, is_kitchen').eq('organization_id', organizationId).eq('is_active', true).order('name'))
  return (rows || []).filter(row => !row.is_kitchen).map(row => ({ id: row.id, name: row.name, isDialysis: Boolean(row.is_dialysis) }))
}

// Ορίζει το τμήμα ως μονάδα αιμοκάθαρσης· με NEW_DIALYSIS_UNIT φτιάχνει νέο τμήμα «Μονάδα αιμοκάθαρσης».
export async function setDialysisUnit(organizationId: string | null | undefined, departmentId: string, en = false): Promise<void> {
  if (isLocal() || !organizationId || !departmentId) return
  const db = client()
  if (departmentId === NEW_DIALYSIS_UNIT) {
    must(await db.from('departments').insert({ organization_id: organizationId, name: en ? 'Dialysis unit' : 'Μονάδα αιμοκάθαρσης', is_active: true, is_dialysis: true, is_kitchen: false }).select('id').single())
    return
  }
  must(await db.from('departments').update({ is_dialysis: true, is_kitchen: false }).eq('organization_id', organizationId).eq('id', departmentId).select('id').single())
}

// --- Νέος ασθενής -------------------------------------------------------------------------
export interface DialysisPatientDraft {
  firstName: string
  lastName: string
  fatherName?: string
  dateOfBirth?: string
  sex?: string
  recordNumber?: string
  departmentId?: string | null
  startedOn: string
  schedule: DialysisSchedule
  scheduleDays: number[]
  shift: number
  station?: string
  machine?: string
  dedicatedMachine: boolean
  hbsagPositive: boolean
  accessType: DialysisAccessType
  accessSite?: string
  accessPlacedOn?: string
}

export async function registerDialysisPatient(organizationId: string | null | undefined, draft: DialysisPatientDraft): Promise<string> {
  const scheduleDays = draft.schedule === 'other' ? draft.scheduleDays : SCHEDULE_DAYS[draft.schedule]
  if (isLocal()) {
    const state = loadLocal()
    const id = localId('dp')
    const code = `ΑΙΜ-${String(state.patients.length + 1).padStart(4, '0')}`
    state.patients.push({ id, patientId: localId('dpat'), code, firstName: draft.firstName.trim(), lastName: draft.lastName.trim(), dateOfBirth: draft.dateOfBirth || null, departmentId: draft.departmentId || null, startedOn: draft.startedOn, schedule: draft.schedule, scheduleDays, shift: draft.shift, station: draft.station || null, machine: draft.machine || null, dedicatedMachine: draft.dedicatedMachine, hbsagPositive: draft.hbsagPositive, status: 'active' })
    state.accesses.push({ id: localId('da'), dialysisPatientId: id, accessType: draft.accessType, site: draft.accessSite || null, placedOn: draft.accessPlacedOn || draft.startedOn })
    saveLocal(state)
    return id
  }
  const { data, error } = await client().rpc('dialysis_register_patient', {
    p_organization_id: organizationId as string, p_department_id: draft.departmentId || null as unknown as string, p_patient_id: null as unknown as string,
    p_first_name: draft.firstName, p_last_name: draft.lastName, p_father_name: draft.fatherName || '', p_date_of_birth: draft.dateOfBirth || null as unknown as string,
    p_sex: draft.sex || '', p_record_number: draft.recordNumber || '', p_started_on: draft.startedOn, p_schedule: draft.schedule, p_schedule_days: scheduleDays,
    p_shift: draft.shift, p_station: draft.station || '', p_machine: draft.machine || '', p_dedicated_machine: draft.dedicatedMachine, p_hbsag_positive: draft.hbsagPositive,
    p_access_type: draft.accessType, p_access_site: draft.accessSite || '', p_access_placed_on: draft.accessPlacedOn || draft.startedOn,
  })
  if (error) throw error
  return data as string
}

// Αλλαγή προγράμματος / στοιχείων ή λήξη συμμετοχής στο πρόγραμμα.
export type DialysisPatientPatch = Partial<Pick<DialysisPatient, 'schedule' | 'scheduleDays' | 'shift' | 'station' | 'machine' | 'dedicatedMachine' | 'hbsagPositive' | 'status' | 'endedOn' | 'endReason' | 'notes'>>
export async function updateDialysisPatient(organizationId: string | null | undefined, id: string, patch: DialysisPatientPatch): Promise<void> {
  const scheduleDays = patch.schedule && patch.schedule !== 'other' ? SCHEDULE_DAYS[patch.schedule] : patch.scheduleDays
  if (isLocal()) {
    const state = loadLocal()
    state.patients = state.patients.map(row => row.id === id ? { ...row, ...patch, ...(scheduleDays ? { scheduleDays } : {}) } : row)
    saveLocal(state)
    return
  }
  const update: Tables['dialysis_patients']['Update'] = {}
  if (patch.schedule) update.schedule = patch.schedule
  if (scheduleDays) update.schedule_days = scheduleDays
  if (patch.shift != null) update.shift = patch.shift
  if ('station' in patch) update.station = patch.station || null
  if ('machine' in patch) update.machine = patch.machine || null
  if (patch.dedicatedMachine != null) update.dedicated_machine = patch.dedicatedMachine
  if (patch.hbsagPositive != null) update.hbsag_positive = patch.hbsagPositive
  if (patch.status) update.status = patch.status
  if ('endedOn' in patch) update.ended_on = patch.endedOn || null
  if ('endReason' in patch) update.end_reason = patch.endReason || null
  if ('notes' in patch) update.notes = patch.notes || null
  must(await client().from('dialysis_patients').update(update).eq('organization_id', organizationId as string).eq('id', id))
}

// --- Συνεδρίες ------------------------------------------------------------------------------
// «Έγινε» ή «Απουσία» για μια ημέρα (μία εγγραφή ανά ασθενή και ημέρα· ξανά πάτημα αλλάζει την κατάσταση).
export async function markDialysisSession(organizationId: string | null | undefined, patient: DialysisPatient, date: string, status: DialysisSessionStatus): Promise<void> {
  if (isLocal()) {
    const state = loadLocal()
    const existing = state.sessions.find(row => row.dialysisPatientId === patient.id && row.sessionDate === date)
    if (existing) existing.status = status
    else state.sessions.push({ id: localId('ds'), dialysisPatientId: patient.id, sessionDate: date, shift: patient.shift, station: patient.station, machine: patient.machine, status })
    saveLocal(state)
    return
  }
  // Υπάρχουσα συνεδρία: αλλάζει μόνο η κατάσταση· βάρδια, θέση και μηχάνημα εκείνης της ημέρας μένουν όπως καταγράφηκαν.
  const db = client()
  const existing = must(await db.from('dialysis_sessions').update({ status }).eq('organization_id', organizationId as string).eq('dialysis_patient_id', patient.id).eq('session_date', date).select('id'))
  if (existing?.length) return
  must(await db.from('dialysis_sessions').upsert({ organization_id: organizationId as string, dialysis_patient_id: patient.id, session_date: date, shift: patient.shift, station: patient.station || null, machine: patient.machine || null, status }, { onConflict: 'dialysis_patient_id,session_date' }))
}

// --- Προσπελάσεις -------------------------------------------------------------------------
// Νέα προσπέλαση: η τρέχουσα κλείνει την ίδια ημέρα με τον λόγο που δόθηκε.
export async function addDialysisAccess(organizationId: string | null | undefined, dialysisPatientId: string, draft: { accessType: DialysisAccessType, site?: string, placedOn: string, previousEndReason?: string }): Promise<void> {
  if (isLocal()) {
    const state = loadLocal()
    state.accesses = state.accesses.map(row => row.dialysisPatientId === dialysisPatientId && !row.endedOn ? { ...row, endedOn: draft.placedOn, endReason: draft.previousEndReason || 'replaced' } : row)
    state.accesses.push({ id: localId('da'), dialysisPatientId, accessType: draft.accessType, site: draft.site || null, placedOn: draft.placedOn })
    saveLocal(state)
    return
  }
  const db = client()
  must(await db.from('dialysis_accesses').update({ ended_on: draft.placedOn, end_reason: draft.previousEndReason || 'replaced' }).eq('organization_id', organizationId as string).eq('dialysis_patient_id', dialysisPatientId).is('ended_on', null))
  must(await db.from('dialysis_accesses').insert({ organization_id: organizationId as string, dialysis_patient_id: dialysisPatientId, access_type: draft.accessType, site: draft.site || null, placed_on: draft.placedOn }))
}

// --- Συμβάντα -----------------------------------------------------------------------------
export type DialysisEventDraft = Pick<DialysisEvent, 'dialysisPatientId' | 'eventDate' | 'kind' | 'accessType' | 'organism' | 'antimicrobial' | 'bsiSource' | 'accessSigns' | 'notes'>
export async function addDialysisEvent(organizationId: string | null | undefined, draft: DialysisEventDraft): Promise<void> {
  if (isLocal()) {
    const state = loadLocal()
    state.events.push({ ...draft, id: localId('de'), status: 'confirmed' })
    saveLocal(state)
    return
  }
  must(await client().from('dialysis_events').insert({ organization_id: organizationId as string, dialysis_patient_id: draft.dialysisPatientId, event_date: draft.eventDate, kind: draft.kind, access_type: draft.accessType || null, organism: draft.organism || null, antimicrobial: draft.antimicrobial || null, bsi_source: draft.bsiSource || null, access_signs: draft.accessSigns, notes: draft.notes || null, status: 'confirmed' }))
}
// Επιβεβαίωση (με την πηγή της λοίμωξης) ή απόρριψη μιας πρότασης του Εργαστηρίου.
export async function reviewDialysisEvent(organizationId: string | null | undefined, id: string, patch: Pick<DialysisEvent, 'status'> & Partial<Pick<DialysisEvent, 'bsiSource' | 'notes'>>): Promise<void> {
  if (isLocal()) {
    const state = loadLocal()
    state.events = state.events.map(row => row.id === id ? { ...row, ...patch } : row)
    saveLocal(state)
    return
  }
  const update: Tables['dialysis_events']['Update'] = { status: patch.status }
  if ('bsiSource' in patch) update.bsi_source = patch.bsiSource || null
  if ('notes' in patch) update.notes = patch.notes || null
  must(await client().from('dialysis_events').update(update).eq('organization_id', organizationId as string).eq('id', id))
}

// --- Μηνιαία μέτρηση ----------------------------------------------------------------------
export async function saveDialysisCensus(organizationId: string | null | undefined, month: string, censusDate: string, counts: DialysisCensusCounts): Promise<void> {
  if (isLocal()) {
    const state = loadLocal()
    state.census = [...state.census.filter(row => row.month !== month), { id: localId('dc'), month, censusDate, ...counts }].sort((a, b) => a.month.localeCompare(b.month))
    saveLocal(state)
    return
  }
  must(await client().from('dialysis_census').upsert({ organization_id: organizationId as string, month, census_date: censusDate, ...counts }, { onConflict: 'organization_id,month' }))
}
