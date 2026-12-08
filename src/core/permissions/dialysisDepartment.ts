// The staff of a dialysis department (departments.is_dialysis) take the dialysis capabilities from their department, as the
// database does in private.current_user_dialysis_orgs (owner, 07/12/2026): the Department Manager manages the unit
// (programme, accesses, events, census), the Department User records sessions, accesses and events; both read it.
import { CAPABILITIES } from './capabilityCatalogue.js'
import { ROLES } from './systemRoleMatrix.js'

type Scope = { department?: { is_dialysis?: boolean | null, is_active?: boolean | null } | null } | null | undefined

export function dialysisDepartmentCapabilities(role: string | null | undefined, scopes: readonly Scope[] | null | undefined): string[] {
  // An inactive department grants nothing, as in the database (d.is_active).
  if (!(scopes || []).some(scope => scope?.department?.is_dialysis && scope.department.is_active !== false)) return []
  if (role === ROLES.DEPARTMENT_MANAGER) return [CAPABILITIES.VIEW_DIALYSIS, CAPABILITIES.RECORD_DIALYSIS, CAPABILITIES.MANAGE_DIALYSIS]
  if (role === ROLES.DEPARTMENT_USER) return [CAPABILITIES.VIEW_DIALYSIS, CAPABILITIES.RECORD_DIALYSIS]
  return []
}
