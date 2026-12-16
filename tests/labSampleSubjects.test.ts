import { describe, expect, it } from 'vitest'
import { labSampleSubjects } from '../src/features/laboratory/labRolePolicy'
import { readSource } from './helpers/readSource'

// «Καταχώριση δείγματος» (owner, 15/12/2026): departments register patient samples only; employee and environment
// samples are the laboratory's and Infection Control's.
describe('who registers which sample', () => {
  it('gives the departments the patient only', () => {
    expect(labSampleSubjects({ role: 'department_user', canManage: false, canRequest: true, labProposer: false })).toEqual(['patient'])
    expect(labSampleSubjects({ role: 'link_nurse', canManage: false, canRequest: true, labProposer: false })).toEqual(['patient'])
  })
  it('gives the laboratory and Infection Control the employee and the environment', () => {
    expect(labSampleSubjects({ role: 'laboratory', canManage: true, canRequest: false, labProposer: true })).toEqual(['employee', 'environment'])
    expect(labSampleSubjects({ role: 'infection_control_lead', canManage: false, canRequest: false, labProposer: false })).toEqual(['employee', 'environment'])
    expect(labSampleSubjects({ role: 'infection_control_member', canManage: false, canRequest: false, labProposer: false })).toEqual(['employee', 'environment'])
  })
  it('gives the platform owner all three and the others nothing', () => {
    expect(labSampleSubjects({ role: 'platform_owner', canManage: true, canRequest: false, labProposer: false })).toEqual(['patient', 'employee', 'environment'])
    expect(labSampleSubjects({ role: 'hospital_admin', canManage: false, canRequest: false, labProposer: false })).toEqual([])
  })
  it('keeps the same rule in the database, with new policies only', () => {
    const sql = readSource('supabase/migrations/20261231701700_lab_sample_subject_roles.sql')
    expect(sql).toContain('create policy laboratory_samples_subject_roles on public.laboratory_samples as restrictive for insert')
    expect(sql).toContain("subject_type not in ('employee', 'employee_batch', 'environment')")
    expect(sql).toContain('create policy laboratory_samples_insert_infection_control')
    expect(sql).not.toMatch(/\b(drop|revoke|alter policy)\b/i)
  })
})
