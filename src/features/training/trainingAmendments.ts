import { supabase as configuredSupabase } from '../../core/supabase/client'
import { hasSupabaseConfig } from '../../core/config/env'
import type { TrainingState } from './trainingData'
import type { TrainingAmendment, TrainingProgram } from './trainingTypes'
import type { SupabaseClient } from '@supabase/supabase-js'

// «Ιστορικό τροποποιήσεων» of a department training (owner, 11/12/2026): every change of a completed or cancelled
// programme, with its mandatory reason. In a hospital the table training_program_amendments (20261231670600, read by
// everyone who sees training; written only by the RPCs); in the Demo the sample state's departmentAmendments.
type AmendmentRow = { id: string, change_kind: string, reason: string, changes: Record<string, unknown> | null, changed_by_name: string | null, changed_at: string }
const KINDS = new Set(['edit', 'participants', 'files'])

export async function loadTrainingAmendmentsAsync(organizationId: string | null | undefined, program: Pick<TrainingProgram, 'id' | 'dbId'>, { isDemo = false, state = null }: { isDemo?: boolean, state?: TrainingState | null } = {}): Promise<TrainingAmendment[]> {
  if (isDemo) return ((state?.departmentAmendments as TrainingAmendment[] | undefined) || []).filter(item => item.programId === program.id)
  if (!organizationId || !program.dbId || !hasSupabaseConfig || !configuredSupabase) return []
  // The table is newer than the generated types: the untyped client.
  const client = configuredSupabase as unknown as SupabaseClient
  const { data, error } = await client.from('training_program_amendments').select('id,change_kind,reason,changes,changed_by_name,changed_at')
    .eq('organization_id', organizationId).eq('program_id', program.dbId).order('changed_at', { ascending: false }).limit(50)
  if (error) throw error
  return ((data || []) as AmendmentRow[]).filter(row => KINDS.has(row.change_kind)).map(row => ({ id: row.id, programId: program.id, kind: row.change_kind as TrainingAmendment['kind'], reason: row.reason, changes: row.changes || {}, changedByName: row.changed_by_name || '', changedAt: row.changed_at }))
}

// The programme's fields, as the history names them (the database's and the application's names).
const FIELD_LABELS: Record<string, [string, string]> = {
  title: ['Τίτλος', 'Title'], category: ['Κατηγορία', 'Category'], method: ['Τρόπος', 'Method'], trainer: ['Εκπαιδευτής', 'Trainer'],
  audience: ['Απευθύνεται σε', 'Intended for'], description: ['Περιγραφή', 'Description'], start_date: ['Έναρξη', 'Start'], startDate: ['Έναρξη', 'Start'],
  due_date: ['Προθεσμία', 'Due date'], dueDate: ['Προθεσμία', 'Due date'], valid_months: ['Ισχύς', 'Validity'], validMonths: ['Ισχύς', 'Validity'],
  status: ['Κατάσταση', 'Status'], start_time: ['Ώρα', 'Time'], startTime: ['Ώρα', 'Time'], duration_hours: ['Διάρκεια', 'Duration'], durationHours: ['Διάρκεια', 'Duration'],
  location: ['Τόπος', 'Location'], organizer_department_id: ['Τμήμα', 'Department'], organizerDepartmentId: ['Τμήμα', 'Department'],
}
export function amendmentKindLabel(kind: TrainingAmendment['kind'], en: boolean) {
  return kind === 'participants' ? (en ? 'Participants' : 'Συμμετέχοντες') : kind === 'files' ? (en ? 'Material' : 'Υλικό') : (en ? 'Programme details' : 'Στοιχεία προγράμματος')
}
// One line of what changed: the fields, the participants' numbers or the files' names.
export function amendmentSummary(amendment: Pick<TrainingAmendment, 'kind' | 'changes'>, en: boolean) {
  const changes = amendment.changes || {}
  if (amendment.kind === 'participants') {
    const parts = [[Number(changes.added) || 0, en ? 'added' : 'προστέθηκαν'], [Number(changes.cancelled) || 0, en ? 'removed' : 'αφαιρέθηκαν'], [Number(changes.kept) || 0, en ? 'kept (already started)' : 'έμειναν (είχαν ξεκινήσει)']] as const
    return parts.filter(([count]) => count > 0).map(([count, label]) => `${count} ${label}`).join(' · ')
  }
  if (amendment.kind === 'files') {
    const names = (Array.isArray(changes.files) ? changes.files as unknown[] : []).map(String).filter(Boolean).join(', ')
    // A link (20261231670800): «Σύνδεσμος: …» or «Αφαίρεση συνδέσμου: …».
    const link = changes.link && typeof changes.link === 'object' ? changes.link as { action?: string } : null
    if (!link || !names) return names
    return `${link.action === 'remove' ? (en ? 'Link removed' : 'Αφαίρεση συνδέσμου') : (en ? 'Link' : 'Σύνδεσμος')}: ${names}`
  }
  const fields = changes.fields && typeof changes.fields === 'object' ? Object.keys(changes.fields as object) : []
  return [...new Set(fields.map(key => FIELD_LABELS[key]?.[en ? 1 : 0] || key))].join(', ')
}
