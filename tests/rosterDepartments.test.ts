import { describe, expect, it } from 'vitest'
import { rosterDepartmentOn, rostersForMember } from '../src/core/tenant/menuFlags'
import { attentionItems } from '../src/features/division/divisionModel'
import { readSource } from './helpers/readSource'

describe('rosters per department (owner, 17/12/2026)', () => {
  it('opens only in the chosen departments; none chosen means all', () => {
    const on = { rosters_enabled: true, roster_department_ids: ['d1'] }
    expect(rosterDepartmentOn(on, 'd1')).toBe(true)
    expect(rosterDepartmentOn(on, 'd2')).toBe(false)
    expect(rosterDepartmentOn({ rosters_enabled: true, roster_department_ids: [] }, 'd2')).toBe(true)
    expect(rosterDepartmentOn({ rosters_enabled: false, roster_department_ids: [] }, 'd1')).toBe(false)
    expect(rostersForMember(on, { departmentIds: ['d2'] })).toBe(false)
    expect(rostersForMember(on, { departmentIds: ['d2', 'd1'] })).toBe(true)
    // Hospital-wide roles (no department) keep it while the switch is on.
    expect(rostersForMember(on, { departmentIds: [] })).toBe(true)
  })

  it('keeps the division alerts to the departments with rosters', () => {
    const departments = [{ id: 'd1', name: 'Α', rosterNextMonth: 'missing' }, { id: 'd2', name: 'Β', rosterNextMonth: 'missing' }]
    expect(attentionItems(departments as never, '2026-12', 'el', id => id === 'd1').map(item => item.departmentId)).toEqual(['d1'])
  })

  it('is chosen in Security through the audited RPC and enforced in the database', () => {
    expect(readSource('src/features/management/SecurityPanel.tsx')).toContain("rpc('set_organization_roster_departments'")
    const sql = readSource('supabase/migrations/20261231703200_roster_departments.sql')
    expect(sql).toContain('create policy department_rosters_roster_department')
    expect(sql).toContain('create policy roster_requests_roster_department')
    expect(sql).toContain("'field', 'roster_department_ids'")
    expect(readSource('src/features/rosters/RostersPage.tsx')).toContain('visible = visible.filter(d => rosterDepartmentOn(tenant, d.id))')
  })
})
