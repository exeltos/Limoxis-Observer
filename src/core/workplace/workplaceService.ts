// Υβριδικό προσωπικό (δεύτερο τμήμα): ανάγνωση και εγγραφή.
// Νοσοκομείο: organizations.laboratory_department_id (το τμήμα με τύπο «Εργαστήριο»), organization_members.second_department_id,
// member_workplace_choices και τα RPC set_member_second_department / second_department_members / my_workplace_state /
// choose_my_workplace_department / member_workplace_history (20261231670500· το workplace_on_duty δεν καλείται: κανείς
// δεν βλέπει ποιος εργάζεται σήμερα, ιδιοκτήτης 10/12/2026). Demo (νοσοκομείο-δείγμα του browser): στη μνήμη της
// καρτέλας, ποτέ στη βάση. Οι πίνακες και τα RPC είναι νεότερα από τους παραγόμενους τύπους: ο client χωρίς τύπους.
// Πριν εφαρμοστεί η μετάβαση, κάθε ανάγνωση της κατάστασης απαντά «όχι υβριδικός» και η εφαρμογή δουλεύει όπως πριν.
import { supabase } from '../supabase/client'
import { hospitalDate, hospitalToday } from '../dates/hospitalDate'
import { readSessionJson, writeSessionJson } from '../storage/browserStorage'
import { loadSnapshot } from '../data/repository'
import { EMPTY_WORKPLACE_STATE, isWorkplace, type WorkplaceChoice, type WorkplaceDepartment, type WorkplaceState } from './workplaceModel'
import type { SupabaseClient } from '@supabase/supabase-js'

const cloud = () => { if (!supabase) throw new Error('Supabase is not configured.'); return supabase as unknown as SupabaseClient }

// ---- Demo -------------------------------------------------------------------------------------------------
// Τα τμήματα του δείγματος έχουν ως id το όνομά τους (βιβλιοθήκη «Τμήματα» του Demo).
export const DEMO_BLOOD_BANK: WorkplaceDepartment = Object.freeze({ id: 'Αιμοδοσία', name: 'Αιμοδοσία' })
// Το τμήμα με τύπο «Εργαστήριο» στη βιβλιοθήκη του δείγματος.
export const DEMO_LABORATORY: WorkplaceDepartment = Object.freeze({ id: 'Εργαστήριο', name: 'Εργαστήριο', laboratory: true })
// Ο χρήστης εργαστηρίου του δείγματος στη λίστα «Χρήστες» (DEMO-MEMBER-003) εργάζεται και στην Αιμοδοσία.
export const DEMO_HYBRID_MEMBER = 'DEMO-MEMBER-003'
export const DEMO_HYBRID_USER = 'DEMO-USER-003'
// Ο χρήστης της προεπισκόπησης ρόλου στο δείγμα.
export const DEMO_SELF = 'demo-self'
const DEMO_KEY = 'limoxis.demo-workplaces'

// second: το δεύτερο τμήμα κάθε συμμετοχής (id = όνομα τμήματος).
interface DemoStore { second: Record<string, string>, choices: WorkplaceChoice[] }

const athensAt = (day: string, time: string) => {
  // Η στιγμή «ημέρα, ώρα» της Αθήνας (χειμώνας +02:00, καλοκαίρι +03:00): δοκιμάζει και τα δύο.
  for (const offset of ['+02:00', '+03:00']) { const at = new Date(`${day}T${time}:00${offset}`); if (hospitalDate(at) === day && at.toISOString()) return at.toISOString() }
  return new Date(`${day}T${time}:00Z`).toISOString()
}
const shiftDay = (day: string, days: number) => { const at = new Date(`${day}T12:00:00Z`); at.setUTCDate(at.getUTCDate() + days); return at.toISOString().slice(0, 10) }

function demoSeed(): DemoStore {
  const today = hospitalToday(), yesterday = shiftDay(today, -1)
  const row = (id: string, department: WorkplaceDepartment, day: string, time: string): WorkplaceChoice => ({ id, userId: DEMO_HYBRID_USER, name: 'Εργαστήριο Demo', workplace: department.id === DEMO_BLOOD_BANK.id ? 'blood_bank' : 'laboratory', departmentId: department.id, departmentName: department.name, chosenAt: athensAt(day, time), workDate: day })
  return {
    second: { [DEMO_HYBRID_MEMBER]: DEMO_BLOOD_BANK.id, [DEMO_SELF]: DEMO_BLOOD_BANK.id },
    choices: [
      row('demo-wp-1', DEMO_LABORATORY, yesterday, '07:02'),
      row('demo-wp-2', DEMO_BLOOD_BANK, yesterday, '11:30'),
      row('demo-wp-5', DEMO_LABORATORY, today, '07:04'),
    ],
  }
}

function demoStore(): DemoStore {
  const saved = readSessionJson(DEMO_KEY) as DemoStore | null
  // Ένα αποθηκευμένο δείγμα άλλης ημέρας (ή παλιάς μορφής) ξαναφτιάχνεται, ώστε το «σήμερα» να έχει πάντα εγγραφές.
  if (saved && saved.second && Array.isArray(saved.choices) && saved.choices.some(item => item.workDate === hospitalToday())) return saved
  const seed = demoSeed()
  writeSessionJson(DEMO_KEY, seed)
  return seed
}
const saveDemo = (store: DemoStore) => { writeSessionJson(DEMO_KEY, store) }
const demoDepartment = (name: string | null | undefined): WorkplaceDepartment | null => name ? { id: name, name } : null

// Το Εργαστήριο του δείγματος: το τμήμα με τύπο «Εργαστήριο» στη βιβλιοθήκη του Demo (με τις αλλαγές του
// χρήστη)· μια παλιά αποθηκευμένη βιβλιοθήκη χωρίς είδος κρατά το «Εργαστήριο».
export function demoLaboratoryDepartment(): WorkplaceDepartment | null {
  const stored = loadSnapshot('management_libraries', {}) as { departments?: unknown } | null
  const rows = Array.isArray(stored?.departments) ? stored.departments as [string, string, { departmentType?: string, active?: boolean } | undefined][] : null
  if (!rows) return DEMO_LABORATORY
  const live = rows.filter(row => Array.isArray(row) && row[2]?.active !== false)
  const marked = live.find(row => row[2]?.departmentType === 'laboratory')
  if (marked) return { id: String(marked[0]), name: String(marked[0]), laboratory: true }
  return live.some(row => row[0] === DEMO_LABORATORY.id) && !live.some(row => row[2]?.departmentType) ? DEMO_LABORATORY : null
}

// ---- Ανάγνωση της βάσης ----------------------------------------------------------------------------------
type ChoiceRow = { id: string, user_id: string, workplace: string, department_id: string | null, department_name?: string | null, chosen_at: string, work_date: string, full_name?: string | null }
const choiceFromRow = (row: ChoiceRow | null | undefined): WorkplaceChoice | null => row && isWorkplace(row.workplace)
  ? { id: String(row.id || `${row.user_id}:${row.chosen_at}`), userId: row.user_id, workplace: row.workplace, departmentId: row.department_id || null, departmentName: row.department_name || undefined, chosenAt: row.chosen_at, workDate: row.work_date || hospitalDate(row.chosen_at), name: row.full_name || undefined }
  : null
type DepartmentJson = { id: string, name?: string | null, is_dialysis?: boolean | null, is_laboratory?: boolean | null } | null | undefined
const departmentFromJson = (row: DepartmentJson): WorkplaceDepartment | null => row?.id ? { id: String(row.id), name: String(row.name || ''), dialysis: Boolean(row.is_dialysis), laboratory: Boolean(row.is_laboratory) } : null

// Το Τμήμα εργαστηρίου του νοσοκομείου (organizations.laboratory_department_id, το τμήμα με τύπο «Εργαστήριο»):
// οι Προϊστάμενοι και οι Χρήστες αυτού του τμήματος είναι το προσωπικό του εργαστηρίου. null: δεν έχει οριστεί.
export async function loadLaboratoryDepartment(organizationId: string | null | undefined, { isDemo = false } = {}): Promise<WorkplaceDepartment | null> {
  if (isDemo) return demoLaboratoryDepartment()
  if (!organizationId || !supabase) return null
  const { data, error } = await cloud().from('organizations').select('laboratory_department_id').eq('id', organizationId).maybeSingle()
  if (error || !data?.laboratory_department_id) return null
  const { data: department } = await cloud().from('departments').select('id,name').eq('id', data.laboratory_department_id).maybeSingle()
  return { id: String(data.laboratory_department_id), name: String(department?.name || ''), laboratory: true }
}

// Η κατάσταση του συνδεδεμένου χρήστη (my_workplace_state). Δείγμα: υβριδικός όποιος βλέπει την εφαρμογή ως
// ρόλος εργαστηρίου, με κύριο τμήμα το Εργαστήριο και δεύτερο την Αιμοδοσία.
export async function loadWorkplaceState(organizationId: string | null | undefined, userId: string | null | undefined, { isDemo = false, demoHybrid = false } = {}): Promise<WorkplaceState> {
  if (isDemo) {
    const store = demoStore()
    const own = store.choices.filter(item => item.userId === DEMO_SELF).sort((a, b) => String(b.chosenAt).localeCompare(String(a.chosenAt)))
    const lab = demoLaboratoryDepartment()
    const second = demoDepartment(store.second[DEMO_SELF])
    return { hybrid: demoHybrid && Boolean(second), main: lab ? { ...lab } : DEMO_LABORATORY, second, latest: own[0] || null }
  }
  if (!organizationId || !userId || !supabase) return EMPTY_WORKPLACE_STATE
  try {
    const { data, error } = await cloud().rpc('my_workplace_state', { p_organization_id: organizationId })
    const state = data as { hybrid?: boolean, main?: DepartmentJson, second?: DepartmentJson, latest?: ChoiceRow | null } | null
    if (error || !state?.hybrid) return EMPTY_WORKPLACE_STATE
    return { hybrid: true, main: departmentFromJson(state.main), second: departmentFromJson(state.second), latest: choiceFromRow(state.latest) }
  } catch {
    return EMPTY_WORKPLACE_STATE
  }
}

// Ένα από τα δύο τμήματα (null: το κύριο, όταν ο χρήστης εργαστηρίου δεν έχει τμήμα): νέα εγγραφή του ιστορικού
// (ώρα και ημέρα από τον server).
export async function chooseWorkplace(organizationId: string | null | undefined, department: { id: string | null, name: string, second: boolean }, { isDemo = false, name = '' } = {}): Promise<WorkplaceChoice> {
  if (isDemo) {
    const store = demoStore()
    const at = new Date().toISOString()
    const choice: WorkplaceChoice = { id: `demo-wp-${Date.now()}`, userId: DEMO_SELF, name, workplace: department.second ? 'blood_bank' : 'laboratory', departmentId: department.id, departmentName: department.name, chosenAt: at, workDate: hospitalDate(at) }
    saveDemo({ ...store, choices: [...store.choices, choice] })
    return choice
  }
  if (!organizationId) throw new Error('Organization is required.')
  const { data, error } = await cloud().rpc('choose_my_workplace_department', { p_organization_id: organizationId, p_department_id: department.id })
  if (error) throw error
  const choice = choiceFromRow(data as ChoiceRow)
  if (!choice) throw new Error('WORKPLACE_NOT_SAVED')
  return choice
}

// Οι χώροι εργασίας ενός χρήστη με το όνομα του τμήματος, νεότεροι πρώτοι (καρτέλα χρήστη «Χώροι εργασίας»).
export async function loadWorkplaceHistory(organizationId: string | null | undefined, userId: string | null | undefined, { isDemo = false, limit = 30 } = {}): Promise<WorkplaceChoice[]> {
  if (isDemo) return demoStore().choices.filter(item => item.userId === userId).sort((a, b) => String(b.chosenAt).localeCompare(String(a.chosenAt))).slice(0, limit)
  if (!organizationId || !userId || !supabase) return []
  const { data, error } = await cloud().rpc('member_workplace_history', { p_organization_id: organizationId, p_user_id: userId, p_limit: limit })
  if (error) throw error
  return ((data || []) as ChoiceRow[]).map(choiceFromRow).filter((row): row is WorkplaceChoice => Boolean(row))
}

// Το δεύτερο τμήμα κάθε συμμετοχής του νοσοκομείου (id συμμετοχής → τμήμα).
export async function loadSecondDepartments(organizationId: string | null | undefined, { isDemo = false } = {}): Promise<Map<string, WorkplaceDepartment>> {
  if (isDemo) return new Map(Object.entries(demoStore().second).filter(([id]) => id !== DEMO_SELF).map(([id, name]) => [id, { id: name, name }]))
  if (!organizationId || !supabase) return new Map()
  const { data, error } = await cloud().rpc('second_department_members', { p_organization_id: organizationId })
  if (error) throw error
  return new Map(((data || []) as { membership_id: string, department_id: string, department_name: string | null }[]).map(row => [row.membership_id, { id: row.department_id, name: String(row.department_name || '') }]))
}

// «Εργάζεται και σε δεύτερο τμήμα»: το τμήμα, ή null για «όχι».
export async function setMemberSecondDepartment(organizationId: string | null | undefined, membershipId: string, departmentId: string | null, { isDemo = false } = {}): Promise<void> {
  if (isDemo) {
    const store = demoStore()
    const second = { ...store.second }
    if (departmentId) second[membershipId] = departmentId
    else delete second[membershipId]
    saveDemo({ ...store, second })
    return
  }
  if (!organizationId) throw new Error('Organization is required.')
  const { error } = await cloud().rpc('set_member_second_department', { p_organization_id: organizationId, p_membership_id: membershipId, p_department_id: departmentId || null })
  if (error) throw error
}
