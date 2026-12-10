// The kitchen (HACCP) model: vocabularies, new entries, stock per received batch,
// FIFO, traceability, the verification queue and the overview. Pure functions.
import { hospitalDate } from '../../core/dates/hospitalDate'
import { defrostStatus, itemStatus, pureeingStatus, receiptStatus, resolveLimits, thermalStatuses } from './kitchenLimits'
import type { KitchenBatch, KitchenBatchBalance, KitchenDayRecords, KitchenDefrost, KitchenFifoRow, KitchenLabel, KitchenListKey, KitchenOption, KitchenProduct, KitchenProduction, KitchenProductionInput, KitchenReceiptCheck, KitchenReceiptInput, KitchenRows, KitchenSelectOption, KitchenSettings, KitchenStateInput, KitchenStockRow, KitchenWriteoffSource } from './kitchenTypes'

const L = (el: string, en: string) => [el, en]
// A list of the state as given (an untyped state's rows stay untyped).
const listOf = <S extends KitchenStateInput, K extends KitchenListKey>(state: S, key: K): KitchenRows<S, K>[] => state[key] || []
const pick = (list: readonly KitchenOption[], value: unknown, language: string): string => list.find(item => item.value === value)?.label[language === 'en' ? 1 : 0] || value as string || '—'

// The suppliers offered in an order or a receipt: those of the kitchen (category «Κουζίνα» or a kitchen department).
export const isKitchenSupplier = (row: { category?: string | null, kitchen?: boolean }) => row.category === 'kitchen' || !!row.kitchen

export const CHECK_RESULTS = Object.freeze([{ value: 'compliant', label: L('Συμμόρφωση', 'Compliant') }, { value: 'noncompliant', label: L('Μη συμμόρφωση', 'Nonconforming') }])
export const RECEIPT_CHECK_FIELDS = Object.freeze<{ field: KitchenReceiptCheck, label: KitchenLabel }[]>([
  { field: 'temperatureCheck', label: L('Θερμοκρασία', 'Temperature') },
  { field: 'packagingCheck', label: L('Συσκευασία', 'Packaging') },
  { field: 'expiryCheck', label: L('Ημερομηνίες λήξης', 'Expiry dates') },
  { field: 'vehicleCheck', label: L('Όχημα διανομής', 'Delivery vehicle') },
  { field: 'codingCheck', label: L('Κωδικοποίηση / επισήμανση', 'Coding / labelling') },
])
export const TEMPERATURE_CLASSES = Object.freeze([
  { value: 'chilled', label: L('Ψυχόμενο', 'Chilled') }, { value: 'frozen', label: L('Κατεψυγμένο', 'Frozen') },
  { value: 'hot', label: L('Ζεστό φαγητό', 'Hot food') }, { value: 'ambient', label: L('Θερμοκρασία περιβάλλοντος', 'Ambient') },
])
export const STORAGES = Object.freeze([{ value: 'chilled', label: L('Ψύξη', 'Chilled') }, { value: 'frozen', label: L('Κατάψυξη', 'Frozen') }, { value: 'ambient', label: L('Ξηρή αποθήκη', 'Ambient') }])
export const UNITS = Object.freeze([{ value: 'kg', label: L('Κιλά', 'kg') }, { value: 'pcs', label: L('Τεμάχια', 'Pieces') }, { value: 'l', label: L('Λίτρα', 'Litres') },
  // The FileMaker kitchen's packaging units (owner 01/12/2026).
  { value: 'box', label: L('Κιβώτια', 'Boxes') }, { value: 'crate', label: L('Τελάρα', 'Crates') }, { value: 'sack', label: L('Τσουβάλια', 'Sacks') },
  { value: 'card', label: L('Καρτέλες', 'Cards') }, { value: 'bundle', label: L('Δέματα', 'Bundles') }])
export const PRODUCT_CATEGORIES = Object.freeze([
  { value: 'meat', label: L('Κρέας', 'Meat') }, { value: 'poultry', label: L('Πουλερικά', 'Poultry') }, { value: 'fish', label: L('Ψάρια', 'Fish') },
  { value: 'dairy', label: L('Γαλακτοκομικά', 'Dairy') }, { value: 'eggs', label: L('Αυγά', 'Eggs') }, { value: 'vegetables', label: L('Λαχανικά', 'Vegetables') },
  { value: 'fruit', label: L('Φρούτα', 'Fruit') }, { value: 'dry', label: L('Ξηρά τρόφιμα', 'Dry goods') }, { value: 'bakery', label: L('Αρτοσκευάσματα', 'Bakery') },
  { value: 'frozen', label: L('Κατεψυγμένα', 'Frozen goods') }, { value: 'beverages', label: L('Ποτά', 'Beverages') }, { value: 'other', label: L('Άλλο', 'Other') },
])
export const DEFROST_METHODS = Object.freeze([
  { value: 'refrigerator', label: L('Συντήρηση (ψυγείο)', 'Refrigerator') }, { value: 'microwave', label: L('Φούρνος μικροκυμάτων', 'Microwave') },
  { value: 'running_water', label: L('Τρεχούμενο νερό', 'Running water') }, { value: 'cooking', label: L('Κατά το μαγείρεμα', 'During cooking') },
])
export const PUREE_METHODS = Object.freeze([{ value: 'pureeing', label: L('Πολτοποίηση', 'Pureeing') }, { value: 'sieving', label: L('Σούρωμα', 'Sieving') }])
export const MEALS = Object.freeze([{ value: 'breakfast', label: L('Πρωινό', 'Breakfast') }, { value: 'lunch', label: L('Μεσημεριανό', 'Lunch') }, { value: 'dinner', label: L('Βραδινό', 'Dinner') }, { value: 'snack', label: L('Ενδιάμεσο', 'Snack') }])
export const DIETS = Object.freeze([
  { value: 'normal', label: L('Κανονική', 'Normal') }, { value: 'diabetic', label: L('Διαβητική', 'Diabetic') }, { value: 'low_salt', label: L('Άναλη', 'Low salt') },
  { value: 'soft', label: L('Μαλακή', 'Soft') }, { value: 'puree', label: L('Πολτώδης', 'Puréed') }, { value: 'gluten_free', label: L('Χωρίς γλουτένη', 'Gluten free') },
  { value: 'vegetarian', label: L('Χορτοφαγική', 'Vegetarian') }, { value: 'other', label: L('Άλλη', 'Other') },
])
export const WRITEOFF_REASONS = Object.freeze([
  { value: 'expired', label: L('Λήξη', 'Expired') }, { value: 'spoiled', label: L('Αλλοίωση / απόρριψη', 'Spoiled / discarded') }, { value: 'damaged', label: L('Κατεστραμμένη συσκευασία', 'Damaged packaging') },
  { value: 'temperature', label: L('Εκτός θερμοκρασίας', 'Temperature abuse') }, { value: 'recall', label: L('Ανάκληση', 'Recall') }, { value: 'other', label: L('Άλλο', 'Other') },
])
export const RECEIPT_RESULTS = Object.freeze([
  { value: 'accepted', label: L('Αποδεκτή', 'Accepted'), tone: 'success' }, { value: 'accepted_with_remarks', label: L('Αποδεκτή με παρατηρήσεις', 'Accepted with remarks'), tone: 'warning' },
  { value: 'rejected', label: L('Απορρίφθηκε', 'Rejected'), tone: 'danger' }, { value: 'pending', label: L('Σε εξέλιξη', 'In progress'), tone: 'info' },
])
export const WEEKDAYS = Object.freeze(['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'])
const WEEKDAYS_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export const checkLabel = (value: unknown, language: string) => pick(CHECK_RESULTS, value, language)
// The goods of a receipt follow its products (owner 01/12/2026): frozen if any is frozen, else chilled if any is chilled,
// else ambient; with no product yet, chilled (the strictest check that is usual).
export function receiptClassOf(storages: readonly unknown[]) {
  const list = storages.filter(Boolean).map(String)
  if (!list.length) return 'chilled'
  return list.includes('frozen') ? 'frozen' : list.includes('chilled') ? 'chilled' : 'ambient'
}
// A receipt line as it is shown (owner 01/12/2026): «ok» in the notes of a FileMaker line is its temperature checked without a
// number; the FileMaker lot label «23/11/2026_Βόειο κομμάτι» repeats the product, so its date alone names the batch.
const OK_NOTE = /^\s*(ok|οκ)\s*\.?\s*$/iu
const sameName = (a: unknown, b: unknown) => String(a || '').trim().toLocaleLowerCase('el') === String(b || '').trim().toLocaleLowerCase('el')
export function receiptItemView(item: { batchCode?: string | null, lotLabel?: string | null, notes?: string | null, productName?: string | null }) {
  const tempOk = OK_NOTE.test(String(item.notes || ''))
  const lot = String(item.lotLabel || '')
  const dated = lot.match(/^(\d{2}\/\d{2}\/\d{4})_(.+)$/)
  return { batch: item.batchCode || (dated && sameName(dated[2], item.productName) ? dated[1] : lot), tempOk, notes: tempOk ? '' : String(item.notes || '') }
}
export const temperatureClassLabel = (value: unknown, language: string) => pick(TEMPERATURE_CLASSES, value, language)
export const storageLabel = (value: unknown, language: string) => pick(STORAGES, value, language)
export const unitLabel = (value: unknown, language: string) => pick(UNITS, value, language)
export const categoryLabel = (value: unknown, language: string) => pick(PRODUCT_CATEGORIES, value, language)
export const defrostMethodLabel = (value: unknown, language: string) => pick(DEFROST_METHODS, value, language)
export const pureeMethodLabel = (value: unknown, language: string) => pick(PUREE_METHODS, value, language)
export const mealLabel = (value: unknown, language: string) => pick(MEALS, value, language)
export const dietLabel = (value: unknown, language: string) => pick(DIETS, value, language)
export const writeoffReasonLabel = (value: unknown, language: string) => pick(WRITEOFF_REASONS, value, language)
export const receiptResultLabel = (value: unknown, language: string) => pick(RECEIPT_RESULTS, value, language)
export const receiptResultTone = (value: unknown) => RECEIPT_RESULTS.find(item => item.value === value)?.tone || 'neutral'
// A receipt by its people-readable name («Παραλαβή 20/10 · Προμηθευτής»); the code PAR-0007 stays secondary.
export const shortDay = (value: unknown) => { const [, m, d] = String(value || '').slice(0, 10).split('-'); return m && d ? `${d}/${m}` : '' }
export const receiptTitle = (row: KitchenReceiptInput, language = 'el') => `${language === 'en' ? 'Receipt' : 'Παραλαβή'} ${shortDay(row.receivedOn)}${row.supplierName ? ` · ${row.supplierName}` : ''}`.replace(/\s+/g, ' ').trim()
export const weekdayOf = (date: string | undefined) => { const d = new Date(`${String(date).slice(0, 10)}T12:00:00`); return Number.isNaN(d.getTime()) ? null : ((d.getDay() + 6) % 7) + 1 }
export const weekdayLabel = (weekday: number | null, language = 'el') => (weekday != null && weekday >= 1 && weekday <= 7 ? (language === 'en' ? WEEKDAYS_EN : WEEKDAYS)[weekday - 1] : '—')
export const options = (list: readonly KitchenOption[], language: string): KitchenSelectOption[] => list.map(item => ({ value: item.value, label: item.label[language === 'en' ? 1 : 0] }))

// --- Dates --------------------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, '0')
// The day in the hospital's clock (Europe/Athens), not the device's: after midnight in
// Athens the UTC or a foreign clock still shows yesterday.
export const todayKey = (now = new Date()) => hospitalDate(now)
export const nowTime = (now = new Date()) => `${pad(now.getHours())}:${pad(now.getMinutes())}`
export const dayOf = (value: unknown) => {
  if (!value) return ''
  const text = String(value)
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? '' : todayKey(date)
}
// Calendar arithmetic on 'YYYY-MM-DD' in UTC, so the device's time zone cannot shift the day.
const utcDay = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (day: string, days: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return utcDay(d) }
export const addMonths = (day: string, months: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + months); return utcDay(d) }
export const daysBetween = (from: string, to: string) => Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000)
// A date and an HH:MM time as an ISO timestamp (local time).
export const combine = (day: string | undefined, time: string | undefined) => (day ? new Date(`${day}T${time || '00:00'}:00`).toISOString() : '')

// --- New entries --------------------------------------------------------------------------

export const newReceipt = (now = new Date()) => ({ id: '', code: '', supplierId: '', supplierName: '', receivedOn: todayKey(now), receivedTime: nowTime(now), orderReference: '', receiverEmployeeId: '', receiverName: '',
  temperatureCheck: 'compliant', packagingCheck: 'compliant', expiryCheck: 'compliant', vehicleCheck: 'compliant', codingCheck: 'compliant',
  temperatureClass: 'chilled', measuredTemperature: '', accepted: true, status: 'completed', qualityNotes: '', correctiveAction: '', items: [], source: 'app' })
export const newReceiptItem = () => ({ id: '', productId: '', productName: '', batchCode: '', expiryOn: '', quantity: '', unit: 'kg', storage: 'chilled', temperature: '', accepted: true, rejectionReason: '', notes: '' })
export const newProduction = (day = todayKey()) => ({ id: '', productionDate: day, menuId: '', menuText: '', notes: '', disinfectionVegetables: false, disinfectionFruit: false, disinfectionAgent: '', disinfectionConcentrationPpm: '', disinfectionMinutes: '', disinfectionNotes: '', meals: [], source: 'app' })
export const newMeal = () => ({ id: '', meal: 'lunch', diet: 'normal', dish: '', portions: '', notes: '' })
export const newUsage = (production: Partial<KitchenProduction> | null = null) => ({ id: '', productionId: production?.id || '', receiptItemId: '', productId: '', productName: '', lotLabel: '', dishName: '', usedOn: production?.productionDate || todayKey(), quantity: '', unit: 'kg', notes: '', source: 'app' })
export const newThermal = (production: Partial<KitchenProduction> | null = null, now = new Date()) => ({ id: '', productionId: production?.id || '', processDate: production?.productionDate || todayKey(now), processTime: nowTime(now), dishName: '', cookingTemp: '', chillTemp: '', chillMinutes: '', reheatTemp: '', fryingTemp: '', correctiveAction: '', notes: '', source: 'app' })
export const newPureeing = (production: Partial<KitchenProduction> | null = null) => ({ id: '', productionId: production?.id || '', pureedOn: production?.productionDate || todayKey(), method: 'pureeing', productName: '', visualCheck: true, bladeCheck: true, correctiveAction: '', notes: '', source: 'app' })
export const newDefrost = (now = new Date()) => ({ id: '', productId: '', productName: '', receiptItemId: '', quantity: '', unit: 'kg', method: 'refrigerator', startDay: todayKey(now), startTime: nowTime(now), startTemp: '', endDay: '', endTime: '', endTemp: '', correctiveAction: '', notes: '', source: 'app' })
export const newWriteoff = (item: KitchenWriteoffSource) => ({ id: '', receiptItemId: item?.receiptItemId || item?.id || '', writtenOffOn: todayKey(), quantity: item?.remaining > 0 ? String(Math.round(item.remaining * 1000) / 1000) : '', reason: item?.expired ? 'expired' : 'spoiled', notes: '' })
export const newProduct = () => ({ id: '', name: '', category: 'meat', storage: 'chilled', unit: 'kg', supplierId: '', supplierCode: '', lowStockQuantity: '', active: true, notes: '' })
export const newMenu = () => ({ id: '', name: '', weekday: '', menuText: '', active: true, notes: '' })

// --- Statuses of saved rows (the database marks them; the demo marks them here) ----------

export function withStatuses<S extends KitchenStateInput>(state: S) {
  const limits = resolveLimits(state.limits)
  const products = new Map<string | undefined, Partial<KitchenProduct>>((state.products || []).map(item => [item.id, item]))
  const receipts = (state.receipts || []).map(receipt => {
    const items = (receipt.items || []).map(item => { const storage = item.storage || products.get(item.productId)?.storage || ''; return { ...item, storage, temperatureStatus: itemStatus(limits, { ...item, storage }) } })
    const { temperature, status, result } = receiptStatus(limits, receipt, items)
    return { ...receipt, items, temperatureStatus: temperature, limitStatus: status, result }
  })
  const thermal = (state.thermal || []).map(entry => { const s = thermalStatuses(limits, entry); return { ...entry, cookingStatus: s.cooking, chillStatus: s.chill, reheatStatus: s.reheat, fryingStatus: s.frying, limitStatus: s.overall } })
  const defrosting = (state.defrosting || []).map(entry => ({ ...entry, limitStatus: defrostStatus(limits, entry) }))
  const pureeing = (state.pureeing || []).map(entry => ({ ...entry, limitStatus: pureeingStatus(entry) }))
  return { ...state, limits, receipts, thermal, defrosting, pureeing }
}

// --- Stock per received batch ---------------------------------------------------------------

// Every received batch with what was used, written off and what remains. A rejected
// receipt or item adds no stock. Sorted FIFO: the oldest receipt first, then expiry.
// In the cloud `state.balances` (kitchen_batch_balances) carries each batch's uses and
// write-offs over its whole life, since the loaded uses cover a window only.
export function stockRows(state: KitchenStateInput, today = todayKey()): KitchenStockRow[] {
  const used = new Map<string, number>(), uses = new Map<string, number>(), off = new Map<string | undefined, number>()
  for (const row of state.usage || []) if (row.receiptItemId) { used.set(row.receiptItemId, (used.get(row.receiptItemId) || 0) + (Number(row.quantity) || 0)); uses.set(row.receiptItemId, (uses.get(row.receiptItemId) || 0) + 1) }
  for (const row of state.writeoffs || []) off.set(row.receiptItemId, (off.get(row.receiptItemId) || 0) + (Number(row.quantity) || 0))
  const products = new Map<string | undefined, Partial<KitchenProduct>>((state.products || []).map(item => [item.id, item]))
  const suppliers = new Map<string | undefined, string | undefined>((state.suppliers || []).map(item => [item.id, item.name]))
  const warn = Number(state.settings?.expiryWarningDays ?? 2)
  // A defrosted batch (HACCP, owner 29/11/2026): not frozen again, used within 24 hours of the end of its defrosting.
  const thawed = batchDefrosts(state.defrosting)
  const rows: KitchenStockRow[] = []
  for (const receipt of state.receipts || []) {
    for (const item of receipt.items || []) {
      const inStock = receipt.accepted !== false && item.accepted !== false
      const received = Number(item.quantity) || 0
      const balance: KitchenBatchBalance | undefined = state.balances?.[item.id]
      const usedQty = round(balance ? balance.used : used.get(item.id) || 0), offQty = round(balance ? balance.writtenOff : off.get(item.id) || 0)
      const remaining = inStock ? round(received - usedQty - offQty) : 0
      const daysLeft = item.expiryOn ? daysBetween(today, item.expiryOn) : null
      const product = products.get(item.productId)
      const thaw = thawed.get(item.id)
      const useBy = thaw?.useBy || ''
      rows.push({
        receiptItemId: item.id, receiptId: receipt.id, receiptCode: receipt.code, receivedOn: receipt.receivedOn, supplierId: receipt.supplierId, supplierName: suppliers.get(receipt.supplierId) || receipt.supplierName || '',
        productId: item.productId, productName: item.productName, category: product?.category || '', storage: item.storage || product?.storage || '', batchCode: item.batchCode || '', lotLabel: item.lotLabel || '', expiryOn: item.expiryOn || '', unit: item.unit || 'kg',
        received, used: usedQty, writtenOff: offQty, remaining, uses: balance ? balance.uses : uses.get(item.id) || 0, inStock,
        expired: inStock && remaining > 0 && daysLeft != null && daysLeft < 0, expiring: inStock && remaining > 0 && daysLeft != null && daysLeft >= 0 && daysLeft <= warn, daysLeft,
        overused: inStock && remaining < -0.0005,
        low: inStock && remaining > 0 && product?.lowStockQuantity !== '' && product?.lowStockQuantity != null && remaining <= Number(product.lowStockQuantity),
        defrosted: Boolean(thaw), useBy, useExpired: Boolean(useBy) && inStock && remaining > 0.0005 && dayOf(useBy) < today,
      })
    }
  }
  return rows.sort(fifo)
}
const round = (n: number) => Math.round(n * 1000) / 1000
export const fifo = (a: KitchenFifoRow, b: KitchenFifoRow) => String(a.receivedOn).localeCompare(String(b.receivedOn)) || String(a.expiryOn || '9999').localeCompare(String(b.expiryOn || '9999')) || String(a.receiptCode).localeCompare(String(b.receiptCode))

// Batches a production may take from: in stock, something left, not expired on the day; FIFO.
export function availableBatches<T extends KitchenBatch>(stock: readonly T[], day = todayKey(), productId = '') {
  return stock.filter(row => row.inStock && (row.remaining as number) > 0.0005 && !(row.expiryOn && row.expiryOn < day) && !(row.useBy && dayOf(row.useBy) < day) && (!productId || row.productId === productId)).sort(fifo)
}
// Why a batch cannot be used on a day (the database refuses the same): '' when it can.
export function batchProblem(row: KitchenBatch | null, day: string, quantity: unknown, language = 'el') {
  const en = language === 'en'
  if (!row) return ''
  if (!row.inStock) return en ? 'The batch was rejected at receipt.' : 'Η παρτίδα απορρίφθηκε στην παραλαβή.'
  if (row.expiryOn && row.expiryOn < day) return en ? 'The batch has expired: it cannot be used.' : 'Η παρτίδα έχει λήξει: δεν χρησιμοποιείται.'
  if (row.useBy && dayOf(row.useBy) < day) return en ? `The batch was defrosted: it was to be used by ${fmtStampShort(row.useBy)}.` : `Η παρτίδα αποψύχθηκε: χρησιμοποιούνταν έως ${fmtStampShort(row.useBy)}.`
  if (Number(quantity) > (row.remaining as number) + 0.0005) return en ? `Only ${fmtQty(row.remaining, language)} ${unitLabel(row.unit, language)} left in this batch.` : `Στην παρτίδα έχουν μείνει μόνο ${fmtQty(row.remaining, language)} ${unitLabel(row.unit, language)}.`
  return ''
}
// The older batch of the same product that FIFO would use first, when one exists.
export function fifoAdvice<T extends KitchenBatch>(stock: readonly T[], row: KitchenBatch | null, day: string) {
  if (!row) return null
  const older = availableBatches(stock, day, row.productId).find(other => other.receiptItemId !== row.receiptItemId && fifo(other, row) < 0)
  return older || null
}
export const fmtQty = (value: unknown, language = 'el') => (value == null || value === '' ? '—' : new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'el-GR', { maximumFractionDigits: 3 }).format(Number(value)))
export const fmtTemp = (value: unknown, language = 'el') => (value == null || value === '' || !Number.isFinite(Number(value)) ? '' : `${new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'el-GR', { maximumFractionDigits: 1 }).format(Number(value))} °C`)

// --- Menus and pureeing lists (owner 29/11/2026, phase B3) -------------------------------
// A menu in two short lines: each meal («Μεσημεριανό», «Βραδινό») with its first dishes; a menu without meal headings
// is one line.
const MEAL_HEADING = /^(πρωιν|μεσημερ|βραδιν|απογευμ|breakfast|lunch|dinner|snack)/i
// A heading that names a meal of the list (MEALS) is shown in the screen's language («Μεσημεριανό» → «Lunch»).
const plain = (value: unknown) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('el')
export const mealHeadingLabel = (heading: string, language = 'el') => { if (language !== 'en') return heading; const meal = MEALS.find(item => item.label.some(name => plain(name) === plain(heading))); return meal ? meal.label[1] : heading }
export function menuSummary(text: unknown, dishes = 3, language = 'el'): { heading: string, dishes: string[], more: number }[] {
  const groups: { heading: string, dishes: string[] }[] = []
  for (const raw of String(text || '').split(/\r?\n|\r/)) {
    const line = raw.trim()
    if (!line) continue
    if (MEAL_HEADING.test(line.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) && line.length < 30) groups.push({ heading: mealHeadingLabel(line.replace(/[:·]+$/, '').trim(), language), dishes: [] })
    else { if (!groups.length) groups.push({ heading: '', dishes: [] }); groups[groups.length - 1].dishes.push(line) }
  }
  return groups.filter(group => group.dishes.length).slice(0, 2).map(group => ({ heading: group.heading, dishes: group.dishes.slice(0, dishes), more: Math.max(0, group.dishes.length - dishes) }))
}
// How many of the loaded production days took a standard menu, and the last one.
export function menuUsage<S extends KitchenStateInput>(state: S, menuId: string | undefined) {
  const days = listOf(state, 'productions').filter(row => menuId && row.menuId === menuId).map(row => String(row.productionDate)).sort()
  return { days: days.length, last: days[days.length - 1] || '' }
}
// The pureeing of each day: how many, how many failed a check, the production day it belongs to.
export interface PureeingDay { day: string, productionId: string, total: number, out: number, products: string[] }
export function pureeingByDay<R extends { pureedOn?: string, productionId?: string | null, limitStatus?: string | null, productName?: string }>(rows: readonly R[]): PureeingDay[] {
  const byDay = new Map<string, PureeingDay>()
  for (const row of rows) {
    const day = String(row.pureedOn || '').slice(0, 10)
    const entry = byDay.get(day) || { day, productionId: '', total: 0, out: 0, products: [] }
    entry.total += 1
    if (row.limitStatus === 'out') entry.out += 1
    if (!entry.productionId && row.productionId) entry.productionId = row.productionId
    if (row.productName && !entry.products.includes(row.productName)) entry.products.push(row.productName)
    byDay.set(day, entry)
  }
  return [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day))
}

// --- Defrosting rules (HACCP, owner 29/11/2026) -------------------------------------------
// In the refrigerator a defrosting ends within 72 hours, at 5 °C at most (the 'defrost' limit, checked when it ends);
// the defrosted product is used within 24 hours of the end and is not frozen again.
export const DEFROST_RUN_HOURS = 72
export const DEFROST_USE_HOURS = 24
const HOUR = 3600000
export const defrostUseBy = (endedAt: string) => { const t = new Date(endedAt).getTime(); return Number.isNaN(t) ? '' : new Date(t + DEFROST_USE_HOURS * HOUR).toISOString() }
// The defrosting that sets each batch's use-by: the latest one that ended (a batch is defrosted once from the app, but
// FileMaker records may hold a batch defrosted in parts, and then the part defrosted last is the one in the refrigerator).
// The same use-by as the defrost list shows for that defrosting (defrostUseBy), so «Σήμερα» and «Αποθήκη» agree.
export function batchDefrosts(defrosting: readonly Partial<KitchenDefrost>[] = []) {
  const out = new Map<string, { id: string, startedAt: string, endedAt: string, useBy: string }>()
  for (const row of defrosting || []) if (row.receiptItemId && row.startedAt) {
    const before = out.get(row.receiptItemId), endedAt = String(row.endedAt || '')
    const later = !before || (endedAt ? !before.endedAt || endedAt > before.endedAt : !before.endedAt && String(row.startedAt) > before.startedAt)
    if (later) out.set(row.receiptItemId, { id: String(row.id || ''), startedAt: String(row.startedAt), endedAt, useBy: endedAt ? defrostUseBy(endedAt) : '' })
  }
  return out
}
export const fmtStampShort = (value: string) => { const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
export type DefrostWatchKind = 'running' | 'use' | 'overdue'
export interface DefrostWatch<R> { row: R, kind: DefrostWatchKind, useBy: string, hours: number }
// What the kitchen watches now: defrostings in progress for more than 72 hours, defrosted products to use within their
// 24 hours, and defrosted batches whose 24 hours passed with something left (then they are written off).
export function defrostWatch<S extends KitchenStateInput>(state: S, now = new Date()): DefrostWatch<KitchenRows<S, 'defrosting'>>[] {
  const at = now.getTime()
  const stock = new Map<string, KitchenStockRow>(stockRows(state, todayKey(now)).map(row => [row.receiptItemId, row]))
  const out: DefrostWatch<KitchenRows<S, 'defrosting'>>[] = []
  for (const row of listOf(state, 'defrosting')) {
    const started = new Date(String(row.startedAt || '')).getTime()
    if (!row.endedAt) {
      const hours = (at - started) / HOUR
      if (Number.isFinite(hours) && hours > DEFROST_RUN_HOURS && hours < 24 * 14) out.push({ row, kind: 'running', useBy: '', hours: Math.floor(hours) })
      continue
    }
    const useBy = defrostUseBy(String(row.endedAt))
    const left = (new Date(useBy).getTime() - at) / HOUR
    const batch = row.receiptItemId ? stock.get(String(row.receiptItemId)) : undefined
    if (left > 0 && left <= DEFROST_USE_HOURS) out.push({ row, kind: 'use', useBy, hours: Math.ceil(left) })
    // Overdue only for the batch's own use-by: an earlier part, superseded by a later defrosting of it, is not.
    else if (left <= 0 && left > -48 && batch && batch.remaining > 0.0005 && batch.useBy === useBy) out.push({ row, kind: 'overdue', useBy, hours: Math.floor(-left) })
  }
  const order: Record<DefrostWatchKind, number> = { overdue: 0, running: 1, use: 2 }
  return out.sort((a, b) => order[a.kind] - order[b.kind] || a.useBy.localeCompare(b.useBy))
}

// --- Traceability -------------------------------------------------------------------------

// Forward: a batch → its receipt and supplier → where it was used (day, dish) → write-offs.
export function traceBatch<S extends KitchenStateInput>(state: S, receiptItemId: string) {
  const stock = stockRows(state).find(row => row.receiptItemId === receiptItemId) || null
  const productions = new Map<string | undefined, KitchenRows<S, 'productions'>>(listOf(state, 'productions').map(item => [item.id, item]))
  const uses = listOf(state, 'usage').filter(row => row.receiptItemId === receiptItemId).map(row => ({ ...row, production: productions.get(row.productionId) || null })).sort((a, b) => String(a.usedOn).localeCompare(String(b.usedOn)))
  const writeoffs = listOf(state, 'writeoffs').filter(row => row.receiptItemId === receiptItemId)
  const days: (string | undefined)[] = [...new Set(uses.map(row => row.productionId).filter(Boolean))]
  const thermal = listOf(state, 'thermal').filter(row => days.includes(row.productionId))
  return { batch: stock, uses, writeoffs, thermal }
}
// Backward: a dish (by name, optionally on one day) → the batches used for it → their suppliers.
export function traceDish<S extends KitchenStateInput>(state: S, dishName: string | undefined, day = '') {
  const needle = normalize(dishName)
  const stock = new Map<string | undefined, KitchenStockRow>(stockRows(state).map(row => [row.receiptItemId, row]))
  const uses = listOf(state, 'usage').filter(row => normalize(row.dishName) === needle && (!day || row.usedOn === day))
  return uses.map(row => ({ ...row, batch: stock.get(row.receiptItemId) || null }))
}
export const normalize = (value: unknown) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

// --- Production days -------------------------------------------------------------------------

// What a day holds: its materials, heat parameters, pureeing, the defrosts that ended
// that day and the receipts of the day; with the out-of-limits count.
export function dayRecords<S extends KitchenStateInput>(state: S, production: KitchenProductionInput | null | undefined): KitchenDayRecords<S> {
  if (!production) return { usage: [], thermal: [], pureeing: [], defrosting: [], receipts: [], outOfLimits: 0, total: 0 }
  const day = production.productionDate
  const usage = listOf(state, 'usage').filter(row => row.productionId === production.id)
  const thermal = listOf(state, 'thermal').filter(row => row.productionId === production.id)
  const pureeing = listOf(state, 'pureeing').filter(row => row.productionId === production.id)
  const defrosting = listOf(state, 'defrosting').filter(row => row.productionId === production.id || (!row.productionId && dayOf(row.endedAt || row.startedAt) === day))
  const receipts = listOf(state, 'receipts').filter(row => row.receivedOn === day)
  const outOfLimits = [...thermal, ...pureeing, ...defrosting, ...receipts].filter(row => row.limitStatus === 'out').length
  return { usage, thermal, pureeing, defrosting, receipts, outOfLimits, total: usage.length + thermal.length + pureeing.length + defrosting.length + receipts.length }
}
export const productionForDay = <S extends KitchenStateInput>(state: S, day: string) => listOf(state, 'productions').find(item => item.productionDate === day) || null
export const menuForDay = <S extends KitchenStateInput>(state: S, day: string) => { const weekday = weekdayOf(day); return listOf(state, 'menus').find(menu => menu.active !== false && Number(menu.weekday) === weekday) || null }

// --- Verification (HACCP principle 6) ---------------------------------------------------------

// The days whose records wait for the sign-off of the kitchen manager / quality office,
// newest first; `since` limits the queue (imported history stays out of the daily queue).
export function verificationQueue<S extends KitchenStateInput>(state: S, { today = todayKey(), since = addDays(today, -30) } = {}) {
  return listOf(state, 'productions')
    .filter(item => !item.verifiedAt && item.productionDate <= today && (!since || item.productionDate >= since))
    .map(item => { const records = dayRecords(state, item); return { production: item, ...records, pendingDefrosts: records.defrosting.filter(row => !row.verifiedAt).length } })
    .filter(row => row.total > 0 || row.production.productionDate === today)
    .sort((a, b) => b.production.productionDate.localeCompare(a.production.productionDate))
}

// --- Overview ------------------------------------------------------------------------------

export function overview<S extends KitchenStateInput>(state: S, today = todayKey(), now = new Date()) {
  const clock = todayKey(now) === today ? now : new Date(`${today}T12:00:00`)
  const stock = stockRows(state, today)
  const since = addDays(today, -30)
  const recent = (row: { date?: string }) => dayOf(row.date) >= since
  const out = [
    ...listOf(state, 'receipts').filter(row => row.limitStatus === 'out').map(row => ({ kind: 'receipt', id: row.id, date: row.receivedOn, title: row.code, detail: row.supplierName, action: row.correctiveAction || row.qualityNotes, row })),
    ...listOf(state, 'thermal').filter(row => row.limitStatus === 'out').map(row => ({ kind: 'thermal', id: row.id, date: row.processDate, title: row.dishName, detail: '', action: row.correctiveAction, row })),
    ...listOf(state, 'defrosting').filter(row => row.limitStatus === 'out').map(row => ({ kind: 'defrost', id: row.id, date: dayOf(row.endedAt || row.startedAt), title: row.productName, detail: '', action: row.correctiveAction, row })),
    ...listOf(state, 'pureeing').filter(row => row.limitStatus === 'out').map(row => ({ kind: 'pureeing', id: row.id, date: row.pureedOn, title: row.productName, detail: '', action: row.correctiveAction, row })),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)))
  return {
    today,
    production: productionForDay(state, today),
    receipts: listOf(state, 'receipts').filter(row => row.receivedOn === today),
    thermal: listOf(state, 'thermal').filter(row => row.processDate === today),
    defrosting: listOf(state, 'defrosting').filter(row => dayOf(row.startedAt) === today || dayOf(row.endedAt) === today || (!row.endedAt && dayOf(row.startedAt) >= addDays(today, -3))),
    pureeing: listOf(state, 'pureeing').filter(row => row.pureedOn === today),
    outOfLimits: out.filter(recent),
    outOfLimitsAll: state.outOfLimitsTotal ?? out.length,
    expiring: stock.filter(row => row.expiring || row.expired),
    lowStock: stock.filter(row => row.low),
    inStock: stock.filter(row => row.inStock && row.remaining > 0.0005).length,
    toVerify: verificationQueue(state, { today }).length,
    defrostWatch: defrostWatch(state, clock),
  }
}

// --- Calendar ------------------------------------------------------------------------------

// The kitchen in the shared calendar: planned production days (with their menu), the days
// waiting for sign-off, out-of-limits entries without a corrective action, batches that
// expire, and the yearly review of the HACCP plan.
export function kitchenCalendarItems<S extends KitchenStateInput>(state: S, { today = todayKey(), language = 'el' } = {}) {
  const en = language === 'en'
  const list = []
  for (const item of state.productions || []) {
    if (item.productionDate > today) list.push({ id: `kit-day:${item.id}`, kind: 'kitchen', date: item.productionDate, title: en ? 'Production day' : 'Παραγωγή κουζίνας', detail: (item.menuText || '').split('\n').filter(Boolean).slice(0, 2).join(' · '), department: '', path: `/kitchen/days/${item.id}`, state: 'planned' })
  }
  for (const row of verificationQueue(state, { today, since: addDays(today, -14) })) {
    if (row.production.productionDate < today) list.push({ id: `kit-verify:${row.production.id}`, kind: 'kitchen', date: row.production.productionDate, title: en ? 'HACCP verification of the day' : 'Επαλήθευση HACCP ημέρας', detail: `${row.total} ${en ? 'records' : 'καταγραφές'}${row.outOfLimits ? ` · ${row.outOfLimits} ${en ? 'out of limits' : 'εκτός ορίων'}` : ''}`, department: '', path: `/kitchen/days/${row.production.id}`, state: 'overdue' })
  }
  for (const item of overview(state, today).outOfLimits) {
    if (!String(item.action || '').trim() && item.row.source !== 'filemaker') list.push({ id: `kit-out:${item.kind}:${item.id}`, kind: 'kitchen', date: item.date, title: `${en ? 'Out of limits' : 'Εκτός ορίων'}: ${item.title}`, detail: en ? 'Corrective action missing' : 'Χωρίς διορθωτική ενέργεια', department: '', path: item.kind === 'receipt' ? `/kitchen/receipts/${item.id}` : '/kitchen', state: 'overdue' })
  }
  for (const row of stockRows(state, today)) {
    if ((row.expiring || row.expired) && row.expiryOn) list.push({ id: `kit-exp:${row.receiptItemId}`, kind: 'kitchen', date: row.expiryOn, title: `${en ? 'Batch expires' : 'Λήξη παρτίδας'}: ${row.productName}`, detail: `${fmtQty(row.remaining, language)} ${unitLabel(row.unit, language)} · ${row.receiptCode}`, department: '', path: `/kitchen/receipts/${row.receiptId}`, state: row.expired ? 'overdue' : 'due' })
  }
  const review = haccpReviewDue(state.settings)
  if (review) list.push({ id: 'kit-review', kind: 'kitchen', date: review, title: en ? 'HACCP plan review' : 'Ανασκόπηση σχεδίου HACCP', detail: en ? 'Hazards, CCPs and limits' : 'Κίνδυνοι, CCP και όρια', department: '', path: '/kitchen', state: review < today ? 'overdue' : 'due' })
  return list
}
export function haccpReviewDue(settings: Partial<KitchenSettings> | null | undefined) {
  if (!settings?.haccpLastReviewOn) return ''
  return addMonths(settings.haccpLastReviewOn, Number(settings.haccpReviewMonths) || 12)
}

// --- Checks before saving ------------------------------------------------------------------

export function receiptProblems(receipt: KitchenReceiptInput, language = 'el', status: string | null = null) {
  const en = language === 'en'
  const problems = []
  if (!receipt.receivedOn) problems.push(en ? 'date' : 'ημερομηνία')
  if (!receipt.supplierId && !String(receipt.supplierName || '').trim()) problems.push(en ? 'supplier' : 'προμηθευτής')
  for (const item of receipt.items || []) {
    if (!String(item.productName || '').trim()) { problems.push(en ? 'product of every line' : 'προϊόν σε κάθε γραμμή'); break }
  }
  if ((receipt.items || []).some(item => item.accepted === false && !String(item.rejectionReason || '').trim())) problems.push(en ? 'reason of each rejected product' : 'αιτία για κάθε προϊόν που απορρίπτεται')
  if (status === 'out' && String(receipt.correctiveAction || '').trim().length < 3 && String(receipt.qualityNotes || '').trim().length < 3) problems.push(en ? 'note or corrective action for the nonconformity' : 'παρατήρηση ή διορθωτική ενέργεια για τη μη συμμόρφωση')
  return problems
}

// The six tabs of the kitchen in the order of its work (owner, 27/11/2026, structure A): receipts, storage, production,
// verification and recall, the HACCP plan. Storage, Production and Safety hold more than one list: `view` says which (one
// level of views, no switch inside a switch).
export const KITCHEN_TABS = ['today', 'receipts', 'storage', 'production', 'safety', 'haccp']
export const KITCHEN_VIEWS: Record<string, string[]> = { receipts: ['orders', 'receipts'], storage: ['stock', 'products'], production: ['days', 'defrosting', 'pureeing', 'menus'], safety: ['verification', 'recalls', 'recall'], haccp: ['plan', 'legislation'] }
// The tabs of earlier versions (and the old group names) still open: each lands on its new tab and view.
const OLD_KITCHEN_TABS: Record<string, { tab: string, view?: string }> = {
  overview: { tab: 'today' }, orders: { tab: 'receipts', view: 'orders' },
  days: { tab: 'production', view: 'days' }, plan: { tab: 'production', view: 'days' }, thermal: { tab: 'production', view: 'days' },
  defrost: { tab: 'production', view: 'defrosting' }, defrosting: { tab: 'production', view: 'defrosting' }, pureeing: { tab: 'production', view: 'pureeing' }, menus: { tab: 'production', view: 'menus' },
  stock: { tab: 'storage', view: 'stock' }, usage: { tab: 'storage', view: 'stock' }, products: { tab: 'storage', view: 'products' },
  verification: { tab: 'safety', view: 'verification' }, recall: { tab: 'safety', view: 'recall' }, recalls: { tab: 'safety', view: 'recalls' },
}
export function resolveKitchenLocation(tab: string | null, view?: string | null) {
  // «Storage › Receipts» of the previous version is the Receipts tab now.
  if (tab === 'storage' && view === 'receipts') return { tab: 'receipts', view: 'receipts' }
  const target = tab && KITCHEN_TABS.includes(tab) ? { tab } as { tab: string, view?: string } : OLD_KITCHEN_TABS[tab as string] || { tab: 'today' }
  const views = KITCHEN_VIEWS[target.tab]
  return { tab: target.tab, view: views ? (views.includes(view as string) ? view : target.view || views[0]) : '' }
}
export const resolveKitchenTab = (value: string, view?: string | null) => resolveKitchenLocation(value, view).tab
// The one primary button of the top bar for each tab (Export is always beside it); the product list keeps its «+ Product».
export const KITCHEN_PRIMARY_ACTION: Record<string, string | null> = { today: 'production', receipts: 'receipt', storage: null, production: 'day', safety: 'drill', haccp: null }
