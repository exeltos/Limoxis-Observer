// Kitchen documents on the shared report layout (core/export/reportDocument.js) and the
// Excel files of the lists. Pure: each returns a document description or the rows.
import { exportRegistry } from '../../core/export/registryExports'
import { limitFor, limitText, statusLabel } from './kitchenLimits'
import { RECEIPT_CHECK_FIELDS, checkLabel, receiptItemView, temperatureClassLabel, dayRecords, defrostUseBy, menuSummary, defrostMethodLabel, dietLabel, fmtQty, fmtTemp, mealLabel, pureeMethodLabel, receiptResultLabel, storageLabel, unitLabel, weekdayLabel, weekdayOf, writeoffReasonLabel } from './kitchenModel'
import { BALANCE_TOLERANCE, drillSubject, elapsedMinutes, fmtDuration, recallResultLabel, recallScenarioLabel, withinTarget } from './kitchenRecallModel'
import { recallOutcomeLabel, recallPlan, recallSourceLabel } from './kitchenLiveRecallModel'
import type { KitchenBatchTrace, KitchenListRow, KitchenMenu, KitchenOrderInput, KitchenProductionInput, KitchenRecall, KitchenRecallDrill, KitchenRecallTrace, KitchenReceiptInput, KitchenResolvedStateInput, KitchenSettings } from './kitchenTypes'
import type { ReportDoc, ReportFact, ReportSection } from '../../core/export/reportDocument'

const day = (value: unknown) => { if (!value) return '—'; const [y, m, d] = String(value).slice(0, 10).split('-'); return `${d}/${m}/${y}` }
const stamp = (value: string | null | undefined, language: string) => { if (!value) return '—'; const d = new Date(value); return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'el-GR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(d) }
const time = (value: string | null | undefined) => { if (!value) return ''; const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const status = (value: string | null | undefined, language: string) => ({ text: statusLabel(value, language), className: value === 'out' ? 'rd-bad' : '' })
const t = (value: unknown, text: string | undefined) => (value !== '' && value != null ? fmtTemp(value) : text || '—')

// The daily HACCP sheet of a production day: receipts, raw materials, heat parameters,
// defrosts, pureeing, disinfection, what was out of limits with its corrective action,
// and the day's verification.
export function dailyHaccpDocument(state: KitchenResolvedStateInput, production: KitchenProductionInput, { language = 'el' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const records = dayRecords(state, production)
  const limits = state.limits
  const out = [
    ...records.receipts.filter(row => row.limitStatus === 'out').map(row => [L('Παραλαβή', 'Receipt'), `${row.supplierName || ''} · ${row.code}`, row.correctiveAction || row.qualityNotes || '—']),
    ...records.thermal.filter(row => row.limitStatus === 'out').map(row => [L('Θερμική επεξεργασία', 'Heat treatment'), row.dishName, row.correctiveAction || '—']),
    ...records.defrosting.filter(row => row.limitStatus === 'out').map(row => [L('Απόψυξη', 'Defrosting'), row.productName, row.correctiveAction || '—']),
    ...records.pureeing.filter(row => row.limitStatus === 'out').map(row => [L('Πολτοποίηση', 'Pureeing'), row.productName, row.correctiveAction || '—']),
  ]
  return {
    language,
    kind: L('Ημερήσιο φύλλο HACCP κουζίνας', 'Daily kitchen HACCP sheet'),
    title: `${weekdayLabel(weekdayOf(production.productionDate), language)} ${day(production.productionDate)}`,
    code: `HACCP-${production.productionDate}`,
    orientation: 'landscape',
    meta: [
      [L('Ημερομηνία', 'Date'), day(production.productionDate)],
      [L('Καταγραφές', 'Records'), String(records.total)],
      [L('Εκτός ορίων', 'Out of limits'), String(records.outOfLimits)],
      [L('Επαλήθευση', 'Verification'), production.verifiedAt ? `${production.verifiedByName || '—'} · ${stamp(production.verifiedAt, language)}` : L('Εκκρεμεί', 'Pending')],
    ],
    sections: [
      { title: L('Μενού ημέρας', 'Menu of the day'), text: production.menuText || '—' },
      { title: L('Πλάνο γευμάτων', 'Meal plan'), table: { columns: [L('Γεύμα', 'Meal'), L('Δίαιτα', 'Diet'), L('Πιάτο', 'Dish'), { text: L('Μερίδες', 'Portions'), align: 'right' }], rows: (production.meals || []).map(row => [mealLabel(row.meal, language), dietLabel(row.diet, language), row.dish, { text: row.portions || '—', align: 'right' }]), empty: L('Χωρίς πλάνο γευμάτων.', 'No meal plan.') } },
      { title: L('Παραλαβές', 'Receipts'), table: { columns: [L('Κωδικός', 'Code'), L('Ώρα', 'Time'), L('Προμηθευτής', 'Supplier'), L('Έλεγχοι', 'Checks'), L('Θερμοκρασία', 'Temperature'), L('Αποτέλεσμα', 'Result')],
        rows: records.receipts.map(row => [row.code, row.receivedTime || '—', row.supplierName || '—', RECEIPT_CHECK_FIELDS.map(item => `${item.label[en ? 1 : 0]}: ${checkLabel(row[item.field], language)}`).join(' · '), t(row.measuredTemperature, row.measuredTemperatureText), { text: receiptResultLabel(row.result, language), className: row.limitStatus === 'out' ? 'rd-bad' : '' }]), empty: L('Καμία παραλαβή.', 'No receipts.') } },
      { title: L('Πρώτες ύλες (ιχνηλασιμότητα)', 'Raw materials (traceability)'), table: { columns: [L('Προϊόν', 'Product'), L('Παρτίδα', 'Batch'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Πιάτο', 'Dish')],
        rows: records.usage.map(row => [row.productName, row.lotLabel || '—', { text: `${fmtQty(row.quantity, language)} ${unitLabel(row.unit, language)}`, align: 'right' }, row.dishName || '—']), empty: L('Καμία πρώτη ύλη.', 'No raw materials.') } },
      { title: L('Παράμετροι ζέστης', 'Heat parameters'), table: { columns: [L('Πιάτο', 'Dish'), L('Ώρα', 'Time'), `${L('Πυρήνας', 'Core')} (${limitText(limitFor(limits, 'cooking_core'), language)})`, `${L('Ψύξη', 'Chilling')} (${limitText(limitFor(limits, 'chilling'), language)})`, `${L('Αναθέρμανση', 'Reheating')} (${limitText(limitFor(limits, 'reheating'), language)})`, L('Τηγάνισμα', 'Frying'), L('Αποτέλεσμα', 'Result'), L('Διορθωτική ενέργεια', 'Corrective action')],
        rows: records.thermal.map(row => [row.dishName, row.processTime || '—', t(row.cookingTemp, row.cookingText), row.chillTemp !== '' ? `${fmtTemp(row.chillTemp)}${row.chillMinutes ? ` / ${row.chillMinutes}′` : ''}` : row.chillText || '—', t(row.reheatTemp, row.reheatText), t(row.fryingTemp, row.fryingText), status(row.limitStatus, language), row.correctiveAction || '—']), empty: L('Καμία θερμική επεξεργασία.', 'No heat treatments.') } },
      { title: L('Αποψύξεις', 'Defrosting'), table: { columns: [L('Προϊόν', 'Product'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Μέθοδος', 'Method'), L('Έναρξη', 'Start'), L('Λήξη', 'End'), L('Αποτέλεσμα', 'Result'), L('Επαλήθευση HACCP', 'HACCP sign-off')],
        rows: records.defrosting.map(row => [row.productName, { text: `${fmtQty(row.quantity, language)} ${unitLabel(row.unit, language)}`, align: 'right' }, defrostMethodLabel(row.method, language), `${stamp(row.startedAt, language)} · ${t(row.startTemp, row.startText)}`, row.endedAt ? `${stamp(row.endedAt, language)} · ${t(row.endTemp, row.endText)}` : L('Σε εξέλιξη', 'In progress'), status(row.limitStatus, language), row.verifiedAt ? `${row.verifiedByName || '—'} · ${stamp(row.verifiedAt, language)}` : '—']), empty: L('Καμία απόψυξη.', 'No defrosting.') } },
      { title: L('Πολτοποίηση / σούρωμα', 'Pureeing / sieving'), table: { columns: [L('Προϊόν', 'Product'), L('Μέθοδος', 'Method'), L('Οπτικός έλεγχος', 'Visual check'), L('Έλεγχος λεπίδας', 'Blade check'), L('Αποτέλεσμα', 'Result')],
        rows: records.pureeing.map(row => [row.productName, pureeMethodLabel(row.method, language), row.visualCheck == null ? '—' : row.visualCheck ? L('Ναι', 'Yes') : L('Όχι', 'No'), row.bladeCheck == null ? '—' : row.bladeCheck ? L('Ναι', 'Yes') : L('Όχι', 'No'), status(row.limitStatus, language)]), empty: L('Καμία πολτοποίηση.', 'No pureeing.') } },
      { title: L('Απολύμανση λαχανικών και φρούτων', 'Disinfection of vegetables and fruit'), facts: [
        [L('Λαχανικά', 'Vegetables'), production.disinfectionVegetables ? L('Ναι', 'Yes') : L('Όχι', 'No')], [L('Φρούτα', 'Fruit'), production.disinfectionFruit ? L('Ναι', 'Yes') : L('Όχι', 'No')],
        [L('Απολυμαντικό', 'Agent'), production.disinfectionAgent || '—'], [L('Συγκέντρωση', 'Concentration'), production.disinfectionConcentrationPpm ? `${production.disinfectionConcentrationPpm} ppm` : '—'], [L('Χρόνος επαφής', 'Contact time'), production.disinfectionMinutes ? `${production.disinfectionMinutes}′` : '—']] },
      { title: L('Εκτός ορίων και διορθωτικές ενέργειες', 'Out of limits and corrective actions'), table: { columns: [L('Είδος', 'Kind'), L('Καταγραφή', 'Record'), L('Διορθωτική ενέργεια', 'Corrective action')], rows: out, empty: L('Όλες οι μετρήσεις εντός ορίων.', 'Every measurement within limits.') } },
      { title: L('Σημειώσεις', 'Notes'), text: [production.notes, production.verificationNotes].filter(Boolean).join('\n') || '—' },
    ],
    signatures: [{ role: L('Συντάχθηκε (μάγειρας βάρδιας)', 'Recorded by (shift cook)'), name: production.recordedByName || '' }, { role: L('Επαληθεύτηκε (υπεύθυνος κουζίνας / ποιότητας)', 'Verified by (kitchen / quality manager)'), name: production.verifiedByName || '', date: production.verifiedAt ? stamp(production.verifiedAt, language) : '' }],
    filename: `HACCP_${production.productionDate}`,
  }
}

// The receipts log of a period: one line per received product.
export function receiptsLogDocument(receipts: readonly KitchenReceiptInput[], { from = '', to = '', language = 'el' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const rows = receipts.flatMap(receipt => (receipt.items?.length ? receipt.items : [null]).map((item, index: number) => [
    index ? '' : `${day(receipt.receivedOn)} ${receipt.receivedTime || ''}`.trim(), index ? '' : receipt.code, index ? '' : receipt.supplierName || '—',
    item ? item.productName : '—', item ? item.batchCode || item.lotLabel || '—' : '', item ? day(item.expiryOn) : '', item ? { text: `${fmtQty(item.quantity, language)} ${unitLabel(item.unit, language)}`, align: 'right' } : '',
    item ? t(item.temperature, item.temperatureText) : '', item ? (item.accepted === false ? { text: `${L('Απορρίφθηκε', 'Rejected')}: ${item.rejectionReason || ''}`, className: 'rd-bad' } : L('Αποδεκτό', 'Accepted')) : '',
    index ? '' : { text: receiptResultLabel(receipt.result, language), className: receipt.limitStatus === 'out' ? 'rd-bad' : '' },
  ]))
  return {
    language, kind: L('Βιβλίο παραλαβών κουζίνας', 'Kitchen receipts log'), title: L('Παραλαβές πρώτων υλών', 'Raw material receipts'), code: 'KIT-PAR', orientation: 'landscape',
    meta: [[L('Περίοδος', 'Period'), `${day(from)} – ${day(to)}`], [L('Παραλαβές', 'Receipts'), String(receipts.length)], [L('Με μη συμμόρφωση', 'Nonconforming'), String(receipts.filter(row => row.limitStatus === 'out').length)], [L('Απορρίφθηκαν', 'Rejected'), String(receipts.filter(row => row.result === 'rejected').length)]],
    sections: [{ title: L('Παραλαβές', 'Receipts'), table: { columns: [L('Ημερομηνία', 'Date'), L('Κωδικός', 'Code'), L('Προμηθευτής', 'Supplier'), L('Προϊόν', 'Product'), L('Παρτίδα', 'Batch'), L('Λήξη', 'Expiry'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Θερμοκρασία', 'Temperature'), L('Προϊόν δεκτό', 'Product accepted'), L('Αποτέλεσμα', 'Result')], rows, empty: L('Καμία παραλαβή στην περίοδο.', 'No receipts in the period.') } }],
    signatures: [L('Υπεύθυνος κουζίνας', 'Kitchen manager'), L('Υπεύθυνος Ποιότητας', 'Quality manager')],
    filename: `${en ? 'receipts' : 'paralaves'}_${from}_${to}`,
  }
}

// One receipt (owner 01/12/2026): its details, the receipt checks, each product with batch, expiry, quantity, storage and
// temperature, the remarks and the signatures. `result` is the live result of a receipt not saved yet.
export function receiptDocument(receipt: KitchenReceiptInput, { language = 'el', result = '' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const outcome = result || receipt.result || ''
  const items = (receipt.items || []).filter(item => String(item.productName || '').trim())
  return {
    language, kind: L('Παραλαβή πρώτων υλών', 'Raw material receipt'), title: receipt.supplierName || '—', code: receipt.code || receipt.orderReference || '',
    meta: [[L('Ημερομηνία', 'Date'), `${day(receipt.receivedOn)} ${receipt.receivedTime || ''}`.trim()], [L('Παραγγελία', 'Order'), receipt.orderReference || '—'],
      [L('Παρέλαβε', 'Received by'), receipt.receiverName || '—'], [L('Είδος φορτίου', 'Goods'), temperatureClassLabel(receipt.temperatureClass, language) || '—'],
      [L('Μετρημένη θερμοκρασία', 'Measured temperature'), t(receipt.measuredTemperature, '—')],
      [L('Αποτέλεσμα', 'Result'), outcome ? receiptResultLabel(outcome, language) : (receipt.accepted === false ? L('Απορρίφθηκε', 'Rejected') : L('Αποδεκτή', 'Accepted'))]],
    sections: [
      { title: L('Έλεγχοι παραλαβής', 'Receipt checks'), table: { columns: [L('Έλεγχος', 'Check'), L('Αποτέλεσμα', 'Result')],
        rows: [...RECEIPT_CHECK_FIELDS.map(item => [item.label[en ? 1 : 0], { text: checkLabel((receipt as Record<string, unknown>)[item.field], language) || '—', className: (receipt as Record<string, unknown>)[item.field] === 'noncompliant' ? 'rd-bad' : '' }]),
          [L('Παραλαβή αποδεκτή', 'Receipt accepted'), receipt.accepted === false ? { text: L('Όχι', 'No'), className: 'rd-bad' } : L('Ναι', 'Yes')]] } },
      { title: L('Προϊόντα', 'Products'), table: {
        columns: [L('#', '#'), L('Προϊόν', 'Product'), L('Παρτίδα', 'Batch'), L('Λήξη', 'Expiry'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Αποθήκευση', 'Storage'), L('Θερμοκρασία', 'Temperature'), L('Αποδεκτό', 'Accepted')],
        rows: items.map((item, index) => [String(index + 1), item.productName || '—', item.batchCode || item.lotLabel || '—', day(item.expiryOn), { text: `${fmtQty(item.quantity, language)} ${unitLabel(item.unit, language)}`, align: 'right' },
          storageLabel(item.storage, language) || '—', item.storage === 'ambient' ? '—' : t(item.temperature, item.temperatureText),
          item.accepted === false ? { text: `${L('Όχι', 'No')}${item.rejectionReason ? `: ${item.rejectionReason}` : ''}`, className: 'rd-bad' } : L('Ναι', 'Yes')]),
        empty: L('Κανένα προϊόν.', 'No products.') } },
      ...(receipt.qualityNotes ? [{ title: L('Παρατηρήσεις ποιοτικού ελέγχου', 'Quality control remarks'), text: receipt.qualityNotes }] : []),
      ...(receipt.correctiveAction ? [{ title: L('Διορθωτική ενέργεια', 'Corrective action'), text: receipt.correctiveAction }] : []),
    ],
    signatures: [{ role: L('Παρέλαβε', 'Received by'), name: receipt.receiverName || '' }, L('Υπεύθυνος κουζίνας', 'Kitchen manager')],
    filename: `${en ? 'receipt' : 'paralavi'}_${receipt.receivedOn || ''}_${(receipt.supplierName || '').replace(/\s+/g, '_')}`,
  }
}

// An order to a supplier (Κουζίνα › Παραγγελίες): what is ordered and, once deliveries came, what each brought.
export function orderDocument(order: KitchenOrderInput, { language = 'el', stageLabel = '', supplierContact = '', received = [] as { ordered: number, received: number, remaining: number }[] } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const withProgress = received.length === (order.items || []).length && received.some(row => row.received > 0)
  return {
    language, kind: L('Παραγγελία κουζίνας', 'Kitchen order'), title: order.supplierName || '—', code: order.code || '',
    meta: [[L('Ημερομηνία', 'Date'), day(order.orderedOn)], [L('Παράδοση', 'Delivery'), day(order.expectedOn)], [L('Κατάσταση', 'Status'), stageLabel || '—'], ...(supplierContact ? [[L('Επικοινωνία', 'Contact'), supplierContact] as [string, string]] : [])],
    sections: [{ title: L('Προϊόντα', 'Products'), table: {
      columns: [L('#', '#'), L('Προϊόν', 'Product'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Μονάδα', 'Unit'), ...(withProgress ? [{ text: L('Παραλήφθηκαν', 'Received'), align: 'right' as const }, { text: L('Υπόλοιπο', 'Remaining'), align: 'right' as const }] : []), L('Σημειώσεις', 'Notes')],
      rows: (order.items || []).map((line, index) => [String(index + 1), line.productName || '—', { text: fmtQty(line.quantity, language), align: 'right' }, unitLabel(line.unit, language),
        ...(withProgress ? [{ text: fmtQty(received[index].received, language), align: 'right' }, { text: fmtQty(received[index].remaining, language), align: 'right', className: received[index].remaining > 0 ? 'rd-bad' : '' }] : []), line.notes || '']),
    } }, ...(order.notes ? [{ title: L('Σημειώσεις', 'Notes'), text: order.notes }] : [])],
    signatures: [L('Υπεύθυνος κουζίνας', 'Kitchen manager')],
    filename: `${en ? 'order' : 'paraggelia'}_${order.code || ''}`,
  }
}

// Traceability of a batch: supplier → receipt → where it was used → write-offs.
export function traceabilityDocument(trace: KitchenBatchTrace, { language = 'el' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const b = trace.batch
  return {
    language, kind: L('Ιχνηλασιμότητα παρτίδας', 'Batch traceability'), title: b?.productName || '—', code: b?.receiptCode || '',
    meta: [[L('Προμηθευτής', 'Supplier'), b?.supplierName || '—'], [L('Παραλαβή', 'Received'), day(b?.receivedOn)], [L('Παρτίδα', 'Batch'), (b ? receiptItemView(b).batch : '') || '—'], [L('Λήξη', 'Expiry'), day(b?.expiryOn)],
      [L('Παραλήφθηκε', 'Received qty'), `${fmtQty(b?.received, language)} ${unitLabel(b?.unit, language)}`], [L('Χρησιμοποιήθηκε', 'Used'), `${fmtQty(b?.used, language)} ${unitLabel(b?.unit, language)}`], [L('Απόσυρση', 'Written off'), `${fmtQty(b?.writtenOff, language)} ${unitLabel(b?.unit, language)}`], [L('Υπόλοιπο', 'Remaining'), `${fmtQty(b?.remaining, language)} ${unitLabel(b?.unit, language)}`], [L('Αποθήκευση', 'Storage'), storageLabel(b?.storage, language)]],
    sections: [
      { title: L('Πού χρησιμοποιήθηκε', 'Where it was used'), table: { columns: [L('Ημέρα', 'Day'), L('Πιάτο', 'Dish'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Από', 'By')], rows: trace.uses.map(row => [day(row.usedOn), row.dishName || '—', { text: `${fmtQty(row.quantity, language)} ${unitLabel(row.unit, language)}`, align: 'right' }, row.recordedByName || '—']), empty: L('Δεν χρησιμοποιήθηκε.', 'Not used.') } },
      { title: L('Θερμική επεξεργασία των ημερών', 'Heat treatment on those days'), table: { columns: [L('Ημέρα', 'Day'), L('Πιάτο', 'Dish'), L('Πυρήνας', 'Core'), L('Αποτέλεσμα', 'Result')], rows: trace.thermal.map(row => [day(row.processDate), row.dishName, t(row.cookingTemp, row.cookingText), status(row.limitStatus, language)]), empty: '—' } },
      { title: L('Αποσύρσεις / απορρίψεις', 'Write-offs'), table: { columns: [L('Ημέρα', 'Day'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Αιτία', 'Reason'), L('Σημειώσεις', 'Notes')], rows: trace.writeoffs.map(row => [day(row.writtenOffOn), { text: fmtQty(row.quantity, language), align: 'right' }, writeoffReasonLabel(row.reason, language), row.notes || '—']), empty: L('Καμία.', 'None.') } },
    ],
    signatures: [L('Υπεύθυνος κουζίνας', 'Kitchen manager')],
    filename: `${en ? 'traceability' : 'ichnilasimotita'}_${b?.receiptCode || ''}`,
  }
}

// The report of a recall drill (Άσκηση ανάκλησης): scenario, time against the target,
// the batches with their supplier, where they went (day, dish, meal, portions), the
// write-offs, the mass balance, whom it notified, what was done, the result and lessons.
export function recallDrillDocument(drill: Partial<KitchenRecallDrill>, trace: KitchenRecallTrace, { language = 'el' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const minutes = drill.elapsedMinutes !== '' && drill.elapsedMinutes != null && drill.status === 'completed' ? Number(drill.elapsedMinutes) : elapsedMinutes(drill.startedAt, drill.finishedAt)
  const target = Number(drill.targetMinutes) || 240
  const inTime = withinTarget(minutes, target)
  return {
    language, kind: L('Άσκηση ανάκλησης', 'Mock recall drill'), title: drillSubject(drill, null, language), code: drill.code || '',
    meta: [[L('Ημερομηνία', 'Date'), day(drill.drillDate)], [L('Σενάριο', 'Scenario'), recallScenarioLabel(drill.scenario, language)], [L('Έναρξη', 'Started'), stamp(drill.startedAt, language)], [L('Τέλος', 'Finished'), drill.finishedAt ? stamp(drill.finishedAt, language) : '—'],
      [L('Χρόνος ιχνηλάτησης', 'Time to trace'), `${fmtDuration(minutes, language)} / ${L('στόχος', 'target')} ${fmtDuration(target, language)}${inTime === false ? ` · ${L('εκτός στόχου', 'over target')}` : ''}`],
      [L('Ισοζύγιο μάζας', 'Mass balance'), trace.percent == null ? '—' : `${String(trace.percent).replace('.', en ? '.' : ',')} %${trace.balanced ? '' : ` · ${L('δεν ισοσκελίζεται', 'not balanced')}`}`],
      [L('Αποτέλεσμα', 'Result'), drill.result ? recallResultLabel(drill.result, language) : L('Σε εξέλιξη', 'In progress')], [L('Διενήργησε', 'Conducted by'), drill.conductedByName || '—']],
    sections: [
      { title: L('Αφορμή', 'Trigger'), text: drill.triggerText || '—' },
      ...recallTraceSections(trace, language),
      { title: L('Ενημερώθηκαν', 'Notified'), text: drill.notified || '—' },
      { title: L('Ενέργειες', 'Actions'), text: drill.actions || '—' },
      { title: L('Συμπεράσματα και βελτιώσεις', 'Lessons learned'), text: drill.lessons || '—' },
    ],
    signatures: [{ role: L('Διενήργησε', 'Conducted by'), name: drill.conductedByName || '' }, L('Υπεύθυνος Ποιότητας', 'Quality manager')],
    filename: `${en ? 'recall-drill' : 'askisi-anaklisis'}_${drill.code || drill.drillDate || ''}`,
  }
}

// The trace of a drill or of a real recall: batches, mass balance, forward, affected, backward, write-offs.
function recallTraceSections(trace: KitchenRecallTrace, language: string): ReportSection[] {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const qty = (value: unknown, unit: string) => `${fmtQty(value, language)}${unit && unit !== 'mixed' ? ` ${unitLabel(unit, language)}` : ''}`
  return [
      { title: L('Παρτίδες και προμηθευτής', 'Batches and supplier'), table: { columns: [L('Προϊόν', 'Product'), L('Παρτίδα', 'Batch'), L('Προμηθευτής', 'Supplier'), L('Παραλαβή', 'Receipt'), L('Λήξη', 'Expiry'), { text: L('Παραλήφθηκε', 'Received'), align: 'right' }, { text: L('Χρησιμοποιήθηκε', 'Used'), align: 'right' }, { text: L('Σε απόθεμα', 'In stock'), align: 'right' }, { text: L('Απόσυρση', 'Written off'), align: 'right' }, { text: '%', align: 'right' }],
        rows: trace.batches.map(row => [row.productName, row.batchCode || '—', row.supplierName || '—', `${row.receiptCode || '—'} · ${day(row.receivedOn)}`, day(row.expiryOn), { text: qty(row.received, row.unit), align: 'right' }, { text: qty(row.used, row.unit), align: 'right' }, { text: `${qty(row.inStock, row.unit)}${row.counted ? ` (${L('καταμέτρηση', 'counted')})` : ''}`, align: 'right' }, { text: qty(row.writtenOff, row.unit), align: 'right' }, { text: row.percent == null ? '—' : String(row.percent), align: 'right', className: row.percent != null && Math.abs(row.percent - 100) > BALANCE_TOLERANCE ? 'rd-bad' : '' }]),
        empty: L('Δεν βρέθηκε παρτίδα.', 'No batch found.') } },
      { title: L('Ισοζύγιο μάζας', 'Mass balance'), facts: [[L('Παραλήφθηκε', 'Received'), qty(trace.received, trace.unit)], [L('Χρησιμοποιήθηκε', 'Used'), qty(trace.used, trace.unit)], [L('Σε απόθεμα', 'In stock'), qty(trace.inStock, trace.unit)], [L('Απόσυρση / απόρριψη', 'Written off'), qty(trace.writtenOff, trace.unit)], [L('Βρέθηκε', 'Accounted for'), trace.percent == null ? '—' : `${trace.percent} % (± ${BALANCE_TOLERANCE} %)`]] },
      { title: L('Πού χρησιμοποιήθηκε (εμπρός)', 'Where it went (forward)'), table: { columns: [L('Ημέρα', 'Day'), L('Παρτίδα', 'Batch'), L('Πιάτο', 'Dish'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Γεύματα', 'Meals'), { text: L('Μερίδες', 'Portions'), align: 'right' }],
        rows: trace.uses.map(row => [day(row.usedOn), `${row.productName}${row.batchCode ? ` · ${row.batchCode}` : ''}`, row.dishName || '—', { text: qty(row.quantity, row.unit), align: 'right' }, (row.meals || []).map(meal => `${mealLabel(meal.meal, language)} · ${dietLabel(meal.diet, language)}`).join(', ') || '—', { text: String((row.meals || []).reduce((n: number, meal) => n + (Number(meal.portions) || 0), 0) || '—'), align: 'right' }]),
        empty: L('Δεν χρησιμοποιήθηκε.', 'Not used.') } },
      { title: L('Επηρεαζόμενα', 'Affected'), facts: [[L('Ημέρες παραγωγής', 'Production days'), String(trace.affectedDays)], [L('Γεύματα', 'Meals'), String(trace.affectedMeals)], [L('Μερίδες', 'Portions'), String(trace.affectedPortions)], ...(trace.untraced ? [[L('Καταναλώσεις χωρίς παρτίδα', 'Uses without a batch'), String(trace.untraced)] as ReportFact] : [])] },
      { title: L('Από πού προήλθε (πίσω)', 'Where it came from (backward)'), table: { columns: [L('Ημέρα', 'Day'), L('Πιάτο', 'Dish'), L('Πρώτη ύλη', 'Raw material'), L('Παρτίδα', 'Batch'), L('Προμηθευτής', 'Supplier'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }],
        rows: (trace.backward || []).map(row => [day(row.usedOn), row.dishName || '—', row.productName, row.batchCode || '—', row.traced ? `${row.supplierName || '—'} · ${row.receiptCode}` : { text: L('Χωρίς παραλαβή', 'No receipt'), className: 'rd-bad' }, { text: qty(row.quantity, row.unit), align: 'right' }]),
        empty: L('Καμία άλλη πρώτη ύλη.', 'No other raw material.') } },
      { title: L('Αποσύρσεις / απορρίψεις', 'Write-offs'), table: { columns: [L('Ημέρα', 'Day'), L('Προϊόν', 'Product'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, L('Αιτία', 'Reason'), L('Σημειώσεις', 'Notes')], rows: trace.writeoffs.map(row => [day(row.writtenOffOn), row.productName, { text: fmtQty(row.quantity, language), align: 'right' }, writeoffReasonLabel(row.reason, language), row.notes || '—']), empty: L('Καμία.', 'None.') } },
  ]
}

// A real recall (Ανάκληση): what, why, the batches held, the trace, whom it notified and when, the log, the outcome.
export function liveRecallDocument(recall: Partial<KitchenRecall>, trace: KitchenRecallTrace, { language = 'el' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  return {
    language, kind: L('Ανάκληση τροφίμου', 'Food recall'), title: drillSubject(recall, null, language), code: recall.code || '',
    meta: [[L('Άνοιξε', 'Opened'), stamp(recall.openedAt, language)], [L('Έκλεισε', 'Closed'), recall.closedAt ? stamp(recall.closedAt, language) : L('Ανοιχτή', 'Open')],
      [L('Από πού ξεκίνησε', 'Started from'), recallSourceLabel(recall.source, language)], [L('Υπεύθυνος', 'Lead'), recall.leadName || '—'],
      [L('Κίνδυνος', 'Hazard'), recall.hazard || '—'], [L('Αποτέλεσμα', 'Outcome'), recall.outcome ? recallOutcomeLabel(recall.outcome, language) : L('Σε εξέλιξη', 'In progress')]],
    sections: [
      { title: L('Αιτία', 'Reason'), text: recall.reason || '—' },
      ...recallTraceSections(trace, language),
      { title: L('Ειδοποιήσεις', 'Notifications'), table: { columns: [L('Ποιος', 'Whom'), L('Πότε', 'When'), L('Από', 'By'), L('Σημείωση', 'Note')],
        rows: (recall.notifications || []).map(row => [row.label || '—', row.at ? stamp(row.at, language) : { text: L('Εκκρεμεί', 'Pending'), className: 'rd-bad' }, row.byName || '—', row.note || '—']), empty: '—' } },
      { title: L('Ημερολόγιο ενεργειών', 'Log of actions'), table: { columns: [L('Ώρα', 'Time'), L('Ενέργεια', 'Action'), L('Από', 'By')],
        rows: (recall.log || []).map(row => [stamp(row.at, language), row.text || '—', row.byName || '—']), empty: L('Καμία.', 'None.') } },
      { title: L('Αποτέλεσμα', 'Outcome'), text: [recall.outcome ? recallOutcomeLabel(recall.outcome, language) : '', recall.outcomeNotes].filter(Boolean).join(' · ') || '—' },
      { title: L('Συμπεράσματα και βελτιώσεις', 'Lessons learned'), text: recall.lessons || '—' },
    ],
    signatures: [{ role: L('Υπεύθυνος ανάκλησης', 'Recall lead'), name: recall.leadName || '' }, L('Υπεύθυνος Ποιότητας', 'Quality manager')],
    filename: `${en ? 'recall' : 'anaklisi'}_${recall.code || ''}`,
  }
}

// The notice of a recall to the food authority (EFET), the supplier or another recipient: one page, the recipient
// written by hand. The application does not send it; it is printed or saved as PDF.
export function recallNoticeDocument(recall: Partial<KitchenRecall>, trace: KitchenRecallTrace, { language = 'el', contact = '' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const qty = (value: unknown, unit: string) => `${fmtQty(value, language)}${unit && unit !== 'mixed' ? ` ${unitLabel(unit, language)}` : ''}`
  const served = trace.uses.length > 0
  return {
    language, kind: L('Ενημέρωση για ανάκληση τροφίμου', 'Notice of a food recall'), title: drillSubject(recall, null, language), code: recall.code || '',
    meta: [[L('Προς', 'To'), '_______________________________'], [L('Ημερομηνία', 'Date'), stamp(new Date().toISOString(), language)], [L('Αφορά', 'Concerns'), recallSourceLabel(recall.source, language)], [L('Κίνδυνος', 'Hazard'), recall.hazard || '—']],
    sections: [
      { title: L('Αιτία', 'Reason'), text: recall.reason || '—' },
      { title: L('Προϊόν και παρτίδες', 'Product and batches'), table: { columns: [L('Προϊόν', 'Product'), L('Παρτίδα', 'Batch'), L('Προμηθευτής', 'Supplier'), L('Παραλαβή', 'Received'), L('Λήξη', 'Expiry'), { text: L('Ποσότητα', 'Quantity'), align: 'right' }, { text: L('Σε δέσμευση', 'Held'), align: 'right' }],
        rows: trace.batches.map(row => [row.productName, row.batchCode || '—', row.supplierName || '—', day(row.receivedOn), day(row.expiryOn), { text: qty(row.received, row.unit), align: 'right' }, { text: qty(row.inStock, row.unit), align: 'right' }]), empty: '—' } },
      { title: L('Αν διατέθηκε', 'Whether it was served'), text: served
        ? L(`Χρησιμοποιήθηκε σε ${trace.affectedDays} ημέρες παραγωγής, ${trace.affectedMeals} γεύματα, ${trace.affectedPortions} μερίδες.`, `Used on ${trace.affectedDays} production days, ${trace.affectedMeals} meals, ${trace.affectedPortions} portions.`)
        : L('Δεν χρησιμοποιήθηκε στην παραγωγή.', 'Not used in production.') },
      { title: L('Τι κάναμε', 'What we did'), list: (recall.log || []).map(row => `${stamp(row.at, language)} · ${row.text}`) },
      { title: L('Υπεύθυνος επικοινωνίας', 'Contact person'), text: [recall.leadName, contact].filter(Boolean).join(' · ') || '—' },
    ],
    signatures: [{ role: L('Υπεύθυνος ανάκλησης', 'Recall lead'), name: recall.leadName || '' }],
    filename: `${en ? 'recall-notice' : 'enimerosi-anaklisis'}_${recall.code || ''}`,
  }
}

// The week's standard menus on one page, to put up in the kitchen: a line per day with its lunch and dinner.
export function weeklyMenuDocument(menus: readonly Partial<KitchenMenu>[], { language = 'el' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const rows = [...menus].filter(item => item.active !== false).sort((a, b) => (Number(a.weekday) || 9) - (Number(b.weekday) || 9))
  const meal = (text: unknown, index: number, other: string[]) => { const groups = menuSummary(text, 30); const group = groups.length > 1 ? groups[index] : index === 0 ? groups[0] : null; return group ? [...group.dishes, ...other].join('\n') : '—' }
  return {
    language,
    kind: L('Τυπικό μενού εβδομάδας', 'Standard weekly menu'),
    title: L('Κεντρική κουζίνα', 'Central kitchen'),
    orientation: 'landscape',
    sections: [{ table: { columns: [L('Ημέρα', 'Day'), L('Μεσημεριανό', 'Lunch'), L('Βραδινό', 'Dinner')],
      rows: rows.map(item => [{ text: item.weekday ? weekdayLabel(Number(item.weekday), language) : item.name, className: 'rd-strong' }, meal(item.menuText, 0, []), meal(item.menuText, 1, [])]),
      empty: L('Δεν υπάρχουν τυπικά μενού.', 'No standard menus.') } }],
    filename: en ? 'weekly-menu' : 'evdomadiaio-menou',
  }
}

// The HACCP plan for an audit: the team and the review, each step with its hazards, whether it is a CCP, its control,
// critical limit, monitoring, corrective action, verification and records; the critical limits; signatures.
export function haccpPlanDocument(state: KitchenResolvedStateInput, { language = 'el' } = {}): ReportDoc {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const settings = state.settings || {}
  const limits = state.limits || []
  const steps = [...(state.steps || [])].filter(step => step.active !== false).sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0))
  const hazards = (step: (typeof steps)[number]) => [step.hazardBiological && L('Β', 'B'), step.hazardChemical && L('Χ', 'C'), step.hazardPhysical && L('Φ', 'P'), step.hazardAllergen && L('Α', 'A')].filter(Boolean).join(' ')
  const limitOf = (key: unknown) => { const found = key ? limitFor(limits, String(key)) : null; return found ? `${typeof found.label === 'string' ? found.label : found.label?.[en ? 1 : 0] || ''}: ${limitText(found, language)}` : '—' }
  return {
    language,
    kind: L('Σχέδιο HACCP', 'HACCP plan'),
    title: L('Κεντρική κουζίνα', 'Central kitchen'),
    orientation: 'landscape',
    meta: [
      [L('Ομάδα HACCP', 'HACCP team'), settings.haccpTeam || '—'],
      [L('Τελευταία ανασκόπηση', 'Last review'), day(settings.haccpLastReviewOn)],
      [L('Ανασκόπηση κάθε', 'Review every'), settings.haccpReviewMonths ? `${settings.haccpReviewMonths} ${L('μήνες', 'months')}` : '—'],
      [L('Βήματα / CCP', 'Steps / CCPs'), `${steps.length} / ${steps.filter(step => step.isCcp).length}`],
    ],
    sections: [
      { title: L('Βήματα της διεργασίας', 'Process steps'), note: L('Κίνδυνοι: Β βιολογικός, Χ χημικός, Φ φυσικός, Α αλλεργιογόνο.', 'Hazards: B biological, C chemical, P physical, A allergen.'),
        table: { columns: ['#', L('Βήμα', 'Step'), L('Κίνδυνοι', 'Hazards'), 'CCP', L('Μέτρο ελέγχου', 'Control measure'), L('Κρίσιμο όριο', 'Critical limit'), L('Παρακολούθηση / συχνότητα', 'Monitoring / frequency'), L('Διορθωτική ενέργεια', 'Corrective action'), L('Επαλήθευση', 'Verification'), L('Αρχεία / υπεύθυνος', 'Records / responsible')],
          rows: steps.map((step, index) => [String(index + 1), step.name, [hazards(step), step.hazards].filter(Boolean).join(' · ') || '—', step.isCcp ? { text: 'CCP', className: 'rd-strong' } : '—', step.controlMeasure || '—', limitOf(step.limitKey), [step.monitoring, step.frequency].filter(Boolean).join(' · ') || '—', step.correctiveAction || '—', step.verification || '—', [step.records, step.responsible].filter(Boolean).join(' · ') || '—']),
          empty: L('Το σχέδιο δεν έχει βήματα.', 'The plan has no steps.') } },
      { title: L('Κρίσιμα όρια', 'Critical limits'), table: { columns: [L('Όριο', 'Limit'), L('Τιμή', 'Value'), L('Ενεργό', 'Active')],
        rows: limits.map(limit => [typeof limit.label === 'string' ? limit.label : limit.label?.[en ? 1 : 0] || limit.limitKey, limitText(limit, language), limit.active === false ? L('Όχι', 'No') : L('Ναι', 'Yes')]), empty: '—' } },
      ...recallPlanSections(settings, language),
      ...(settings.notes ? [{ title: L('Σημειώσεις', 'Notes'), text: settings.notes }] : []),
    ],
    signatures: [L('Υπεύθυνος ομάδας HACCP', 'HACCP team leader'), L('Υπεύθυνος κουζίνας', 'Kitchen manager'), L('Υπεύθυνος Ποιότητας', 'Quality manager')],
    filename: en ? 'haccp-plan' : 'schedio-haccp',
  }
}

// The written recall plan in the HACCP plan document.
function recallPlanSections(settings: Partial<KitchenSettings>, language: string): ReportSection[] {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const plan = recallPlan(settings, language)
  return [{ title: L('Σχέδιο ανάκλησης', 'Recall plan'), pageBreak: true, facts: [[L('Υπεύθυνος', 'Lead'), plan.lead || '—'], [L('Αναπληρωτής', 'Deputy'), plan.deputy || '—'], [L('Ομάδα ανάκλησης', 'Recall team'), plan.team || '—']] },
    { title: L('Πότε ξεκινά μια ανάκληση', 'When a recall starts'), list: plan.triggers },
    { title: L('Βήματα', 'Steps'), list: plan.steps.map((step, index) => `${index + 1}. ${step}`) },
    { title: L('Επαφές', 'Contacts'), table: { columns: [L('Ρόλος', 'Role'), L('Όνομα', 'Name'), L('Τηλέφωνο', 'Phone'), 'Email'], rows: plan.contacts.map(row => [row.role || '—', row.name || '—', row.phone || '—', row.email || '—']), empty: '—' },
      note: L('Ο προμηθευτής κάθε παρτίδας: από τη λίστα προμηθευτών.', 'The supplier of each batch: from the supplier list.') }]
}

// --- Excel ----------------------------------------------------------------------------------
const yes = (value: unknown, en: boolean) => (value == null ? '' : value ? (en ? 'Yes' : 'Ναι') : (en ? 'No' : 'Όχι'))
export function exportKitchenList(kind: string, rows: readonly KitchenListRow[], language = 'el') {
  exportRegistry(kitchenListExport(kind, rows, language))
}

// The kitchen list as {name, headers, rows}: Excel, print and PDF are made from it.
export function kitchenListExport(kind: string, rows: readonly KitchenListRow[], language = 'el') {
  const en = language === 'en'
  const L = (el: string, enText: string) => (en ? enText : el)
  const sheets: Record<string, { name: string, headers: string[], row: (r: KitchenListRow) => unknown[] }> = {
    receipts: { name: L('paralaves', 'receipts'), headers: [L('Κωδικός', 'Code'), L('Ημερομηνία', 'Date'), L('Ώρα', 'Time'), L('Προμηθευτής', 'Supplier'), L('Αρ. παραγγελίας', 'Order no.'), L('Παρέλαβε', 'Received by'), ...RECEIPT_CHECK_FIELDS.map(item => item.label[en ? 1 : 0]), L('Θερμοκρασία °C', 'Temperature °C'), L('Προϊόντα', 'Products'), L('Αποτέλεσμα', 'Result'), L('Όρια', 'Limits'), L('Παρατηρήσεις', 'Notes'), L('Διορθωτική ενέργεια', 'Corrective action')],
      row: r => [r.code, r.receivedOn, r.receivedTime, r.supplierName, r.orderReference, r.receiverName, ...RECEIPT_CHECK_FIELDS.map(item => checkLabel(r[item.field], language)), r.measuredTemperature, (r.items || []).length, receiptResultLabel(r.result, language), statusLabel(r.limitStatus, language), r.qualityNotes, r.correctiveAction] },
    stock: { name: L('apothema', 'stock'), headers: [L('Ημ/νία παραλαβής', 'Received'), L('Παραλαβή', 'Receipt'), L('Προϊόν', 'Product'), L('Προμηθευτής', 'Supplier'), L('Παρτίδα', 'Batch'), L('Λήξη', 'Expiry'), L('Μονάδα', 'Unit'), L('Ποσότητα', 'Quantity'), L('Καταναλώσεις', 'Used'), L('Αποσύρσεις', 'Written off'), L('Υπόλοιπο', 'Remaining')],
      row: r => [r.receivedOn, r.receiptCode, r.productName, r.supplierName, r.batchCode || r.lotLabel, r.expiryOn, unitLabel(r.unit, language), r.received, r.used, r.writtenOff, r.remaining] },
    thermal: { name: L('thermikes', 'heat-treatments'), headers: [L('Ημερομηνία', 'Date'), L('Ώρα', 'Time'), L('Πιάτο', 'Dish'), L('Πυρήνας °C', 'Core °C'), L('Ψύξη °C', 'Chilling °C'), L('Ψύξη λεπτά', 'Chilling min'), L('Αναθέρμανση °C', 'Reheating °C'), L('Τηγάνισμα °C', 'Frying °C'), L('Μη αναγνώσιμη τιμή', 'Unparsed value'), L('Αποτέλεσμα', 'Result'), L('Διορθωτική ενέργεια', 'Corrective action'), L('Από', 'By')],
      row: r => [r.processDate, r.processTime, r.dishName, r.cookingTemp, r.chillTemp, r.chillMinutes, r.reheatTemp, r.fryingTemp, [r.cookingText, r.chillText, r.reheatText, r.fryingText].filter(Boolean).join(' · '), statusLabel(r.limitStatus, language), r.correctiveAction, r.recordedByName] },
    defrosting: { name: L('apopsyxeis', 'defrosting'), headers: [L('Προϊόν', 'Product'), L('Ποσότητα', 'Quantity'), L('Μέθοδος', 'Method'), L('Έναρξη', 'Start'), L('Θερμ. έναρξης', 'Start temp'), L('Λήξη', 'End'), L('Θερμ. λήξης', 'End temp'), L('Χρήση έως', 'Use by'), L('Αποτέλεσμα', 'Result'), L('Διορθωτική ενέργεια', 'Corrective action'), L('Σημειώσεις', 'Notes'), L('Επαλήθευση HACCP', 'HACCP sign-off'), L('Επαληθεύτηκε', 'Signed at')],
      row: r => [r.productName, r.quantity, defrostMethodLabel(r.method, language), `${String(r.startedAt || '').slice(0, 10)} ${time(r.startedAt)}`, r.startTemp, r.endedAt ? `${String(r.endedAt).slice(0, 10)} ${time(r.endedAt)}` : '', r.endTemp, r.endedAt ? stamp(defrostUseBy(String(r.endedAt)), language) : '', statusLabel(r.limitStatus, language), r.correctiveAction, r.notes, r.verifiedByName, r.verifiedAt ? stamp(r.verifiedAt, language) : ''] },
    pureeing: { name: L('poltopoiiseis', 'pureeing'), headers: [L('Ημερομηνία', 'Date'), L('Προϊόν', 'Product'), L('Μέθοδος', 'Method'), L('Οπτικός έλεγχος', 'Visual check'), L('Έλεγχος λεπίδας', 'Blade check'), L('Σημειώσεις', 'Notes'), L('Αποτέλεσμα', 'Result'), L('Διορθωτική ενέργεια', 'Corrective action'), L('Από', 'By')],
      row: r => [r.pureedOn, r.productName, pureeMethodLabel(r.method, language), yes(r.visualCheck, en), yes(r.bladeCheck, en), r.notes, statusLabel(r.limitStatus, language), r.correctiveAction, r.recordedByName] },
    orders: { name: L('paraggelies', 'orders'), headers: [L('Κωδικός', 'Code'), L('Ημερομηνία', 'Date'), L('Προμηθευτής', 'Supplier'), L('Προϊόντα', 'Products'), L('Κατάσταση', 'Status'), L('Αποστολή', 'Sent'), L('Παράδοση', 'Delivery'), L('Σημειώσεις', 'Notes')],
      row: r => [r.code, r.orderedOn, r.supplierName, r.linesText, r.stageLabel, r.sentText, r.expectedOn, r.notes] },
    verification: { name: L('epalitheysi', 'verification'), headers: [L('Ημέρα', 'Day'), L('Καταγραφές', 'Records'), L('Εκτός ορίων', 'Out of limits'), L('Αποψύξεις προς επαλήθευση', 'Defrosts to sign'), L('Επαλήθευση', 'Verification')],
      row: r => [r.productionDate, r.recordsText, r.outCount, r.pendingDefrosts, r.verifiedText] },
    usage: { name: L('ylika-se-xrisi', 'materials-used'), headers: [L('Ημέρα', 'Day'), L('Προϊόν', 'Product'), L('Παρτίδα', 'Batch'), L('Παραλαβή', 'Receipt'), L('Προμηθευτής', 'Supplier'), L('Ποσότητα', 'Quantity'), L('Μονάδα', 'Unit'), L('Πιάτο', 'Dish'), L('Από', 'By')],
      row: r => [r.usedOn, r.productName, r.lotLabel, r.batch?.receiptCode || '', r.batch?.supplierName || '', r.quantity, unitLabel(r.unit, language), r.dishName, r.recordedByName] },
    recall: { name: L('askiseis-anaklisis', 'recall-drills'), headers: [L('Κωδικός', 'Code'), L('Ημερομηνία', 'Date'), L('Σενάριο', 'Scenario'), L('Αντικείμενο', 'Subject'), L('Αφορμή', 'Trigger'), L('Λεπτά', 'Minutes'), L('Στόχος (λεπτά)', 'Target (min)'), L('Ισοζύγιο %', 'Balance %'), L('Ημέρες', 'Days'), L('Γεύματα', 'Meals'), L('Μερίδες', 'Portions'), L('Αποτέλεσμα', 'Result'), L('Κατάσταση', 'Status'), L('Διενήργησε', 'Conducted by')],
      row: r => [r.code, r.drillDate, recallScenarioLabel(r.scenario, language), r.subject, r.triggerText, r.elapsedMinutes, r.targetMinutes, r.accountedPercent, r.affectedDays, r.affectedMeals, r.affectedPortions, r.result ? recallResultLabel(r.result, language) : '', r.status === 'completed' ? L('Ολοκληρώθηκε', 'Completed') : L('Σε εξέλιξη', 'In progress'), r.conductedByName] },
    recalls: { name: L('anakliseis', 'recalls'), headers: [L('Κωδικός', 'Code'), L('Άνοιξε', 'Opened'), L('Έκλεισε', 'Closed'), L('Αντικείμενο', 'Subject'), L('Από πού ξεκίνησε', 'Started from'), L('Αιτία', 'Reason'), L('Κίνδυνος', 'Hazard'), L('Ημέρες', 'Days'), L('Γεύματα', 'Meals'), L('Μερίδες', 'Portions'), L('Αποτέλεσμα', 'Outcome'), L('Υπεύθυνος', 'Lead')],
      row: r => [r.code, stamp(r.openedAt, language), r.closedAt ? stamp(r.closedAt, language) : L('Ανοιχτή', 'Open'), r.subject, recallSourceLabel(r.source, language), r.reason, r.hazard, r.affectedDays, r.affectedMeals, r.affectedPortions, r.outcome ? recallOutcomeLabel(r.outcome, language) : '', r.leadName] },
    // By supplier, as FileMaker's «ΛΙΣΤΑ ΠΡΟΪΟΝΤΩΝ» (the rows come sorted by supplier and name).
    products: { name: L('proionta', 'products'), headers: [L('Προμηθευτής', 'Supplier'), L('Κωδικός προμηθευτή', 'Supplier code'), L('Προϊόν', 'Product'), L('Κατηγορία', 'Category'), L('Αποθήκευση', 'Storage'), L('Μονάδα', 'Unit'), L('Όριο αποθέματος', 'Low stock at'), L('Ενεργό', 'Active')],
      row: r => [r.supplierName, r.supplierCode, r.name, r.categoryLabel, storageLabel(r.storage, language), unitLabel(r.unit, language), r.lowStockQuantity, yes(r.active !== false, en)] },
  }
  const sheet = sheets[kind]
  return { name: `${en ? 'kitchen' : 'kouzina'}-${sheet.name}`, headers: sheet.headers, rows: rows.map(sheet.row) }
}
