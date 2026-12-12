// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { LanguageProvider } from '../src/core/i18n/LanguageContext'
import { readSource } from './helpers/readSource'

const service = vi.hoisted(() => ({ setMemberSecondDepartment: vi.fn(async () => {}), second: new Map<string, { id: string, name: string }>() }))
vi.mock('../src/core/workplace/workplaceService', () => ({
  loadLaboratoryDepartment: vi.fn(async () => ({ id: 'LAB', name: 'Εργαστήριο' })),
  loadSecondDepartments: vi.fn(async () => service.second),
  loadWorkplaceHistory: vi.fn(async () => []),
  setMemberSecondDepartment: service.setMemberSecondDepartment,
}))
vi.mock('../src/features/quality/resources/supplierRenewalService', () => ({
  loadSupplierRenewalSender: vi.fn(async () => true),
  setSupplierRenewalSender: vi.fn(async () => {}),
}))

import { HybridStaffField, SECOND_DEPARTMENT_PENDING, saveMemberSecondDepartment, secondDepartmentDraftValid } from '../src/features/workplace/HybridStaffField'
import { SupplierRenewalSenderField } from '../src/features/quality/resources/SupplierRenewalSenderField'
import { UserAccessView } from '../src/features/management/ManagementUsersPanel'
import { useLanguage } from '../src/core/i18n/LanguageContext'
import { TenantContext } from '../src/core/tenant/TenantContext'
import { FeedbackProvider } from '../src/core/feedback/FeedbackContext'
import { MemoryRouter } from 'react-router-dom'
import { useTickDraft } from '../src/features/management/useTickDraft'

afterEach(() => { cleanup(); service.setMemberSecondDepartment.mockClear(); service.second = new Map() })

const DEPARTMENTS = [{ id: 'LAB', name: 'Εργαστήριο' }, { id: 'BB', name: 'Αιμοδοσία' }, { id: 'ICU', name: 'ΜΕΘ' }]
const field = (props: Partial<Parameters<typeof HybridStaffField>[0]> = {}) => render(<LanguageProvider><HybridStaffField organizationId="ORG" membershipId="M1" userId="U1" role="laboratory" mainDepartmentId="LAB" departments={DEPARTMENTS} isDemo={false} {...props}/></LanguageProvider>)
const box = () => screen.getByRole('checkbox', { name: /Εργάζεται και σε δεύτερο τμήμα/ })

describe('«Εργάζεται και σε δεύτερο τμήμα» is part of the card’s form (owner 10/12/2026)', () => {
  it('the tick and the department change only the draft: nothing is saved until «Αποθήκευση»', async () => {
    const onChange = vi.fn(), onLoaded = vi.fn()
    field({ onChange, onLoaded })
    await waitFor(() => expect(onLoaded).toHaveBeenCalledWith(''))
    await waitFor(() => expect(box()).toBeEnabled())
    fireEvent.click(box())
    expect(onChange).toHaveBeenCalledWith(SECOND_DEPARTMENT_PENDING)
    expect(service.setMemberSecondDepartment).not.toHaveBeenCalled()
  })
  it('ticked, the «Δεύτερο τμήμα» lists every department except the main one', async () => {
    const onChange = vi.fn()
    field({ onChange, value: SECOND_DEPARTMENT_PENDING })
    const select = await screen.findByRole('combobox', { name: 'Δεύτερο τμήμα' })
    expect([...(select as HTMLSelectElement).options].map(option => option.value)).toEqual(['', 'BB', 'ICU'])
    fireEvent.change(select, { target: { value: 'ICU' } })
    expect(onChange).toHaveBeenCalledWith('ICU')
  })
  it('is locked until «Επεξεργασία» and shows the draft', async () => {
    const onLoaded = vi.fn()
    field({ onChange: vi.fn(), onLoaded, disabled: true, value: 'BB' })
    await waitFor(() => expect(onLoaded).toHaveBeenCalled())
    expect(box()).toBeDisabled()
    expect(box()).toBeChecked()
    expect(screen.getByRole('combobox', { name: 'Δεύτερο τμήμα' })).toBeDisabled()
  })
  it('in view the value is text: «✓ Δεύτερο τμήμα: …» or «Όχι», without a tick box', async () => {
    service.second = new Map([['M1', { id: 'BB', name: 'Αιμοδοσία' }]])
    field({ view: true, onChange: vi.fn() })
    expect(await screen.findByText('Δεύτερο τμήμα: Αιμοδοσία')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
    cleanup(); service.second = new Map()
    field({ view: true, onChange: vi.fn() })
    expect(await screen.findByText('Όχι')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
  it('«Μπορεί να στέλνει αιτήματα ανανέωσης» in view is text too', async () => {
    render(<LanguageProvider><SupplierRenewalSenderField membershipId="M1" view onChange={vi.fn()}/></LanguageProvider>)
    expect(await screen.findByText('Μπορεί να στέλνει αιτήματα ανανέωσης')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
  it('the same role in both departments; the Laboratory head as Head of the department', async () => {
    field({ role: 'laboratory_head', onChange: vi.fn() })
    expect(await screen.findByText(/και στα δύο ως «Προϊστάμενος Τμήματος»/)).toBeInTheDocument()
    cleanup()
    field({ role: 'department_user', mainDepartmentId: 'ICU', onChange: vi.fn() })
    expect(await screen.findByText(/και στα δύο ως «Χρήστης Τμήματος»/)).toBeInTheDocument()
  })
  it('a draft is saved only with a department other than the main one', () => {
    expect(secondDepartmentDraftValid(SECOND_DEPARTMENT_PENDING, 'LAB')).toBe(false)
    expect(secondDepartmentDraftValid('LAB', 'LAB')).toBe(false)
    expect(secondDepartmentDraftValid('BB', 'LAB')).toBe(true)
    expect(secondDepartmentDraftValid('', 'LAB')).toBe(true)
    expect(secondDepartmentDraftValid(null, 'LAB')).toBe(true)
  })
  it('saveMemberSecondDepartment calls set_member_second_department and turns its codes into text', async () => {
    await saveMemberSecondDepartment('ORG', 'M1', 'BB')
    expect(service.setMemberSecondDepartment).toHaveBeenCalledWith('ORG', 'M1', 'BB', { isDemo: false })
    await saveMemberSecondDepartment('ORG', 'M1', '')
    expect(service.setMemberSecondDepartment).toHaveBeenLastCalledWith('ORG', 'M1', null, { isDemo: false })
    service.setMemberSecondDepartment.mockRejectedValueOnce(new Error('SAME_AS_MAIN_DEPARTMENT'))
    await expect(saveMemberSecondDepartment('ORG', 'M1', 'LAB')).rejects.toThrow('Το δεύτερο τμήμα πρέπει να είναι άλλο από το κύριο τμήμα.')
    service.setMemberSecondDepartment.mockRejectedValueOnce(new Error('NOT_DEPARTMENT_ROLE'))
    await expect(saveMemberSecondDepartment('ORG', 'M1', 'BB')).rejects.toThrow('Σε δεύτερο τμήμα μπορεί να εργάζεται μόνο ρόλος τμήματος.')
  })
})

describe('useTickDraft', () => {
  it('a change differs from the saved value until it is reset or reloaded', () => {
    const { result } = renderHook(() => useTickDraft())
    act(() => result.current.onLoaded(false))
    expect(result.current.changed).toBe(false)
    act(() => result.current.onChange(true))
    expect(result.current.changed).toBe(true)
    act(() => result.current.reset())
    expect(result.current.value).toBe(null)
    expect(result.current.changed).toBe(false)
    act(() => result.current.onChange(true))
    act(() => result.current.onLoaded(true))
    expect(result.current.changed).toBe(false)
  })
})

function AccessCard(props: { addons?: string[] }) {
  const { t } = useLanguage()
  return <UserAccessView user={{ id: 'M1', userId: 'U1', role: 'laboratory_head', status: 'active', name: 'Εργαστήριο Demo', username: 'demo.lab', screenGuides: 'off' }} t={t} busy={false} organizationId="ORG" canEditAddons addons={props.addons ?? ['infection_link']} onBack={() => {}} onAction={async () => {}} />
}
const card = (addons?: string[]) => render(<MemoryRouter><LanguageProvider><FeedbackProvider><TenantContext.Provider value={{ isDemo: false } as unknown as NonNullable<Parameters<typeof TenantContext.Provider>[0]['value']>}><AccessCard addons={addons} /></TenantContext.Provider></FeedbackProvider></LanguageProvider></MemoryRouter>)

describe('the locked «Πρόσβαση» card shows its values as text (owner 10/12/2026)', () => {
  it('role, screen guides and the ticked extra roles as text; no select, no tick box', async () => {
    card()
    expect(await screen.findByText('Όχι', { selector: 'dd' })).toBeInTheDocument()
    // The Laboratory head shows as «Προϊστάμενος Τμήματος» of the Laboratory department (owner 10/12/2026).
    expect(screen.getByText('Προϊστάμενος Τμήματος')).toBeInTheDocument()
    expect(screen.queryByText('Προϊστάμενος εργαστηρίου')).toBeNull()
    expect(screen.getByText('Σύνδεσμος λοιμώξεων')).toBeInTheDocument()
    expect(screen.queryByText('Σύνδεσμος ποιότητας')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull())
  })
  it('no extra role reads «Κανένας»', () => {
    card([])
    expect(screen.getByText('Κανένας')).toBeInTheDocument()
  })
  it('«Επεξεργασία» brings back the select and the tick boxes', async () => {
    card()
    fireEvent.click(screen.getAllByRole('button', { name: 'Ενέργειες εγγραφής' })[0])
    fireEvent.click(screen.getByRole('menuitem', { name: /Επεξεργασία/ }))
    expect(screen.getAllByRole('combobox').length).toBeGreaterThan(0)
    expect(screen.getByRole('checkbox', { name: /Σύνδεσμος λοιμώξεων/ })).toBeChecked()
    expect(await screen.findByRole('checkbox', { name: /Εργάζεται και σε δεύτερο τμήμα/ })).toBeInTheDocument()
  })
})

describe('the user’s «Πρόσβαση» card opens locked', () => {
  it('Management › Users: «⋯ › Επεξεργασία», then «Ακύρωση»/«Αποθήκευση»; the ticks are saved with the rest', () => {
    const panel = readSource('src/features/management/ManagementUsersPanel.tsx')
    expect(panel).toContain("{!editing&&<Button recordMenu variant=\"secondary\" onClick={()=>setEditing(true)}><Pencil size={15}/>{tx('Επεξεργασία','Edit')}</Button>}")
    expect(panel).toContain('footer={!readOnly&&editing&&')
    expect(panel).toContain('onClick={cancel}')
    expect(panel).toContain('locked=!editing||busy||saving')
    expect(panel).toContain('await saveMemberSecondDepartment(')
    expect(panel).toContain('await saveSupplierRenewalSender(')
    expect(panel).toContain('||hybridChanged||renewalChanged)')
  })
  it('the Platform Owner’s organization user record: «Επεξεργασία» in the «⋯», the ticks locked until then', () => {
    const record = readSource('src/features/platform/PlatformOrganizationUserRecord.tsx')
    expect(record).toContain("id: 'edit',")
    expect(record).toContain('disabled={working || tickSaving || !userEditing}')
    expect(record).toContain('view={!userEditing}')
    expect(record).toContain('await saveMemberSecondDepartment(')
    expect(record).toContain('await saveSupplierRenewalSender(')
    expect(record).not.toContain('<Button variant="secondary" onClick={() => setUserEditing(true)}>')
  })
  it('no tick of the card saves on its own', () => {
    expect(readSource('src/features/workplace/HybridStaffField.tsx').split('export const secondDepartmentDraftValid')[0]).not.toContain('setMemberSecondDepartment(')
    expect(readSource('src/features/quality/resources/SupplierRenewalSenderField.tsx')).not.toContain('async function change(')
    expect(readSource('src/features/workplace/HybridStaffField.tsx')).not.toContain('async function change(')
  })
})
