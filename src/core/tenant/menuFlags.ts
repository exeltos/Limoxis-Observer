import type { Membership, Tenant } from './tenantTypes'
import { readSessionJson, writeSessionJson } from '../storage/browserStorage'

// «Βάρδιες τμημάτων» (organizations.rosters_enabled): per hospital, off until the hospital turns it on (owner, 11/12/2026).
// The sample hospital of the browser has no such column: it keeps the rosters.
export const rostersEnabled = (tenant: Pick<Tenant, 'rosters_enabled'> | null | undefined): boolean => tenant?.rosters_enabled !== false

// Under the switch, the departments that have rosters (organizations.roster_department_ids, owner 17/12/2026): none chosen = all.
type RosterTenant = Pick<Tenant, 'rosters_enabled' | 'roster_department_ids'> | null | undefined
export const rosterDepartmentOn = (tenant: RosterTenant, departmentId: string | null | undefined): boolean => {
  if (!rostersEnabled(tenant)) return false
  const chosen = tenant?.roster_department_ids || []
  return !chosen.length || chosen.includes(String(departmentId || ''))
}
// The member's «Βάρδιες»: a member of departments only when one of them has rosters; the hospital-wide roles while the switch is on.
export function rostersForMember(tenant: RosterTenant, membership: Pick<Membership, 'departmentIds'> | null | undefined): boolean {
  if (!rostersEnabled(tenant)) return false
  const own = membership?.departmentIds || []
  return !own.length || !(tenant?.roster_department_ids || []).length || own.some((id) => rosterDepartmentOn(tenant, id))
}

// «Εισιτήρια και εξιτήρια ασθενών» (organizations.patient_stays_enabled, owner 15/12/2026): on by default. Off, the
// hospital does not keep the medical record in the app: no admission date asked, the patients list shows the last
// sample and the patient record is not split by admission. The sample hospital keeps the choice for the browser session.
const DEMO_STAYS_KEY = 'limoxis.demo.patientStays'
type StaysTenant = Pick<Tenant, 'patient_stays_enabled' | 'is_demo'> | null | undefined
export const patientStaysEnabled = (tenant: StaysTenant): boolean =>
  tenant?.patient_stays_enabled === false ? false : tenant?.patient_stays_enabled === true ? true : readSessionJson(DEMO_STAYS_KEY, true) !== false
export const setDemoPatientStays = (enabled: boolean): void => { writeSessionJson(DEMO_STAYS_KEY, enabled) }

// One of the member's departments (the department of the day for hybrid staff) is in ids; undefined while unknown.
function inDepartments(ids: string[] | undefined, membership: Membership | null | undefined): boolean | undefined {
  if (!ids) return undefined
  return (membership?.departmentIds ?? []).some((id) => ids.includes(id))
}

// What navigationFor needs besides the role: «Μητρώα» and «Προμηθευτές» only for a department that has them, «Βάρδιες» only when on.
export function menuFlagsFor(membership: Membership | null | undefined, tenant: RosterTenant) {
  return {
    hasRegisters: inDepartments(membership?.registerDepartmentIds, membership),
    hasSuppliers: inDepartments(membership?.supplierDepartmentIds, membership),
    rostersEnabled: rostersForMember(tenant, membership),
  }
}
