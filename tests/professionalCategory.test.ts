import { describe, expect, it } from 'vitest'
import { professionalCategoryOf } from '../src/core/staff/professionalCategory'
import { employeeWithinRoleScope } from '../src/core/permissions/roleUxPolicy'

describe('professional category (as private.employee_professional_category)', () => {
  it('reads the profession like the database', () => {
    expect(professionalCategoryOf('Νοσηλευτικό προσωπικό')).toBe('nursing')
    expect(professionalCategoryOf('ΝΟΣΗΛΕΥΤΡΙΑ ΤΕ')).toBe('nursing')
    expect(professionalCategoryOf('Μαία')).toBe('nursing')
    expect(professionalCategoryOf('Βοηθός νοσηλευτή')).toBe('nursing')
    expect(professionalCategoryOf('Ιατρικό προσωπικό', 'physician')).toBe('medical')
    expect(professionalCategoryOf('Επιμελητής Α')).toBe('medical')
    expect(professionalCategoryOf('Ιατρικό προσωπικό')).toBe('medical')
    expect(professionalCategoryOf('ΤΕΧΝ/ΓΟΣ ΙΑΤΡΙΚΩΝ ΟΡΓΑΝΩΝ')).not.toBe('medical')
    expect(professionalCategoryOf('Τεχνολόγος εργαστηρίων')).toBe('paramedical')
    expect(professionalCategoryOf('Ηλεκτρολόγος')).toBe('technical')
    expect(professionalCategoryOf('Διοικητικός υπάλληλος')).toBe('administrative')
    expect(professionalCategoryOf('Τραυματιοφορέας')).toBe('support')
    expect(professionalCategoryOf('')).toBeNull()
  })

  it('a previewed Division Director in the sample data sees only the division categories of its departments', () => {
    const membership = { previewDepartments: ['ΜΕΘ'], previewCategories: ['nursing'] }
    const scope = (record: Record<string, unknown>) => employeeWithinRoleScope({ role: 'division_director', membership, record })
    expect(scope({ department: 'ΜΕΘ', profession: 'Νοσηλευτικό προσωπικό' })).toBe(true)
    expect(scope({ department: 'ΜΕΘ', profession: 'Ιατρικό προσωπικό', staffCategory: 'physician' })).toBe(false)
    expect(scope({ department: 'Παθολογική', profession: 'Νοσηλευτικό προσωπικό' })).toBe(false)
  })
})
