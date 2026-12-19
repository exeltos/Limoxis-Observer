import { describe, expect, it } from 'vitest'
import { monthHandHygiene } from '../src/features/dashboard/userHomeModel'
import { readSource } from './helpers/readSource'

// «Υγιεινή χεριών του μήνα» on the Link Nurse's home (owner, 18/12/2026).
describe('the Link Nurse home shows the hand hygiene of the month', () => {
  const rows = [
    { date: '2026-12-03', departmentEl: 'ΜΕΘ', observations: 4, compliant: 3, lifecycleStatus: 'active' },
    { date: '2026-12-10', departmentEl: 'μεθ', observations: 2, compliant: 2, lifecycleStatus: 'active' },
    { date: '2026-12-11', departmentEl: 'ΜΕΘ', observations: 5, compliant: 0, lifecycleStatus: 'voided' },
    { date: '2026-11-28', departmentEl: 'ΜΕΘ', observations: 9, compliant: 1, lifecycleStatus: 'active' },
    { date: '2026-12-05', departmentEl: 'Παθολογική', observations: 3, compliant: 0, lifecycleStatus: 'active' },
  ]
  it('counts the department sessions of the current month only', () => {
    expect(monthHandHygiene(rows, ['ΜΕΘ'], '2026-12-18')).toEqual({ rate: 83, compliant: 5, observations: 6, month: '2026-12' })
    expect(monthHandHygiene(rows, ['ΜΕΘ'], '2027-01-02').rate).toBeNull()
    expect(monthHandHygiene(rows, [], '2026-12-18').observations).toBe(9)
  })
  it('only the Link Nurse gets the tile', () => {
    const page = readSource('src/features/dashboard/DashboardPage.tsx')
    expect(page).toContain("const handHygieneOn=userHome&&actualRole===ROLES.LINK_NURSE&&moduleEnabled('prevention')")
    expect(readSource('src/features/dashboard/UserHome.tsx')).toContain("label: tr('Υγιεινή χεριών του μήνα', 'Hand hygiene this month')")
  })
})
