// Expiry replacement requests (owner, 17/12/2026): the department sends its expired, expiring and short items «for
// approval»; the Nursing Directorate approves (quantities, items taken out) or rejects with a reason; the pharmacy
// delivers the medicines and the warehouse add-on the supplies, and the item leaves the department's expiry list.
// The database writes through submit/decide/deliver_expiry_replacement; the Demo keeps its requests in memory.
import { cloudClient } from '../../core/supabase/cloudContext'
import { hospitalDate } from '../../core/dates/hospitalDate'

export type ReplacementCategory = 'medicine' | 'supply' | 'other'
export type ReplacementItemStatus = 'pending' | 'approved' | 'rejected' | 'delivered'
export type ReplacementRequestStatus = 'pending' | 'approved' | 'rejected' | 'completed'

export interface ReplacementItem {
  id: string
  requestId: string
  departmentId: string
  executionId: string | null
  controlId: string | null
  rowIndex: number
  category: ReplacementCategory
  item: string
  form: string | null
  lot: string | null
  expiry: string | null
  finding: string | null
  quantityRequested: string | null
  quantityApproved: string | null
  status: ReplacementItemStatus
  deliveredByName: string | null
  deliveredAt: string | null
}

export interface ReplacementRequest {
  id: string
  departmentId: string
  departmentName: string
  departmentNameEn: string
  status: ReplacementRequestStatus
  note: string | null
  submittedByName: string | null
  submittedAt: string
  decidedByName: string | null
  decidedAt: string | null
  decisionNote: string | null
  items: ReplacementItem[]
}

// What the department sends: an item of a completed check, by the check and the row.
export interface ReplacementPick { executionId: string, index: number, quantity?: string | null }
// The Directorate's answer per item: a changed quantity, or taken out (keep false).
export interface ReplacementDecisionItem { id: string, quantity?: string | null, keep?: boolean }

type Row = Record<string, unknown>
const text = (value: unknown) => (value == null || value === '' ? null : String(value))

function itemFrom(row: Row): ReplacementItem {
  return {
    id: String(row.id), requestId: String(row.request_id), departmentId: String(row.department_id),
    executionId: text(row.execution_id), controlId: text(row.control_id), rowIndex: Number(row.row_index) || 0,
    category: (['medicine', 'supply'].includes(String(row.category)) ? row.category : 'other') as ReplacementCategory,
    item: String(row.item || ''), form: text(row.form), lot: text(row.lot), expiry: text(row.expiry), finding: text(row.finding),
    quantityRequested: text(row.quantity_requested), quantityApproved: text(row.quantity_approved),
    status: String(row.status || 'pending') as ReplacementItemStatus,
    deliveredByName: text(row.delivered_by_name), deliveredAt: text(row.delivered_at),
  }
}

function requestFrom(row: Row): ReplacementRequest {
  const department = (row.departments || {}) as Row
  return {
    id: String(row.id), departmentId: String(row.department_id),
    departmentName: String(department.name || ''), departmentNameEn: String(department.name_en || department.name || ''),
    status: String(row.status || 'pending') as ReplacementRequestStatus, note: text(row.note),
    submittedByName: text(row.submitted_by_name), submittedAt: String(row.submitted_at || ''),
    decidedByName: text(row.decided_by_name), decidedAt: text(row.decided_at), decisionNote: text(row.decision_note),
    items: ((row.expiry_replacement_items || []) as Row[]).map(itemFrom).sort((a, b) => a.item.localeCompare(b.item, 'el')),
  }
}

// ---- Demo ------------------------------------------------------------------------------------------------------
const day = (offset: number) => hospitalDate(new Date(Date.now() + offset * 86400000))
const at = (offset: number, hour: number) => `${day(offset)}T${String(hour).padStart(2, '0')}:15:00`
function demoItem(requestId: string, departmentId: string, index: number, category: ReplacementCategory, item: string, form: string, expiry: number, finding: string, quantity: string, status: ReplacementItemStatus, approved: string | null = null): ReplacementItem {
  return { id: `${requestId}-${index}`, requestId, departmentId, executionId: null, controlId: 'ctrl-def-expiry', rowIndex: index, category, item, form, lot: `L${2400 + index * 37}`, expiry: day(expiry), finding, quantityRequested: quantity, quantityApproved: approved, status, deliveredByName: status === 'delivered' ? (category === 'medicine' ? 'Φαρμακείο' : 'Αποθήκη υλικού') : null, deliveredAt: status === 'delivered' ? at(-1, 12) : null }
}
function demoRequests(): ReplacementRequest[] {
  const base = { note: null, decisionNote: null }
  return [
    { ...base, id: 'repl-demo-1', departmentId: 'ΜΕΘ', departmentName: 'ΜΕΘ', departmentNameEn: 'ICU', status: 'pending', submittedByName: 'Ελένη Παπαδοπούλου', submittedAt: at(0, 9), decidedByName: null, decidedAt: null,
      items: [demoItem('repl-demo-1', 'ΜΕΘ', 0, 'medicine', 'Adrenaline 1mg/ml', 'ampoule', -6, 'expired', '10', 'pending'), demoItem('repl-demo-1', 'ΜΕΘ', 5, 'medicine', 'Midazolam 5mg/ml', 'ampoule', -2, 'expired', '5', 'pending'), demoItem('repl-demo-1', 'ΜΕΘ', 7, 'supply', 'Σύριγγες 10ml', 'piece', 400, 'shortage', '60', 'pending')] },
    { ...base, id: 'repl-demo-2', departmentId: 'Χειρουργική', departmentName: 'Χειρουργική', departmentNameEn: 'Surgery', status: 'approved', submittedByName: 'Νίκος Δημητρίου', submittedAt: at(-2, 10), decidedByName: 'Μαρία Κωνσταντίνου', decidedAt: at(-1, 8),
      items: [demoItem('repl-demo-2', 'Χειρουργική', 4, 'medicine', 'Ηπαρίνη 5.000 IU/ml', 'vial', 25, 'expiring', '8', 'approved', '6'), demoItem('repl-demo-2', 'Χειρουργική', 8, 'supply', 'Χλωρεξιδίνη 2% διάλυμα', 'flacon', 48, 'shortage', '12', 'approved', '12')] },
    { ...base, id: 'repl-demo-3', departmentId: 'ΤΕΠ', departmentName: 'ΤΕΠ', departmentNameEn: 'Emergency Department', status: 'completed', submittedByName: 'Ανδρέας Μάρκου', submittedAt: at(-6, 11), decidedByName: 'Μαρία Κωνσταντίνου', decidedAt: at(-5, 9),
      items: [demoItem('repl-demo-3', 'ΤΕΠ', 9, 'medicine', 'Naloxone 0.4mg/ml', 'ampoule', 19, 'expiring', '3', 'delivered', '3')] },
  ]
}
let demoStore: ReplacementRequest[] | null = null
const demoAll = () => (demoStore ||= demoRequests())
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value))
// Called by the Demo's «Reset data».
export function resetDemoReplacements() { demoStore = null }

// ---- Reads and writes ------------------------------------------------------------------------------------------
export async function loadReplacementRequests(organizationId: string | null | undefined, { isDemo = false } = {}): Promise<ReplacementRequest[]> {
  if (isDemo) return clone(demoAll())
  if (!organizationId) return []
  const { data, error } = await cloudClient(organizationId).from('expiry_replacement_requests')
    .select('id,department_id,status,note,submitted_by_name,submitted_at,decided_by_name,decided_at,decision_note,departments(name),expiry_replacement_items(*)')
    .eq('organization_id', organizationId).order('submitted_at', { ascending: false }).limit(300)
  if (error) throw error
  // A request whose items the reader cannot see (the pharmacy, before approval) is not theirs.
  return ((data || []) as Row[]).map(requestFrom).filter(request => request.items.length > 0)
}

export async function submitReplacement(organizationId: string | null | undefined, departmentId: string, picks: ReplacementPick[], note: string, { isDemo = false, submittedByName = '', describe }: { isDemo?: boolean, submittedByName?: string, describe?: (pick: ReplacementPick) => Omit<ReplacementItem, 'id' | 'requestId' | 'departmentId' | 'status' | 'quantityApproved' | 'deliveredByName' | 'deliveredAt'> } = {}): Promise<string> {
  if (isDemo || !organizationId) {
    const id = `repl-demo-${Date.now()}`
    demoAll().unshift({ id, departmentId, departmentName: departmentId, departmentNameEn: departmentId, status: 'pending', note: note || null, submittedByName, submittedAt: new Date().toISOString(), decidedByName: null, decidedAt: null, decisionNote: null,
      items: picks.map((pick, index) => ({ ...(describe ? describe(pick) : { executionId: pick.executionId, controlId: null, rowIndex: pick.index, category: 'other' as ReplacementCategory, item: '', form: null, lot: null, expiry: null, finding: null, quantityRequested: pick.quantity || null }), id: `${id}-${index}`, requestId: id, departmentId, status: 'pending' as ReplacementItemStatus, quantityApproved: null, deliveredByName: null, deliveredAt: null })) })
    return id
  }
  const { data, error } = await cloudClient(organizationId).rpc('submit_expiry_replacement', { p_organization_id: organizationId, p_department_id: departmentId, p_items: picks.map(pick => ({ executionId: pick.executionId, index: pick.index, quantity: pick.quantity || null })), p_note: note || undefined })
  if (error) throw error
  return String(data)
}

export async function decideReplacement(organizationId: string | null | undefined, requestId: string, approve: boolean, items: ReplacementDecisionItem[], note: string, { isDemo = false, decidedByName = '' } = {}): Promise<void> {
  if (isDemo || !organizationId) {
    const request = demoAll().find(row => row.id === requestId)
    if (!request || request.status !== 'pending') return
    for (const item of request.items) {
      const answer = items.find(row => row.id === item.id)
      if (!approve || answer?.keep === false) { item.status = 'rejected'; item.quantityApproved = null; continue }
      item.status = 'approved'; item.quantityApproved = answer?.quantity || item.quantityRequested
    }
    Object.assign(request, { status: approve ? 'approved' : 'rejected', decidedByName, decidedAt: new Date().toISOString(), decisionNote: note || null })
    return
  }
  const { error } = await cloudClient(organizationId).rpc('decide_expiry_replacement', { p_request_id: requestId, p_approve: approve, p_items: items.map(item => ({ id: item.id, quantity: item.quantity || null, keep: item.keep !== false })), p_note: note || undefined })
  if (error) throw error
}

export async function deliverReplacement(organizationId: string | null | undefined, itemIds: string[], { isDemo = false, deliveredByName = '' } = {}): Promise<void> {
  if (!itemIds.length) return
  if (isDemo || !organizationId) {
    for (const request of demoAll()) {
      for (const item of request.items) if (itemIds.includes(item.id) && item.status === 'approved') Object.assign(item, { status: 'delivered', deliveredByName, deliveredAt: new Date().toISOString() })
      if (request.status === 'approved' && !request.items.some(item => item.status === 'pending' || item.status === 'approved')) request.status = 'completed'
    }
    return
  }
  const { error } = await cloudClient(organizationId).rpc('deliver_expiry_replacement', { p_item_ids: itemIds })
  if (error) throw error
}

// The database's refusals in the screen's language.
export function replacementErrorText(error: unknown, language: string): string | null {
  const en = language === 'en'
  const message = String((error as { message?: string })?.message || error || '')
  const known: Record<string, [string, string]> = {
    ALREADY_REQUESTED: ['Κάποιο υλικό περιμένει ήδη σε άλλο αίτημα.', 'An item is already waiting in another request.'],
    ITEM_REMOVED: ['Κάποιο υλικό έχει ήδη αφαιρεθεί από τη λίστα.', 'An item has already been removed from the list.'],
    ALREADY_DECIDED: ['Το αίτημα έχει ήδη απαντηθεί.', 'The request has already been answered.'],
    REASON_REQUIRED: ['Γράψτε την αιτιολογία της απόρριψης.', 'Write the reason for the rejection.'],
    NO_ITEMS: ['Επιλέξτε τουλάχιστον ένα υλικό.', 'Choose at least one item.'],
    NOT_APPROVED: ['Το υλικό δεν είναι εγκεκριμένο.', 'The item is not approved.'],
  }
  const key = Object.keys(known).find(code => message.includes(code))
  return key ? known[key][en ? 1 : 0] : null
}

// The open (pending or approved) item of a check's row, for the status on the department's expiry list.
export function openItemsByRow(requests: ReplacementRequest[]): Map<string, ReplacementItem> {
  const map = new Map<string, ReplacementItem>()
  for (const request of requests) for (const item of request.items) {
    if (!item.executionId) continue
    const key = `${item.executionId}|${item.rowIndex}`
    const current = map.get(key)
    // The newest answer wins; an open one over a closed one.
    if (!current || (item.status === 'pending' || item.status === 'approved') || current.status === 'rejected') map.set(key, item)
  }
  return map
}
