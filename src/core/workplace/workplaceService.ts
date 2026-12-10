// Υβριδικό προσωπικό (Κεντρικά εργαστήρια και Αιμοδοσία): ανάγνωση και εγγραφή.
// Νοσοκομείο: organizations.blood_bank_department_id, organization_members.is_hybrid, member_workplace_choices και
// τα RPC set_organization_blood_bank_department / set_member_hybrid / hybrid_members / choose_my_workplace
// (20261231670000· το workplace_on_duty δεν καλείται: κανείς δεν βλέπει ποιος εργάζεται σήμερα, ιδιοκτήτης 10/12/2026). Demo (νοσοκομείο-δείγμα του browser): στη μνήμη της καρτέλας, ποτέ στη βάση.
// Οι πίνακες και τα RPC είναι νεότερα από τους παραγόμενους τύπους: ο client χωρίς τύπους.
// Πριν εφαρμοστεί η μετάβαση, κάθε ανάγνωση της κατάστασης απαντά «όχι υβριδικός» και η εφαρμογή δουλεύει όπως πριν.
import { supabase } from '../supabase/client'
import { hospitalDate, hospitalToday } from '../dates/hospitalDate'
import { readSessionJson, writeSessionJson } from '../storage/browserStorage'
import { EMPTY_WORKPLACE_STATE, isWorkplace, type BloodBankDepartment, type Workplace, type WorkplaceChoice, type WorkplaceState } from './workplaceModel'
import type { SupabaseClient } from '@supabase/supabase-js'

const cloud = () => { if (!supabase) throw new Error('Supabase is not configured.'); return supabase as unknown as SupabaseClient }

// ---- Demo -------------------------------------------------------------------------------------------------
// Το τμήμα της Αιμοδοσίας του δείγματος (τα τμήματα του δείγματος έχουν ως id το όνομά τους).
export const DEMO_BLOOD_BANK: BloodBankDepartment = Object.freeze({ id: 'Αιμοδοσία', name: 'Αιμοδοσία' })
// Το Τμήμα εργαστηρίου του δείγματος (ρύθμιση «Τμήμα εργαστηρίου»).
export const DEMO_LABORATORY: BloodBankDepartment = Object.freeze({ id: 'Εργαστήριο', name: 'Εργαστήριο' })
// Ο χρήστης εργαστηρίου του δείγματος στη λίστα «Χρήστες» (DEMO-MEMBER-003) είναι υβριδικός.
export const DEMO_HYBRID_MEMBER = 'DEMO-MEMBER-003'
export const DEMO_HYBRID_USER = 'DEMO-USER-003'
// Ο χρήστης της προεπισκόπησης ρόλου στο δείγμα.
export const DEMO_SELF = 'demo-self'
const DEMO_KEY = 'limoxis.demo-workplaces'

interface DemoStore { bloodBank: string | null, laboratory?: string | null, hybrid: string[], choices: WorkplaceChoice[] }

const athensAt = (day: string, time: string) => {
  // Η στιγμή «ημέρα, ώρα» της Αθήνας (χειμώνας +02:00, καλοκαίρι +03:00): δοκιμάζει και τα δύο.
  for (const offset of ['+02:00', '+03:00']) { const at = new Date(`${day}T${time}:00${offset}`); if (hospitalDate(at) === day && at.toISOString()) return at.toISOString() }
  return new Date(`${day}T${time}:00Z`).toISOString()
}
const shiftDay = (day: string, days: number) => { const at = new Date(`${day}T12:00:00Z`); at.setUTCDate(at.getUTCDate() + days); return at.toISOString().slice(0, 10) }

function demoSeed(): DemoStore {
  const today = hospitalToday(), yesterday = shiftDay(today, -1)
  const row = (id: string, userId: string, name: string, workplace: Workplace, day: string, time: string): WorkplaceChoice => ({ id, userId, name, workplace, departmentId: workplace === 'blood_bank' ? DEMO_BLOOD_BANK.id : 'Εργαστήριο', chosenAt: athensAt(day, time), workDate: day })
  return {
    bloodBank: DEMO_BLOOD_BANK.id,
    laboratory: DEMO_LABORATORY.id,
    hybrid: [DEMO_HYBRID_MEMBER],
    choices: [
      row('demo-wp-1', DEMO_HYBRID_USER, 'Εργαστήριο Demo', 'laboratory', yesterday, '07:02'),
      row('demo-wp-2', DEMO_HYBRID_USER, 'Εργαστήριο Demo', 'blood_bank', yesterday, '11:30'),
      row('demo-wp-5', DEMO_HYBRID_USER, 'Εργαστήριο Demo', 'laboratory', today, '07:04'),
    ],
  }
}

function demoStore(): DemoStore {
  const saved = readSessionJson(DEMO_KEY) as DemoStore | null
  // Ένα αποθηκευμένο δείγμα άλλης ημέρας ξαναφτιάχνεται, ώστε το «σήμερα» να έχει πάντα εγγραφές.
  if (saved && Array.isArray(saved.choices) && saved.choices.some(item => item.workDate === hospitalToday())) return saved
  const seed = demoSeed()
  writeSessionJson(DEMO_KEY, seed)
  return seed
}
const saveDemo = (store: DemoStore) => { writeSessionJson(DEMO_KEY, store) }
const demoBloodBank = (store: DemoStore): BloodBankDepartment | null => store.bloodBank ? { id: store.bloodBank, name: store.bloodBank } : null
// Ένα δείγμα αποθηκευμένο πριν από τη ρύθμιση έχει το Εργαστήριο του δείγματος.
const demoLaboratory = (store: DemoStore): BloodBankDepartment | null => {
  const id = store.laboratory === undefined ? DEMO_LABORATORY.id : store.laboratory
  return id ? { id, name: id } : null
}

// ---- Ανάγνωση της βάσης ----------------------------------------------------------------------------------
type ChoiceRow = { id: string, user_id: string, workplace: string, department_id: string | null, chosen_at: string, work_date: string, full_name?: string | null }
const choiceFromRow = (row: ChoiceRow): WorkplaceChoice | null => isWorkplace(row?.workplace)
  ? { id: String(row.id || `${row.user_id}:${row.chosen_at}`), userId: row.user_id, workplace: row.workplace, departmentId: row.department_id || null, chosenAt: row.chosen_at, workDate: row.work_date || hospitalDate(row.chosen_at), name: row.full_name || undefined }
  : null

// Το τμήμα της Αιμοδοσίας του νοσοκομείου (null: δεν έχει οριστεί, ή η μετάβαση δεν έχει εφαρμοστεί).
export async function loadBloodBankDepartment(organizationId: string | null | undefined, { isDemo = false } = {}): Promise<BloodBankDepartment | null> {
  if (isDemo) return demoBloodBank(demoStore())
  if (!organizationId || !supabase) return null
  const { data, error } = await cloud().from('organizations').select('blood_bank_department_id').eq('id', organizationId).maybeSingle()
  if (error || !data?.blood_bank_department_id) return null
  const { data: department } = await cloud().from('departments').select('id,name').eq('id', data.blood_bank_department_id).maybeSingle()
  return { id: String(data.blood_bank_department_id), name: String(department?.name || '') }
}

// Το Τμήμα εργαστηρίου του νοσοκομείου (organizations.laboratory_department_id, 20261231670400): οι Προϊστάμενοι και
// οι Χρήστες αυτού του τμήματος είναι το προσωπικό του εργαστηρίου. null: δεν έχει οριστεί, ή η μετάβαση δεν έχει εφαρμοστεί.
export async function loadLaboratoryDepartment(organizationId: string | null | undefined, { isDemo = false } = {}): Promise<BloodBankDepartment | null> {
  if (isDemo) return demoLaboratory(demoStore())
  if (!organizationId || !supabase) return null
  const { data, error } = await cloud().from('organizations').select('laboratory_department_id').eq('id', organizationId).maybeSingle()
  if (error || !data?.laboratory_department_id) return null
  const { data: department } = await cloud().from('departments').select('id,name').eq('id', data.laboratory_department_id).maybeSingle()
  return { id: String(data.laboratory_department_id), name: String(department?.name || '') }
}

// Η κατάσταση του συνδεδεμένου χρήστη. Δείγμα: υβριδικός όποιος βλέπει την εφαρμογή ως ρόλος εργαστηρίου.
export async function loadWorkplaceState(organizationId: string | null | undefined, userId: string | null | undefined, { isDemo = false, demoHybrid = false } = {}): Promise<WorkplaceState> {
  if (isDemo) {
    const store = demoStore()
    const own = store.choices.filter(item => item.userId === DEMO_SELF).sort((a, b) => String(b.chosenAt).localeCompare(String(a.chosenAt)))
    return { hybrid: demoHybrid, bloodBank: demoBloodBank(store), latest: own[0] || null }
  }
  if (!organizationId || !userId || !supabase) return EMPTY_WORKPLACE_STATE
  try {
    const { data: member, error } = await cloud().from('organization_members').select('is_hybrid').eq('organization_id', organizationId).eq('user_id', userId).eq('status', 'active').maybeSingle()
    if (error || !member?.is_hybrid) return EMPTY_WORKPLACE_STATE
    const bloodBank = await loadBloodBankDepartment(organizationId)
    const { data: rows } = await cloud().from('member_workplace_choices').select('id,user_id,workplace,department_id,chosen_at,work_date').eq('organization_id', organizationId).eq('user_id', userId).order('chosen_at', { ascending: false }).limit(1)
    return { hybrid: true, bloodBank, latest: choiceFromRow((rows || [])[0] as ChoiceRow) }
  } catch {
    return EMPTY_WORKPLACE_STATE
  }
}

// «Κεντρικά εργαστήρια» ή «Αιμοδοσία»: νέα εγγραφή του ιστορικού (ώρα και ημέρα από τον server).
export async function chooseWorkplace(organizationId: string | null | undefined, workplace: Workplace, { isDemo = false, name = '' } = {}): Promise<WorkplaceChoice> {
  if (isDemo) {
    const store = demoStore()
    const at = new Date().toISOString()
    const choice: WorkplaceChoice = { id: `demo-wp-${Date.now()}`, userId: DEMO_SELF, name, workplace, departmentId: workplace === 'blood_bank' ? store.bloodBank : 'Εργαστήριο', chosenAt: at, workDate: hospitalDate(at) }
    saveDemo({ ...store, choices: [...store.choices, choice] })
    return choice
  }
  if (!organizationId) throw new Error('Organization is required.')
  const { data, error } = await cloud().rpc('choose_my_workplace', { p_organization_id: organizationId, p_workplace: workplace })
  if (error) throw error
  const choice = choiceFromRow(data as ChoiceRow)
  if (!choice) throw new Error('WORKPLACE_NOT_SAVED')
  return choice
}

// Οι χώροι εργασίας ενός χρήστη, νεότεροι πρώτοι (καρτέλα χρήστη «Χώροι εργασίας»).
export async function loadWorkplaceHistory(organizationId: string | null | undefined, userId: string | null | undefined, { isDemo = false, limit = 30 } = {}): Promise<WorkplaceChoice[]> {
  if (isDemo) return demoStore().choices.filter(item => item.userId === userId).sort((a, b) => String(b.chosenAt).localeCompare(String(a.chosenAt))).slice(0, limit)
  if (!organizationId || !userId || !supabase) return []
  const { data, error } = await cloud().from('member_workplace_choices').select('id,user_id,workplace,department_id,chosen_at,work_date').eq('organization_id', organizationId).eq('user_id', userId).order('chosen_at', { ascending: false }).limit(limit)
  if (error) throw error
  return ((data || []) as ChoiceRow[]).map(choiceFromRow).filter((row): row is WorkplaceChoice => Boolean(row))
}

// Οι υβριδικοί χρήστες του νοσοκομείου (ids των συμμετοχών).
export async function loadHybridMembers(organizationId: string | null | undefined, { isDemo = false } = {}): Promise<Set<string>> {
  if (isDemo) return new Set(demoStore().hybrid)
  if (!organizationId || !supabase) return new Set()
  const { data, error } = await cloud().rpc('hybrid_members', { p_organization_id: organizationId })
  if (error) throw error
  return new Set(((data || []) as { membership_id: string }[]).map(row => row.membership_id))
}

export async function setMemberHybrid(organizationId: string | null | undefined, membershipId: string, enabled: boolean, { isDemo = false } = {}): Promise<void> {
  if (isDemo) {
    const store = demoStore()
    saveDemo({ ...store, hybrid: enabled ? [...new Set([...store.hybrid, membershipId])] : store.hybrid.filter(id => id !== membershipId) })
    return
  }
  if (!organizationId) throw new Error('Organization is required.')
  const { error } = await cloud().rpc('set_member_hybrid', { p_organization_id: organizationId, p_membership_id: membershipId, p_enabled: enabled })
  if (error) throw error
}

export async function setBloodBankDepartment(organizationId: string | null | undefined, departmentId: string | null, { isDemo = false } = {}): Promise<void> {
  if (isDemo) { saveDemo({ ...demoStore(), bloodBank: departmentId || null }); return }
  if (!organizationId) throw new Error('Organization is required.')
  const { error } = await cloud().rpc('set_organization_blood_bank_department', { p_organization_id: organizationId, p_department_id: departmentId || null })
  if (error) throw error
}

export async function setLaboratoryDepartment(organizationId: string | null | undefined, departmentId: string | null, { isDemo = false } = {}): Promise<void> {
  if (isDemo) { saveDemo({ ...demoStore(), laboratory: departmentId || null }); return }
  if (!organizationId) throw new Error('Organization is required.')
  const { error } = await cloud().rpc('set_organization_laboratory_department', { p_organization_id: organizationId, p_department_id: departmentId || null })
  if (error) throw error
}
