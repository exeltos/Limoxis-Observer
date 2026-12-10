// Positive proposals of the laboratory: read and write public.laboratory_sample_proposals and the two functions
// that resolve a proposal (complete_laboratory_proposal, dismiss_laboratory_proposal). The database decides who
// sees and resolves what (RLS by organization and department, module and network locks); the browser Demo keeps
// its own list (labProposalDemoData) and never touches production.
import { cloudClient, currentUserId } from '../../../core/supabase/cloudContext'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { LabProposal, LabProposalCompletion, LabProposalDraft, LabProposalStatus } from './labProposalModel'

interface ProposalRow {
  id: string, organization_id: string, department_id: string, subject_kind: string, patient_full_name: string | null, patient_identifier: string | null,
  patient_birth_date: string | null, lab_number: string | null, environment_location: string | null, sample_type: string, specimen_type_id: string | null,
  source_site: string | null, collected_at: string, organism: string, resistance: string | null, notes: string | null, status: string,
  created_by: string | null, created_by_name: string | null, created_at: string, resolved_by: string | null, resolved_by_name: string | null,
  resolved_at: string | null, resolution_note: string | null, laboratory_sample_id: string | null, patient_id: string | null,
  department?: { name: string | null } | null
}

// The table is newer than the generated database types: an untyped client for it.
const db = () => cloudClient() as unknown as SupabaseClient
const TABLE = 'laboratory_sample_proposals'
const SELECT = '*, department:departments(name)'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const text = (value: unknown) => { const clean = String(value ?? '').trim(); return clean || null }

export function mapProposalRow(row: ProposalRow): LabProposal {
  return {
    id: row.id, organizationId: row.organization_id, departmentId: row.department_id, departmentName: row.department?.name || '', departmentNameEn: row.department?.name || '',
    subjectKind: row.subject_kind === 'environment' ? 'environment' : 'patient', patientFullName: row.patient_full_name, patientIdentifier: row.patient_identifier,
    patientBirthDate: row.patient_birth_date, labNumber: row.lab_number, environmentLocation: row.environment_location, sampleType: row.sample_type,
    specimenTypeId: row.specimen_type_id, sourceSite: row.source_site, collectedAt: row.collected_at, organism: row.organism, resistance: row.resistance,
    notes: row.notes, status: (row.status as LabProposalStatus) || 'pending', createdBy: row.created_by, createdByName: row.created_by_name, createdAt: row.created_at,
    resolvedBy: row.resolved_by, resolvedByName: row.resolved_by_name, resolvedAt: row.resolved_at, resolutionNote: row.resolution_note,
    laboratorySampleId: row.laboratory_sample_id, patientId: row.patient_id,
  }
}

// What the database says, in words the screens show.
export function proposalErrorMessage(error: unknown, language = 'el') {
  const message = String((error as { message?: string })?.message || error || '')
  const en = language === 'en'
  const known: Record<string, [string, string]> = {
    PROPOSAL_ALREADY_RESOLVED: ['Η πρόταση έχει ήδη απαντηθεί από άλλον χρήστη.', 'Someone else has already answered this proposal.'],
    PROPOSAL_NOT_FOUND: ['Η πρόταση δεν βρέθηκε.', 'The proposal was not found.'],
    PATIENT_NOT_FOUND: ['Ο ασθενής δεν βρέθηκε στο τμήμα σας.', 'The patient was not found in your department.'],
    PATIENT_CODE_REQUIRED: ['Συμπληρώστε τον κωδικό ασθενή.', 'Enter the patient code.'],
    PATIENT_NAME_REQUIRED: ['Συμπληρώστε όνομα και επώνυμο.', 'Enter the first and last name.'],
    REASON_REQUIRED: ['Γράψτε την αιτιολογία.', 'Write the reason.'],
    MODULE_LOCKED: ['Η ενότητα Εργαστήριο δεν είναι ενεργή στο νοσοκομείο.', 'The Laboratory module is not active in this hospital.'],
    PERMISSION_DENIED: ['Δεν έχετε δικαίωμα για αυτή την ενέργεια.', 'You are not allowed to do this.'],
  }
  const key = Object.keys(known).find(code => message.includes(code))
  if (key) return known[key][en ? 1 : 0]
  if (/duplicate key|23505/i.test(message)) return en ? 'This patient code is already in use.' : 'Ο κωδικός ασθενή χρησιμοποιείται ήδη.'
  return message || (en ? 'The action failed.' : 'Η ενέργεια απέτυχε.')
}

export interface LabProposalRepository {
  list: () => Promise<LabProposal[]>
  create: (draft: LabProposalDraft, departmentName?: string) => Promise<LabProposal>
  complete: (proposal: LabProposal, completion: LabProposalCompletion) => Promise<LabProposal>
  dismiss: (proposal: LabProposal, reason: string) => Promise<LabProposal>
}

// --- Production -------------------------------------------------------------------------------------------
function cloudRepository(organizationId: string): LabProposalRepository {
  return {
    async list() {
      const { data, error } = await db().from(TABLE).select(SELECT).eq('organization_id', organizationId).order('created_at', { ascending: false }).limit(500)
      if (error) throw error
      return (data as ProposalRow[] || []).map(mapProposalRow)
    },
    async create(draft) {
      const actor = await currentUserId()
      const { data, error } = await db().from(TABLE).insert({
        organization_id: organizationId, department_id: draft.departmentId, subject_kind: draft.subjectKind,
        patient_full_name: draft.subjectKind === 'patient' ? text(draft.patientFullName) : null,
        patient_identifier: draft.subjectKind === 'patient' ? text(draft.patientIdentifier) : null,
        patient_birth_date: draft.subjectKind === 'patient' ? text(draft.patientBirthDate) : null,
        lab_number: text(draft.labNumber), environment_location: draft.subjectKind === 'environment' ? text(draft.environmentLocation) : null,
        sample_type: draft.sampleType, specimen_type_id: UUID.test(String(draft.specimenTypeId || '')) ? draft.specimenTypeId : null,
        source_site: text(draft.sourceSite), collected_at: new Date(draft.collectedAt).toISOString(), organism: String(draft.organism).trim(),
        resistance: text(draft.resistance), notes: text(draft.notes), created_by: actor, status: 'pending',
      }).select(SELECT).single()
      if (error) throw error
      return mapProposalRow(data as ProposalRow)
    },
    async complete(proposal, completion) {
      const patient = completion.newPatient
      const { error } = await db().rpc('complete_laboratory_proposal', {
        p_proposal_id: proposal.id,
        p_patient_id: completion.patientId || null,
        p_new_patient: !completion.patientId && patient ? { first_name: patient.firstName, last_name: patient.lastName, patient_code: patient.patientCode, father_name: patient.fatherName || null, date_of_birth: patient.dateOfBirth || null, sex: patient.sex || null, hospital_record_number: patient.hospitalRecordNumber || null } : null,
        p_department_id: completion.departmentId || null,
        p_admission: completion.admission || 'existing',
        p_admission_date: completion.admissionDate || null,
      })
      if (error) throw error
      return { ...proposal, status: 'completed' }
    },
    async dismiss(proposal, reason) {
      const { error } = await db().rpc('dismiss_laboratory_proposal', { p_proposal_id: proposal.id, p_reason: reason })
      if (error) throw error
      return { ...proposal, status: 'not_for_department', resolutionNote: reason }
    },
  }
}

// --- The browser Demo (its list and sample records load only in the Demo) -----------------------------------
function demoRepository({ actorName = 'Demo' } = {}): LabProposalRepository {
  const load = () => import('./labProposalDemoData').then(module => module.demoLabProposalRepository({ actorName }))
  return {
    list: async () => (await load()).list(),
    create: async (draft, departmentName) => (await load()).create(draft, departmentName),
    complete: async (proposal, completion) => (await load()).complete(proposal, completion),
    dismiss: async (proposal, reason) => (await load()).dismiss(proposal, reason),
  }
}

export function labProposalRepository({ isDemo, organizationId, actorName }: { isDemo: boolean, organizationId?: string | null, actorName?: string }): LabProposalRepository | null {
  if (isDemo) return demoRepository({ actorName })
  return organizationId ? cloudRepository(organizationId) : null
}
