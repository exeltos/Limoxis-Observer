import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { canUseRecycleBin } from '../src/core/recycleBin/recycleBinService'
import { PREVIEWABLE_ROLES } from '../src/core/permissions/systemRoleMatrix'

describe('staff user sees only what the screen shows', () => {
  it('drops department scopes for a staff user without a custom role', () => {
    const sql = readSource('supabase/migrations/20261231671900_staff_user_no_department_scope.sql')
    expect(sql).toContain('create or replace function private.current_user_department_scopes()')
    expect(sql).toContain("not (om.role = 'staff_user' and om.custom_role_id is null)")
  })
  it('has no recycle bin and can be previewed', () => {
    expect(canUseRecycleBin('staff_user')).toBe(false)
    expect(PREVIEWABLE_ROLES).toContain('staff_user')
  })
})

describe('staff user: own training only', () => {
  it('reads the training screen, locked to their own trainings, without the calendar', async () => {
    const { can } = await import('../src/core/permissions/roles')
    expect(can('staff_user', 'view_training')).toBe(true)
    expect(can('staff_user', 'manage_training')).toBe(false)
    const view = readSource('src/features/training/TrainingMyView.tsx')
    expect(view).toContain("const OWN_ONLY_ROLES=new Set(['staff_user'])")
    expect(view).toContain('{!ownOnly&&<SegmentedControl')
    const nav = readSource('src/app/navigation.ts')
    expect(nav).toContain("roleLabels:{[ROLES.STAFF_USER]:'sidebarNav.myTraining'}")
    expect(nav).toContain('excludeRoles:[ROLES.STAFF_USER]')
  })
})
