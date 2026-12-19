import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Prevention for the department roles (owner, 18/12/2026): the department's own figures, no «Department» column.
describe('Prevention shows a department role its own department only', () => {
  it('the figures count the rows the role may open', () => {
    const page = readSource('src/features/prevention/PreventionPage.tsx')
    expect(page).toContain('new Set([ROLES.DEPARTMENT_MANAGER, ROLES.DEPARTMENT_USER, ROLES.LINK_NURSE])')
    expect(page).toContain('hand={{ rows: ownRows.hand,')
    expect(page.match(/hideDepartment=\{departmentView\}/g)?.length).toBe(4)
  })
  it('no departments figure and no department column for them', () => {
    const tables = readSource('src/features/prevention/PreventionTables.tsx')
    expect(tables).toContain("departmentView ? null : item('below', tr('belowTarget'),")
    expect(tables.match(/\.\.\.\(hideDepartment \? \[\] : \[\{ key: 'department'/g)?.length).toBe(4)
  })
})

describe('Controls show a department role no departments column', () => {
  it('the column and its cell follow departmentColumn', () => {
    const page = readSource('src/features/controls/ControlsPage.tsx')
    expect(page).toContain('const departmentColumn=!(isDepartmentManager||role===ROLES.DEPARTMENT_USER||role===ROLES.LINK_NURSE)')
    expect(page).toContain("...(departmentColumn?[{key:'departments',label:tx.departments,sortable:true}]:[]),")
    expect(page).toContain('{departmentColumn&&<td>{deps.length===1?depName(deps[0])')
  })
})

describe('the department home is not lit on the department patients', () => {
  it('«/my-department/patients» lights «Ασθενείς» only (owner, 18/12/2026)', () => {
    expect(readSource('src/app/SidebarNavigation.tsx')).toContain("if(to==='/my-department'&&['/my-department/patients','/my-department/calendar',")
  })
})

describe('department registers: tabs and no department column for one department', () => {
  it('«Μητρώα | Εξοπλισμός» are tabs and the column follows manyDepartments (owner, 18/12/2026)', () => {
    const page = readSource('src/features/registers/RegistersPage.tsx')
    expect(page).toContain('const viewTabs = <CanonicalTabs items={[{ value: \'registers\'')
    expect(page).not.toContain('registers-view-select')
    const panel = readSource('src/features/registers/RegistersPanel.tsx')
    expect(panel).toContain('const manyDepartments = departments.length > 1')
    expect(panel).toContain("...(manyDepartments ? [{ key: 'department'")
  })
})

describe('equipment of one department has no department column', () => {
  it('the column follows departmentColumn and the place moves under the device', () => {
    const panel = readSource('src/features/quality/resources/ResourcesPanel.tsx')
    expect(panel).toContain('const departmentColumn = showDepartment && usedDepartments.length > 1')
    expect(panel).toContain('{!departmentColumn && row.location && <small>{row.location}</small>}')
  })
})

// The Department Manager reads their department's Prevention (owner, 18/12/2026): UI capability, menu, and
// dedicated read-only department policies in the database.
describe('department manager prevention', () => {
  it('reads only', async () => {
    const { can, CAPABILITIES, ROLES } = await import('../src/core/permissions/roles')
    expect(can(ROLES.DEPARTMENT_MANAGER, CAPABILITIES.VIEW_PREVENTION)).toBe(true)
    expect(can(ROLES.DEPARTMENT_MANAGER, CAPABILITIES.RECORD_HAND_HYGIENE)).toBe(false)
    const sql = readSource('supabase/migrations/20261231703500_department_manager_prevention_read.sql')
    for (const table of ['hand_hygiene_sessions', 'hand_hygiene_observations', 'waste_measurements', 'antiseptic_consumption_periods', 'prevention_bundle_assessments'])
      expect(sql).toContain(`create policy ${table}_department_manager_read on public.${table} for select to authenticated`)
  })
})
