import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Kitchen «Today» and «Storage» (owner, 03/12/2026): no repeated tables, plain labels, one «⋯» per row.
describe('kitchen Today and Storage', () => {
  const panels = readSource('src/features/kitchen/KitchenPanels.tsx')
  it('Today: four clear figure cards, no «Days to verify» table, the menu per meal', () => {
    expect(panels).not.toContain("title={en ? 'Days to verify' : 'Ημέρες προς επαλήθευση'}")
    expect(panels).toContain("'Εκτός ορίων τις τελευταίες 30 ημέρες'")
    expect(panels).toContain("onClick={() => setAllOut(value => !value)}")
    expect(panels).toContain('className="kitchen-today-menu"')
    expect(panels).toContain("label: en ? 'Description' : 'Περιγραφή'")
    expect(panels).toContain("{en ? 'Deviation' : 'Απόκλιση'}</Button>")
  })
  it('Storage: actions in «⋯», use-by of defrosted batches, the code column only when used', () => {
    expect(panels).toContain("label={en ? 'Batch actions' : 'Ενέργειες παρτίδας'}")
    expect(panels).toContain("label={en ? 'Product actions' : 'Ενέργειες προϊόντος'}")
    expect(panels).toContain("row.defrosted && row.useBy ? <>{en ? 'Use by' : 'Χρήση έως'}")
    expect(panels).toContain('const hasCodes = products.some(item => item.supplierCode)')
    expect(readSource('src/features/kitchen/KitchenPage.tsx')).toContain("'Παρτίδες σε απόθεμα που έληξαν: {n}'")
  })
  it('Storage: attention first, expiry notes in «Expiry», unit on the remaining, click to trace or edit, stock per product', () => {
    expect(panels).toContain('.sort((a, b) => attentionRank(a) - attentionRank(b) ||')
    expect(panels).toContain('<StockNotes row={row} language={language} part="quantity" />')
    expect(panels).toContain('<small><StockNotes row={row} language={language} part="expiry" /></small>')
    expect(panels).toContain('<strong>{fmtQty(row.remaining, language)} {unitLabel(row.unit, language)}</strong>')
    expect(panels).toContain("onClick: () => onTrace(row.receiptItemId)")
    expect(panels).toContain("label: en ? 'In stock' : 'Σε απόθεμα'")
    expect(panels).toContain("onClick: access.canManage ? () => onDialog({ type: 'product', initial: { ...item } }) : undefined")
  })
})
