// «Εκπαίδευση τμήματος» and the programme's read-only page (owner, 21/11/2026). Pure functions, so the screens and the
// tests agree:
// - trainingProgramPageMode: /training/<programKey> opens the editor for those who manage training, a read-only page
//   for everyone else, and the list when the programme is not there.
// - The department heads (owner, 11/12/2026: the Department Manager and the Laboratory head, of every department)
//   create and manage «Ενδοτμηματική» training for their own department(s) only (canCreateDepartmentTraining,
//   canManageDepartmentProgram); a head with two departments (the hybrid second department) chooses the department and
//   manages the trainings of both. A completed or cancelled programme is changed only with a mandatory reason
//   (departmentProgramLocked, amendmentReasonValid). Everyone else only reads. The database checks the same in
//   training_department_save_program / _set_participants / _amend_files / _cancel_program (20261231608000, 20261231670600).
// - departmentParticipants: the department's people in a programme (names only for the Department Manager and the
//   Division Director: canSeeDepartmentNames).
import { foldSearch } from '../../core/i18n/searchMatch'
import { computedAssignmentStatus, type TrainingState } from './trainingData'
import { inTrainingDepartment, type TrainingDepartment, type TrainingPendingPerson } from './trainingMyView'
import { isImportedProgramKey } from './trainingMappers'
import type { TrainingAssignment, TrainingEmployee, TrainingProgram, TrainingProgramDraft } from './trainingTypes'

export const DEPARTMENT_TRAINING_KIND = 'intra_department'
export type TrainingProgramPageMode = 'editor' | 'readonly' | 'list'

export function trainingProgramPageMode({ canManage, found }: { canManage: boolean, found: boolean }): TrainingProgramPageMode {
  if (!found) return 'list'
  return canManage ? 'editor' : 'readonly'
}

// A programme imported from FileMaker (TRN-FM-…) belongs to the department it names (owner, 11/12/2026): its head edits
// it like the trainings the head creates (the database: private.training_program_department, 20261231670700).
export const isImportedProgram = (program: Pick<TrainingProgram, 'id'> | null | undefined) => isImportedProgramKey(program?.id)
type DepartmentProgramView = Pick<TrainingProgram, 'organizerDepartmentId' | 'owner'> & Partial<Pick<TrainingProgram, 'id' | 'departmentId' | 'departmentManaged'>>
// The organising department's id: the organiser, or for an imported programme the department it names.
export function programOrganizerDepartmentId(program: DepartmentProgramView) {
  return program.organizerDepartmentId || (isImportedProgramKey(program.id) ? program.departmentId || null : null)
}
// A programme of a department (a department head's or an imported one with its department); the training office's own
// programmes are not.
export function isDepartmentProgram(program: DepartmentProgramView) {
  return Boolean(program.departmentManaged) || (isImportedProgramKey(program.id) && Boolean(programOrganizerDepartmentId(program)))
}

// The programme's organising department: the department id it carries (a hospital), or its organiser's name (the Demo
// and the programmes of the training office, whose «Υπεύθυνος / διοργανωτής» is a department).
export function programInDepartment(program: DepartmentProgramView, department: TrainingDepartment | null) {
  if (!department) return false
  const organizerId = programOrganizerDepartmentId(program)
  if (organizerId && organizerId === department.id) return true
  return inTrainingDepartment({ departmentName: program.owner }, department)
}

// The department heads: the Department Manager and the Laboratory head (shown as «Προϊστάμενος Τμήματος» of the
// laboratory), and the Division Director for the departments of their division (owner, 15/12/2026). The Department
// User, the Link Nurse and the laboratory worker never edit a training.
export const DEPARTMENT_HEAD_ROLES: ReadonlySet<string> = new Set(['department_manager', 'laboratory_head', 'division_director'])
// The roles that ask for no training programme: «Αίτηση συμμετοχής» and «Οι αιτήσεις μου» are hidden (owner, 16/12/2026).
export const NO_REQUEST_ROLES: ReadonlySet<string> = new Set(['hr_office', 'division_director'])
export const isDepartmentHead = (role: string | null | undefined) => DEPARTMENT_HEAD_ROLES.has(String(role || ''))
type OwnDepartments = TrainingDepartment | TrainingDepartment[] | null | undefined
const departmentList = (own: OwnDepartments): TrainingDepartment[] => (Array.isArray(own) ? own : own ? [own] : []).filter(Boolean)

// «Νέα εκπαίδευση τμήματος»: only a department head (not the training office: it has «Νέο πρόγραμμα»), with a department.
export function canCreateDepartmentTraining(role: string | null | undefined, canManageTraining: boolean, ownDepartments: OwnDepartments) {
  return isDepartmentHead(role) && !canManageTraining && departmentList(ownDepartments).length > 0
}

// The own department that organises a programme (null: another department's, or none).
export function programDepartmentAmong(program: DepartmentProgramView, ownDepartments: OwnDepartments) {
  return departmentList(ownDepartments).find(department => programInDepartment(program, department)) || null
}

// Completed or cancelled: changed only with «Αιτιολογία τροποποίησης».
export function departmentProgramLocked(program: Pick<TrainingProgram, 'status'> | null | undefined) {
  return program?.status === 'completed' || program?.status === 'cancelled'
}
export const AMENDMENT_REASON_MIN = 3
export function amendmentReasonValid(reason: string | null | undefined) {
  return String(reason || '').trim().length >= AMENDMENT_REASON_MIN
}

// Edit, participants, material and cancel: a department programme (created by a department head, or imported from
// FileMaker with its department) of one of the head's own departments. A locked programme too, through the amendment
// with a reason (departmentProgramLocked).
export function canManageDepartmentProgram(role: string | null | undefined, program: DepartmentProgramView & Pick<TrainingProgram, 'status'>, ownDepartments: OwnDepartments) {
  if (!isDepartmentHead(role) || !isDepartmentProgram(program)) return false
  return Boolean(programDepartmentAmong(program, ownDepartments))
}

// The form's start: the type fixed to «Ενδοτμηματική», the audience and the organiser the department, no knowledge test.
export function departmentTrainingDraft(department: TrainingDepartment, language = 'el'): TrainingProgramDraft {
  const name = language === 'en' && department.nameEn ? department.nameEn : department.name
  return { title: '', category: 'clinical', method: 'in_person', owner: department.name, trainer: '', audience: name, deliveryKind: DEPARTMENT_TRAINING_KIND, startTime: '', durationHours: '', location: '', status: 'active', startDate: '', dueDate: '', validMonths: '12', requiresAssessment: false, passScore: '', description: '' }
}
export function departmentTrainingIsValid(draft: TrainingProgramDraft | null | undefined) {
  return Boolean(draft?.title?.trim() && draft?.trainer?.trim() && draft?.dueDate && (!draft.startDate || draft.dueDate >= draft.startDate))
}

// The department's active staff, the only people the Department Manager can add.
export function departmentEmployees(employees: TrainingEmployee[], department: TrainingDepartment | null) {
  if (!department) return []
  return employees.filter(employee => (!employee.employmentStatus || String(employee.employmentStatus).toLowerCase() === 'active')
    && inTrainingDepartment({ departmentId: employee.departmentId || null, departmentName: employee.department }, department))
}

const day = (value: unknown) => String(value || '').slice(0, 10)
// The department's assignments of a programme (the cancelled left out).
export function departmentAssignments(records: Pick<TrainingState, 'assignments'>, programId: string, department: TrainingDepartment | null): TrainingAssignment[] {
  if (!department) return []
  return (records.assignments || []).filter(row => row.programId === programId && row.status !== 'cancelled'
    && inTrainingDepartment({ departmentId: row.departmentId || null, departmentName: row.department }, department))
}

export interface TrainingDepartmentPerson extends TrainingPendingPerson { assignmentId: string, started: boolean }
// Everyone of the department in the programme: who has not completed first (by deadline), then who completed.
export function departmentParticipants(records: Pick<TrainingState, 'assignments'>, programId: string, department: TrainingDepartment | null, today: string): TrainingDepartmentPerson[] {
  return departmentAssignments(records, programId, department)
    .map(row => ({ id: row.id, assignmentId: row.id, name: row.employeeName || '', status: computedAssignmentStatus(row, new Date(`${today}T12:00:00`)), dueDate: day(row.dueDate),
      started: Boolean(row.status !== 'assigned' || row.attendanceResponse === 'confirmed' || row.feedbackSubmittedAt || row.completionConfirmedAt) }))
    .sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed') || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.name.localeCompare(b.name))
}

// The user's own department among the hospital's (as «Του τμήματός μου»): the department scope, or a hospital-wide
// role's membership department; matched by id or by name. `extraNames`: the two departments of a hybrid member (the
// main and the second, whichever is today's: TenantContext workplace), so a head manages the trainings of both.
type MembershipView = { departmentName?: string | null, departmentNames?: unknown, departmentIds?: (string | null)[] | null } | null | undefined
export function ownDepartmentKeys(scope: { all: boolean, departments: string[] }, membership: MembershipView, extraNames: (string | null | undefined)[] = []) {
  const names = [...(scope.all ? [membership?.departmentName, ...(Array.isArray(membership?.departmentNames) ? membership.departmentNames as string[] : [])] : scope.departments), ...extraNames]
  return [...new Set([...names.map(name => foldSearch(name).trim()).filter(Boolean), ...(membership?.departmentIds || []).filter(Boolean).map(String)])]
}
const isOwn = (item: TrainingDepartment, keys: string[]) => keys.includes(item.id) || keys.includes(foldSearch(item.name).trim()) || Boolean(item.nameEn && keys.includes(foldSearch(item.nameEn).trim()))
// In the order of the keys: the main department first, the second one after it.
const ownRank = (item: TrainingDepartment, keys: string[]) => Math.min(...[item.id, foldSearch(item.name).trim(), item.nameEn ? foldSearch(item.nameEn).trim() : ''].map(key => key ? keys.indexOf(key) : -1).filter(index => index >= 0))
export function findOwnDepartment(departments: TrainingDepartment[], keys: string[]) {
  return findOwnDepartments(departments, keys)[0] || null
}
// Every own department (a head with two departments has both).
export function findOwnDepartments(departments: TrainingDepartment[], keys: string[]) {
  return departments.filter(item => isOwn(item, keys)).sort((a, b) => ownRank(a, keys) - ownRank(b, keys))
}
// The names of the hybrid member's two departments (TenantContext workplace), when the member has two.
export function workplaceDepartmentNames(workplace: { applies?: boolean, mainName?: string, secondName?: string } | null | undefined) {
  return workplace?.applies ? [workplace.mainName || '', workplace.secondName || ''].filter(Boolean) : []
}

// The message after a change of participants says what actually happened: who was added, who was removed, and who
// stayed because they had already started or completed (never removed).
export function participantsChangeMessage(result: { added: number, cancelled: number, kept: number }, en: boolean): { text: string, tone: 'success' | 'warning' } {
  const one = (count: number) => count === 1
  const parts = [
    result.added ? (en ? `${result.added} ${one(result.added) ? 'participant' : 'participants'} added` : one(result.added) ? 'Προστέθηκε 1 συμμετέχων' : `Προστέθηκαν ${result.added} συμμετέχοντες`) : '',
    result.cancelled ? (en ? `${result.cancelled} ${one(result.cancelled) ? 'participant' : 'participants'} removed` : one(result.cancelled) ? 'Αφαιρέθηκε 1 συμμετέχων' : `Αφαιρέθηκαν ${result.cancelled} συμμετέχοντες`) : '',
    result.kept ? (en ? `${result.kept} not removed: already started` : one(result.kept) ? 'Δεν αφαιρέθηκε 1 συμμετέχων: έχει ήδη ξεκινήσει' : `Δεν αφαιρέθηκαν ${result.kept} συμμετέχοντες: έχουν ήδη ξεκινήσει`) : '',
  ].filter(Boolean)
  if (!parts.length) return { text: en ? 'No change in the participants.' : 'Καμία αλλαγή στους συμμετέχοντες.', tone: 'success' }
  return { text: `${parts.join(' · ')}.`, tone: result.kept && !result.added && !result.cancelled ? 'warning' : 'success' }
}
