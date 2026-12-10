// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { readSource } from './helpers/readSource'

vi.mock('../src/core/workplace/workplaceService', () => ({
  loadBloodBankDepartment: vi.fn(async () => ({ id: 'BB', name: 'Αιμοδοσία' })),
  loadLaboratoryDepartment: vi.fn(async () => ({ id: 'LAB', name: 'Εργαστήριο' })),
  loadHybridMembers: vi.fn(async () => new Set<string>()),
  loadWorkplaceHistory: vi.fn(async () => []),
  setMemberHybrid: vi.fn(async () => {}),
}))

import { LAB_DEPARTMENT_PLACEHOLDER, assignableRoles, displayDepartmentOf, displayRoleOf, previewRoleOf, roleAssignment, storedRoleOf } from '../src/core/workplace/labDepartmentModel'
import { creatableManagementRoles } from '../src/features/management/managementRoles'
import { BULK_ROLE_CHOICES, buildItems } from '../src/features/platform/bulkAccountsModel'
import { HybridStaffField } from '../src/features/workplace/HybridStaffField'
import { UserAccessView } from '../src/features/management/ManagementUsersPanel'
import { LanguageProvider, useLanguage } from '../src/core/i18n/LanguageContext'
import { TenantContext } from '../src/core/tenant/TenantContext'
import { FeedbackProvider } from '../src/core/feedback/FeedbackContext'
import { MemoryRouter } from 'react-router-dom'

afterEach(() => cleanup())

describe('the laboratory staff are the Heads and Users of the Laboratory department (owner 10/12/2026)', () => {
  it('a department role of the Laboratory department is saved as the laboratory role', () => {
    expect(storedRoleOf('department_manager', 'LAB', 'LAB')).toBe('laboratory_head')
    expect(storedRoleOf('department_user', 'LAB', 'LAB')).toBe('laboratory')
    expect(storedRoleOf('department_user', 'ICU', 'LAB')).toBe('department_user')
    expect(storedRoleOf('link_nurse', 'LAB', 'LAB')).toBe('link_nurse')
    expect(storedRoleOf('department_user', 'LAB', null)).toBe('department_user')
    expect(roleAssignment('department_manager', 'LAB', 'LAB')).toEqual({ role: 'laboratory_head', departmentId: 'LAB' })
    expect(roleAssignment('department_user', 'ICU', 'LAB')).toEqual({ role: 'department_user', departmentId: 'ICU' })
    expect(roleAssignment('pharmacy', null, 'LAB')).toEqual({ role: 'pharmacy', departmentId: null })
  })
  it('a laboratory role shows as the department role with the Laboratory department, or «Εργαστήριο» without the setting', () => {
    expect(displayRoleOf('laboratory_head')).toBe('department_manager')
    expect(displayRoleOf('laboratory')).toBe('department_user')
    expect(displayRoleOf('pharmacy')).toBe('pharmacy')
    expect(displayDepartmentOf('laboratory', null, 'LAB')).toBe('LAB')
    expect(displayDepartmentOf('laboratory', null, null)).toBe(LAB_DEPARTMENT_PLACEHOLDER)
    expect(displayDepartmentOf('department_user', 'ICU', 'LAB')).toBe('ICU')
    // Kept as it is when the hospital has not set the Laboratory department.
    expect(roleAssignment('department_user', LAB_DEPARTMENT_PLACEHOLDER, null)).toEqual({ role: 'laboratory', departmentId: null })
  })
  it('the role preview of a department role in the Laboratory department is the laboratory role', () => {
    expect(previewRoleOf('department_manager', 'LAB', 'LAB')).toBe('laboratory_head')
    expect(previewRoleOf('department_user', 'LAB', 'LAB')).toBe('laboratory')
    expect(previewRoleOf('department_user', 'ICU', 'LAB')).toBe('department_user')
    expect(previewRoleOf('hospital_admin', 'LAB', 'LAB')).toBe('hospital_admin')
  })
  it('no role list offers the two laboratory roles', () => {
    for (const list of [assignableRoles(creatableManagementRoles), BULK_ROLE_CHOICES]) {
      expect(list).not.toContain('laboratory')
      expect(list).not.toContain('laboratory_head')
      expect(list).toContain('department_manager')
      expect(list).toContain('department_user')
    }
    const shell = readSource('src/app/AppShell.tsx')
    expect(shell).toContain('const pickerRoles=previewRoles.filter(([value])=>assignableRoles([value]).length>0)')
    expect(shell).toContain('{pickerRoles.map(([value,key])=>')
    expect(shell).toContain("startRolePreview(previewRoleOf(nextRole,current?.id,labDepartmentId),current?.id||''")
    expect(shell).toContain("<span>{t('previewDepartment')}</span>")
    for (const file of ['src/features/management/ManagementUsersPanel.tsx', 'src/features/platform/PlatformOrganizationUserRecord.tsx', 'src/features/platform/PlatformOrganizationRecord.tsx', 'src/features/employees/EmployeeAccountViews.tsx', 'src/features/platform/ActiveUsersDialog.tsx']) {
      expect(readSource(file), file).toContain('assignableRoles(')
      expect(readSource(file), file).toContain('roleAssignment(')
    }
  })
  it('bulk creation sends the laboratory role for the Laboratory department', () => {
    const drafts = { e1: { role: 'department_user', departmentId: 'LAB' }, e2: { role: 'department_manager', departmentId: 'ICU' } }
    expect(buildItems(['e1', 'e2'], drafts, 'LAB')).toEqual([{ employeeId: 'e1', role: 'laboratory', departmentId: 'LAB' }, { employeeId: 'e2', role: 'department_manager', departmentId: 'ICU' }])
  })
})

function Card({ role, departmentId }: { role: string, departmentId?: string }) {
  const { t } = useLanguage()
  return <UserAccessView user={{ id: 'M1', userId: 'U1', role, status: 'active', name: 'Χρήστης', username: 'user', departmentId, screenGuides: 'default' }} departments={[{ id: 'LAB', name: 'Εργαστήριο' }, { id: 'ICU', name: 'ΜΕΘ' }] as never} labDepartmentId="LAB" t={t} busy={false} organizationId="ORG" onBack={() => {}} onAction={async () => {}} />
}
const card = (role: string, departmentId?: string) => render(<MemoryRouter><LanguageProvider><FeedbackProvider><TenantContext.Provider value={{ isDemo: false } as unknown as NonNullable<Parameters<typeof TenantContext.Provider>[0]['value']>}><Card role={role} departmentId={departmentId} /></TenantContext.Provider></FeedbackProvider></LanguageProvider></MemoryRouter>)
const edit = () => { fireEvent.click(screen.getAllByRole('button', { name: 'Ενέργειες εγγραφής' })[0]); fireEvent.click(screen.getByRole('menuitem', { name: /Επεξεργασία/ })) }

describe('the user’s card: role, department and «Εργάζεται και στην Αιμοδοσία»', () => {
  it('a Laboratory staff member shows as «Χρήστης Τμήματος» of the Laboratory department, in view and in edit', async () => {
    card('laboratory')
    expect(screen.getByText('Χρήστης Τμήματος')).toBeInTheDocument()
    expect(screen.getByText('Εργαστήριο')).toBeInTheDocument()
    edit()
    const [roleSelect, departmentSelect] = screen.getAllByRole('combobox') as HTMLSelectElement[]
    expect(roleSelect.value).toBe('department_user')
    expect(departmentSelect.value).toBe('LAB')
    const roleOptions = within(roleSelect).getAllByRole('option').map(option => (option as HTMLOptionElement).value)
    expect(roleOptions).not.toContain('laboratory')
    expect(roleOptions).not.toContain('laboratory_head')
  })
  it('the tick shows only when the department is the Laboratory department', async () => {
    card('department_user', 'ICU')
    edit()
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /Εργάζεται και στην Αιμοδοσία/ })).toBeNull())
    const departmentSelect = screen.getAllByRole('combobox')[1]
    fireEvent.change(departmentSelect, { target: { value: 'LAB' } })
    expect(await screen.findByRole('checkbox', { name: /Εργάζεται και στην Αιμοδοσία/ })).toBeInTheDocument()
  })
  it('the field alone: no tick box for a role outside the laboratory', async () => {
    render(<LanguageProvider><HybridStaffField organizationId="ORG" membershipId="M1" userId="U1" role="department_user" isDemo={false} onChange={vi.fn()} /></LanguageProvider>)
    await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull())
    cleanup()
    render(<LanguageProvider><HybridStaffField organizationId="ORG" membershipId="M1" userId="U1" role="laboratory_head" isDemo={false} onChange={vi.fn()} /></LanguageProvider>)
    expect(await screen.findByRole('checkbox', { name: /Εργάζεται και στην Αιμοδοσία/ })).toBeInTheDocument()
  })
})

describe('«Τμήμα εργαστηρίου» setting', () => {
  const sql = readSource('supabase/migrations/20261231670400_laboratory_department_setting.sql')
  const body = (name: string) => { const start = sql.indexOf(`function ${name}(`); return sql.slice(start, sql.indexOf('$function$;', start)) }
  it('adds the column and the RPC modelled on the Blood bank one, without drop or alter policy; revokes only in the owner-run section', () => {
    expect(sql).toContain('alter table public.organizations add column if not exists laboratory_department_id uuid references public.departments(id) on delete set null')
    expect(sql).not.toMatch(/^\s*(drop|alter policy)\b/im)
    expect(sql.split('-- 5. Δικαιώματα εκτέλεσης')[0]).not.toMatch(/^\s*revoke\b/im)
    const rpc = body('public.set_organization_laboratory_department')
    expect(rpc).toContain("language plpgsql security definer set search_path = ''")
    expect(rpc).toMatch(/current_user_is_platform_owner\(\) or public\.is_org_admin\(p_organization_id\)/)
    expect(rpc).toContain("raise exception 'DEPARTMENT_NOT_FOUND'")
    expect(rpc).toContain("raise exception 'SAME_AS_BLOOD_BANK'")
    expect(rpc).toContain("'field', 'laboratory_department_id'")
    expect(sql).toContain('grant execute on function public.set_organization_laboratory_department(uuid, uuid) to authenticated')
    expect(JSON.parse(readSource('supabase/security-definer-manifest.json')).functions.set_organization_laboratory_department?.category).toBe('rpc')
  })
  it('keeps the laboratory members in the Laboratory department; the revokes are for the owner', () => {
    expect(sql).toContain('create or replace trigger organization_members_lab_department after insert or update of role on public.organization_members')
    expect(sql).toContain('create or replace trigger organization_member_scopes_keep_lab after delete on public.organization_member_scopes')
    expect(body('public.demo_switch_my_role')).toContain('on conflict (membership_id, department_id) do nothing')
    const revoke = readSource('docs/sql/laboratory_department_revoke.sql')
    expect(revoke).toContain('revoke all on function public.set_organization_laboratory_department(uuid, uuid) from public, anon;')
  })
  it('the setting sits beside the Blood bank one; the service reads and saves it, the Demo has its «Εργαστήριο»', () => {
    const panel = readSource('src/features/workplace/BloodBankSettingPanel.tsx')
    expect(panel).toContain("{en ? 'Laboratory department' : 'Τμήμα εργαστηρίου'}")
    expect(panel).toContain('setLaboratoryDepartment(organizationId, labDraft || null, { isDemo })')
    const service = readSource('src/core/workplace/workplaceService.ts')
    expect(service).toContain(".select('laboratory_department_id')")
    expect(service).toContain("cloud().rpc('set_organization_laboratory_department'")
    expect(service).toContain("export const DEMO_LABORATORY: BloodBankDepartment = Object.freeze({ id: 'Εργαστήριο', name: 'Εργαστήριο' })")
  })
})

describe('Employees: «σε άδεια» (owner 10/12/2026)', () => {
  it('a count and a status filter for the employees on leave', () => {
    const page = readSource('src/features/employees/EmployeesPage.tsx')
    expect(page).toContain("{key:'leave',value:rows.filter(x=>x.employmentStatus==='leave').length,label:t('employeesRecords.totalLeave'),active:status==='leave',onClick:()=>toggleStatus('leave')}")
    expect(page).toContain('<option value="leave">{t(\'leave\')}</option>')
    expect(readSource('src/core/i18n/stringsEl.ts')).toContain("totalLeave:'σε άδεια'")
    expect(readSource('src/core/i18n/stringsEn.ts')).toContain("totalLeave:'on leave'")
  })
})
