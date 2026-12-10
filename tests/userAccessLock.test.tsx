// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { LanguageProvider } from '../src/core/i18n/LanguageContext'
import { readSource } from './helpers/readSource'

const service = vi.hoisted(() => ({ setMemberHybrid: vi.fn(async () => {}), hybrid: new Set<string>() }))
vi.mock('../src/core/workplace/workplaceService', () => ({
  loadBloodBankDepartment: vi.fn(async () => ({ id: 'BB', name: 'Αιμοδοσία' })),
  loadHybridMembers: vi.fn(async () => service.hybrid),
  loadWorkplaceHistory: vi.fn(async () => []),
  setMemberHybrid: service.setMemberHybrid,
}))

import { HybridStaffField, saveMemberHybrid } from '../src/features/workplace/HybridStaffField'
import { useTickDraft } from '../src/features/management/useTickDraft'

afterEach(() => { cleanup(); service.setMemberHybrid.mockClear(); service.hybrid = new Set() })

const field = (props: Partial<Parameters<typeof HybridStaffField>[0]> = {}) => render(<LanguageProvider><HybridStaffField organizationId="ORG" membershipId="M1" userId="U1" role="laboratory" isDemo={false} {...props}/></LanguageProvider>)
const box = () => screen.getByRole('checkbox', { name: /Υβριδικός εργαζόμενος/ })

describe('«Υβριδικός εργαζόμενος» is part of the card’s form (owner 10/12/2026)', () => {
  it('the tick changes only the draft: nothing is saved until «Αποθήκευση»', async () => {
    const onChange = vi.fn(), onLoaded = vi.fn()
    field({ onChange, onLoaded })
    await waitFor(() => expect(onLoaded).toHaveBeenCalledWith(false))
    await waitFor(() => expect(box()).toBeEnabled())
    fireEvent.click(box())
    expect(onChange).toHaveBeenCalledWith(true)
    expect(service.setMemberHybrid).not.toHaveBeenCalled()
  })
  it('is locked until «Επεξεργασία» and shows the draft', async () => {
    const onLoaded = vi.fn()
    field({ onChange: vi.fn(), onLoaded, disabled: true, value: true })
    await waitFor(() => expect(onLoaded).toHaveBeenCalled())
    expect(box()).toBeDisabled()
    expect(box()).toBeChecked()
  })
  it('the Laboratory head works in the Blood bank as Head of the department', async () => {
    field({ role: 'laboratory_head', onChange: vi.fn() })
    expect(await screen.findByText(/ως Προϊστάμενος του τμήματος «Αιμοδοσία»/)).toBeInTheDocument()
    cleanup()
    field({ role: 'laboratory', onChange: vi.fn() })
    expect(await screen.findByText(/ως χρήστης του τμήματος «Αιμοδοσία»/)).toBeInTheDocument()
  })
  it('saveMemberHybrid calls set_member_hybrid and turns its codes into text', async () => {
    await saveMemberHybrid('ORG', 'M1', true)
    expect(service.setMemberHybrid).toHaveBeenCalledWith('ORG', 'M1', true, { isDemo: false })
    service.setMemberHybrid.mockRejectedValueOnce(new Error('NOT_LABORATORY_ROLE'))
    await expect(saveMemberHybrid('ORG', 'M1', true)).rejects.toThrow('Υβριδικοί μπορούν να είναι μόνο χρήστες με ρόλο εργαστηρίου.')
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

describe('the user’s «Πρόσβαση» card opens locked', () => {
  it('Management › Users: «⋯ › Επεξεργασία», then «Ακύρωση»/«Αποθήκευση»; the ticks are saved with the rest', () => {
    const panel = readSource('src/features/management/ManagementUsersPanel.tsx')
    expect(panel).toContain("{!editing&&<Button recordMenu variant=\"secondary\" onClick={()=>setEditing(true)}><Pencil size={15}/>{tx('Επεξεργασία','Edit')}</Button>}")
    expect(panel).toContain('footer={!readOnly&&editing&&')
    expect(panel).toContain('onClick={cancel}')
    expect(panel).toContain('locked=!editing||busy||saving')
    expect(panel).toContain('await saveMemberHybrid(')
    expect(panel).toContain('await saveSupplierRenewalSender(')
    expect(panel).toContain('||hybridChanged||renewalChanged)')
  })
  it('the Platform Owner’s organization user record: «Επεξεργασία» in the «⋯», the ticks locked until then', () => {
    const record = readSource('src/features/platform/PlatformOrganizationUserRecord.tsx')
    expect(record).toContain("id: 'edit',")
    expect(record).toContain('disabled={working || tickSaving || !userEditing}')
    expect(record).toContain('await saveMemberHybrid(')
    expect(record).toContain('await saveSupplierRenewalSender(')
    expect(record).not.toContain('<Button variant="secondary" onClick={() => setUserEditing(true)}>')
  })
  it('no tick of the card saves on its own', () => {
    expect(readSource('src/features/workplace/HybridStaffField.tsx')).not.toContain('await setMemberHybrid(organizationId, membershipId, next, { isDemo })\n      setHybrid(next)')
    expect(readSource('src/features/quality/resources/SupplierRenewalSenderField.tsx')).not.toContain('async function change(')
    expect(readSource('src/features/workplace/HybridStaffField.tsx')).not.toContain('async function change(')
  })
})
