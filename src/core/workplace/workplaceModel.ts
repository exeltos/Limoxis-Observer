// Υβριδικό προσωπικό: Κεντρικά εργαστήρια και Αιμοδοσία (ιδιοκτήτης, φάση 3). Ο υβριδικός χρήστης εργαστηρίου
// δηλώνει κάθε ημέρα πού εργάζεται· στην Αιμοδοσία δουλεύει ως χρήστης του τμήματος της Αιμοδοσίας (οθόνες,
// μενού και εύρος του τμήματος), στα Κεντρικά εργαστήρια με τον ρόλο του εργαστηρίου. Η βάση κρατά το ιστορικό
// (member_workplace_choices, 20261231670000) και ο υβριδικός χρήστης είναι μέλος και του τμήματος της Αιμοδοσίας.
// Καθαρές συναρτήσεις: χωρίς React και χωρίς βάση.
import { ROLES } from '../permissions/systemRoleMatrix.js'
import type { Membership } from '../tenant/tenantTypes'

export const WORKPLACES = Object.freeze(['laboratory', 'blood_bank'] as const)
export type Workplace = typeof WORKPLACES[number]

// Οι ρόλοι του εργαστηρίου: ο σημερινός «laboratory» και ο «laboratory_head» (Υπεύθυνος εργαστηρίου) που
// έρχεται με τον διαχωρισμό του ρόλου· και οι δύο μπορούν να είναι υβριδικοί.
export const LAB_ROLES: readonly string[] = Object.freeze([ROLES.LABORATORY, 'laboratory_head'])
export const isLabRole = (role: string | null | undefined): boolean => LAB_ROLES.includes(String(role || ''))

export const isWorkplace = (value: unknown): value is Workplace => (WORKPLACES as readonly unknown[]).includes(value)

// Μία επιλογή χώρου εργασίας (μία γραμμή του ιστορικού).
export interface WorkplaceChoice {
  id: string
  userId: string
  workplace: Workplace
  departmentId: string | null
  chosenAt: string
  // Η ημέρα της βάρδιας, 'YYYY-MM-DD' στην ώρα Αθήνας.
  workDate: string
  // Το όνομα του εργαζομένου (λίστα «Σήμερα εργάζονται»).
  name?: string
}

export interface BloodBankDepartment { id: string, name: string }

// Η κατάσταση του χρήστη: υβριδικός ή όχι, το τμήμα της Αιμοδοσίας, η τελευταία του επιλογή.
export interface WorkplaceState {
  hybrid: boolean
  bloodBank: BloodBankDepartment | null
  latest: WorkplaceChoice | null
}

export const EMPTY_WORKPLACE_STATE: WorkplaceState = Object.freeze({ hybrid: false, bloodBank: null, latest: null })

// Η επιλογή που ισχύει σήμερα: η τελευταία, αν έγινε σήμερα (μια χθεσινή βάρδια δεν μετρά).
export function todayChoice(latest: WorkplaceChoice | null | undefined, today: string): WorkplaceChoice | null {
  return latest && latest.workDate === today ? latest : null
}

// Ο χώρος του χρήστη σήμερα, ή null όταν δεν είναι υβριδικός ή δεν έχει διαλέξει ακόμη.
export function currentWorkplace(state: WorkplaceState, role: string | null | undefined, today: string): Workplace | null {
  if (!workplaceApplies(state, role)) return null
  return todayChoice(state.latest, today)?.workplace ?? null
}

// Η επιλογή χρειάζεται: υβριδικός χρήστης εργαστηρίου, με ορισμένη Αιμοδοσία, χωρίς επιλογή για σήμερα.
// Δεν παραλείπεται (είναι η αρχή της βάρδιας).
export function needsWorkplaceChoice(state: WorkplaceState, role: string | null | undefined, today: string): boolean {
  return workplaceApplies(state, role) && !todayChoice(state.latest, today)
}

export function workplaceApplies(state: WorkplaceState, role: string | null | undefined): boolean {
  return Boolean(state.hybrid && state.bloodBank?.id && isLabRole(role))
}

// Ο ρόλος και η συμμετοχή με τα οποία δουλεύει ο χρήστης στον χώρο του σήμερα.
// Αιμοδοσία: Χρήστης τμήματος, με εύρος μόνο το τμήμα της Αιμοδοσίας (στο δείγμα: το τμήμα με το όνομά του).
// Κεντρικά εργαστήρια: ο ρόλος του, χωρίς το τμήμα της Αιμοδοσίας στο εύρος.
// Χωρίς επιλογή ή μη υβριδικός: όπως είναι.
export function applyWorkplace(membership: Membership | null, role: string | null, workplace: Workplace | null, bloodBank: BloodBankDepartment | null, { sample = false }: { sample?: boolean } = {}): { membership: Membership | null, role: string | null } {
  if (!membership || !workplace || !bloodBank?.id || !isLabRole(role)) return { membership, role }
  if (workplace === 'blood_bank') {
    const departmentRole = ROLES.DEPARTMENT_USER
    return {
      role: departmentRole,
      membership: {
        ...membership,
        role: departmentRole,
        departmentIds: sample ? [] : [bloodBank.id],
        departmentId: sample ? undefined : bloodBank.id,
        departmentName: bloodBank.name,
        departmentNames: bloodBank.name ? [bloodBank.name] : [],
        previewDepartment: sample ? bloodBank.name : membership.previewDepartment ?? null,
        dialysisUnit: false,
        workplace,
      },
    }
  }
  return {
    role,
    membership: {
      ...membership,
      departmentIds: (membership.departmentIds || []).filter(id => id !== bloodBank.id),
      departmentNames: (membership.departmentNames || []).filter(name => name !== bloodBank.name),
      workplace,
    },
  }
}

// Ποιος εργάζεται σήμερα σε κάθε χώρο: η τελευταία επιλογή κάθε χρήστη την ημέρα αυτή.
export function onDutyByWorkplace(choices: readonly WorkplaceChoice[], today: string): Record<Workplace, WorkplaceChoice[]> {
  const latest = new Map<string, WorkplaceChoice>()
  for (const choice of choices) {
    if (choice.workDate !== today) continue
    const current = latest.get(choice.userId)
    if (!current || String(choice.chosenAt) > String(current.chosenAt)) latest.set(choice.userId, choice)
  }
  const byName = (a: WorkplaceChoice, b: WorkplaceChoice) => String(a.name || '').localeCompare(String(b.name || ''), 'el')
  const rows = [...latest.values()]
  return {
    laboratory: rows.filter(row => row.workplace === 'laboratory').sort(byName),
    blood_bank: rows.filter(row => row.workplace === 'blood_bank').sort(byName),
  }
}

// Ποιον χώρο αφορά η οθόνη του χρήστη: ο υβριδικός τον δικό του σήμερα· ο χρήστης της Αιμοδοσίας την Αιμοδοσία·
// ο ρόλος εργαστηρίου τα Κεντρικά εργαστήρια· οι υπόλοιποι (διαχείριση, έλεγχος λοιμώξεων) και τους δύο (null).
export function workplaceOfViewer(membership: Pick<Membership, 'departmentIds' | 'departmentNames' | 'previewDepartment'> & { workplace?: Workplace | null } | null | undefined, role: string | null | undefined, bloodBank: BloodBankDepartment | null): Workplace | null {
  if (membership?.workplace) return membership.workplace
  if (isLabRole(role)) return 'laboratory'
  if (!bloodBank) return null
  const inBloodBank = (membership?.departmentIds || []).includes(bloodBank.id) || (membership?.departmentNames || []).includes(bloodBank.name) || membership?.previewDepartment === bloodBank.name
  return inBloodBank ? 'blood_bank' : null
}

export const workplaceLabel = (workplace: Workplace | null | undefined, en: boolean): string =>
  workplace === 'blood_bank' ? (en ? 'Blood bank' : 'Αιμοδοσία') : workplace === 'laboratory' ? (en ? 'Central laboratories' : 'Κεντρικά εργαστήρια') : ''

// Οι ρόλοι που βλέπουν και τους δύο χώρους (όπως private.current_user_reads_workplaces στη βάση, μαζί με τον
// Ιδιοκτήτη πλατφόρμας). Οι ρόλοι του εργαστηρίου και τα μέλη της Αιμοδοσίας βλέπουν τον δικό τους χώρο.
const WORKPLACE_READERS: readonly string[] = Object.freeze([ROLES.PLATFORM_OWNER, ROLES.HOSPITAL_ADMIN, ROLES.INFECTION_CONTROL_LEAD, ROLES.INFECTION_CONTROL_MEMBER, ROLES.QUALITY_MANAGER, ROLES.DEMO])
export const readsWorkplaces = (role: string | null | undefined): boolean => WORKPLACE_READERS.includes(String(role || '')) || isLabRole(role)
