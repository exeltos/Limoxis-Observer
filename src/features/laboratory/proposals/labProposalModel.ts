// Positive proposals of the central laboratory (owner 10/12/2026, phase 2): the laboratory no longer
// registers patients; it proposes a positive to a department, and the department completes it (an existing
// or a new patient, the admission) or answers «Not for this department», which sends it to Infection Control.
// Pure rules shared by the screens, the bell and the tests; the database holds the same ones
// (supabase/migrations/20261231659920_laboratory_sample_proposals.sql).
import { hospitalDate } from '../../../core/dates/hospitalDate'

export type LabProposalStatus = 'pending' | 'completed' | 'not_for_department'
export type LabProposalSubject = 'patient' | 'environment'

export interface LabProposal {
  id: string
  organizationId?: string | null
  departmentId: string
  departmentName: string
  departmentNameEn?: string | null
  subjectKind: LabProposalSubject
  patientFullName?: string | null
  patientIdentifier?: string | null
  patientBirthDate?: string | null
  labNumber?: string | null
  environmentLocation?: string | null
  sampleType: string
  specimenTypeId?: string | null
  sourceSite?: string | null
  collectedAt: string
  organism: string
  resistance?: string | null
  notes?: string | null
  status: LabProposalStatus
  createdBy?: string | null
  createdByName?: string | null
  createdAt: string
  resolvedBy?: string | null
  resolvedByName?: string | null
  resolvedAt?: string | null
  resolutionNote?: string | null
  laboratorySampleId?: string | null
  patientId?: string | null
}

// What the laboratory fills in. Negative samples are not proposed at all: the organism is required.
export interface LabProposalDraft {
  departmentId: string
  subjectKind: LabProposalSubject
  patientFullName?: string
  patientIdentifier?: string
  patientBirthDate?: string
  labNumber?: string
  environmentLocation?: string
  sampleType: string
  specimenTypeId?: string | null
  sourceSite?: string | null
  collectedAt: string
  organism: string
  resistance?: string
  notes?: string
}

// How the department completes a proposal: an existing patient, or a new one (the department's usual
// «New patient» fields), and whether the patient is already admitted or starts an admission now.
export interface LabProposalCompletion {
  patientId?: string | null
  newPatient?: { firstName: string, lastName: string, patientCode: string, fatherName?: string, dateOfBirth?: string, sex?: string, hospitalRecordNumber?: string } | null
  departmentId?: string | null
  admission: 'existing' | 'new'
  admissionDate?: string | null
}

export const LAB_PROPOSAL_STATUSES: readonly LabProposalStatus[] = Object.freeze(['pending', 'completed', 'not_for_department'])
// After a day without an answer the proposal is a task for Infection Control (bell and home).
export const PROPOSAL_REMINDER_HOURS = 24
// The resistance the laboratory already reports: the class (MDR/XDR/PDR) or the phenotype.
export const PROPOSAL_RESISTANCE_CODES: readonly string[] = Object.freeze(['MDR', 'XDR', 'PDR', 'ESBL', 'MRSA', 'VRE', 'CPE'])

const STATUS_LABELS: Record<LabProposalStatus, [string, string]> = {
  pending: ['Εκκρεμεί στο τμήμα', 'Pending in the department'],
  completed: ['Ολοκληρώθηκε', 'Completed'],
  not_for_department: ['Δεν αφορά το τμήμα', 'Not for this department'],
}
export const proposalStatusLabel = (status: string | null | undefined, language = 'el') => (STATUS_LABELS[status as LabProposalStatus] || ['—', '—'])[language === 'en' ? 1 : 0]
export const proposalStatusTone = (status: string | null | undefined) => status === 'completed' ? 'success' : status === 'not_for_department' ? 'warning' : 'danger'

// The moves a proposal can make. A proposal «not for the department» can still be completed by Infection Control.
const TRANSITIONS: Record<LabProposalStatus, LabProposalStatus[]> = {
  pending: ['completed', 'not_for_department'],
  not_for_department: ['completed'],
  completed: [],
}
export const canTransition = (from: string | null | undefined, to: LabProposalStatus) => (TRANSITIONS[from as LabProposalStatus] || []).includes(to)

export const isPending = (proposal: Pick<LabProposal, 'status'> | null | undefined) => proposal?.status === 'pending'

// Pending for more than a day: Infection Control is reminded.
export function isProposalOverdue(proposal: Pick<LabProposal, 'status' | 'createdAt'> | null | undefined, now: number | Date = Date.now()) {
  if (!isPending(proposal)) return false
  const created = new Date(String(proposal?.createdAt || '')).getTime()
  if (Number.isNaN(created)) return false
  return (Number(now instanceof Date ? now.getTime() : now) - created) >= PROPOSAL_REMINDER_HOURS * 3600 * 1000
}

// The departments of a membership, by id and (in the sample hospital) by name.
export interface ProposalScope { departmentIds?: readonly (string | null | undefined)[], departmentNames?: readonly (string | null | undefined)[] }
export function inScope(proposal: Pick<LabProposal, 'departmentId' | 'departmentName'>, scope: ProposalScope) {
  const ids = (scope.departmentIds || []).filter(Boolean)
  const names = (scope.departmentNames || []).filter(Boolean)
  return ids.includes(proposal.departmentId) || names.includes(proposal.departmentName) || names.includes(proposal.departmentId)
}
// What a department sees in its alert: the pending proposals of its own departments, oldest first.
export function pendingForDepartments<T extends LabProposal>(proposals: readonly T[] = [], scope: ProposalScope): T[] {
  return proposals.filter(item => isPending(item) && inScope(item, scope)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
}
// What Infection Control is reminded of: pending for more than a day, and the answers «not for the department».
export function infectionControlTasks<T extends LabProposal>(proposals: readonly T[] = [], now: number | Date = Date.now()) {
  return {
    overdue: proposals.filter(item => isProposalOverdue(item, now)),
    notForDepartment: proposals.filter(item => item.status === 'not_for_department'),
  }
}

// The initials of a name, for a compact label («Μαρία Κωνσταντίνου» → «Μ.Κ.»): the full name only in the form.
export function proposalInitials(name: string | null | undefined) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  return parts.length ? parts.map(part => `${part[0].toLocaleUpperCase('el')}.`).join('') : '—'
}

// The subject in a list: the patient's initials or the environmental point.
export function proposalSubjectLabel(proposal: Pick<LabProposal, 'subjectKind' | 'patientFullName' | 'environmentLocation'>, { fullName = false, language = 'el' } = {}) {
  if (proposal.subjectKind === 'environment') return `${language === 'en' ? 'Environment' : 'Περιβάλλον'} · ${proposal.environmentLocation || '—'}`
  return fullName ? String(proposal.patientFullName || '—') : proposalInitials(proposal.patientFullName)
}

// The proposal's day in Athens time (dates of samples are read in Europe/Athens).
export const proposalDay = (value: string | null | undefined) => (value ? hospitalDate(new Date(value)) : '')

// The fields a proposal needs; the keys match the form's fields.
export function proposalDraftErrors(draft: Partial<LabProposalDraft>): string[] {
  const missing: string[] = []
  if (!draft.subjectKind) missing.push('subjectKind')
  if (!draft.departmentId) missing.push('departmentId')
  if (draft.subjectKind === 'patient' && !String(draft.patientFullName || '').trim()) missing.push('patientFullName')
  if (draft.subjectKind === 'environment' && !String(draft.environmentLocation || '').trim()) missing.push('environmentLocation')
  if (!draft.sampleType) missing.push('sampleType')
  if (!draft.collectedAt) missing.push('collectedAt')
  if (!String(draft.organism || '').trim()) missing.push('organism')
  return missing
}

// The completion: an existing patient, or a new one with its name and code.
export function completionErrors(proposal: Pick<LabProposal, 'subjectKind'>, completion: Partial<LabProposalCompletion>): string[] {
  if (proposal.subjectKind === 'environment') return []
  const missing: string[] = []
  if (completion.patientId) return missing
  const patient = completion.newPatient
  if (!patient) return ['patient']
  if (!String(patient.firstName || '').trim()) missing.push('firstName')
  if (!String(patient.lastName || '').trim()) missing.push('lastName')
  if (!String(patient.patientCode || '').trim()) missing.push('patientCode')
  return missing
}

// The laboratory's full name split for the «New patient» fields («Επώνυμο Όνομα» is not assumed: first word, rest).
export function splitFullName(name: string | null | undefined) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  return { firstName: parts.shift() || '', lastName: parts.join(' ') }
}

// The list on the laboratory's screen: newest first, filtered by status and department.
export function filterProposals<T extends LabProposal>(proposals: readonly T[] = [], { status = 'all', department = 'all', query = '' }: { status?: string, department?: string, query?: string } = {}) {
  const text = query.trim().toLocaleLowerCase('el')
  return proposals
    .filter(item => status === 'all' || item.status === status)
    .filter(item => department === 'all' || item.departmentId === department || item.departmentName === department)
    .filter(item => !text || [item.patientFullName, item.environmentLocation, item.organism, item.labNumber, item.departmentName, item.departmentNameEn].some(value => String(value || '').toLocaleLowerCase('el').includes(text)))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}
