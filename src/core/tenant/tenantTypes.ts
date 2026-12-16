import type { Database } from '../supabase/database.types'
import type { OperatingProfile } from '../organization/operatingProfile'
import type { RoleUxPolicy } from '../permissions/roleUxPolicy'
import type { HybridWorkplace } from '../workplace/useHybridWorkplace'

type OrganizationRow = Database['public']['Tables']['organizations']['Row']

// Το ενεργό νοσοκομείο (οργανισμός). Από τη βάση έρχονται μόνο οι στήλες που
// ζητά το tenantService· το νοσοκομείο-δείγμα του browser (mode 'demo') έχει
// μόνο id, όνομα, κωδικό και τύπο.
export type Tenant = Partial<OrganizationRow> & {
  id: string
  name: string
  // Το νοσοκομείο-δείγμα του browser (fixtures), όχι πραγματικός οργανισμός Demo.
  mode?: 'demo'
  // The product brand of the hospital (organizations.product_brand): IASO is «isowise».
  product_brand?: string | null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- γραμμή work_assignments ή δείγματος
export type MembershipAssignment = Record<string, any>

// Το μέλος του νοσοκομείου που είναι ενεργό (organization_members με τα
// τμήματα, τα πρόσθετα και τις αναθέσεις του), ή το συνθετικό μέλος του
// Ιδιοκτήτη πλατφόρμας και της προεπισκόπησης ρόλου.
export interface Membership {
  id: string
  role: string
  status: string
  organization: Tenant | null
  departmentIds: string[]
  // Το τμήμα της προεπισκόπησης ρόλου σε πραγματικό νοσοκομείο.
  departmentId?: string
  departmentName?: string
  // Τα ονόματα όλων των τμημάτων του εύρους (organization_member_scopes): το ημερολόγιο ταιριάζει τις εγγραφές με το όνομα.
  departmentNames?: string[]
  // Το τμήμα του χρήστη είναι μονάδα αιμοκάθαρσης (departments.is_dialysis): το μενού κρύβει τους «Ασθενείς» της νοσηλείας και η αρχική δείχνει την αιμοκάθαρση της ημέρας.
  dialysisUnit?: boolean
  // Τα τμήματα του εύρους που έχουν ενεργό μητρώο (department_registers) / ενεργό προμηθευτή (quality_suppliers.department_ids):
  // το μενού δείχνει «Μητρώα» και «Προμηθευτές» μόνο όταν το τμήμα του χρήστη έχει. Κενό (undefined) = άγνωστο: δείχνονται.
  registerDepartmentIds?: string[]
  supplierDepartmentIds?: string[]
  // Το τμήμα (όνομα) της προεπισκόπησης στο νοσοκομείο-δείγμα.
  previewDepartment?: string | null
  // Προϊστάμενος εργαστηρίου στο δείγμα: το τμήμα (όνομα) του προσωπικού του («Εργαζόμενοι»).
  previewStaffDepartment?: string | null
  // Διευθυντής Διεύθυνσης: η Διεύθυνση (hr_divisions) και, στο δείγμα, τα τμήματά της με το όνομά τους.
  divisionId?: string | null
  divisionName?: string
  previewDepartments?: string[] | null
  // A previewed Division Director in the sample data: the professional categories of the division.
  previewCategories?: string[] | null
  // Πρόσθετα (organization_member_capabilities) και δικαιώματα προσαρμοσμένου ρόλου.
  capabilities: string[]
  customCapabilities: string[]
  assignments: MembershipAssignment[]
  custom_role_id?: string | null
  screen_guides?: boolean | null
  platformSynthetic?: boolean
  // Υβριδικό προσωπικό: το τμήμα της ημέρας (το κύριο ή το δεύτερο), όταν ο χρήστης έχει δεύτερο τμήμα.
  workplace?: 'main' | 'second' | null
}

export interface RolePreview {
  role: string
  department: string
  departmentName?: string
  // Τι είδους τμήμα είναι το τμήμα της προβολής: «kitchen», «dialysis» ή κενό (δίνει τα δικαιώματα της κουζίνας ή της μονάδας).
  departmentKind?: string
  // Διευθυντής Διεύθυνσης: η Διεύθυνση και τα τμήματα που καλύπτει.
  division?: string
  divisionName?: string
  departmentIds?: string[]
  // A specific user of the hospital: their membership (organization_members.id) and name.
  memberId?: string
  memberName?: string
}

// Η τιμή του TenantContext (TenantProvider).
export interface TenantContextValue {
  tenant: Tenant | null
  membership: Membership | null
  memberships: Membership[]
  activeMembershipId: string | null
  role: string | null
  loading: boolean
  isDemo: boolean
  operatingProfile: OperatingProfile
  moduleEnabled: (module: string) => boolean
  setTenantByMembership: (membershipId: string) => boolean
  enterPlatformDemo: () => Promise<boolean>
  enterSampleDemo: () => boolean
  enterDemoOrganization: (organizationId: string | null | undefined) => Promise<boolean>
  returnToPlatform: () => void
  reloadMemberships: () => Promise<Membership[]>
  actualRole: string | null
  rolePreview: RolePreview | null
  canRolePreview: boolean
  isRolePreview: boolean
  startRolePreview: (role: string, department?: string, departmentName?: string, departmentKind?: string) => boolean
  updateRolePreviewDepartment: (department?: string, departmentName?: string, departmentKind?: string) => void
  updateRolePreviewDivision: (division?: string, divisionName?: string, departmentIds?: string[]) => void
  // Η Διεύθυνση που βλέπει ο Διευθυντής Διεύθυνσης (στην προεπισκόπηση, αυτή της προεπισκόπησης).
  divisionId: string | null
  selectDivision: (divisionId: string | null) => void
  updateRolePreviewMember: (memberId?: string, memberName?: string, memberRole?: string) => void
  stopRolePreview: () => void
  uxPolicy: RoleUxPolicy
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- εγγραφή οποιασδήποτε ενότητας
  canAccessRecord: (record: Record<string, any> | null | undefined) => boolean
  // Εργαζόμενος (καρτέλα «Εργαζόμενοι»): το εύρος προσωπικού του ρόλου (ο Προϊστάμενος εργαστηρίου: μόνο το τμήμα του).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- εγγραφή εργαζομένου
  canAccessEmployee: (record: Record<string, any> | null | undefined) => boolean
  canSeeSensitiveEmployeeHealth: boolean
  // Υβριδικό προσωπικό (δεύτερο τμήμα): το τμήμα της ημέρας και η αλλαγή του.
  workplace?: HybridWorkplace
}
