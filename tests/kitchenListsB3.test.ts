// Κουζίνα › Μενού και Πολτοποιήσεις (owner, 29/11/2026, phase B3): a menu in two short lines with its use, the pureeing
// of each day.
import { describe, expect, it } from 'vitest'
import { menuSummary, menuUsage, pureeingByDay } from '../src/features/kitchen/kitchenModel'

describe('menus', () => {
  it('shows each meal with its first dishes', () => {
    const text = 'Μεσημεριανό\r\rΠιπερόπιτα \rΜοσχαράκι ραγού\rΣαλάτα\rΦρούτο\r\rΒραδινό\r\rΛαζάνια\rCheese cake'
    expect(menuSummary(text)).toEqual([
      { heading: 'Μεσημεριανό', dishes: ['Πιπερόπιτα', 'Μοσχαράκι ραγού', 'Σαλάτα'], more: 1 },
      { heading: 'Βραδινό', dishes: ['Λαζάνια', 'Cheese cake'], more: 0 },
    ])
    expect(menuSummary('Γεμιστά\nΣαλάτα')).toEqual([{ heading: '', dishes: ['Γεμιστά', 'Σαλάτα'], more: 0 }])
    expect(menuSummary('')).toEqual([])
  })
  it('counts the production days that took a menu', () => {
    const state = { productions: [{ id: 'a', productionDate: '2026-11-19', menuId: 'm1' }, { id: 'b', productionDate: '2026-11-26', menuId: 'm1' }, { id: 'c', productionDate: '2026-11-27', menuId: 'm2' }] }
    expect(menuUsage(state, 'm1')).toEqual({ days: 2, last: '2026-11-26' })
    expect(menuUsage(state, 'm3')).toEqual({ days: 0, last: '' })
  })
})

describe('pureeing by day', () => {
  it('one line per day with the count, what failed and its production day', () => {
    const rows = [
      { pureedOn: '2026-11-26', productionId: 'p26', limitStatus: 'in', productName: 'Κοτόσουπα' },
      { pureedOn: '2026-11-26', productionId: 'p26', limitStatus: 'out', productName: 'Γαστροστομία' },
      { pureedOn: '2026-11-27', productionId: 'p27', limitStatus: 'in', productName: 'Κοτόσουπα' },
    ]
    expect(pureeingByDay(rows)).toEqual([
      { day: '2026-11-27', productionId: 'p27', total: 1, out: 0, products: ['Κοτόσουπα'] },
      { day: '2026-11-26', productionId: 'p26', total: 2, out: 1, products: ['Κοτόσουπα', 'Γαστροστομία'] },
    ])
  })
})
