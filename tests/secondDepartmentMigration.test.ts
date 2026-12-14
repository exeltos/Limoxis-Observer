import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

const sql = readSource('supabase/migrations/20261231670500_second_department.sql')
const manifest = JSON.parse(readSource('supabase/security-definer-manifest.json')).functions
const fn = (name: string) => { const start = sql.indexOf(`function ${name}(`); return start < 0 ? '' : sql.slice(start, sql.indexOf('$function$;', start)) }
const [body, grants] = sql.split('-- 7. Δικαιώματα εκτέλεσης')
const NEW_RPCS = ['set_member_second_department', 'second_department_members', 'my_workplace_state', 'choose_my_workplace_department', 'member_workplace_history']

describe('second department migration (20261231670500, owner 10/12/2026)', () => {
  it('only adds, creates or replaces and updates: no drop, delete of data, alter policy; revokes only in the last section', () => {
    // Outside the function bodies (a function may remove a scope row it manages).
    const statements = sql.replace(/\$function\$[\s\S]*?\$function\$/g, '')
    expect(statements).not.toMatch(/^\s*(drop|alter policy|delete from|truncate)\b/im)
    expect(body).not.toMatch(/^\s*revoke\b/im)
    expect(grants).toMatch(/^revoke all on function public\.set_member_second_department\(uuid, uuid, uuid\) from public, anon;$/m)
    const owner = readSource('docs/sql/second_department_revoke.sql')
    for (const line of grants.split('\n').filter(line => line.startsWith('revoke'))) expect(owner).toContain(line)
  })
  it('adds the second department of a member and the department type «Εργαστήριο»; the old columns stay', () => {
    expect(sql).toContain('alter table public.organization_members add column if not exists second_department_id uuid references public.departments(id) on delete set null')
    expect(sql).toContain('alter table public.departments add column if not exists is_laboratory boolean not null default false')
    expect(sql).not.toMatch(/blood_bank_department_id\s+(drop|set default)/i)
  })
  it('department roles (and the laboratory) can have a second department', () => {
    expect(fn('private.second_department_role')).toContain("in ('department_manager', 'department_user', 'link_nurse', 'laboratory', 'laboratory_head')")
  })
  it('the new RPCs: empty search_path, a caller check, executable by signed-in users and declared in the manifest', () => {
    for (const name of NEW_RPCS) {
      const rpc = fn(`public.${name}`)
      expect(rpc, name).toContain("security definer set search_path = ''")
      expect(rpc, name).toMatch(/auth\.uid\(\)/)
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${name}\\([^)]*\\) to authenticated;`))
      expect(manifest[name]?.category, name).toBe('rpc')
    }
  })
  it('only the admin or the owner sets the second department, never on their own membership; not the main department; audit logged', () => {
    const set = fn('public.set_member_second_department')
    expect(set).toMatch(/current_user_is_platform_owner\(\) or public\.is_org_admin\(p_organization_id\)/)
    expect(set).toContain("raise exception 'SELF_PRIVILEGE_CHANGE'")
    expect(set).toContain("raise exception 'NOT_DEPARTMENT_ROLE'")
    expect(set).toContain("raise exception 'SAME_AS_MAIN_DEPARTMENT'")
    expect(set).toContain('set second_department_id = p_department_id, is_hybrid = (p_department_id is not null)')
    expect(set).toContain('insert into public.organization_member_scopes (membership_id, department_id)')
    expect(set).toContain("'field', 'second_department_id'")
  })
  it('the daily choice stores the chosen department, the caller’s own, timed by the server, off the network refused', () => {
    const choose = fn('public.choose_my_workplace_department')
    expect(choose).toContain('m.user_id = auth.uid()')
    expect(choose).toContain("raise exception 'NETWORK_ACCESS_BLOCKED'")
    expect(choose).toContain("raise exception 'WORKPLACE_NOT_ALLOWED'")
    expect(choose).toContain('insert into public.member_workplace_choices (organization_id, user_id, workplace, department_id)')
    expect(choose).toContain("'workplace.chosen', 'member_workplace_choices'")
    expect(choose).not.toMatch(/p_chosen_at|p_work_date/)
  })
  it('the old functions keep working through the new ones', () => {
    expect(fn('public.set_member_hybrid')).toContain('public.set_member_second_department(p_organization_id, p_membership_id, case when v_enabled then v_blood_bank else null end)')
    expect(fn('public.choose_my_workplace')).toContain('public.choose_my_workplace_department(p_organization_id,')
    expect(fn('public.set_organization_laboratory_department')).toContain('perform private.apply_laboratory_department(p_organization_id, p_department_id)')
    expect(fn('private.current_user_acts_as_blood_bank_manager')).toContain('select private.current_user_acts_in_second_department(target_org);')
  })
  it('the Laboratory head acts as manager on the days of the second department (latest choice of today, Athens)', () => {
    const acts = fn('private.current_user_acts_in_second_department')
    expect(acts).toContain("om.role::text = 'laboratory_head'")
    expect(acts).toContain("c.work_date = (now() at time zone 'Europe/Athens')::date")
    expect(acts).toMatch(/order by c\.chosen_at desc, c\.created_at desc\s+limit 1\s+\) = om\.second_department_id/)
    // Every caller of the old name still compiles: the old name stays as a wrapper.
    const callers = readSource('supabase/migrations/20261231670100_lab_head_blood_bank_manager.sql')
    expect(callers).toContain('private.current_user_acts_as_blood_bank_manager(target_org)')
  })
  it('one Laboratory per hospital: the department trigger keeps organizations.laboratory_department_id', () => {
    expect(sql).toContain('create or replace trigger departments_laboratory_sync after insert or update of is_laboratory on public.departments')
    const apply = fn('private.apply_laboratory_department')
    expect(apply).toContain('update public.organizations set laboratory_department_id = p_department_id')
    expect(apply).toContain('set is_laboratory = (d.id is not distinct from p_department_id)')
    // The trigger comes after the data migration; the type itself is set by the admin (audited change).
    expect(sql.indexOf('create or replace trigger departments_laboratory_sync')).toBeGreaterThan(sql.indexOf('set department_id = o.laboratory_department_id'))
    expect(sql).not.toMatch(/update public\.departments d\s+set is_laboratory = true/)
  })
  it('the second department stays in scope and goes with a role outside a department', () => {
    expect(fn('private.organization_member_scopes_keep_hybrid')).toContain('om.second_department_id = old.department_id')
    expect(fn('private.organization_members_hybrid_role_guard')).toContain('update public.organization_members set is_hybrid = false, second_department_id = null where id = new.id')
  })
  it('data: hybrid members get the Blood bank as second department, old choices a department', () => {
    expect(sql).toMatch(/update public\.organization_members m\s+set second_department_id = o\.blood_bank_department_id/)
    expect(sql).toMatch(/update public\.member_workplace_choices c\s+set department_id = o\.laboratory_department_id/)
  })
})

describe('the app uses the new functions', () => {
  it('reads the state, the history and the second departments through RPCs, and saves with set_member_second_department', () => {
    const service = readSource('src/core/workplace/workplaceService.ts')
    for (const name of ['my_workplace_state', 'choose_my_workplace_department', 'member_workplace_history', 'second_department_members', 'set_member_second_department']) expect(service).toContain(`rpc('${name}'`)
    expect(service).not.toContain("from('member_workplace_choices')")
  })
})
