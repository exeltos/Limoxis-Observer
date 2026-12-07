// «Σχέδιο ανάκλησης» and the real recall (owner, 06/12/2026). The written plan (team, contacts, when a
// recall starts, its steps) lives in the kitchen settings; until the kitchen writes it, the suggested plan
// below is shown. A real recall starts from a supplier's lot or a product, holds its batches while it is open
// (they are not used in production: the database refuses it, KITCHEN_BATCH_HELD), keeps whom it notified and
// when, a log of actions with the time, and closes with an outcome. Pure functions.
import type { KitchenOption, KitchenRecall, KitchenRecallContact, KitchenRecallNotice, KitchenRecallTrace, KitchenSettings, KitchenStateInput } from './kitchenTypes'

const L = (el: string, en: string) => [el, en]
const pick = (list: readonly KitchenOption[], value: unknown, language: string): string => list.find(item => item.value === value)?.label[language === 'en' ? 1 : 0] || value as string || '—'
const lines = (text: unknown) => String(text || '').split('\n').map(line => line.trim()).filter(Boolean)

export const LIVE_RECALL_SCENARIOS = Object.freeze([
  { value: 'supplier_lot', label: L('Παρτίδα προμηθευτή', 'Supplier lot') },
  { value: 'product', label: L('Προϊόν (όλες οι παρτίδες)', 'Product (every batch)') },
])
export const RECALL_SOURCES = Object.freeze([
  { value: 'supplier', label: L('Ειδοποίηση προμηθευτή', 'Supplier notice') },
  { value: 'authority', label: L('Ειδοποίηση ΕΦΕΤ ή άλλης αρχής', 'Notice from the food authority (EFET) or another authority') },
  { value: 'internal', label: L('Δικός μας έλεγχος (παραλαβή, CCP)', 'Our own check (receipt, CCP)') },
  { value: 'illness', label: L('Ύποπτο κρούσμα τροφιμογενούς νόσου', 'Suspected foodborne illness') },
  { value: 'other', label: L('Άλλο', 'Other') },
])
export const RECALL_OUTCOMES = Object.freeze([
  { value: 'returned', label: L('Επιστροφή στον προμηθευτή', 'Returned to the supplier'), tone: 'success' },
  { value: 'destroyed', label: L('Καταστροφή', 'Destroyed'), tone: 'success' },
  { value: 'not_affected', label: L('Δεν επηρεάστηκε', 'Not affected'), tone: 'neutral' },
  { value: 'other', label: L('Άλλο', 'Other'), tone: 'neutral' },
])
export const recallSourceLabel = (value: unknown, language: string) => pick(RECALL_SOURCES, value, language)
export const recallOutcomeLabel = (value: unknown, language: string) => pick(RECALL_OUTCOMES, value, language)

// The suggested plan (shown until the kitchen writes its own). Reg. (EC) 178/2002, art. 19: a food business
// that considers a food unsafe withdraws it and informs the competent authority.
export const SUGGESTED_RECALL_STEPS = Object.freeze([
  L('Σταματάμε αμέσως τη χρήση και βάζουμε την παρτίδα σε δέσμευση, χωριστά, με σήμανση «Σε δέσμευση».', 'Stop using it at once and hold the batch apart, marked «Held».'),
  L('Ιχνηλατούμε: σε ποια πιάτα, ημέρες, γεύματα και μερίδες μπήκε και πόσο έμεινε στην αποθήκη.', 'Trace it: which dishes, days, meals and portions it went into and how much is left in storage.'),
  L('Ενημερώνουμε τον υπεύθυνο ανάκλησης και τη Διοίκηση.', 'Inform the recall lead and the management.'),
  L('Αν σερβιρίστηκε ή υπάρχει κίνδυνος για την υγεία: ενημερώνουμε τον ΕΦΕΤ και την Επιτροπή Λοιμώξεων και παρακολουθούμε ασθενείς και προσωπικό.', 'If it was served or there is a health risk: inform the food authority (EFET) and infection control, and watch patients and staff.'),
  L('Ενημερώνουμε τον προμηθευτή και συμφωνούμε επιστροφή ή καταστροφή.', 'Inform the supplier and agree on return or destruction.'),
  L('Αποσύρουμε το υπόλοιπο (επιστροφή ή καταστροφή, με αποδεικτικό).', 'Withdraw what is left (return or destruction, with a receipt).'),
  L('Κλείνουμε την ανάκληση: αιτία, ενέργειες, συμπεράσματα· ανασκόπηση του σχεδίου HACCP.', 'Close the recall: cause, actions, lessons; review the HACCP plan.'),
])
export const SUGGESTED_RECALL_TRIGGERS = Object.freeze([
  L('Ειδοποίηση από προμηθευτή ή από τον ΕΦΕΤ για παρτίδα που έχουμε.', 'A notice from a supplier or the food authority (EFET) about a batch we hold.'),
  L('Ύποπτο κρούσμα τροφιμογενούς νόσου σε ασθενή ή προσωπικό.', 'A suspected foodborne illness in a patient or a member of staff.'),
  L('Ξένο σώμα, αλλοίωση ή λάθος σήμανση αλλεργιογόνου.', 'A foreign body, spoilage or a wrong allergen label.'),
  L('Κρίσιμο όριο εκτός, που δεν διορθώνεται.', 'A critical limit out that cannot be corrected.'),
])
export const SUGGESTED_RECALL_CONTACTS = Object.freeze([
  L('ΕΦΕΤ (Περιφερειακή Διεύθυνση)', 'Food authority EFET (regional office)'),
  L('Διοίκηση', 'Management'),
  L('Επιτροπή Λοιμώξεων', 'Infection control committee'),
  L('Ιατρός εργασίας', 'Occupational physician'),
  L('Γραφείο Ποιότητας', 'Quality office'),
])

// The plan as the screens show it: what the kitchen wrote, or the suggested text where it wrote nothing.
export function recallPlan(settings: Partial<KitchenSettings> | null | undefined, language = 'el') {
  const i = language === 'en' ? 1 : 0
  const steps = lines(settings?.recallSteps), triggers = lines(settings?.recallTriggers)
  const written = Array.isArray(settings?.recallContacts) ? settings.recallContacts.filter(item => String(item?.role || item?.name || '').trim()) : []
  const contacts: KitchenRecallContact[] = written.length ? written.map(item => ({ role: item.role || '', name: item.name || '', phone: item.phone || '', email: item.email || '' }))
    : SUGGESTED_RECALL_CONTACTS.map(label => ({ role: label[i], name: '', phone: '', email: '' }))
  return {
    lead: settings?.recallLead || '', deputy: settings?.recallDeputy || '', team: settings?.recallTeam || '',
    steps: steps.length ? steps : SUGGESTED_RECALL_STEPS.map(label => label[i]),
    triggers: triggers.length ? triggers : SUGGESTED_RECALL_TRIGGERS.map(label => label[i]),
    contacts,
    suggestedSteps: !steps.length, suggestedTriggers: !triggers.length, suggestedContacts: !written.length,
  }
}

// Whom a new recall notifies: the batch's supplier first, then the plan's contacts.
export function recallNotices(settings: Partial<KitchenSettings> | null | undefined, language = 'el'): KitchenRecallNotice[] {
  const plan = recallPlan(settings, language)
  return [{ key: 'supplier', label: language === 'en' ? 'Supplier' : 'Προμηθευτής', at: '', byName: '', note: '' },
    ...plan.contacts.map((contact, index) => ({ key: `c${index}`, label: [contact.role, contact.name].filter(Boolean).join(' · '), at: '', byName: '', note: '' }))]
}

export const newRecall = (settings: Partial<KitchenSettings> | null | undefined, language = 'el', now = new Date(), init: Partial<KitchenRecall> = {}): KitchenRecall => ({
  id: '', code: '', openedAt: now.toISOString(), closedAt: '', scenario: 'supplier_lot', receiptItemId: '', productId: '', productName: '', heldItemIds: [],
  source: 'supplier', reason: '', hazard: '', leadName: settings?.recallLead || '', leadEmployeeId: '', notifications: recallNotices(settings, language), log: [], stockCounts: {},
  outcome: '', outcomeNotes: '', lessons: '', status: 'open', notes: '', ...init,
})

// The open recalls and the batches they hold.
export const openRecalls = (state: KitchenStateInput) => (state.recalls || []).filter(row => row.status === 'open')
export const heldBatchIds = (state: KitchenStateInput) => new Set(openRecalls(state).flatMap(row => row.heldItemIds || []))

// What a recall keeps when saved: the batches it holds, the found quantities as columns, the trace as a snapshot.
export function recallFindings(recall: Partial<KitchenRecall>, trace: KitchenRecallTrace) {
  return {
    heldItemIds: trace.batches.map(batch => batch.receiptItemId).filter(Boolean),
    stockQuantity: trace.inStock, quantityUnit: trace.unit || '', batchesCount: trace.batches.length,
    affectedDays: trace.affectedDays, affectedMeals: trace.affectedMeals, affectedPortions: trace.affectedPortions,
    traceSnapshot: { ...trace, stockCounts: recall.stockCounts || {} },
  }
}

// What a recall needs: a subject, where it came from and why; to close, also the outcome (and, for «Other», what it was).
export function liveRecallProblems(recall: Partial<KitchenRecall>, language = 'el', { closing = false } = {}) {
  const en = language === 'en'
  const problems = []
  if (recall.scenario === 'supplier_lot' && !recall.receiptItemId) problems.push(en ? 'the lot' : 'η παρτίδα')
  if (recall.scenario === 'product' && !recall.productId && !String(recall.productName || '').trim()) problems.push(en ? 'the product' : 'το προϊόν')
  if (!recall.source) problems.push(en ? 'where it came from' : 'από πού ξεκίνησε')
  if (String(recall.reason || '').trim().length < 3) problems.push(en ? 'the reason' : 'η αιτία')
  if (closing) {
    if (!recall.outcome) problems.push(en ? 'the outcome' : 'το αποτέλεσμα')
    if (recall.outcome === 'other' && String(recall.outcomeNotes || '').trim().length < 3) problems.push(en ? 'what was done' : 'τι έγινε')
  }
  return problems
}

// The notices sent and those still due.
export const noticeProgress = (recall: Partial<KitchenRecall>) => { const list = recall.notifications || []; return { done: list.filter(item => item.at).length, total: list.length } }
