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
