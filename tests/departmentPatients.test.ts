// Ασθενείς τμήματος (ιδιοκτήτης 01/12/2026): ο Προϊστάμενος και οι εργαζόμενοι του τμήματος βλέπουν μόνο τους ασθενείς του
// τμήματος· Επιτήρηση και Εργαστήριο δεν είναι στο μενού τους.
import { describe, expect, it } from 'vitest'
import { navigationFor } from '../src/app/navigation'
import { CAPABILITIES, ROLES, can } from '../src/core/permissions/roles'
import { readSource } from './helpers/readSource'

const keys = (role: string) => navigationFor({ role }).map(item => item.key)

describe('department patients', () => {
  it('gives the department roles «Ασθενείς» instead of Surveillance and Laboratory', () => {
    for (const role of [ROLES.DEPARTMENT_MANAGER, ROLES.LINK_NURSE, ROLES.DEPARTMENT_USER]) {
      const menu = keys(role)
      expect(menu).toContain('departmentPatients')
      expect(menu).not.toContain('surveillance')
      expect(menu).not.toContain('laboratory')
      expect(menu).not.toContain('cultureProgramme')
      expect(can(role, CAPABILITIES.VIEW_PATIENTS)).toBe(true)
    }
    expect(keys(ROLES.DEPARTMENT_MANAGER).slice(0, 2)).toEqual(['myDepartment', 'departmentPatients'])
  })
  it('takes Surveillance off the Doctor Reviewer’s menu only (owner 01/12/2026)', () => {
    expect(keys(ROLES.DOCTOR_REVIEWER)).not.toContain('surveillance')
    expect(can(ROLES.DOCTOR_REVIEWER, CAPABILITIES.VIEW_SURVEILLANCE)).toBe(true)
    for (const role of [ROLES.INFECTION_CONTROL_MEMBER, ROLES.HOSPITAL_ADMIN]) expect(keys(role)).toContain('surveillance')
  })
  it('keeps Surveillance for the infection control lead', () => {
    expect(keys(ROLES.INFECTION_CONTROL_LEAD)).toContain('surveillance')
    expect(keys(ROLES.INFECTION_CONTROL_LEAD)).not.toContain('departmentPatients')
  })
  it('opens the registry of the department with every patient, no active filter', () => {
    const app = readSource('src/app/App.tsx')
    expect(app).toContain('<Route path="my-department/patients" element={gate(CAPABILITIES.VIEW_PATIENTS,<PatientsPage departmentMode/>)}/>')
    const page = readSource('src/features/patients/PatientsPage.tsx')
    expect(page).toContain("period:'all'})")
    expect(page).not.toContain("departmentMode?'90'")
  })
  it('lets the Link Nurse and the Department User read their department’s patients only', () => {
    const sql = readSource('supabase/migrations/20261231647300_department_staff_read_patients.sql')
    expect(sql).toContain("array['link_nurse', 'department_user']")
    expect(sql).toContain('private.current_user_department_scopes()')
    expect(sql).not.toMatch(/\b(drop|alter) policy\b/i)
  })
  it('sends the positives of «Το τμήμα μου» to the department’s patients', () => {
    expect(readSource('src/features/dashboard/DepartmentHome.tsx')).toContain("const DEPARTMENT_PATIENTS = '/my-department/patients'")
  })
})

describe('department new sample (owner 01/12/2026)', () => {
  it('opens the sample entry from «Ασθενείς» and returns there', () => {
    expect(readSource('src/features/patients/PatientsPage.tsx')).toContain("navigate('/laboratory?new=1')")
    const lab = readSource('src/features/laboratory/LaboratoryWorkspace.tsx')
    expect(lab).toContain("get('new') === '1'")
    expect(lab).toContain('navigate(-1)')
    expect(can(ROLES.DEPARTMENT_USER, CAPABILITIES.REQUEST_LAB_SAMPLES)).toBe(true)
  })
})
