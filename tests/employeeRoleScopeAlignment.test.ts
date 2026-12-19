import { describe,expect,it } from 'vitest'
import { CAPABILITIES,ROLES,can } from '../src/core/permissions/roles'
import { employeeWithinRoleScope,recordWithinRoleScope,uxPolicyFor } from '../src/core/permissions/roleUxPolicy'
import { SCOPES } from '../src/core/permissions/accessModel'
import { readSource } from './helpers/readSource'

const membership={organization:{id:'org-1'},departmentIds:['dept-lab']}
const labEmployee={organizationId:'org-1',departmentId:'dept-lab'}
const otherEmployee={organizationId:'org-1',departmentId:'dept-icu'}

describe('employee role/scope alignment',()=>{
  it('registers Link Nurse as a department-scoped system role',()=>{
    expect(ROLES.LINK_NURSE).toBe('link_nurse')
    expect(uxPolicyFor(ROLES.LINK_NURSE).scope).toBe(SCOPES.DEPARTMENT)
    // No «Εργαζόμενοι» for the Link Nurse (owner, 18/12/2026).
    expect(can(ROLES.LINK_NURSE,CAPABILITIES.VIEW_STAFF)).toBe(false)
  })

  it('treats Laboratory as an organization-wide role (the database lets it read every sample of the hospital)',()=>{
    expect(uxPolicyFor(ROLES.LABORATORY).scope).toBe(SCOPES.ORGANIZATION)
    expect(recordWithinRoleScope({role:ROLES.LABORATORY,membership,record:labEmployee})).toBe(true)
    expect(recordWithinRoleScope({role:ROLES.LABORATORY,membership,record:otherEmployee})).toBe(true)
  })

  it('gives «Εργαζόμενοι» to the Laboratory head only, for the own department (owner 10/12/2026)',()=>{
    expect(can(ROLES.LABORATORY,CAPABILITIES.VIEW_STAFF)).toBe(false)
    expect(can(ROLES.LABORATORY_HEAD,CAPABILITIES.VIEW_STAFF)).toBe(true)
    expect(uxPolicyFor(ROLES.LABORATORY_HEAD).scope).toBe(SCOPES.ORGANIZATION)
    expect(uxPolicyFor(ROLES.LABORATORY_HEAD).staffScope).toBe(SCOPES.DEPARTMENT)
    // The laboratory's records stay the hospital's; its staff only the own department's.
    expect(recordWithinRoleScope({role:ROLES.LABORATORY_HEAD,membership,record:otherEmployee})).toBe(true)
    expect(employeeWithinRoleScope({role:ROLES.LABORATORY_HEAD,membership,record:labEmployee})).toBe(true)
    expect(employeeWithinRoleScope({role:ROLES.LABORATORY_HEAD,membership,record:otherEmployee})).toBe(false)
    expect(employeeWithinRoleScope({role:ROLES.LABORATORY_HEAD,membership:{organization:{id:'org-1'}},record:labEmployee})).toBe(false)
    // The sample data: the laboratory by name.
    const sample={previewStaffDepartment:'Εργαστήριο'}
    expect(employeeWithinRoleScope({role:ROLES.LABORATORY_HEAD,membership:sample,record:{department:'Εργαστήριο'}})).toBe(true)
    expect(employeeWithinRoleScope({role:ROLES.LABORATORY_HEAD,membership:sample,record:{department:'ΜΕΘ'}})).toBe(false)
    // Every other role: the same scope as its records.
    expect(employeeWithinRoleScope({role:ROLES.DEPARTMENT_MANAGER,membership,record:otherEmployee})).toBe(false)
    expect(employeeWithinRoleScope({role:ROLES.HR_OFFICE,membership,record:otherEmployee})).toBe(true)
  })

  it('keeps Department Manager employee access inside its department scope',()=>{
    expect(can(ROLES.DEPARTMENT_MANAGER,CAPABILITIES.VIEW_STAFF)).toBe(true)
    expect(recordWithinRoleScope({role:ROLES.DEPARTMENT_MANAGER,membership,record:labEmployee})).toBe(true)
    expect(recordWithinRoleScope({role:ROLES.DEPARTMENT_MANAGER,membership,record:otherEmployee})).toBe(false)
  })

  it('fails closed when a department-scoped record has no department id',()=>{
    expect(recordWithinRoleScope({role:ROLES.LINK_NURSE,membership,record:{organizationId:'org-1'}})).toBe(false)
  })

  it('keeps Platform Owner global',()=>{
    expect(recordWithinRoleScope({role:ROLES.PLATFORM_OWNER,membership:null,record:{organizationId:'another-org',departmentId:'other'}})).toBe(true)
  })
})

// One department in view (owner, 18/12/2026): no «Τμήμα» column repeating it on every row.
describe('employees of one department', () => {
  it('hide the department column', () => {
    const page = readSource('src/features/employees/EmployeesPage.tsx')
    expect(page).toContain('const departmentColumn=new Set(scopedEmployees.map(unit)).size>1')
    expect(page).toContain("{departmentColumn&&<td>{language==='el'?x.department:x.departmentEn}</td>}")
  })
})
