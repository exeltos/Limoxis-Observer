import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// A head sees only their department's self-assessments (owner, 18/12/2026): the database does it in production,
// the page does it in the Demo, whose self-assessments are all kept in the browser.
describe('department self-assessment', () => {
  it('keeps the department of the user in the Demo', () => {
    const page = readSource('src/features/quality/selfAssessment/DepartmentSelfAssessmentsPage.tsx')
    expect(page).toContain("(!isDemo || canAccessRecord({ ...item, department: item.departmentName }))")
    expect(page).toContain('{manyDepartments && <small>{item.departmentName}</small>}')
  })
})
