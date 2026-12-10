import { describe, expect, it } from 'vitest'
import { applyWorkplace, currentWorkplace, isLabRole, needsWorkplaceChoice, onDutyByWorkplace, readsWorkplaces, todayChoice, workplaceLabel, workplaceOfViewer, type WorkplaceChoice, type WorkplaceState } from '../src/core/workplace/workplaceModel'
import { CAPABILITIES, ROLES, can } from '../src/core/permissions/roles'
import { uxPolicyFor } from '../src/core/permissions/roleUxPolicy'
import { SCOPES } from '../src/core/permissions/accessModel'
import type { Membership } from '../src/core/tenant/tenantTypes'

const TODAY = '2026-12-10'
const bloodBank = { id: 'dep-bb', name: 'Αιμοδοσία' }
const choice = (workplace: 'laboratory' | 'blood_bank', workDate = TODAY, chosenAt = `${workDate}T06:00:00.000Z`, userId = 'u1', name = ''): WorkplaceChoice => ({ id: `${userId}-${chosenAt}`, userId, workplace, departmentId: workplace === 'blood_bank' ? bloodBank.id : null, chosenAt, workDate, name })
const state = (latest: WorkplaceChoice | null, extra: Partial<WorkplaceState> = {}): WorkplaceState => ({ hybrid: true, bloodBank, latest, ...extra })
const membership: Membership = { id: 'm1', role: ROLES.LABORATORY, status: 'active', organization: { id: 'org', name: 'Νοσοκομείο' }, departmentIds: ['dep-lab', bloodBank.id], departmentNames: ['Εργαστήριο', 'Αιμοδοσία'], capabilities: [], customCapabilities: [], assignments: [] }

describe('hybrid staff: laboratory roles', () => {
  it('treats the laboratory role and the coming laboratory head as lab roles', () => {
    expect(isLabRole('laboratory')).toBe(true)
    expect(isLabRole('laboratory_head')).toBe(true)
    expect(isLabRole(ROLES.DEPARTMENT_USER)).toBe(false)
    expect(isLabRole(null)).toBe(false)
  })
})

describe('hybrid staff: the choice of the day', () => {
  it('is required for a hybrid lab user with a Blood bank and no choice today', () => {
    expect(needsWorkplaceChoice(state(null), ROLES.LABORATORY, TODAY)).toBe(true)
    // Yesterday's shift does not count: a new day asks again.
    expect(needsWorkplaceChoice(state(choice('blood_bank', '2026-12-09')), ROLES.LABORATORY, TODAY)).toBe(true)
    expect(needsWorkplaceChoice(state(choice('laboratory')), ROLES.LABORATORY, TODAY)).toBe(false)
    expect(needsWorkplaceChoice(state(null), 'laboratory_head', TODAY)).toBe(true)
  })
  it('is not asked of a user who is not hybrid, not a lab role, or without a Blood bank', () => {
    expect(needsWorkplaceChoice(state(null, { hybrid: false }), ROLES.LABORATORY, TODAY)).toBe(false)
    expect(needsWorkplaceChoice(state(null), ROLES.DEPARTMENT_USER, TODAY)).toBe(false)
    expect(needsWorkplaceChoice(state(null, { bloodBank: null }), ROLES.LABORATORY, TODAY)).toBe(false)
  })
  it('a change during the shift is the latest choice of the day', () => {
    const morning = choice('laboratory', TODAY, `${TODAY}T05:00:00.000Z`)
    const noon = choice('blood_bank', TODAY, `${TODAY}T10:30:00.000Z`)
    expect(currentWorkplace(state(morning), ROLES.LABORATORY, TODAY)).toBe('laboratory')
    expect(currentWorkplace(state(noon), ROLES.LABORATORY, TODAY)).toBe('blood_bank')
    expect(todayChoice(noon, '2026-12-11')).toBe(null)
  })
})

describe('hybrid staff: effective scope', () => {
  it('in the Blood bank the user works as a Department User of the Blood bank only', () => {
    const { role, membership: scoped } = applyWorkplace(membership, ROLES.LABORATORY, 'blood_bank', bloodBank)
    expect(role).toBe(ROLES.DEPARTMENT_USER)
    expect(scoped?.role).toBe(ROLES.DEPARTMENT_USER)
    expect(scoped?.departmentIds).toEqual([bloodBank.id])
    expect(scoped?.departmentName).toBe('Αιμοδοσία')
    expect(scoped?.workplace).toBe('blood_bank')
    expect(uxPolicyFor(role).scope).toBe(SCOPES.DEPARTMENT)
    // The department's checks, not the laboratory's work.
    expect(can(role, CAPABILITIES.VIEW_CONTROLS)).toBe(true)
    expect(can(role, CAPABILITIES.EXECUTE_CONTROL)).toBe(true)
    expect(can(role, CAPABILITIES.MANAGE_LAB_SAMPLES)).toBe(false)
    expect(can(role, CAPABILITIES.VALIDATE_LAB_RESULTS)).toBe(false)
  })
  it('in the sample hospital the Blood bank is the department by name', () => {
    const { membership: scoped } = applyWorkplace({ ...membership, departmentIds: [] }, ROLES.LABORATORY, 'blood_bank', { id: 'Αιμοδοσία', name: 'Αιμοδοσία' }, { sample: true })
    expect(scoped?.previewDepartment).toBe('Αιμοδοσία')
    expect(scoped?.departmentIds).toEqual([])
  })
  it('in Central laboratories the user keeps the lab role, without the Blood bank in scope', () => {
    const { role, membership: scoped } = applyWorkplace(membership, ROLES.LABORATORY, 'laboratory', bloodBank)
    expect(role).toBe(ROLES.LABORATORY)
    expect(scoped?.departmentIds).toEqual(['dep-lab'])
    expect(scoped?.departmentNames).toEqual(['Εργαστήριο'])
    expect(can(role, CAPABILITIES.MANAGE_LAB_SAMPLES)).toBe(true)
  })
  it('changes nothing without a choice, a Blood bank or a lab role', () => {
    expect(applyWorkplace(membership, ROLES.LABORATORY, null, bloodBank).role).toBe(ROLES.LABORATORY)
    expect(applyWorkplace(membership, ROLES.LABORATORY, 'blood_bank', null).role).toBe(ROLES.LABORATORY)
    expect(applyWorkplace(membership, ROLES.HOSPITAL_ADMIN, 'blood_bank', bloodBank).role).toBe(ROLES.HOSPITAL_ADMIN)
  })
})

describe('hybrid staff: on duty today', () => {
  it('lists each user once, in the place of their latest choice today', () => {
    const rows = [
      choice('laboratory', TODAY, `${TODAY}T05:00:00.000Z`, 'u1', 'Άννα'),
      choice('blood_bank', TODAY, `${TODAY}T09:00:00.000Z`, 'u1', 'Άννα'),
      choice('laboratory', TODAY, `${TODAY}T05:10:00.000Z`, 'u2', 'Βασίλης'),
      choice('blood_bank', '2026-12-09', '2026-12-09T05:00:00.000Z', 'u3', 'Γιώργος'),
    ]
    const onDuty = onDutyByWorkplace(rows, TODAY)
    expect(onDuty.blood_bank.map(row => row.name)).toEqual(['Άννα'])
    expect(onDuty.laboratory.map(row => row.name)).toEqual(['Βασίλης'])
  })
  it('shows each viewer their own place, the management both', () => {
    expect(workplaceOfViewer({ departmentIds: [bloodBank.id], departmentNames: [] }, ROLES.DEPARTMENT_MANAGER, bloodBank)).toBe('blood_bank')
    expect(workplaceOfViewer({ departmentIds: [], departmentNames: [] }, ROLES.LABORATORY, bloodBank)).toBe('laboratory')
    expect(workplaceOfViewer({ departmentIds: [], departmentNames: [], workplace: 'blood_bank' }, ROLES.DEPARTMENT_USER, bloodBank)).toBe('blood_bank')
    expect(workplaceOfViewer({ departmentIds: ['dep-icu'], departmentNames: [] }, ROLES.HOSPITAL_ADMIN, bloodBank)).toBe(null)
    expect(readsWorkplaces(ROLES.HOSPITAL_ADMIN)).toBe(true)
    expect(readsWorkplaces('laboratory_head')).toBe(true)
    expect(readsWorkplaces(ROLES.DEPARTMENT_USER)).toBe(false)
  })
  it('names the two places in Greek and English', () => {
    expect(workplaceLabel('laboratory', false)).toBe('Κεντρικά εργαστήρια')
    expect(workplaceLabel('blood_bank', false)).toBe('Αιμοδοσία')
    expect(workplaceLabel('laboratory', true)).toBe('Central laboratories')
    expect(workplaceLabel('blood_bank', true)).toBe('Blood bank')
  })
})
