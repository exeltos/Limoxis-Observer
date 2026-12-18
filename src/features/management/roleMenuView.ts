// «Τι βλέπει» of a role (owner, 18/12/2026): the menu entries the role gets in this hospital, read from the
// same rules as the sidebar (navigationFor, with the hospital's modules), each with how far it reaches.
import { navigationFor } from '../../app/navigation'
import { scopeFor } from '../../core/permissions/permissionEngine'
import { ROLES } from '../../core/permissions/roles'
import type { NavItem } from '../../app/navigation'

export type RoleMenuReach = 'organization' | 'division' | 'department' | 'self'
export interface RoleMenuRow { key: string, item: NavItem, reach: RoleMenuReach }

export function roleMenuReach(role: string | null, item: NavItem): RoleMenuReach {
  if (item.everyone) return 'organization'
  // The Staff User sees only their own: their trainings and their own home.
  if (role === ROLES.STAFF_USER) return 'self'
  const capability = item.capability || item.anyCapabilities?.[0]
  const scope = role && capability ? scopeFor(capability, { role }) : null
  // A department head's own entries (suppliers, self-assessment) are kept per user but belong to the department.
  if (scope === 'self' && item.roles) return 'department'
  if (scope === 'department' || scope === 'self') return scope
  // The Division Director sees the departments of the division, not the whole hospital.
  return role === ROLES.DIVISION_DIRECTOR ? 'division' : 'organization'
}

export function roleMenuRows(role: string | null, customCapabilities: string[] = []): RoleMenuRow[] {
  return navigationFor({ role, customCapabilities }).map(item => ({ key: item.key, item, reach: roleMenuReach(role, item) }))
}

export const ROLE_MENU_REACH_LABELS: Readonly<Record<RoleMenuReach, [string, string]>> = Object.freeze({
  organization: ['Όλο το νοσοκομείο', 'The whole hospital'],
  division: ['Τα τμήματα της Διεύθυνσης', 'The departments of the division'],
  department: ['Το τμήμα του', 'Their department'],
  self: ['Μόνο τα δικά του', 'Only their own'],
})
