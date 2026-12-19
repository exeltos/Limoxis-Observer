import { describe, expect, it } from 'vitest'
import { navigationFor } from '../src/app/navigation'
import { CAPABILITIES, ROLES, can } from '../src/core/permissions/roles'
import { replacementAttention } from '../src/features/division/divisionModel'
import { MEMBER_ADDONS } from '../src/features/management/memberAddonsService'
import { replacementCandidates, rowKeyOf } from '../src/features/replacements/ReplacementSubmit'
import { decideReplacement, deliverReplacement, loadReplacementRequests, openItemsByRow, replacementErrorText, resetDemoReplacements } from '../src/features/replacements/replacementService'
import type { ExpiryItem } from '../src/features/controls/controlExpiry'
import type { ReplacementItem } from '../src/features/replacements/replacementService'
import { readSource } from './helpers/readSource'

const item = (key: string, patch: Partial<ExpiryItem> = {}): ExpiryItem => ({ key, department: 'ΜΕΘ', execution: { id: 'e1' } as never, index: 0, row: { item: 'Adrenaline' }, source: 'entry', state: 'expired', days: -2, alert: true, ...patch })

describe('expiry replacement requests (owner, 17/12/2026)', () => {
  it('offers for approval the recorded expired, expiring and short items not already waiting', () => {
    const items = [
      item('a'),
      item('b', { index: 1, state: 'expiring' }),
      item('c', { index: 2, state: 'ok', row: { item: 'Σύριγγες', finding: 'shortage' } }),
      item('d', { index: 3, state: 'ok' }),
      item('e', { index: -1, execution: null }),
      item('f', { index: 4, row: { item: 'Removed', removedAt: '2026-12-01' } }),
      item('g', { index: 5, department: 'Χειρουργική' }),
    ]
    const waiting = new Map<string, ReplacementItem>([['e1|1', { status: 'pending' } as ReplacementItem]])
    const keys = replacementCandidates(items, waiting, department => department === 'ΜΕΘ').map(row => row.key)
    expect(keys).toEqual(['a', 'c'])
    expect(rowKeyOf(items[0])).toBe('e1|0')
    // A rejected item can be asked again.
    expect(replacementCandidates([items[1]], new Map([['e1|1', { status: 'rejected' } as ReplacementItem]]), () => true)).toHaveLength(1)
  })

  it('walks the Demo through approval with a changed quantity, an item taken out and the delivery', async () => {
    resetDemoReplacements()
    const before = await loadReplacementRequests(null, { isDemo: true })
    const pending = before.find(row => row.status === 'pending')!
    await decideReplacement(null, pending.id, true, [{ id: pending.items[0].id, quantity: '4' }, { id: pending.items[1].id, keep: false }], '', { isDemo: true })
    let after = (await loadReplacementRequests(null, { isDemo: true })).find(row => row.id === pending.id)!
    expect(after.status).toBe('approved')
    expect(after.items.map(row => row.status)).toEqual(['approved', 'rejected', 'approved'])
    expect(after.items[0].quantityApproved).toBe('4')
    await deliverReplacement(null, after.items.filter(row => row.status === 'approved').map(row => row.id), { isDemo: true })
    after = (await loadReplacementRequests(null, { isDemo: true })).find(row => row.id === pending.id)!
    expect(after.status).toBe('completed')
    expect(openItemsByRow(await loadReplacementRequests(null, { isDemo: true })).size).toBe(0)
    resetDemoReplacements()
  })

  it('puts the pending requests first on the Division Director home, one line per department', () => {
    const rows = replacementAttention([{ departmentId: 'd1', departmentName: 'ΜΕΘ' }, { departmentId: 'd1', departmentName: 'ΜΕΘ' }, { departmentId: 'd2', departmentName: 'ΤΕΠ' }], 'el')
    expect(rows.map(row => [row.departmentId, row.count, row.to, row.tone])).toEqual([['d1', 2, 'replacements', 'danger'], ['d2', 1, 'replacements', 'danger']])
    expect(readSource('src/features/division/DivisionHome.tsx')).toContain("item.to === 'replacements' ? '/replacements?tab=requests'")
  })

  it('gives the decision to the Nursing Directorate and the supplies to the warehouse add-on', () => {
    expect(can(ROLES.DIVISION_DIRECTOR, CAPABILITIES.DECIDE_REPLACEMENTS)).toBe(true)
    expect(can(ROLES.HOSPITAL_ADMIN, CAPABILITIES.DECIDE_REPLACEMENTS)).toBe(true)
    expect(can(ROLES.DEPARTMENT_MANAGER, CAPABILITIES.DECIDE_REPLACEMENTS)).toBe(false)
    expect(can(ROLES.STAFF_USER, CAPABILITIES.SUPPLY_REPLACEMENTS)).toBe(false)
    expect(can(ROLES.STAFF_USER, CAPABILITIES.SUPPLY_REPLACEMENTS, ['warehouse'])).toBe(true)
    expect(MEMBER_ADDONS).toContain('warehouse')
    const keys = (role: string, addOns: string[] = []) => navigationFor({ role, addOns }).map(entry => entry.key)
    expect(keys(ROLES.DIVISION_DIRECTOR)).toContain('replacements')
    expect(keys(ROLES.STAFF_USER, ['warehouse'])).toContain('replacements')
    expect(keys(ROLES.DEPARTMENT_MANAGER)).not.toContain('replacements')
    expect(readSource('src/features/pharmacy/PharmacyPage.tsx')).toContain('<ReplacementsBoard view="medicine" canDeliver />')
  })

  it('writes only through the three audited functions, with the warehouse add-on in the database', () => {
    const sql = readSource('supabase/migrations/20261231703300_expiry_replacement_requests.sql')
    for (const name of ['submit_expiry_replacement', 'decide_expiry_replacement', 'deliver_expiry_replacement']) {
      expect(sql).toContain(`create or replace function public.${name}`)
      expect(sql).toContain(`revoke all on function public.${name}`)
    }
    expect(sql).toContain("raise exception 'REASON_REQUIRED'")
    expect(sql).toContain("'removedAt'")
    expect(sql).toContain("$n$'waste_management', 'warehouse')$n$")
    expect(sql).toContain("(omc.capability='warehouse' and capability_key in ('supply_replacements'))")
    expect(sql).not.toMatch(/grant (insert|update|delete)[^;]*expiry_replacement/)
    expect(replacementErrorText(new Error('ALREADY_REQUESTED'), 'el')).toBe('Κάποιο υλικό περιμένει ήδη σε άλλο αίτημα.')
  })
})

describe('expiry check words follow the list', () => {
  it('names medicines, supplies or both', async () => {
    const { expiryListKind, expiryItemWords } = await import('../src/features/controls/controlExpiry')
    expect(expiryListKind([{ category: 'medicine' }, { category: 'medicine' }])).toBe('medicine')
    expect(expiryListKind([{ category: 'supply' }])).toBe('supply')
    expect(expiryListKind([{ category: 'medicine' }, { category: 'supply' }])).toBe('mixed')
    expect(expiryListKind([{}])).toBe('mixed')
    expect(expiryItemWords('medicine').record).toBe('Καταγραφή φαρμάκων')
    expect(expiryItemWords('supply', 'en').column).toBe('Supply')
    expect(expiryItemWords('mixed').record).toBe('Καταγραφή ευρημάτων')
  })
})
