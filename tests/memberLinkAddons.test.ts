// Επιπλέον ρόλοι χρήστη (ιδιοκτήτης 01/12/2026): Σύνδεσμος λοιμώξεων / ποιότητας πάνω από τον ρόλο, από Διαχειριστή ή Ιδιοκτήτη.
import { describe, expect, it } from 'vitest'
import { navigationFor } from '../src/app/navigation'
import { CAPABILITIES, ROLES, can } from '../src/core/permissions/roles'
import { readSource } from './helpers/readSource'

describe('extra roles of a user', () => {
  it('adds prevention to an infection link and quality to a quality link', () => {
    expect(can(ROLES.DEPARTMENT_USER, CAPABILITIES.RECORD_HAND_HYGIENE)).toBe(false)
    expect(can(ROLES.DEPARTMENT_USER, CAPABILITIES.RECORD_HAND_HYGIENE, ['infection_link'])).toBe(true)
    expect(can(ROLES.DEPARTMENT_USER, CAPABILITIES.VIEW_QUALITY, ['quality_link'])).toBe(true)
    const keys = navigationFor({ role: ROLES.DEPARTMENT_USER, addOns: ['infection_link', 'quality_link'] }).map(item => item.key)
    expect(keys).toEqual(expect.arrayContaining(['prevention', 'quality', 'departmentPatients', 'departmentCalendar', 'departmentRegisters']))
  })
  it('is given by the Hospital Admin or the Platform Owner, never to oneself, and checked in the database', () => {
    const sql = readSource('supabase/migrations/20261231647400_member_link_addons.sql')
    expect(sql).toContain('public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)')
    expect(sql).toContain("raise exception 'SELF_PRIVILEGE_CHANGE'")
    expect(sql).toContain("(omc.capability='infection_link' and capability_key in (")
    expect(sql).toContain("p_addon not in ('infection_link', 'quality_link', 'hand_hygiene_observer', 'waste_management')")
  })
  it('shows the ticks on the Access card and a tag in the list', () => {
    const panel = readSource('src/features/management/ManagementUsersPanel.tsx')
    expect(panel).toContain("canEditAddons={isPlatformOwner||role===ROLES.HOSPITAL_ADMIN}")
    expect(panel).toContain('className="role-badge role-badge-addon"')
    expect(panel).toContain("tx('Επιπλέον ρόλοι','Extra roles')")
  })
})
