import { describe, expect, it } from 'vitest'
import { patientStaysEnabled } from '../src/core/tenant/menuFlags'
import { samplesOfPatient } from '../src/features/surveillance/patientRecordScope'
import { readSource } from './helpers/readSource'

describe('«Εισιτήρια και εξιτήρια ασθενών» per hospital', () => {
  it('is on unless the hospital turned it off', () => {
    expect(patientStaysEnabled({ patient_stays_enabled: true })).toBe(true)
    expect(patientStaysEnabled({ patient_stays_enabled: false })).toBe(false)
    expect(patientStaysEnabled(null)).toBe(true)
  })

  it('is set by the hospital admin, with the audit log, and its revoke is left to the owner', () => {
    const sql = readSource('supabase/migrations/20261231701400_organization_patient_stays_switch.sql')
    expect(sql).toContain('add column if not exists patient_stays_enabled boolean not null default true')
    expect(sql).toContain('public.is_org_admin(p_organization_id)')
    expect(sql).toContain("'field', 'patient_stays_enabled'")
    expect(sql).toMatch(/patient_last_samples[\s\S]*security invoker/)
    expect(readSource('src/core/tenant/tenantService.ts')).toContain('rosters_enabled, patient_stays_enabled)')
    expect(readSource('src/features/management/SecurityPanel.tsx')).toContain("rpc('set_organization_patient_stays'")
  })

  it('off: no admission date asked, the list shows the last sample, the record is not split and has no discharge', () => {
    const page = readSource('src/features/patients/PatientsPage.tsx')
    expect(page).toContain("!editing&&askAdmission&&{key:'admissionDate'")
    expect(page).toContain("admissionDate:draft.admissionDate||(editing?'':hospitalToday())")
    expect(page).toContain("t(staysOn?'admissionDate':'patientsColumnLastSample')")
    const record = readSource('src/features/surveillance/PatientClinicalCanonicalPage.tsx')
    expect(record).toContain('patientMode && patient && staysOn ? (')
    expect(record).toContain('samplesOfPatient((laboratory.rows || []) as LabRow[], patient, { episodes })')
    expect(readSource('src/features/surveillance/ClinicalAdmissionDialogs.tsx')).toContain('...(staysOn ? [{')
  })

  it('lists every sample of the patient together, newest first', () => {
    const patient = { id: 'P1', recordId: 'REC-1' }
    const rows = [
      { id: 'A', patientRecordId: 'REC-1', collectedAt: '2026-02-21' },
      { id: 'B', patientRecordId: 'REC-1', collectedAt: '2026-12-12' },
      { id: 'C', patientRecordId: 'REC-2', collectedAt: '2026-12-13' },
    ]
    expect(samplesOfPatient(rows, patient).map(sample => sample.id)).toEqual(['B', 'A'])
  })
})

describe('«Βαθμολογίες» in the patients list', () => {
  it('shows the scores only for a patient in hospital now (owner, 16/12/2026)', () => {
    const page = readSource('src/features/patients/PatientsPage.tsx')
    expect(page).toContain("const scoresShown=(p: Patient,staysOn: boolean)=>!staysOn||effectiveStatus(p)==='active'")
    expect(page).toContain('{scoresShown(patient,staysOn)&&<ClinicalRiskText')
  })
})

describe('«Τμήμα» in the patients list', () => {
  it('is left out when every patient one can see is of the same department (owner, 16/12/2026)', () => {
    const page = readSource('src/features/patients/PatientsPage.tsx')
    expect(page).toContain("...(oneDepartment?[]:[{key:'department',label:t('department'),sortable:true}])")
    expect(page).toContain("{!oneDepartment&&<td>{language==='el'?patient.department:patient.departmentEn}</td>}")
  })
})
