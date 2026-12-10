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
