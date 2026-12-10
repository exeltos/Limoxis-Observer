import { describe, expect, it } from 'vitest'
import { applyWorkplace, choiceLabel, choiceSlot, currentWorkplace, isLabRole, isSecondDepartmentRole, mainScopeOf, needsWorkplaceChoice, secondDepartmentRole, todayChoice, workplaceSlotName, type WorkplaceChoice, type WorkplaceState } from '../src/core/workplace/workplaceModel'
import { CAPABILITIES, ROLES, can } from '../src/core/permissions/roles'
import { uxPolicyFor } from '../src/core/permissions/roleUxPolicy'
import { SCOPES } from '../src/core/permissions/accessModel'
import type { Membership } from '../src/core/tenant/tenantTypes'

const TODAY = '2026-12-10'
const lab = { id: 'dep-lab', name: 'Εργαστήριο' }
const bloodBank = { id: 'dep-bb', name: 'Αιμοδοσία' }
const choice = (departmentId: string | null, workDate = TODAY, chosenAt = `${workDate}T06:00:00.000Z`, workplace: 'laboratory' | 'blood_bank' = departmentId === bloodBank.id ? 'blood_bank' : 'laboratory'): WorkplaceChoice => ({ id: `${departmentId}-${chosenAt}`, userId: 'u1', workplace, departmentId, chosenAt, workDate })
const state = (latest: WorkplaceChoice | null, extra: Partial<WorkplaceState> = {}): WorkplaceState => ({ hybrid: true, main: lab, second: bloodBank, latest, ...extra })
const membership: Membership = { id: 'm1', role: ROLES.LABORATORY, status: 'active', organization: { id: 'org', name: 'Νοσοκομείο' }, departmentIds: [lab.id, bloodBank.id], departmentNames: ['Εργαστήριο', 'Αιμοδοσία'], capabilities: [], customCapabilities: [], assignments: [] }

describe('second department: who can have one (owner 10/12/2026)', () => {
  it('the department roles and the two laboratory roles; nobody else', () => {
    for (const role of ['department_manager', 'department_user', 'link_nurse', 'laboratory', 'laboratory_head']) expect(isSecondDepartmentRole(role), role).toBe(true)
    for (const role of ['hospital_admin', 'infection_control_lead', 'quality_manager', 'pharmacy', null]) expect(isSecondDepartmentRole(role), String(role)).toBe(false)
    expect(isLabRole('laboratory_head')).toBe(true)
    expect(isLabRole(ROLES.DEPARTMENT_USER)).toBe(false)
  })
  it('the same role in both departments; the laboratory roles work there as department roles', () => {
    expect(secondDepartmentRole('department_manager')).toBe('department_manager')
    expect(secondDepartmentRole('department_user')).toBe('department_user')
    expect(secondDepartmentRole('link_nurse')).toBe('link_nurse')
    expect(secondDepartmentRole('laboratory_head')).toBe('department_manager')
    expect(secondDepartmentRole('laboratory')).toBe('department_user')
  })
})

describe('second department: the choice of the day', () => {
  it('is required for a user with a second department and no choice today', () => {
    expect(needsWorkplaceChoice(state(null), ROLES.LABORATORY, TODAY)).toBe(true)
    expect(needsWorkplaceChoice(state(null, { main: { id: 'icu', name: 'ΜΕΘ' }, second: { id: 'er', name: 'ΤΕΠ' } }), ROLES.DEPARTMENT_MANAGER, TODAY)).toBe(true)
    // Yesterday's shift does not count: a new day asks again.
    expect(needsWorkplaceChoice(state(choice(bloodBank.id, '2026-12-09')), ROLES.LABORATORY, TODAY)).toBe(true)
    expect(needsWorkplaceChoice(state(choice(lab.id)), ROLES.LABORATORY, TODAY)).toBe(false)
  })
  it('is not asked of a user without a second department or with a role outside a department', () => {
    expect(needsWorkplaceChoice(state(null, { hybrid: false }), ROLES.LABORATORY, TODAY)).toBe(false)
    expect(needsWorkplaceChoice(state(null, { second: null }), ROLES.LABORATORY, TODAY)).toBe(false)
    expect(needsWorkplaceChoice(state(null), ROLES.HOSPITAL_ADMIN, TODAY)).toBe(false)
  })
  it('a choice is matched by its department; old rows without one by the old value; a stale department asks again', () => {
    expect(choiceSlot(choice(bloodBank.id), state(null))).toBe('second')
    expect(choiceSlot(choice(lab.id), state(null))).toBe('main')
    expect(choiceSlot(choice(null, TODAY, `${TODAY}T06:00:00.000Z`, 'blood_bank'), state(null))).toBe('second')
    expect(choiceSlot(choice(null, TODAY, `${TODAY}T06:00:00.000Z`, 'laboratory'), state(null))).toBe('main')
    expect(choiceSlot(choice('dep-old'), state(null))).toBe(null)
    expect(needsWorkplaceChoice(state(choice('dep-old')), ROLES.LABORATORY, TODAY)).toBe(true)
  })
  it('a change during the shift is the latest choice of the day', () => {
    expect(currentWorkplace(state(choice(lab.id)), ROLES.LABORATORY, TODAY)).toBe('main')
    expect(currentWorkplace(state(choice(bloodBank.id, TODAY, `${TODAY}T10:30:00.000Z`)), ROLES.LABORATORY, TODAY)).toBe('second')
    expect(todayChoice(choice(lab.id), '2026-12-11')).toBe(null)
  })
})

describe('second department: effective scope', () => {
  it('a laboratory user in the second department works as its Department User only', () => {
    const { role, membership: scoped } = applyWorkplace(membership, ROLES.LABORATORY, 'second', state(null))
    expect(role).toBe(ROLES.DEPARTMENT_USER)
    expect(scoped?.departmentIds).toEqual([bloodBank.id])
    expect(scoped?.departmentName).toBe('Αιμοδοσία')
    expect(scoped?.workplace).toBe('second')
    expect(uxPolicyFor(role).scope).toBe(SCOPES.DEPARTMENT)
    expect(can(role, CAPABILITIES.EXECUTE_CONTROL)).toBe(true)
    expect(can(role, CAPABILITIES.MANAGE_LAB_SAMPLES)).toBe(false)
  })
  it('the Laboratory head works in the second department as its Department Manager', () => {
    const { role, membership: scoped } = applyWorkplace({ ...membership, role: ROLES.LABORATORY_HEAD }, ROLES.LABORATORY_HEAD, 'second', state(null))
    expect(role).toBe(ROLES.DEPARTMENT_MANAGER)
    expect(scoped?.departmentIds).toEqual([bloodBank.id])
    expect(can(role, CAPABILITIES.EDIT_CONTROL_DEFINITION)).toBe(true)
    expect(can(role, CAPABILITIES.VIEW_STAFF)).toBe(true)
    expect(applyWorkplace({ ...membership, role: ROLES.LABORATORY_HEAD }, ROLES.LABORATORY_HEAD, 'main', state(null)).role).toBe(ROLES.LABORATORY_HEAD)
  })
  it('in the main department the laboratory keeps its role, without the second department in scope', () => {
    const { role, membership: scoped } = applyWorkplace(membership, ROLES.LABORATORY, 'main', state(null))
    expect(role).toBe(ROLES.LABORATORY)
    expect(scoped?.departmentIds).toEqual([lab.id])
    expect(scoped?.departmentNames).toEqual(['Εργαστήριο'])
  })
  it('a Department Manager stays Manager in both departments, with the scope of the day', () => {
    const icu = { id: 'icu', name: 'ΜΕΘ' }, er = { id: 'er', name: 'ΤΕΠ', dialysis: false }
    const manager: Membership = { ...membership, role: ROLES.DEPARTMENT_MANAGER, departmentIds: [icu.id, er.id], departmentId: icu.id, departmentName: 'ΜΕΘ', departmentNames: ['ΜΕΘ', 'ΤΕΠ'] }
    const second = applyWorkplace(manager, ROLES.DEPARTMENT_MANAGER, 'second', { main: icu, second: er })
    expect(second.role).toBe(ROLES.DEPARTMENT_MANAGER)
    expect(second.membership?.departmentIds).toEqual(['er'])
    expect(second.membership?.departmentName).toBe('ΤΕΠ')
    const main = applyWorkplace(manager, ROLES.DEPARTMENT_MANAGER, 'main', { main: icu, second: er })
    expect(main.role).toBe(ROLES.DEPARTMENT_MANAGER)
    expect(main.membership?.departmentIds).toEqual(['icu'])
    expect(main.membership?.departmentNames).toEqual(['ΜΕΘ'])
  })
  it('in the sample hospital the department is chosen by name', () => {
    const { membership: scoped } = applyWorkplace({ ...membership, departmentIds: [] }, ROLES.LABORATORY, 'second', { main: lab, second: { id: 'Αιμοδοσία', name: 'Αιμοδοσία' } }, { sample: true })
    expect(scoped?.previewDepartment).toBe('Αιμοδοσία')
    expect(scoped?.departmentIds).toEqual([])
  })
  it('changes nothing without a choice, a second department or a department role', () => {
    expect(applyWorkplace(membership, ROLES.LABORATORY, null, state(null)).role).toBe(ROLES.LABORATORY)
    expect(applyWorkplace(membership, ROLES.LABORATORY, 'second', { main: lab, second: null }).role).toBe(ROLES.LABORATORY)
    expect(applyWorkplace(membership, ROLES.HOSPITAL_ADMIN, 'second', state(null)).role).toBe(ROLES.HOSPITAL_ADMIN)
  })
})

describe('second department: names', () => {
  it('the gate and the menu name the two departments; a laboratory without a department is «Εργαστήριο»', () => {
    expect(workplaceSlotName({ mainName: 'ΜΕΘ', secondName: 'ΤΕΠ', role: 'department_user' }, 'second', false)).toBe('ΤΕΠ')
    expect(workplaceSlotName({ mainName: 'ΜΕΘ', secondName: 'ΤΕΠ', role: 'department_user' }, 'main', false)).toBe('ΜΕΘ')
    expect(workplaceSlotName({ mainName: '', secondName: 'Αιμοδοσία', role: 'laboratory' }, 'main', false)).toBe('Εργαστήριο')
    expect(workplaceSlotName({ mainName: '', secondName: 'Αιμοδοσία', role: 'laboratory' }, 'main', true)).toBe('Laboratory')
  })
  it('the history shows the department name; old rows the old place', () => {
    expect(choiceLabel({ ...choice(bloodBank.id), departmentName: 'Αιμοδοσία' }, false)).toBe('Αιμοδοσία')
    expect(choiceLabel(choice(null, TODAY, `${TODAY}T06:00:00.000Z`, 'laboratory'), false)).toBe('Κεντρικά εργαστήρια')
    expect(choiceLabel(choice(null, TODAY, `${TODAY}T06:00:00.000Z`, 'blood_bank'), true)).toBe('Blood bank')
  })
  it('the user list shows the main department, not the second', () => {
    const rows = [{ department_id: 'bb', department_name: 'Αιμοδοσία' }, { department_id: 'lab', department_name: 'Εργαστήριο' }]
    expect(mainScopeOf(rows, 'bb')?.department_name).toBe('Εργαστήριο')
    expect(mainScopeOf(rows, null)?.department_name).toBe('Αιμοδοσία')
    expect(mainScopeOf([{ department_id: 'bb' }], 'bb')?.department_id).toBe('bb')
  })
})
