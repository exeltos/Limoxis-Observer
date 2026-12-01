// Κουζίνα (ιδιοκτήτης 01/12/2026): οι μονάδες του FileMaker, η λίστα προϊόντων ανά προμηθευτή και μόνο οι προμηθευτές της κουζίνας.
import { describe, expect, it } from 'vitest'
import { UNITS, unitLabel } from '../src/features/kitchen/kitchenModel'
import { readSource } from './helpers/readSource'

describe('kitchen units and suppliers', () => {
  it('knows the FileMaker packaging units, in Greek and English, and the database allows the same', () => {
    const values = UNITS.map(unit => unit.value)
    expect(values).toEqual(['kg', 'pcs', 'l', 'box', 'crate', 'sack', 'card', 'bundle'])
    expect(unitLabel('box', 'el')).toBe('Κιβώτια')
    expect(unitLabel('box', 'en')).toBe('Boxes')
    const sql = readSource('supabase/migrations/20261231646500_kitchen_units_fm.sql')
    for (const table of ['kitchen_products', 'kitchen_order_items', 'kitchen_receipt_items']) expect(sql).toContain(`${table}_unit_check check (unit = any (array['${values.join("', '")}']))`)
  })
  it('allows the same units in defrosting, material usage and recall drills', () => {
    const sql = readSource('supabase/migrations/20261231646700_kitchen_units_fm_production.sql')
    for (const table of ['kitchen_defrosting', 'kitchen_material_usage']) expect(sql).toContain(`${table}_unit_check check (unit = any (array['kg', 'pcs', 'l', 'box', 'crate', 'sack', 'card', 'bundle']))`)
    expect(sql).toContain("'bundle', 'mixed'")
  })
  it('maps every FileMaker unit and adds the supplier products to the nightly sync', () => {
    const sql = readSource('supabase/migrations/20261231646600_fm_kitchen_supplier_products.sql')
    for (const unit of ["'box'", "'crate'", "'sack'", "'card'", "'bundle'"]) expect(sql).toContain(unit)
    expect(sql).toContain("'kitchen_products', private.fm_sync_kitchen_products()")
  })
  it('offers only the kitchen suppliers in an order, keeping an older order its own', () => {
    expect(readSource('src/features/kitchen/KitchenOrders.tsx')).toContain(".filter(row => row.category === 'kitchen' || row.id === draft.supplierId)")
  })
})

describe('a receipt follows its products and prints on its own', () => {
  it('takes the goods from the products: frozen, else chilled, else ambient', async () => {
    const { receiptClassOf } = await import('../src/features/kitchen/kitchenModel')
    expect(receiptClassOf(['ambient', 'ambient'])).toBe('ambient')
    expect(receiptClassOf(['ambient', 'chilled'])).toBe('chilled')
    expect(receiptClassOf(['chilled', 'frozen'])).toBe('frozen')
    expect(receiptClassOf([])).toBe('chilled')
    const { receiptFromOrder } = await import('../src/features/kitchen/kitchenOrders')
    const order = { id: 'o', code: '20240897', supplierId: 's', supplierName: 'Παπαγιάννης', status: 'sent', items: [{ productId: 'p1', productName: 'Μέλι μερίδες', quantity: '12', unit: 'box' }] }
    const receipt = receiptFromOrder(order as never, [], [{ id: 'p1', name: 'Μέλι μερίδες', unit: 'box', storage: 'ambient' }])
    expect(receipt.temperatureClass).toBe('ambient')
    expect(receipt.items[0]).toMatchObject({ unit: 'box', storage: 'ambient', quantity: '12' })
  })
  it('prints one receipt with its checks, products and signatures', async () => {
    const { receiptDocument } = await import('../src/features/kitchen/kitchenReports')
    const doc = receiptDocument({ supplierName: 'Παπαγιάννης', receivedOn: '2026-12-01', receivedTime: '09:57', orderReference: '20240897', receiverName: 'Γ. Τσιούτσιος', temperatureClass: 'ambient', temperatureCheck: 'compliant', accepted: true,
      items: [{ productName: 'Μέλι μερίδες', quantity: '12', unit: 'box', storage: 'ambient', accepted: true }] } as never, { language: 'el', result: 'accepted' })
    expect(doc.title).toBe('Παπαγιάννης')
    expect(JSON.stringify(doc.meta)).toContain('20240897')
    expect(doc.sections.map(section => section.title)).toEqual(['Έλεγχοι παραλαβής', 'Προϊόντα'])
    expect(JSON.stringify(doc.sections[1])).toContain('12 Κιβώτια')
    expect(JSON.stringify(doc.signatures)).toContain('Γ. Τσιούτσιος')
  })
})

describe('the receipt screens (owner 01/12/2026)', () => {
  it('reads a FileMaker «ok» as a temperature checked and the dated lot label as its date', async () => {
    const { receiptItemView } = await import('../src/features/kitchen/kitchenModel')
    expect(receiptItemView({ productName: 'Βόειο κομμάτι', lotLabel: '23/11/2026_Βόειο κομμάτι', notes: 'οκ' })).toEqual({ batch: '23/11/2026', tempOk: true, notes: '' })
    expect(receiptItemView({ productName: 'Μπριζόλα Μ/Ο', lotLabel: '23/11/2026_Μπριζόλα Μ/Ο', notes: 'OK' }).tempOk).toBe(true)
    expect(receiptItemView({ productName: 'Γάλα', batchCode: 'L-1', lotLabel: '01/12/2026_Γάλα', notes: 'σπασμένη συσκευασία' })).toEqual({ batch: 'L-1', tempOk: false, notes: 'σπασμένη συσκευασία' })
    expect(receiptItemView({ productName: 'Γάλα', lotLabel: 'ΠΑΡΤΙΔΑ 7' }).batch).toBe('ΠΑΡΤΙΔΑ 7')
  })
  it('lists the products one per line, the supplier products first, and only the kitchen suppliers', () => {
    const dialogs = readSource('src/features/kitchen/KitchenDialogs.tsx')
    expect(dialogs).toContain('kitchen-receipt-table')
    expect(dialogs).toContain('receiptProductOptions(state.products || [], draft.supplierId, en)')
    expect(dialogs).toContain(".filter(row => row.category === 'kitchen' || row.id === draft.supplierId)")
    const record = readSource('src/features/kitchen/KitchenReceiptRecordPage.tsx')
    expect(record).toContain("label: en ? 'Used' : 'Χρησιμοποιήθηκαν'")
    expect(record).toContain("label: en ? 'Remaining' : 'Υπόλοιπο'")
  })
})

describe('receipt record and traceability (owner 01/12/2026)', () => {
  it('derives the goods of a FileMaker receipt from its products and shows units in the traceability', () => {
    const record = readSource('src/features/kitchen/KitchenReceiptRecordPage.tsx')
    expect(record).toContain("receiptClassOf(rows.map(item => item.storage))")
    expect(record).toContain("'(από τα προϊόντα)'")
    const panels = readSource('src/features/kitchen/KitchenPanels.tsx')
    expect(panels).toContain("value: receiptItemView(b).batch || '—'")
    expect(panels).toContain("value: u(b.remaining)")
  })
})
