import { describe, expect, it } from 'vitest'
import { roleMenuRows } from '../src/features/management/roleMenuView'
import { readSource } from './helpers/readSource'

// «Τι βλέπει» of a role (owner, 18/12/2026): the menu entries from the sidebar's own rules, each with its reach.
describe('what a role sees', () => {
  it('lists the menu of the role with its reach', () => {
    const nurse = roleMenuRows('link_nurse')
    expect(nurse.map(row => row.key)).toContain('departmentPatients')
    expect(nurse.map(row => row.key)).not.toContain('employees')
    expect(nurse.find(row => row.key === 'controls')?.reach).toBe('department')
    expect(nurse.find(row => row.key === 'library')?.reach).toBe('organization')
    expect(roleMenuRows('hospital_admin').find(row => row.key === 'surveillance')?.reach).toBe('organization')
    expect(roleMenuRows('staff_user').find(row => row.key === 'training')?.reach).toBe('self')
    expect(roleMenuRows('division_director').find(row => row.key === 'employees')?.reach).toBe('division')
    expect(roleMenuRows('laboratory_head').find(row => row.key === 'departmentSuppliers')?.reach).toBe('department')
  })
  it('is the first tab of the role record', () => {
    expect(readSource('src/features/management/ManagementRolesPanel.tsx')).toContain("tabs={[{id:'sees',label:en?'What it sees':'Τι βλέπει',icon:Eye,list:true}")
  })
})
