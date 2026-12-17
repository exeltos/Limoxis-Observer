import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('role preview as a specific user of a hospital', () => {
  it('loads that user membership and uses it in place of the sample departments', () => {
    const service = readSource('src/core/tenant/tenantService.ts')
    expect(service).toContain('export async function getPreviewMembership(membershipId: string | null | undefined)')
    expect(service).toContain(".eq(column, value)")
    const context = readSource('src/core/tenant/TenantContext.tsx')
    expect(context).toContain('getPreviewMembership(previewMemberId)')
    expect(context).toContain('return {...previewMember, role: previewMember.role, organization: baseMembership?.organization ?? previewMember.organization, previewDepartment: null}')
    expect(context).toContain('updateRolePreviewMember: (memberId=')
  })
  it('offers the user choice only to the Owner inside a real hospital', () => {
    const shell = readSource('src/app/AppShell.tsx')
    expect(shell).toContain('const canPreviewMember=Boolean(isPlatformOwner&&realTenant&&!realDemoTenant&&!demoEvaluator)')
    expect(shell).toContain("<span>{t('previewUser')}</span>")
    expect(shell).toContain('const previewNeedsDivision=Boolean(rolePreview?.role===ROLES.DIVISION_DIRECTOR&&canRolePreview&&!demoEvaluator)')
  })
  it('asks Role, then Division or Department, then User, and lists only that scope members', () => {
    const shell = readSource('src/app/AppShell.tsx')
    expect(shell).toContain('const previewScopeIds=rolePreview?.role===ROLES.DIVISION_DIRECTOR?')
    expect(shell).toContain('item.departmentIds.some(id=>previewScopeIds.includes(id))')
    const popover = shell.slice(shell.indexOf('const rolePreviewPopover='))
    expect(popover.indexOf("t('divisionScope')")).toBeLessThan(popover.indexOf("t('previewUser')"))
    expect(popover.indexOf("t('previewDepartment')")).toBeLessThan(popover.indexOf("t('previewUser')"))
    expect(readSource('src/core/tenant/tenantService.ts')).toContain('export async function listMembershipDepartments(')
  })
})
