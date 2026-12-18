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
