import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

const sql = readSource('supabase/migrations/20261231670000_hybrid_workplaces.sql')
const manifest = JSON.parse(readSource('supabase/security-definer-manifest.json')).functions
const RPCS = ['set_organization_blood_bank_department', 'hybrid_members', 'set_member_hybrid', 'choose_my_workplace', 'workplace_on_duty']
const body = (name: string) => { const start = sql.indexOf(`function public.${name}(`); return sql.slice(start, sql.indexOf('$function$;', start)) }

describe('hybrid workplaces migration', () => {
  it('adds the Blood bank setting, the hybrid flag and the history table with RLS', () => {
    expect(sql).toContain('alter table public.organizations add column if not exists blood_bank_department_id uuid references public.departments(id) on delete set null')
    expect(sql).toContain('alter table public.organization_members add column if not exists is_hybrid boolean not null default false')
    expect(sql).toContain('create table if not exists public.member_workplace_choices')
    expect(sql).toContain("workplace text not null check (workplace in ('laboratory', 'blood_bank'))")
    expect(sql).toContain("work_date date not null default ((now() at time zone 'Europe/Athens')::date)")
    expect(sql).toContain('alter table public.member_workplace_choices enable row level security')
  })
  it('reads own rows and the readers of the organization; no policy writes, updates or deletes a choice', () => {
    expect(sql).toMatch(/create policy member_workplace_choices_read on public\.member_workplace_choices for select to authenticated[\s\S]*user_id = \(select auth\.uid\(\)\)[\s\S]*current_user_reads_workplaces\(organization_id\)/)
    const permissive = sql.match(/create policy \w+ on public\.member_workplace_choices (?!as restrictive)[^\n]*/g) || []
    expect(permissive).toHaveLength(1)
    expect(permissive[0]).toContain('for select')
    expect(sql).not.toMatch(/\bdrop\s+(table|policy|function)\b/i)
    expect(sql).not.toMatch(/alter policy/i)
  })
  it('closes the table when the laboratory module is locked and outside the hospital network', () => {
    expect(sql).toMatch(/create policy member_workplace_choices_module_gate on public\.member_workplace_choices as restrictive for all to authenticated[\s\S]*current_user_locked_module_orgs\('\{laboratory\}'::text\[\]\)/)
    expect(sql).toMatch(/create policy member_workplace_choices_network_gate on public\.member_workplace_choices as restrictive for all to authenticated\s+using \(\(select private\.network_access_block\(\)\) is null\)\s+with check \(\(select private\.network_access_block\(\)\) is null\)/)
  })
  it('every SECURITY DEFINER function has an empty search_path, a caller check and a manifest entry', () => {
    const definers = sql.match(/security definer set search_path = ''/g) || []
    expect(definers.length).toBe(sql.match(/security definer/g)?.length)
    for (const name of RPCS) {
      expect(body(name), name).toMatch(/auth\.uid\(\)/)
      expect(sql).toContain(`revoke all on function public.${name}(`)
      expect(manifest[name]?.category, name).toBe('rpc')
    }
  })
  it('only the admin or the owner sets the Blood bank and the hybrid flag; never on their own membership', () => {
    for (const name of ['set_organization_blood_bank_department', 'set_member_hybrid', 'hybrid_members']) expect(body(name)).toMatch(/current_user_is_platform_owner\(\) or public\.is_org_admin\(p_organization_id\)/)
    expect(body('set_member_hybrid')).toContain("raise exception 'SELF_PRIVILEGE_CHANGE'")
    expect(body('set_member_hybrid')).toContain("raise exception 'BLOOD_BANK_NOT_SET'")
    expect(body('set_member_hybrid')).toContain("v_member.role not in ('laboratory', 'laboratory_head')")
  })
  it('a hybrid member becomes a member of the Blood bank department for the department RLS', () => {
    expect(body('set_member_hybrid')).toContain('insert into public.organization_member_scopes (membership_id, department_id)')
    expect(sql).toContain('create trigger organization_member_scopes_keep_hybrid after delete on public.organization_member_scopes')
    expect(sql).toContain('create trigger organization_members_hybrid_role_guard after update of role on public.organization_members')
  })
  it('the choice is the caller’s own, timed by the server, refused off the network, and logged', () => {
    const choose = body('choose_my_workplace')
    expect(choose).toContain('m.user_id = auth.uid()')
    expect(choose).toContain("raise exception 'NETWORK_ACCESS_BLOCKED'")
    expect(choose).toContain("raise exception 'MODULE_LOCKED'")
    expect(choose).toContain("'workplace.chosen', 'member_workplace_choices'")
    expect(choose).not.toMatch(/p_chosen_at|p_work_date/)
  })
})

describe('hybrid laboratory head in the Blood bank acts as department manager (20261231670100)', () => {
  const head = readSource('supabase/migrations/20261231670100_lab_head_blood_bank_manager.sql')
  const access = readSource('supabase/migrations/20261231659910_laboratory_head_access.sql')
  const fn = (name: string, src = head) => { const start = src.indexOf(`create or replace function ${name}(`); return src.slice(start, src.indexOf('$function$;', start)) }
  const gate = 'private.current_user_acts_as_blood_bank_manager(target_org)'

  it('only creates or replaces: no drop, revoke or alter policy', () => {
    expect(head).not.toMatch(/^\s*(drop|revoke|alter policy)\b/im)
    expect(head).toContain('grant execute on function private.current_user_acts_as_blood_bank_manager(uuid) to authenticated')
  })
  it('checks a hybrid laboratory head whose latest choice of today (Athens) is the Blood bank', () => {
    const check = fn('private.current_user_acts_as_blood_bank_manager')
    expect(check).toContain("language sql stable security definer set search_path = ''")
    expect(check).toContain('om.user_id = auth.uid()')
    expect(check).toContain("om.role::text = 'laboratory_head'")
    expect(check).toContain('om.is_hybrid')
    expect(check).toContain("c.work_date = (now() at time zone 'Europe/Athens')::date")
    expect(check).toMatch(/order by c\.chosen_at desc[\s\S]*limit 1\s*\) = 'blood_bank'/)
  })
  it('the role helpers keep the network block, the password gate and the laboratory mapping', () => {
    const role = fn('public.current_user_has_org_role'), has = fn('public.has_org_role')
    expect(role).toContain('private.network_access_block() is null and exists (')
    expect(has).toContain('not private.password_change_pending() and exists(')
    for (const body of [role, has]) {
      expect(body).toContain("'laboratory'::public.app_role = any(allowed_roles)")
      expect(body).toContain("'department_manager'::public.app_role = any(allowed_roles) and")
      expect(body).toContain(gate)
    }
  })
  it('the capability functions keep the body of 20261231659910 and add only the Blood bank branch', () => {
    for (const name of ['public.current_user_has_capability', 'public.current_user_has_governance_capability']) {
      const before = fn(name, access).split('\n'), after = fn(name).split('\n')
      const added = after.filter(line => !before.includes(line))
      expect(added, name).toHaveLength(1)
      expect(added[0]).toContain(gate)
      expect(after.filter(line => before.includes(line))).toHaveLength(before.length)
    }
    expect(fn('public.current_user_has_capability')).toContain("capability_key in ('view_training','view_indicators') and " + gate)
    expect(fn('public.current_user_has_governance_capability')).toContain("requested_capability in ('edit_control_definition','void_control_execution') and " + gate)
  })
})
