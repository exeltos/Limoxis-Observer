// Which employee record belongs to the signed-in user ("My profile"), and
// whether an open employee record is the user's own (then it is read-only).
import type { Employee, MembershipLink, SignedInProfile, SignedInUser } from './employeeTypes'

const normalizeEmail = (value: unknown) => String(value || '').trim().toLowerCase()
// The browser-only demo's own employee: «Η καρτέλα μου», and «mine» in the calendar and the user's home.
export const DEMO_SELF_EMPLOYEE_ID = 'EMP-001'

// The record the Platform Owner sees as "My profile": a platform account is not
// a hospital employee, so it gets a synthetic, read-only identity.
export function platformOwnerEmployee(profile: SignedInProfile | null | undefined, user: SignedInUser | null | undefined): Employee {
  const fullName = profile?.fullName || profile?.full_name || user?.user_metadata?.full_name || user?.email || 'Platform Owner'
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean)
  const firstName = parts[0] || 'Platform'
  const lastName = parts.slice(1).join(' ') || 'Owner'
  return {
    id: 'PLATFORM-OWNER',
    dbId: null,
    userId: profile?.id || user?.id || null,
    firstName,
    lastName,
    firstNameEn: firstName,
    lastNameEn: lastName,
    email: profile?.contactEmail || profile?.email || user?.email || '',
    profession: 'Ιδιοκτήτης πλατφόρμας',
    professionEn: 'Platform Owner',
    department: 'Πλατφόρμα',
    departmentEn: 'Platform',
    employmentStatus: 'active',
    hireDate: '',
    employeeCode: 'PLATFORM-OWNER',
  // Not a hospital employee: no database id (dbId null) and no position; every reader checks dbId first.
  } as unknown as Employee
}

// Looks the user up, strongest link first: the employee id on the membership or
// profile, then the user account linked to the employee, then the sign-in
// e-mail. The Platform Owner gets a synthetic identity; the browser-only demo
// falls back to its first sample employee.
// Generic over the rows the caller has (the record page: whole employees; the tests: the fields matched).
export function resolveSelfEmployee<T extends Pick<Employee, 'id'> & Partial<Pick<Employee, 'userId' | 'email'>>>({ employeeRows = [], membership, profile, user, isDemo = false }: { employeeRows?: T[], membership?: object | null, profile?: SignedInProfile | null, user?: SignedInUser | null, isDemo?: boolean }): T | Employee | null {
  // The membership may carry the employee link (older memberships and the demo).
  const link = membership as MembershipLink | null | undefined
  const explicitId = link?.employeeId || link?.employee_id || link?.profile?.employeeId || profile?.employeeId || profile?.employee_id
  if (explicitId) {
    const exact = employeeRows.find(row => row.id === explicitId)
    if (exact) return exact
  }

  const linkedUserId = profile?.id || user?.id
  if (linkedUserId) {
    const byUser = employeeRows.find(row => row.userId === linkedUserId)
    if (byUser) return byUser
  }

  const identityEmail = normalizeEmail(profile?.email || user?.email)
  if (identityEmail) {
    const byEmail = employeeRows.find(row => normalizeEmail(row.email) === identityEmail)
    if (byEmail) return byEmail
  }

  if (profile?.isPlatformOwner || profile?.is_platform_owner) return platformOwnerEmployee(profile, user)
  if (isDemo) return employeeRows.find(row => row.id === DEMO_SELF_EMPLOYEE_ID) || employeeRows[0] || null
  return null
}

// An employee record is the user's own (and so read-only to them) when it is
// linked to the user's account or carries either of the user's e-mails, the
// sign-in one or the contact one. Matching either one errs on the side of
// read-only: nobody edits their own record because the other e-mail matched.
export function isOwnEmployeeRecord(employee: Partial<Pick<Employee, 'id' | 'userId' | 'email'>> | null | undefined, { profile, user }: { profile?: SignedInProfile | null, user?: SignedInUser | null }) {
  if (!employee) return false
  const currentUserId = profile?.id || user?.id || null
  if (currentUserId && employee.userId === currentUserId) return true
  const recordEmail = normalizeEmail(employee.email)
  if (!recordEmail) return false
  return [profile?.contactEmail, profile?.email, user?.email].some(email => normalizeEmail(email) === recordEmail)
}
