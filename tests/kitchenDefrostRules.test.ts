// Κουζίνα › Αποψύξεις, κανόνες HACCP (owner, 29/11/2026): over 72 hours in progress, use within 24 hours of the end,
// a defrosted batch is not frozen and defrosted again.
import { describe, expect, it } from 'vitest'
import { availableBatches, batchDefrosts, batchProblem, defrostUseBy, defrostWatch, overview, stockRows } from '../src/features/kitchen/kitchenModel'
import { kitchenDemoState } from '../src/features/kitchen/kitchenDemoData'
import { readSource } from './helpers/readSource'

const receipt = { id: 'r1', code: 'PAR-0001', receivedOn: '2026-11-20', accepted: true, items: [{ id: 'i1', productId: 'p1', productName: 'Στήθος κοτόπουλο', quantity: '10', unit: 'kg', storage: 'frozen', accepted: true, expiryOn: '2027-03-01' }] }
const at = (value: string) => new Date(value)

describe('defrosting rules', () => {
  it('use by is 24 hours after the end', () => {
    expect(defrostUseBy('2026-11-27T07:00:00.000Z')).toBe('2026-11-28T07:00:00.000Z')
  })

  it('a defrosted batch says so and stops being offered after its 24 hours', () => {
    const state = { receipts: [receipt], defrosting: [{ id: 'd1', receiptItemId: 'i1', productName: 'Στήθος κοτόπουλο', startedAt: '2026-11-26T18:00:00.000Z', endedAt: '2026-11-27T07:00:00.000Z' }] }
    const [row] = stockRows(state, '2026-11-27')
    expect(row.defrosted).toBe(true)
    expect(row.useBy).toBe('2026-11-28T07:00:00.000Z')
    expect(row.useExpired).toBe(false)
    expect(availableBatches(stockRows(state, '2026-11-28'), '2026-11-28')).toHaveLength(1)
    const later = stockRows(state, '2026-11-29')
    expect(later[0].useExpired).toBe(true)
    expect(availableBatches(later, '2026-11-29')).toHaveLength(0)
    expect(batchProblem(later[0], '2026-11-29', 1)).toMatch(/αποψύχθηκε/)
  })

  it('watches defrosts in progress for more than 72 hours, products to use and batches whose use time passed', () => {
    const state = {
      receipts: [receipt],
      defrosting: [
        { id: 'long', productName: 'Μπούτι', startedAt: '2026-11-24T08:00:00.000Z', endedAt: '' },
        { id: 'fresh', productName: 'Κιμάς', startedAt: '2026-11-27T18:00:00.000Z', endedAt: '' },
        { id: 'use', productName: 'Ψάρι', startedAt: '2026-11-27T20:00:00.000Z', endedAt: '2026-11-28T06:00:00.000Z' },
        { id: 'late', receiptItemId: 'i1', productName: 'Στήθος κοτόπουλο', startedAt: '2026-11-26T18:00:00.000Z', endedAt: '2026-11-27T07:00:00.000Z' },
      ],
    }
    const watch = defrostWatch(state, at('2026-11-28T12:00:00.000Z'))
    expect(watch.map(item => [item.row.id, item.kind])).toEqual([['late', 'overdue'], ['long', 'running'], ['use', 'use']])
    expect(watch.find(item => item.kind === 'running')?.hours).toBe(100)
    // Used up: nothing left of the batch, nothing to watch.
    const used = { ...state, usage: [{ id: 'u1', receiptItemId: 'i1', quantity: '10', usedOn: '2026-11-27' }] }
    expect(defrostWatch(used, at('2026-11-28T12:00:00.000Z')).map(item => item.row.id)).toEqual(['long', 'use'])
    expect(overview(state, '2026-11-28', at('2026-11-28T12:00:00.000Z')).defrostWatch).toHaveLength(3)
  })

  it('a batch is defrosted once: the form, the demo store and the database refuse a second time', () => {
    expect(readSource('src/features/kitchen/KitchenDialogs.tsx')).toMatch(/!row\.defrosted \|\| row\.receiptItemId === initial\.receiptItemId/)
    expect(readSource('src/features/kitchen/kitchenService.ts')).toMatch(/KITCHEN_ALREADY_DEFROSTED/)
    const sql = readSource('supabase/migrations/20261231645100_kitchen_defrost_no_refreeze.sql')
    expect(sql).toMatch(/raise exception 'KITCHEN_ALREADY_DEFROSTED'/)
    expect(sql).toMatch(/coalesce\(new\.source, 'app'\) = 'app'/)
  })
})

// «Σήμερα» and «Αποθήκη» read one use-by per batch (batchDefrosts → defrostUseBy): the latest defrosting that ended.
describe('one use-by for a defrosted batch', () => {
  it('a batch defrosted in parts (FileMaker) takes its use-by from the part defrosted last', () => {
    const state = { receipts: [receipt], defrosting: [
      { id: 'd1', receiptItemId: 'i1', startedAt: '2026-12-04T18:00:00.000Z', endedAt: '2026-12-05T06:30:00.000Z' },
      { id: 'd2', receiptItemId: 'i1', startedAt: '2026-12-06T18:15:00.000Z', endedAt: '2026-12-07T06:00:00.000Z' },
      { id: 'd3', receiptItemId: 'i1', startedAt: '2026-12-07T18:00:00.000Z', endedAt: '' },
    ] }
    expect(batchDefrosts(state.defrosting).get('i1')?.id).toBe('d2')
    const [row] = stockRows(state, '2026-12-07')
    expect(row.useBy).toBe(defrostUseBy('2026-12-07T06:00:00.000Z'))
    expect(row.useExpired).toBe(false)
    // The earlier part is superseded: no «use time passed» alert for it.
    expect(defrostWatch(state, at('2026-12-07T10:00:00.000Z')).map(item => [item.row.id, item.kind])).toEqual([['d2', 'use']])
  })

  it('the demo kitchen defrosts each batch once, and the batch defrosted today is not expired', () => {
    const state = kitchenDemoState()
    const ids = state.defrosting.map(row => row.receiptItemId).filter(Boolean)
    expect(new Set(ids).size).toBe(ids.length)
    const stock = stockRows(state)
    for (const row of state.defrosting.filter(item => item.endedAt && item.receiptItemId && !String(item.id).startsWith('kf-h'))) {
      const batch = stock.find(item => item.receiptItemId === row.receiptItemId)
      expect(batch?.useBy).toBe(defrostUseBy(String(row.endedAt)))
    }
    const today = state.defrosting.find(row => row.id === 'kf-3')
    expect(stock.find(item => item.receiptItemId === today?.receiptItemId)?.useExpired).toBe(false)
  })
})
