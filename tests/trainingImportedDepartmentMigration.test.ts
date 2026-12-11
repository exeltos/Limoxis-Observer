// Οι εκπαιδεύσεις του FileMaker ανήκουν στο τμήμα που γράφουν (ιδιοκτήτης 11/12/2026): το migration
// 20261231670700_training_imported_department.sql, διαβασμένο ως κείμενο.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

const sql = readSource('supabase/migrations/20261231670700_training_imported_department.sql')
const previous = readSource('supabase/migrations/20261231670600_training_department_heads.sql')
const revokeFile = readSource('docs/sql/training_imported_department_revoke.sql')
const grantsAt = sql.indexOf('-- Δικαιώματα εκτέλεσης')
const body = sql.slice(0, grantsAt)
const fnIn = (text: string, signature: string) => { const start = text.indexOf(`create or replace function ${signature}`); return start < 0 ? '' : text.slice(start, text.indexOf('$function$;', start)) }
const fn = (signature: string) => fnIn(sql, signature)

describe('FileMaker trainings in their department: the migration', () => {
  it('runs nothing the agent may not run: no drop, delete, data update of the programmes or alter policy; revokes only at the end', () => {
    const code = body.split('\n').filter(line => !line.trim().startsWith('--')).join('\n').toLowerCase()
    expect(code).not.toMatch(/\bdrop\s/)
    expect(code).not.toMatch(/\bdelete\s+from\b/)
    expect(code).not.toMatch(/\balter\s+(policy|table)\b/)
    expect(code).not.toMatch(/\brevoke\s/)
    expect(code).not.toMatch(/set_config\s*\(\s*'request\.jwt/)
    // Only the functions update a programme (no data migration at the top level).
    const topLevel = code.split('$function$').filter((_, index) => index % 2 === 0).join('\n')
    expect(topLevel).not.toMatch(/\bupdate\s+public\./)
    expect(grantsAt).toBeGreaterThan(0)
    for (const line of sql.slice(grantsAt).split('\n').filter(line => line.startsWith('revoke '))) expect(revokeFile).toContain(line)
  })

  it('the department of a programme: the head’s own and the imported ones (TRN-FM-), never the training office’s', () => {
    const department = fn('private.training_program_department(')
    expect(department).toContain("coalesce(p.created_by_department_manager, false) or coalesce(p.program_key, '') like 'TRN-FM-%'")
    expect(department).toContain('then coalesce(p.organizer_department_id, p.department_id) end')
    expect(department).not.toContain('security definer')
  })

  it('every department RPC checks that department, and the participants are of it', () => {
    for (const signature of ['private.training_department_save_program(', 'private.training_department_set_participants(', 'private.training_department_amend_files(', 'private.training_department_cancel_program(', 'private.training_department_manages_program(']) {
      const body = fn(signature)
      expect(body, signature).toContain('private.training_program_department(')
      expect(body, signature).not.toMatch(/not v_(existing|program)\.created_by_department_manager/)
    }
    const participants = fn('private.training_department_set_participants(')
    expect(participants).toContain('and e.department_id = v_department')
    expect(participants).not.toContain('v_program.organizer_department_id')
  })

  it('an imported programme keeps what the department form does not show', () => {
    const save = fn('private.training_department_save_program(')
    expect(save).toContain('v_imported := not coalesce(v_existing.created_by_department_manager, false);')
    expect(save).toContain('requires_assessment = case when v_imported then v_existing.requires_assessment else false end')
    expect(save).toContain('pass_score = case when v_imported then v_existing.pass_score end')
    expect(save).toContain("delivery_kind = case when v_imported then v_existing.delivery_kind else 'intra_department' end")
    expect(save).toContain('department_id = case when v_imported then v_existing.department_id else v_department end')
    expect(save).toContain('created_by_department_manager = case when v_imported then v_existing.created_by_department_manager else true end')
    // A completed or cancelled one still needs the reason, as in 20261231670600.
    expect(save).toContain('v_reason := private.training_amendment_reason(p_reason);')
  })

  it('copies the live bodies of 20261231670600 and changes only the department check', () => {
    const strip = (text: string) => text.replace(/^\s*--.*$/gm, '').replace(/\s+/g, ' ')
    const before = strip(fnIn(previous, 'private.training_department_amend_files('))
    const after = strip(fn('private.training_department_amend_files('))
    expect(after.replace(/if private\.training_program_department\(v_program\) is null or not private\.training_department_in_scope\(v_membership, p_organization_id, private\.training_program_department\(v_program\)\) then/, 'if not v_program.created_by_department_manager or not private.training_department_in_scope(v_membership, p_organization_id, v_program.organizer_department_id) then')).toBe(before)
  })
})
