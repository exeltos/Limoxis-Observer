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
