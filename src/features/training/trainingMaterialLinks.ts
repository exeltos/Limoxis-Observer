import { supabase as configuredSupabase } from '../../core/supabase/client'
import { hasSupabaseConfig } from '../../core/config/env'
import { isDemoDataEnvironment } from '../../core/data/dataEnvironment'
import { loadTrainingState,saveTrainingState,type TrainingState } from './trainingData'
import { amendmentReasonValid,departmentProgramLocked } from './trainingDepartmentPrograms'
import { demoAmendment } from './trainingDepartmentService'
import { loadTrainingStateAsync } from './trainingService'
import type { TrainingMaterial, TrainingProgram } from './trainingTypes'
import type { SupabaseClient } from '@supabase/supabase-js'

// «Προσθήκη συνδέσμου» (owner, 11/12/2026): a training material that is a link (OneDrive, YouTube, a web page), for the
// videos too large to upload. Who adds material adds links: the training office (manage_training) to every programme,
// a department head to a programme of the own department (canManageDepartmentProgram), the FileMaker ones included.
// A FileMaker material whose file did not come over can take a link in its place («Σύνδεσμος»). Removing a link of a
// FileMaker material (MAT-FM-…) only clears its link; another link leaves the list. In a hospital the RPCs
// training_program_set_material_link / training_program_remove_material_link (20261231670800) check the role, the
// department, the link and, for a completed or cancelled programme, the amendment's reason; in the Demo the same change
// goes to the sample training state, never to the database.
export const MATERIAL_LINK_MAX_LENGTH = 1000
export const MATERIAL_TITLE_MAX_LENGTH = 300
// The database's rule: http:// or https://, a host, no spaces, no < > ".
const LINK = /^https?:\/\/[^\s/?#<>"]+[^\s<>"]*$/i

export const normalizeMaterialLink = (value: unknown) => String(value ?? '').trim()
export function materialLinkValid(value: unknown) {
  const url = normalizeMaterialLink(value)
  return url.length > 0 && url.length <= MATERIAL_LINK_MAX_LENGTH && LINK.test(url)
}
// A material that opens as a web link (not a Demo file, not a FileMaker title without a file).
export const isMaterialLink = (item: Pick<TrainingMaterial, 'url'>) => /^https?:\/\//i.test(String(item?.url || '').trim())
export const isImportedMaterial = (item: Pick<TrainingMaterial, 'id'>) => /^MAT-FM-/i.test(String(item?.id || ''))
// Who sees «Προσθήκη συνδέσμου»: the same people who upload material.
export const canAddMaterialLinks = ({ managesTraining = false, managesDepartmentProgram = false }: { managesTraining?: boolean, managesDepartmentProgram?: boolean }) => Boolean(managesTraining || managesDepartmentProgram)

const cloud = () => { if (!hasSupabaseConfig || !configuredSupabase) throw new Error('PRODUCTION_TRAINING_CLOUD_REQUIRED:material_link'); return configuredSupabase as unknown as SupabaseClient }
type LinkInput = { materialKey?: string | null, title?: string, url: string, reason?: string }

// The Demo's change: the material (new at the end, or the link of an existing one) and, with a reason, the amendment.
function demoProgramChange(programId: string, change: (materials: TrainingMaterial[]) => TrainingMaterial[], reason: string, amendment: Record<string, unknown>): TrainingState {
  const state = loadTrainingState()
  let next: TrainingState = { ...state, programs: state.programs.map(program => program.id === programId ? { ...program, materials: change(program.materials || []) } : program) }
  if (reason && amendmentReasonValid(reason)) next = demoAmendment(next, programId, 'files', reason.trim(), amendment)
  return saveTrainingState(next)
}

export async function saveMaterialLinkAsync(organizationId: string | null | undefined, program: Pick<TrainingProgram, 'id' | 'status'>, { materialKey = null, title = '', url, reason = '' }: LinkInput): Promise<TrainingState> {
  const link = normalizeMaterialLink(url), name = String(title || '').trim().slice(0, MATERIAL_TITLE_MAX_LENGTH)
  if (!materialLinkValid(link)) throw new Error('TRAINING_MATERIAL_LINK_INVALID')
  if (!materialKey && !name) throw new Error('TRAINING_MATERIAL_TITLE_REQUIRED')
  if (isDemoDataEnvironment()) {
    const current = loadTrainingState().programs.find(item => item.id === program.id)
    const existing = materialKey ? (current?.materials || []).find(item => item.id === materialKey) : null
    if (materialKey && !existing) throw new Error('TRAINING_MATERIAL_NOT_FOUND')
    const shown = existing ? (isImportedMaterial(existing) || !name ? existing.title : name) : name
    const why = departmentProgramLocked(program) ? reason : ''
    return demoProgramChange(program.id, materials => existing
      ? materials.map(item => item.id === existing.id ? { ...item, title: shown, url: link } : item)
      : [...materials, { id: `MAT-LINK-${Date.now()}`, title: shown, type: 'link', url: link }], why, { files: [shown], link: { action: 'add', title: shown, url: link } })
  }
  if (!organizationId) throw new Error('PRODUCTION_TRAINING_ORGANIZATION_REQUIRED:material_link')
  const { error } = await cloud().rpc('training_program_set_material_link', { p_organization_id: organizationId, p_program_key: program.id, p_material_key: materialKey || null, p_title: name, p_url: link, p_reason: reason.trim() || null })
  if (error) throw error
  return loadTrainingStateAsync(organizationId)
}

export async function removeMaterialLinkAsync(organizationId: string | null | undefined, program: Pick<TrainingProgram, 'id' | 'status'>, item: TrainingMaterial, { reason = '' }: { reason?: string } = {}): Promise<TrainingState> {
  if (!isMaterialLink(item)) throw new Error('TRAINING_MATERIAL_NOT_FOUND')
  if (isDemoDataEnvironment()) {
    const why = departmentProgramLocked(program) ? reason : ''
    return demoProgramChange(program.id, materials => isImportedMaterial(item)
      ? materials.map(row => row.id === item.id ? { ...row, url: '' } : row)
      : materials.filter(row => row.id !== item.id), why, { files: [item.title], link: { action: 'remove', title: item.title, url: item.url } })
  }
  if (!organizationId) throw new Error('PRODUCTION_TRAINING_ORGANIZATION_REQUIRED:material_link')
  const { error } = await cloud().rpc('training_program_remove_material_link', { p_organization_id: organizationId, p_program_key: program.id, p_material_key: item.id, p_reason: reason.trim() || null })
  if (error) throw error
  return loadTrainingStateAsync(organizationId)
}
