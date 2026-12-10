// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { LanguageProvider } from '../src/core/i18n/LanguageContext'
import { readSource } from './helpers/readSource'

const service = vi.hoisted(() => ({ setMemberHybrid: vi.fn(async () => {}), hybrid: new Set<string>() }))
vi.mock('../src/core/workplace/workplaceService', () => ({
  loadBloodBankDepartment: vi.fn(async () => ({ id: 'BB', name: 'Αιμοδοσία' })),
  loadLaboratoryDepartment: vi.fn(async () => ({ id: 'LAB', name: 'Εργαστήριο' })),
  loadHybridMembers: vi.fn(async () => service.hybrid),
  loadWorkplaceHistory: vi.fn(async () => []),
  setMemberHybrid: service.setMemberHybrid,
}))
vi.mock('../src/features/quality/resources/supplierRenewalService', () => ({
  loadSupplierRenewalSender: vi.fn(async () => true),
  setSupplierRenewalSender: vi.fn(async () => {}),
}))

import { HybridStaffField, saveMemberHybrid } from '../src/features/workplace/HybridStaffField'
import { SupplierRenewalSenderField } from '../src/features/quality/resources/SupplierRenewalSenderField'
import { UserAccessView } from '../src/features/management/ManagementUsersPanel'
import { useLanguage } from '../src/core/i18n/LanguageContext'
import { TenantContext } from '../src/core/tenant/TenantContext'
import { FeedbackProvider } from '../src/core/feedback/FeedbackContext'
import { MemoryRouter } from 'react-router-dom'
import { useTickDraft } from '../src/features/management/useTickDraft'

afterEach(() => { cleanup(); service.setMemberHybrid.mockClear(); service.hybrid = new Set() })

const field = (props: Partial<Parameters<typeof HybridStaffField>[0]> = {}) => render(<LanguageProvider><HybridStaffField organizationId="ORG" membershipId="M1" userId="U1" role="laboratory" isDemo={false} {...props}/></LanguageProvider>)
const box = () => screen.getByRole('checkbox', { name: /Εργάζεται και στην Αιμοδοσία/ })

describe('«Εργάζεται και στην Αιμοδοσία» is part of the card’s form (owner 10/12/2026)', () => {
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
  it('in view the value is text: «✓ Εργάζεται και στην Αιμοδοσία» or «Όχι», without a tick box', async () => {
    service.hybrid = new Set(['M1'])
    field({ view: true, onChange: vi.fn() })
    expect(await screen.findByText('Εργάζεται και στην Αιμοδοσία')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
    cleanup(); service.hybrid = new Set()
    field({ view: true, onChange: vi.fn() })
    expect(await screen.findByText('Όχι')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
  it('«Μπορεί να στέλνει αιτήματα ανανέωσης» in view is text too', async () => {
    render(<LanguageProvider><SupplierRenewalSenderField membershipId="M1" view onChange={vi.fn()}/></LanguageProvider>)
    expect(await screen.findByText('Μπορεί να στέλνει αιτήματα ανανέωσης')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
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
    await expect(saveMemberHybrid('ORG', 'M1', true)).rejects.toThrow('Στην Αιμοδοσία μπορεί να εργάζεται μόνο προσωπικό του Τμήματος εργαστηρίου.')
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
    expect(await screen.findByRole('checkbox', { name: /Εργάζεται και στην Αιμοδοσία/ })).toBeInTheDocument()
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
    expect(record).toContain('view={!userEditing}')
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
