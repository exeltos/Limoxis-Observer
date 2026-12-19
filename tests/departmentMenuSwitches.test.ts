import { describe, expect, it } from 'vitest'
import { navigationFor } from '../src/app/navigation'
import { ROLES } from '../src/core/permissions/roles'
import { menuFlagsFor, rostersEnabled } from '../src/core/tenant/menuFlags'
import { attentionItems } from '../src/features/division/divisionModel'
import type { Membership } from '../src/core/tenant/tenantTypes'
import { readSource } from './helpers/readSource'

// «Μητρώα» and «Προμηθευτές» only for a department that has them; «Βάρδιες» only when the hospital has them on (owner, 11/12/2026).
const keys = (options: Parameters<typeof navigationFor>[0]) => navigationFor(options).flatMap(item => [item.key, ...((item as { children?: Array<{ key: string }> }).children || []).map(child => child.key)])
const membership = (extra: Partial<Membership> = {}): Membership => ({ id: 'm', role: ROLES.DEPARTMENT_MANAGER, status: 'active', organization: null, departmentIds: ['d1'], capabilities: [], customCapabilities: [], assignments: [], ...extra })

describe('department menu: registers and suppliers', () => {
  it('hides «Μητρώα» and «Προμηθευτές» only when known to be missing', () => {
    expect(keys({ role: ROLES.DEPARTMENT_MANAGER })).toEqual(expect.arrayContaining(['departmentRegisters', 'departmentSuppliers']))
    const without = keys({ role: ROLES.DEPARTMENT_MANAGER, hasRegisters: false, hasSuppliers: false })
    expect(without).not.toContain('departmentRegisters')
    expect(without).not.toContain('departmentSuppliers')
    expect(keys({ role: ROLES.DEPARTMENT_USER, hasRegisters: true, hasSuppliers: false })).toContain('departmentRegisters')
  })

  it('«Προμηθευτές» and «Αυτοαξιολόγηση» only for the head of the department (owner, 11/12/2026)', () => {
    for (const role of [ROLES.DEPARTMENT_MANAGER, ROLES.LABORATORY_HEAD]) expect(keys({ role, hasSuppliers: true })).toEqual(expect.arrayContaining(['departmentSuppliers', 'departmentSelfAssessment']))
    for (const role of [ROLES.DEPARTMENT_USER, ROLES.LINK_NURSE, ROLES.LABORATORY]) {
      expect(keys({ role, hasSuppliers: true })).not.toContain('departmentSuppliers')
      expect(keys({ role, hasSuppliers: true })).not.toContain('departmentSelfAssessment')
    }
    expect(readSource('src/app/App.tsx')).toContain('excludeRoles={[ROLES.DEPARTMENT_USER,ROLES.LINK_NURSE,ROLES.LABORATORY]}')
  })

  it('reads the flags from the departments of the day; unknown keeps the entries', () => {
    expect(menuFlagsFor(membership(), null)).toMatchObject({ hasRegisters: undefined, hasSuppliers: undefined })
    expect(menuFlagsFor(membership({ registerDepartmentIds: ['d2'], supplierDepartmentIds: ['d1'] }), null)).toMatchObject({ hasRegisters: false, hasSuppliers: true })
    // A Division Director: any department of the division's scope.
    expect(menuFlagsFor(membership({ role: ROLES.DIVISION_DIRECTOR, departmentIds: ['a', 'b', 'c'], registerDepartmentIds: ['c'] }), null).hasRegisters).toBe(true)
    expect(keys({ role: ROLES.DIVISION_DIRECTOR, hasRegisters: false })).not.toContain('departmentRegisters')
    expect(keys({ role: ROLES.DIVISION_DIRECTOR, hasRegisters: true })).toContain('departmentRegisters')
  })

  it('loads the departments with registers and suppliers with the memberships; the role preview of a hospital hides both, the sample data keeps them', () => {
    const service = readSource('src/core/tenant/tenantService.ts')
    expect(service).toContain(".from('department_registers').select('department_id').in('department_id', ids).eq('status', 'active')")
    expect(service).toContain(".from('quality_suppliers').select('department_ids').overlaps('department_ids', ids).neq('status', 'inactive')")
    expect(readSource('src/core/tenant/TenantContext.tsx')).toContain("const previewMenuIds = tenant?.mode === 'demo' || platformDemoMode ? undefined : []")
    expect(readSource('src/core/tenant/TenantContext.tsx')).toContain('registerDepartmentIds: previewMenuIds, supplierDepartmentIds: previewMenuIds')
    for (const file of ['src/app/AppShell.tsx', 'src/features/dashboard/DashboardPage.tsx', 'src/core/help/HelpCenter.tsx']) expect(readSource(file)).toContain('...menuFlagsFor(membership,tenant)')
  })
})

describe('«Βάρδιες τμημάτων» switch', () => {
  it('hides «Βάρδιες» when the hospital has them off, for every role', () => {
    for (const role of [ROLES.HOSPITAL_ADMIN, ROLES.DEPARTMENT_MANAGER, ROLES.DEPARTMENT_USER, ROLES.DIVISION_DIRECTOR]) {
      expect(keys({ role })).toContain('rosters')
      expect(keys({ role, rostersEnabled: false })).not.toContain('rosters')
      expect(keys({ role, rostersEnabled: true })).toContain('rosters')
    }
    expect(rostersEnabled({ rosters_enabled: false })).toBe(false)
    expect(rostersEnabled({ rosters_enabled: true })).toBe(true)
    // The sample hospital of the browser has no column: rosters stay.
    expect(rostersEnabled({})).toBe(true)
  })

  it('closes the page and the roster figures when off', () => {
    expect(readSource('src/app/App.tsx')).toContain('enabled={rostersForMember(tenant,membership)}><RostersPage/>')
    expect(readSource('src/core/permissions/RequireCapability.tsx')).toContain('if (!enabled) return denied()')
    expect(readSource('src/features/dashboard/DashboardPage.tsx')).toContain('overview.pendingRosterRequests>0&&rostersForMember(tenant,membership)')
    const departments = [{ id: 'd1', name: 'Παθολογική', rosterNextMonth: 'missing', pendingRequestsOver3Days: 2, trainingExpiring30: 1 }]
    expect(attentionItems(departments as never, '2026-12', 'el').map(item => item.to)).toEqual(['rosters', 'rosters', 'training'])
    expect(attentionItems(departments as never, '2026-12', 'el', false).map(item => item.to)).toEqual(['training'])
  })

  it('switches from Management › Hospital › Security through the audited RPC', () => {
    const panel = readSource('src/features/management/SecurityPanel.tsx')
    expect(panel).toContain("rpc('set_organization_rosters',{p_organization_id:tenant!.id,p_enabled:next})")
    expect(panel).toContain("'Βάρδιες τμημάτων':'Department shift rosters'")
    expect(readSource('src/core/tenant/tenantService.ts').match(/rosters_enabled/g)?.length).toBe(2)
  })

  it('migration: default off, demos on, restrictive policies, audited RPC and revokes only at the end', () => {
    const sql = readSource('supabase/migrations/20261231670900_organization_rosters_switch.sql')
    expect(sql).toContain('add column if not exists rosters_enabled boolean not null default false')
    expect(sql).toContain('update public.organizations set rosters_enabled = true where is_demo = true')
    expect(sql).toContain('create or replace trigger trg_organization_demo_rosters before insert on public.organizations')
    for (const table of ['department_rosters', 'roster_requests']) {
      expect(sql).toContain(`create policy ${table}_rosters_switch on public.${table} as restrictive for all to authenticated`)
      expect(sql).toContain(`using ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = ${table}.organization_id and o.rosters_enabled))`)
      expect(sql).toContain(`with check ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = ${table}.organization_id and o.rosters_enabled))`)
    }
    expect(sql).toContain("if not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then raise exception 'ORG_ADMIN_REQUIRED'")
    expect(sql).toContain("'field', 'rosters_enabled'")
    expect(sql).toContain('grant execute on function public.set_organization_rosters(uuid, boolean) to authenticated;')
    // Never alter / drop existing policies; revokes only in the last section, the same as the owner's file.
    expect(sql).not.toMatch(/\b(alter|drop)\s+policy\b/i)
    expect(sql).not.toMatch(/\bdrop\s+(function|table|trigger)\b/i)
    const cut = sql.indexOf('-- Δικαιώματα εκτέλεσης')
    const [body, revokes] = [sql.slice(0, cut), sql.slice(cut)]
    expect(cut).toBeGreaterThan(0)
    expect(body.split('\n').filter(line => !line.startsWith('--')).join('\n')).not.toMatch(/\brevoke\b/i)
    const owner = readSource('docs/sql/organization_rosters_switch_revoke.sql')
    for (const line of revokes.split('\n').filter(line => line.startsWith('revoke '))) expect(owner).toContain(line)
    expect(owner).toMatch(/select has_function_privilege\('anon', 'public\.set_organization_rosters\(uuid, boolean\)', 'execute'\)/)
  })
})
