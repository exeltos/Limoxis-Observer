// Υβριδικό προσωπικό (ιδιοκτήτης 10/12/2026): ένα μέλος με ρόλο τμήματος μπορεί να εργάζεται και σε δεύτερο
// τμήμα (organization_members.second_department_id, 20261231670500). Κάθε ημέρα δηλώνει σε ποιο από τα δύο
// εργάζεται («Πού εργάζεστε σήμερα;»)· ο ρόλος του είναι ο ίδιος και στα δύο, και ο Προϊστάμενος εργαστηρίου
// στο δεύτερο τμήμα δουλεύει ως Προϊστάμενος του τμήματος. Η βάση κρατά το ιστορικό (member_workplace_choices)
// και το μέλος ανήκει και στο δεύτερο τμήμα. Καθαρές συναρτήσεις: χωρίς React και χωρίς βάση.
import { ROLES } from '../permissions/systemRoleMatrix.js'
import type { Membership } from '../tenant/tenantTypes'

// Η παλιά τιμή της βάσης (στήλη workplace): 'laboratory' = το κύριο τμήμα, 'blood_bank' = το δεύτερο.
export const WORKPLACES = Object.freeze(['laboratory', 'blood_bank'] as const)
export type Workplace = typeof WORKPLACES[number]
// Σε ποιο από τα δύο τμήματα εργάζεται σήμερα.
export type WorkplaceSlot = 'main' | 'second'

// Οι ρόλοι του εργαστηρίου: ο «laboratory» και ο «laboratory_head» (Προϊστάμενος εργαστηρίου).
export const LAB_ROLES: readonly string[] = Object.freeze([ROLES.LABORATORY, 'laboratory_head'])
export const isLabRole = (role: string | null | undefined): boolean => LAB_ROLES.includes(String(role || ''))

// Οι ρόλοι που μπορούν να έχουν δεύτερο τμήμα: οι ρόλοι ενός τμήματος (όπως private.second_department_role).
// Ο Νοσηλευτής Σύνδεσμος ανήκει σε τμήμα όπως ο Χρήστης Τμήματος, οπότε μπορεί να καλύπτει και δεύτερο.
export const SECOND_DEPARTMENT_ROLES: readonly string[] = Object.freeze([ROLES.DEPARTMENT_MANAGER, ROLES.DEPARTMENT_USER, ROLES.LINK_NURSE, ...LAB_ROLES])
export const isSecondDepartmentRole = (role: string | null | undefined): boolean => SECOND_DEPARTMENT_ROLES.includes(String(role || ''))

export const isWorkplace = (value: unknown): value is Workplace => (WORKPLACES as readonly unknown[]).includes(value)

// Ένα τμήμα του χρήστη (κύριο ή δεύτερο).
export interface WorkplaceDepartment { id: string, name: string, dialysis?: boolean, laboratory?: boolean }
// Παλιό όνομα (Αιμοδοσία, Τμήμα εργαστηρίου).
export type BloodBankDepartment = WorkplaceDepartment

// Μία επιλογή χώρου εργασίας (μία γραμμή του ιστορικού).
export interface WorkplaceChoice {
  id: string
  userId: string
  workplace: Workplace
  departmentId: string | null
  // Το όνομα του τμήματος της επιλογής (από τη βάση).
  departmentName?: string
  chosenAt: string
  // Η ημέρα της βάρδιας, 'YYYY-MM-DD' στην ώρα Αθήνας.
  workDate: string
  // Το όνομα του εργαζομένου.
  name?: string
}

// Η κατάσταση του χρήστη: υβριδικός ή όχι, τα δύο τμήματά του, η τελευταία του επιλογή.
export interface WorkplaceState {
  hybrid: boolean
  main: WorkplaceDepartment | null
  second: WorkplaceDepartment | null
  latest: WorkplaceChoice | null
}

export const EMPTY_WORKPLACE_STATE: WorkplaceState = Object.freeze({ hybrid: false, main: null, second: null, latest: null })

// Η επιλογή που ισχύει σήμερα: η τελευταία, αν έγινε σήμερα (μια χθεσινή βάρδια δεν μετρά).
export function todayChoice(latest: WorkplaceChoice | null | undefined, today: string): WorkplaceChoice | null {
  return latest && latest.workDate === today ? latest : null
}

// Σε ποιο τμήμα αντιστοιχεί μια επιλογή: με το τμήμα της· οι παλιές χωρίς τμήμα με τη στήλη workplace.
// Μια επιλογή για τμήμα που δεν είναι πια κανένα από τα δύο (άλλαξε το δεύτερο τμήμα) δεν μετρά.
export function choiceSlot(choice: WorkplaceChoice | null | undefined, state: Pick<WorkplaceState, 'main' | 'second'>): WorkplaceSlot | null {
  if (!choice) return null
  if (choice.departmentId) {
    if (state.second?.id === choice.departmentId) return 'second'
    if (state.main?.id === choice.departmentId) return 'main'
    return null
  }
  return choice.workplace === 'blood_bank' ? 'second' : 'main'
}

export function workplaceApplies(state: WorkplaceState, role: string | null | undefined): boolean {
  return Boolean(state.hybrid && state.second?.id && isSecondDepartmentRole(role))
}

// Το τμήμα του χρήστη σήμερα, ή null όταν δεν είναι υβριδικός ή δεν έχει διαλέξει ακόμη.
export function currentWorkplace(state: WorkplaceState, role: string | null | undefined, today: string): WorkplaceSlot | null {
  if (!workplaceApplies(state, role)) return null
  return choiceSlot(todayChoice(state.latest, today), state)
}

// Η επιλογή χρειάζεται: υβριδικός χρήστης με δεύτερο τμήμα, χωρίς επιλογή για σήμερα. Δεν παραλείπεται.
export function needsWorkplaceChoice(state: WorkplaceState, role: string | null | undefined, today: string): boolean {
  return workplaceApplies(state, role) && !currentWorkplace(state, role, today)
}

// Ο ρόλος στο δεύτερο τμήμα: ο ίδιος, εκτός από τους ρόλους του εργαστηρίου, που εκεί είναι ρόλοι τμήματος
// (ο Προϊστάμενος εργαστηρίου ως Προϊστάμενος τμήματος, ιδιοκτήτης 10/12/2026).
export function secondDepartmentRole(role: string | null | undefined): string {
  if (role === ROLES.LABORATORY_HEAD) return ROLES.DEPARTMENT_MANAGER
  if (role === ROLES.LABORATORY) return ROLES.DEPARTMENT_USER
  return String(role || '')
}

// Το όνομα ενός τμήματος του χρήστη· χωρίς τμήμα, «Εργαστήριο» για τους ρόλους του εργαστηρίου.
export function workplaceName(department: WorkplaceDepartment | null | undefined, role: string | null | undefined, en: boolean): string {
  if (department?.name) return department.name
  return isLabRole(role) ? (en ? 'Laboratory' : 'Εργαστήριο') : (en ? 'Main department' : 'Κύριο τμήμα')
}

// Ο ρόλος και η συμμετοχή με τα οποία δουλεύει ο χρήστης στο τμήμα της ημέρας: εύρος μόνο εκείνο το τμήμα
// (στο δείγμα: το τμήμα με το όνομά του). Στο κύριο τμήμα ο χρήστης εργαστηρίου κρατά το εύρος του εργαστηρίου
// (όλο το νοσοκομείο), χωρίς το δεύτερο τμήμα. Χωρίς επιλογή ή μη υβριδικός: όπως είναι.
export function applyWorkplace(membership: Membership | null, role: string | null, slot: WorkplaceSlot | null, state: Pick<WorkplaceState, 'main' | 'second'>, { sample = false }: { sample?: boolean } = {}): { membership: Membership | null, role: string | null } {
  const second = state.second
  if (!membership || !slot || !second?.id || !isSecondDepartmentRole(role)) return { membership, role }
  if (slot === 'second') {
    const departmentRole = secondDepartmentRole(role)
    return {
      role: departmentRole,
      membership: {
        ...membership,
        role: departmentRole,
        departmentIds: sample ? [] : [second.id],
        departmentId: sample ? undefined : second.id,
        departmentName: second.name,
        departmentNames: second.name ? [second.name] : [],
        previewDepartment: sample ? second.name : membership.previewDepartment ?? null,
        dialysisUnit: Boolean(second.dialysis),
        workplace: slot,
      },
    }
  }
  const main = state.main
  const departmentIds = (membership.departmentIds || []).filter(id => id !== second.id)
  const departmentNames = (membership.departmentNames || []).filter(name => name !== second.name)
  if (isLabRole(role) || !main?.id) return { role, membership: { ...membership, departmentIds, departmentNames, workplace: slot } }
  return {
    role,
    membership: {
      ...membership,
      departmentIds: sample ? departmentIds : [main.id],
      departmentId: sample ? membership.departmentId : main.id,
      departmentName: main.name || membership.departmentName,
      departmentNames: main.name ? [main.name] : departmentNames,
      previewDepartment: sample ? main.name : membership.previewDepartment ?? null,
      dialysisUnit: Boolean(main.dialysis),
      workplace: slot,
    },
  }
}

// Το όνομα ενός από τα δύο τμήματα της επιλογής της ημέρας (πύλη, μενού χρήστη).
export function workplaceSlotName(workplace: { mainName: string, secondName: string, role: string | null }, slot: WorkplaceSlot | null, en: boolean): string {
  if (slot === 'second') return workplace.secondName
  if (slot === 'main') return workplace.mainName || workplaceName(null, workplace.role, en)
  return ''
}

// Η γραμμή του ιστορικού: το όνομα του τμήματος· παλιές εγγραφές χωρίς όνομα με την παλιά ονομασία.
export function choiceLabel(choice: WorkplaceChoice, en: boolean): string {
  if (choice.departmentName) return choice.departmentName
  return choice.workplace === 'blood_bank' ? (en ? 'Blood bank' : 'Αιμοδοσία') : (en ? 'Central laboratories' : 'Κεντρικά εργαστήρια')
}

// Το κύριο τμήμα μιας συμμετοχής από τα τμήματα του εύρους της: όχι το δεύτερο τμήμα (εκτός αν είναι το μόνο).
export function mainScopeOf<T extends { department_id?: string | null }>(rows: readonly T[], second: string | null | undefined): T | undefined {
  return rows.find(row => !second || row.department_id !== second) || rows[0]
}
