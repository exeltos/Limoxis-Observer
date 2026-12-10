// Το προσωπικό του εργαστηρίου ως προσωπικό τμήματος (ιδιοκτήτης 10/12/2026): ο Διαχειριστής δίνει
// «Προϊστάμενος Τμήματος» ή «Χρήστης Τμήματος» και Τμήμα· όταν το τμήμα είναι το Τμήμα εργαστηρίου του
// νοσοκομείου (organizations.laboratory_department_id, 20261231670400), ο ρόλος που αποθηκεύεται είναι ο
// laboratory_head ή ο laboratory. Οι λίστες ρόλων (καρτέλα χρήστη, νέος χρήστης, μαζική δημιουργία,
// «Προβολή ως ρόλος») δεν δείχνουν πια τους δύο ρόλους του εργαστηρίου. Καθαρές συναρτήσεις.
import { ROLES } from '../permissions/systemRoleMatrix.js'
import { isLabRole } from './workplaceModel'

// Ο ρόλος τμήματος και ο ρόλος εργαστηρίου που του αντιστοιχεί.
export const LAB_ROLE_FOR: Readonly<Record<string, string>> = Object.freeze({
  [ROLES.DEPARTMENT_MANAGER]: ROLES.LABORATORY_HEAD,
  [ROLES.DEPARTMENT_USER]: ROLES.LABORATORY,
})
export const DEPARTMENT_ROLE_FOR: Readonly<Record<string, string>> = Object.freeze({
  [ROLES.LABORATORY_HEAD]: ROLES.DEPARTMENT_MANAGER,
  [ROLES.LABORATORY]: ROLES.DEPARTMENT_USER,
})

// Το «τμήμα» ενός μέλους του εργαστηρίου όταν το νοσοκομείο δεν έχει ορίσει ακόμη Τμήμα εργαστηρίου:
// δεν είναι id τμήματος, μόνο τιμή της φόρμας («Εργαστήριο»), ώστε ο ρόλος του να μένει όπως είναι.
export const LAB_DEPARTMENT_PLACEHOLDER = '__laboratory__'
export const labPlaceholderLabel = (en: boolean): string => (en ? 'Laboratory' : 'Εργαστήριο')

// Οι ρόλοι που προσφέρονται σε μια λίστα: χωρίς τους δύο του εργαστηρίου.
export function assignableRoles<T extends string>(roles: readonly T[]): T[] {
  return roles.filter(role => !isLabRole(role))
}

// Ο ρόλος όπως φαίνεται: ο Προϊστάμενος εργαστηρίου ως Προϊστάμενος Τμήματος, ο Εργαζόμενος εργαστηρίου ως Χρήστης Τμήματος.
export function displayRoleOf(role: string | null | undefined): string {
  const value = String(role || '')
  return DEPARTMENT_ROLE_FOR[value] || value
}

// Το τμήμα όπως φαίνεται: για τους ρόλους του εργαστηρίου, το Τμήμα εργαστηρίου (ή «Εργαστήριο» όταν δεν έχει οριστεί).
export function displayDepartmentOf(role: string | null | undefined, departmentId: string | null | undefined, labDepartmentId: string | null | undefined): string {
  if (isLabRole(role)) return labDepartmentId || LAB_DEPARTMENT_PLACEHOLDER
  return departmentId || ''
}

// Ο ρόλος που αποθηκεύεται για «ρόλος + τμήμα» της φόρμας.
export function storedRoleOf(role: string | null | undefined, departmentId: string | null | undefined, labDepartmentId: string | null | undefined): string {
  const value = String(role || '')
  const lab = LAB_ROLE_FOR[value]
  if (!lab || !departmentId) return value
  if (departmentId === LAB_DEPARTMENT_PLACEHOLDER || (labDepartmentId && departmentId === labDepartmentId)) return lab
  return value
}

// Ρόλος και τμήμα που στέλνονται: ο ρόλος του εργαστηρίου με τμήμα το Τμήμα εργαστηρίου (όταν έχει οριστεί).
export function roleAssignment(role: string | null | undefined, departmentId: string | null | undefined, labDepartmentId: string | null | undefined): { role: string, departmentId: string | null } {
  const stored = storedRoleOf(role, departmentId, labDepartmentId)
  if (isLabRole(stored)) return { role: stored, departmentId: labDepartmentId || null }
  return { role: stored, departmentId: departmentId && departmentId !== LAB_DEPARTMENT_PLACEHOLDER ? departmentId : null }
}

// «Προβολή ως ρόλος»: Προϊστάμενος ή Χρήστης Τμήματος στο Τμήμα εργαστηρίου βλέπει την εφαρμογή ως εργαστήριο.
export function previewRoleOf(role: string | null | undefined, departmentId: string | null | undefined, labDepartmentId: string | null | undefined): string {
  const value = String(role || '')
  return labDepartmentId && departmentId === labDepartmentId && LAB_ROLE_FOR[value] ? LAB_ROLE_FOR[value] : value
}
