import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// One rule for every role: the departments' structure is changed only with «Manage organization» (owner, 19/12/2026).
describe('departments structure rule', () => {
  it('shows the departments read-only without manage_organization', () => {
    expect(readSource('src/features/management/ManagementPage.tsx')).toContain("readOnlyIds={okCap(CAPABILITIES.MANAGE_ORGANIZATION)?[]:['departments']}")
    const panel = readSource('src/features/management/LibrariesPanel.tsx')
    expect(panel).toContain('const locked=readOnlyIds.includes(active)')
    expect(panel).toContain("{!locked&&<Button onClick={openAdd}>")
    expect(panel).toContain("hidden:(meta.system&&!isPlatformOwner)||locked}")
  })
  it('guards the structure in the database and leaves the other settings open', () => {
    const sql = readSource('supabase/migrations/20261231703700_departments_structure_manage_organization.sql')
    expect(sql).toContain("public.current_user_has_capability(v_org, 'manage_organization')")
    expect(sql).toContain('or new.name is distinct from old.name')
    expect(sql).not.toContain('patient_days_tracked is distinct')
    expect(sql).toContain('before insert or update or delete on public.departments')
  })
})
