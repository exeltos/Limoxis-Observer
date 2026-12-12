import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { CAPABILITIES } from '../src/core/permissions/capabilityCatalogue'
import { roleCapabilities } from '../src/core/permissions/systemRoleMatrix'

const sql = readSource('supabase/migrations/20261231670600_training_department_heads.sql')
const revokeFile = readSource('docs/sql/training_department_heads_revoke.sql')
const previous = readSource('supabase/migrations/20261231670100_lab_head_blood_bank_manager.sql')
const grantsAt = sql.indexOf('-- 9. Δικαιώματα εκτέλεσης')
const body = sql.slice(0, grantsAt)
const capabilityFunction = (text: string) => { const start = text.indexOf('create or replace function public.current_user_has_capability('); return text.slice(start, text.indexOf('$function$;', start)) }
const fn = (signature: string) => { const start = sql.indexOf(`create or replace function ${signature}`); return sql.slice(start, sql.indexOf('$function$;', start)) }

describe('department heads of every department: the training migration', () => {
  it('runs nothing the agent may not run: no drop, delete or alter policy; the revokes only in the last section and in docs/sql', () => {
    const code = body.split('\n').filter(line => !line.trim().startsWith('--')).join('\n').toLowerCase()
    expect(code).not.toMatch(/\bdrop\s/)
    expect(code).not.toMatch(/\bdelete\s+from\b/)
    expect(code).not.toMatch(/\balter\s+policy\b/)
    expect(code).not.toMatch(/\brevoke\s/)
    expect(grantsAt).toBeGreaterThan(0)
    for (const line of sql.slice(grantsAt).split('\n').filter(line => line.startsWith('revoke '))) expect(revokeFile).toContain(line)
  })

  it('gives view_training to the laboratory roles, in the database as in the role matrix, and changes nothing else', () => {
    const before = capabilityFunction(previous), after = capabilityFunction(sql)
    expect(after).toContain("when 'view_training' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','hr_office','division_director','quality_manager')")
    expect(after.replace("'department_user','laboratory','laboratory_head','hr_office'", "'department_user','hr_office'")).toBe(before)
    const matrix = roleCapabilities as unknown as Record<string, string[]>
    expect(matrix.laboratory).toContain(CAPABILITIES.VIEW_TRAINING)
    expect(matrix.laboratory_head).toContain(CAPABILITIES.VIEW_TRAINING)
  })

  it('keeps the amendments of a locked programme in their own table, read by whoever views the training, written only by the RPCs', () => {
    expect(sql).toContain('create table if not exists public.training_program_amendments (')
    expect(sql).toContain("change_kind text not null check (change_kind in ('edit', 'participants', 'files'))")
    expect(sql).toContain('create policy training_program_amendments_read on public.training_program_amendments for select to authenticated')
    expect(sql).toContain('create policy training_program_amendments_module_gate on public.training_program_amendments as restrictive for all to authenticated')
    expect(sql).toContain('grant select on public.training_program_amendments to authenticated;')
    expect(sql).toContain('revoke insert, update, delete, truncate on table public.training_program_amendments from authenticated;')
    expect(fn('private.training_department_record_amendment(')).toContain('insert into public.system_audit_log')
  })

  it('a department head is the Department Manager or the Laboratory head, for any department of theirs, the second one included', () => {
    expect(fn('private.training_department_head_role(')).toContain("in ('department_manager', 'laboratory_head')")
    expect(fn('private.training_department_guard(')).toContain('private.training_department_head_role(')
    const scope = fn('private.training_department_in_scope(')
    expect(scope).toContain('om.second_department_id = p_department_id')
    expect(scope).toContain("om.role::text in ('laboratory', 'laboratory_head') and o.laboratory_department_id = p_department_id")
  })

  it('a completed or cancelled programme changes only with a reason; the old signatures keep working', () => {
    expect(fn('private.training_amendment_reason(')).toContain("raise exception 'TRAINING_AMENDMENT_REASON_REQUIRED'")
    expect(fn('private.training_department_save_program(p_organization_id uuid, p_program jsonb, p_reason text)')).toContain('private.training_amendment_reason(p_reason)')
    expect(fn('private.training_department_set_participants(p_organization_id uuid, p_program_key text, p_employee_ids uuid[], p_reason text)')).toContain('private.training_amendment_reason(p_reason)')
    expect(fn('private.training_department_amend_files(')).toContain('private.training_department_record_amendment(')
    expect(fn('private.training_department_record_amendment(')).toContain('private.training_amendment_reason(p_reason)')
    expect(fn('private.training_department_save_program(p_organization_id uuid, p_program jsonb)\n')).toContain('private.training_department_save_program(p_organization_id, p_program, null::text)')
    expect(fn('private.training_department_set_participants(p_organization_id uuid, p_program_key text, p_employee_ids uuid[])\n')).toContain('private.training_department_set_participants(p_organization_id, p_program_key, p_employee_ids, null::text)')
    // Who has started is kept and returned, so that the screen says so.
    expect(fn('private.training_department_set_participants(p_organization_id uuid, p_program_key text, p_employee_ids uuid[], p_reason text)')).toContain("'kept'")
  })

  it('material on a locked programme only right after a files amendment by the same person', () => {
    const manages = fn('private.training_department_manages_program(')
    expect(manages).toContain("am.change_kind = 'files'")
    expect(manages).toContain("am.changed_at > now() - interval '30 minutes'")
  })
})
