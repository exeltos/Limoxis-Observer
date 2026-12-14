// «Προσθήκη συνδέσμου» στο εκπαιδευτικό υλικό (ιδιοκτήτης 11/12/2026): το migration
// 20261231670800_training_material_links.sql, διαβασμένο ως κείμενο.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

const sql = readSource('supabase/migrations/20261231670800_training_material_links.sql')
const revokeFile = readSource('docs/sql/training_material_links_revoke.sql')
const grantsAt = sql.indexOf('-- Δικαιώματα εκτέλεσης')
const body = sql.slice(0, grantsAt)
const fn = (signature: string) => { const start = sql.indexOf(`create or replace function ${signature}`); return start < 0 ? '' : sql.slice(start, sql.indexOf('$function$;', start)) }
const code = (text: string) => text.split('\n').filter(line => !line.trim().startsWith('--')).join('\n').toLowerCase()

describe('material links: the migration', () => {
  it('runs nothing the agent may not run at the top level: no drop, delete, alter policy, data change or impersonation; revokes only at the end', () => {
    const all = code(body)
    expect(all).not.toMatch(/\bdrop\s/)
    expect(all).not.toMatch(/\balter\s+(policy|table)\b/)
    expect(all).not.toMatch(/\brevoke\s/)
    expect(all).not.toMatch(/set_config\s*\(\s*'request\.jwt/)
    // Outside the function bodies: no insert, update or delete of data.
    const topLevel = all.split('$function$').filter((_, index) => index % 2 === 0).join('\n')
    expect(topLevel).not.toMatch(/\b(insert\s+into|update\s+public\.|delete\s+from)\b/)
    expect(grantsAt).toBeGreaterThan(0)
    const revokes = sql.slice(grantsAt).split('\n').filter(line => line.startsWith('revoke '))
    expect(revokes.length).toBe(5)
    for (const line of revokes) expect(revokeFile).toContain(line)
  })

  it('the RPCs are SECURITY DEFINER in private, called through security invoker wrappers in public', () => {
    for (const name of ['training_program_set_material_link', 'training_program_remove_material_link']) {
      expect(fn(`private.${name}(`)).toContain('security definer')
      expect(fn(`private.${name}(`)).toContain("set search_path to ''")
      expect(fn(`public.${name}(`)).toContain('security invoker')
      expect(sql).toContain(`grant execute on function public.${name}(`)
    }
    expect(sql).toContain('revoke all on function private.training_material_link_program(uuid, text, text, jsonb) from public, anon, authenticated;')
  })

  it('checks the caller: signed in, the module, the training office or the head of the programme’s department, and the reason of a locked programme', () => {
    const check = fn('private.training_material_link_program(')
    expect(check).toContain('if auth.uid() is null or p_organization_id is null or private.password_change_pending() then')
    expect(check).toContain("if 'training' = any (coalesce(private.org_disabled_modules(p_organization_id), '{}'::text[])) then")
    expect(check).toContain("if public.current_user_has_capability(p_organization_id, 'manage_training') then")
    expect(check).toContain('v_membership := private.training_department_guard(p_organization_id);')
    expect(check).toContain('v_department := private.training_program_department(v_program);')
    expect(check).toContain('not private.training_department_in_scope(v_membership, p_organization_id, v_department)')
    expect(check).toContain("if v_program.status in ('completed', 'cancelled') then")
    expect(check).toContain("perform private.training_department_record_amendment(p_organization_id, v_program.id, 'files', p_reason,")
    expect(check).toContain("and am.change_kind = 'files' and am.changed_by = auth.uid()")
    expect(check).toContain("raise exception 'TRAINING_AMENDMENT_REASON_REQUIRED'")
    for (const name of ['private.training_program_set_material_link(', 'private.training_program_remove_material_link('])
      expect(fn(name), name).toContain('private.training_material_link_program(p_organization_id, p_program_key, p_reason,')
  })

  it('accepts only an http(s) link up to 1000 characters; a FileMaker material keeps its title', () => {
    const set = fn('private.training_program_set_material_link(')
    expect(set).toContain("v_url text := btrim(coalesce(p_url, ''));")
    expect(set).toContain(`if char_length(v_url) > 1000 or v_url !~* '^https?://[^\\s/?#<>"]+[^\\s<>"]*$' then`)
    expect(set).toContain("raise exception 'TRAINING_MATERIAL_TITLE_REQUIRED'")
    expect(set).toContain("when v_key like 'MAT-FM-%' or v_title = '' then v_material.title else v_title end")
    expect(set).toContain("'MAT-LINK-' || left(replace(gen_random_uuid()::text, '-', ''), 16)")
    expect(set).toContain("'source', 'training_material_link'")
  })

  it('removing a FileMaker material’s link only clears it; only a material with a link is touched', () => {
    const remove = fn('private.training_program_remove_material_link(')
    expect(remove).toContain("if not found or coalesce(v_material.url, '') !~* '^https?://' then")
    expect(remove).toContain("v_imported := v_material.material_key like 'MAT-FM-%';")
    expect(remove).toContain('update public.training_program_materials m set url = null')
    expect(remove).toContain("m.material_key not like 'MAT-FM-%'")
    expect(remove).toContain("'source', 'training_material_link'")
  })
})
