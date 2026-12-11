import type { Membership, Tenant } from './tenantTypes'

// «Βάρδιες τμημάτων» (organizations.rosters_enabled): per hospital, off until the hospital turns it on (owner, 11/12/2026).
// The sample hospital of the browser has no such column: it keeps the rosters.
export const rostersEnabled = (tenant: Pick<Tenant, 'rosters_enabled'> | null | undefined): boolean => tenant?.rosters_enabled !== false

// One of the member's departments (the department of the day for hybrid staff) is in ids; undefined while unknown.
function inDepartments(ids: string[] | undefined, membership: Membership | null | undefined): boolean | undefined {
  if (!ids) return undefined
  return (membership?.departmentIds ?? []).some((id) => ids.includes(id))
}

// What navigationFor needs besides the role: «Μητρώα» and «Προμηθευτές» only for a department that has them, «Βάρδιες» only when on.
export function menuFlagsFor(membership: Membership | null | undefined, tenant: Pick<Tenant, 'rosters_enabled'> | null | undefined) {
  return {
    hasRegisters: inDepartments(membership?.registerDepartmentIds, membership),
    hasSuppliers: inDepartments(membership?.supplierDepartmentIds, membership),
    rostersEnabled: rostersEnabled(tenant),
  }
}
