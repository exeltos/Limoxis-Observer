import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Kitchen «Orders & receipts» (owner, 03/12/2026): locked orders, the order chosen in a receipt, checks as boxes.
describe('kitchen orders and receipts', () => {
  const orders = readSource('src/features/kitchen/KitchenOrders.tsx')
  const dialogs = readSource('src/features/kitchen/KitchenDialogs.tsx')
  it('a received order is read-only; a received line does not change; those awaiting delivery first', () => {
    expect(orders).toContain('onSave={locked ? undefined :')
    expect(orders).toContain("const locked = !canRecord || stage !== 'draft'")
    expect(orders).toContain('function OrderReadOnly(')
    expect(orders).toContain('progress.receipts.every(receipt => !(receipt.items || []).length)')
    expect(orders).toContain("const AWAITING: OrderStage[] = ['sent', 'partial']")
    expect(orders).toContain("<option value=\"awaiting\">")
    expect(orders).toContain('className="kitchen-order-low"')
  })
  it('a receipt picks its order and ticks its checks', () => {
    expect(dialogs).toContain("<SearchableSelect label={en ? 'Order' : 'Παραγγελία'}")
    expect(dialogs).toContain('const filled = receiptFromOrder(order,')
    expect(dialogs).toContain('className="kitchen-check-boxes"')
    expect(dialogs).toContain("t === 'out' ? { temperatureCheck: 'noncompliant' }")
    expect(dialogs).toContain('{(anyNonconforming || draft.qualityNotes) &&')
    expect(readSource('src/features/kitchen/KitchenPanels.tsx')).toContain("onDialog({ type: 'order', initial: order })")
  })
})
