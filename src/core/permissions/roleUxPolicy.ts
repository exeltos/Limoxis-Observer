import { CAPABILITIES,ROLES,can } from './roles'
import { SCOPES } from './accessModel'
import { professionalCategoryOf } from '../staff/professionalCategory'

// Front-end UX scope. Supabase RLS is the authority; this policy mirrors the
// same boundaries so the UI never advertises records/actions a role cannot use.
const ROLE_UX_POLICY = Object.freeze({
  [ROLES.PLATFORM_OWNER]: { scope: SCOPES.PLATFORM, sensitiveEmployeeHealth: true, label: 'Platform Owner' },
  [ROLES.HOSPITAL_ADMIN]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: true, label: 'Hospital Admin' },
  [ROLES.INFECTION_CONTROL_LEAD]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: false, label: 'Infection Control Lead' },
  [ROLES.INFECTION_CONTROL_MEMBER]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: false, label: 'Infection Control Member' },
  [ROLES.LINK_NURSE]: { scope: SCOPES.DEPARTMENT, sensitiveEmployeeHealth: false, label: 'Link Nurse' },
  [ROLES.DEPARTMENT_MANAGER]: { scope: SCOPES.DEPARTMENT, sensitiveEmployeeHealth: false, label: 'Department Manager' },
  [ROLES.DEPARTMENT_USER]: { scope: SCOPES.DEPARTMENT, sensitiveEmployeeHealth: false, label: 'Department User' },
  [ROLES.LABORATORY]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: false, label: 'Laboratory staff' },
  // The laboratory's records are the hospital's; its staff («Εργαζόμενοι») only the own department's (owner 10/12/2026).
  [ROLES.LABORATORY_HEAD]: { scope: SCOPES.ORGANIZATION, staffScope: SCOPES.DEPARTMENT, sensitiveEmployeeHealth: false, label: 'Laboratory head' },
  [ROLES.COMMITTEE_SECRETARIAT]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: false, label: 'Committee Secretariat' },
  [ROLES.HR_OFFICE]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: false, label: 'HR Office' },
  [ROLES.PHARMACY]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: false, label: 'Pharmacy' },
  [ROLES.OCCUPATIONAL_PHYSICIAN]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: true, label: 'Occupational Physician' },
  [ROLES.DOCTOR_REVIEWER]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: false, label: 'Doctor Reviewer' },
  [ROLES.QUALITY_MANAGER]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: false, label: 'Quality Manager' },
  // The departments of the divisions they direct (organization_member_scopes, kept in step with hr_division_departments).
  [ROLES.DIVISION_DIRECTOR]: { scope: SCOPES.DEPARTMENT, sensitiveEmployeeHealth: false, label: 'Division Director' },
  [ROLES.DEMO]: { scope: SCOPES.ORGANIZATION, sensitiveEmployeeHealth: true, label: 'Demo' },
})

export interface RoleUxPolicy {
  scope: string
  // The scope of the staff records (employees), where it is narrower than the role's.
  staffScope?: string
  sensitiveEmployeeHealth: boolean
  label: string
}

export function uxPolicyFor(role: string|null|undefined): RoleUxPolicy{ return (ROLE_UX_POLICY as Record<string, RoleUxPolicy>)[String(role)] ?? {scope:SCOPES.SELF,sensitiveEmployeeHealth:false,label:'User'} }

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a membership and a record of any module
type LooseRow = Record<string, any>

export function recordWithinRoleScope({role, membership, userId, record}:{role?: string|null, membership?: LooseRow|null, userId?: string|null, record?: LooseRow|null}={}): boolean{
  return withinScope(uxPolicyFor(role).scope, {membership, userId, record})
}

// An employee record: the role's staff scope (the Laboratory head: the own department), else its scope.
// In the sample data the head's department is membership.previewStaffDepartment.
export function employeeWithinRoleScope({role, membership, userId, record}:{role?: string|null, membership?: LooseRow|null, userId?: string|null, record?: LooseRow|null}={}): boolean{
  const policy=uxPolicyFor(role)
  const narrowed=Boolean(policy.staffScope && policy.staffScope!==policy.scope)
  return withinScope(policy.staffScope ?? policy.scope, {membership: narrowed && membership?.previewStaffDepartment ? {...membership, previewDepartment: membership.previewStaffDepartment} : membership, userId, record})
}

function withinScope(scope: string, {membership, userId, record}:{membership?: LooseRow|null, userId?: string|null, record?: LooseRow|null}): boolean{
  if(!record) return true
  if(scope===SCOPES.PLATFORM) return true
  const orgId=membership?.organization?.id ?? membership?.organization_id ?? membership?.organizationId
  if(record.organizationId && orgId && record.organizationId!==orgId) return false
  if(scope===SCOPES.ORGANIZATION) return true
  if(scope===SCOPES.DEPARTMENT){
    const allowed=[...(membership?.departmentIds??[]), membership?.departmentId].filter(Boolean)
    const recordDepartment=record.departmentId ?? null
    const previewDepartment=membership?.previewDepartment ?? null
    // The sample data names its departments (record.department), as the preview does.
    if(previewDepartment) return [recordDepartment, record.department].includes(previewDepartment)
    // A previewed Division Director in the sample data: the departments of the division, by name.
    const previewDepartments=membership?.previewDepartments ?? null
    // Only the staff of the division's professional categories, as the database does in a hospital (employees).
    const previewCategories=membership?.previewCategories ?? null
    if(Array.isArray(previewDepartments)) return [recordDepartment, record.department].some(value=>Boolean(value)&&previewDepartments.includes(value))
      && (!Array.isArray(previewCategories) || !previewCategories.length || !('profession' in record) || previewCategories.includes(professionalCategoryOf(record.profession, record.staffCategory) ?? ''))
    // Department-scoped roles must never gain access merely because a record is
    // missing its department key. RLS follows the same fail-closed principle.
    return Boolean(recordDepartment) && allowed.includes(recordDepartment)
  }
  return !record.userId || record.userId===userId
}

export function canSeeSensitiveEmployeeHealth(role: string|null|undefined,addOns: readonly string[]=[],customCapabilities: readonly string[]=[]): boolean{
  return Boolean(uxPolicyFor(role).sensitiveEmployeeHealth)&&can(role,CAPABILITIES.VIEW_OCCUPATIONAL_HEALTH,addOns,customCapabilities)
}
