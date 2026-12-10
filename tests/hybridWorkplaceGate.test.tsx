// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { LanguageProvider } from '../src/core/i18n/LanguageContext'
import { TenantContext } from '../src/core/tenant/TenantContext'
import { WorkplaceGate, WorkplacePicker } from '../src/features/workplace/WorkplaceGate'
import { TopbarUserMenu } from '../src/app/TopbarUserMenu'
import { readSource } from './helpers/readSource'
import type { HybridWorkplace } from '../src/core/workplace/useHybridWorkplace'
import type { TenantContextValue } from '../src/core/tenant/tenantTypes'

const hybrid = (patch: Partial<HybridWorkplace> = {}): HybridWorkplace => ({ applies: true, workplace: null, required: true, bloodBankName: 'Αιμοδοσία', changing: false, openChange: vi.fn(), closeChange: vi.fn(), choose: vi.fn(async () => {}), ...patch })
const inTenant = (workplace: HybridWorkplace, helpPreview = false) => render(<LanguageProvider><TenantContext.Provider value={{ workplace } as unknown as TenantContextValue}><WorkplaceGate helpPreview={helpPreview}/></TenantContext.Provider></LanguageProvider>)

afterEach(cleanup)

describe('«Πού εργάζεστε σήμερα;»', () => {
  it('asks a hybrid user without a choice today, with two large buttons and no way to skip', async () => {
    const workplace = hybrid()
    inTenant(workplace)
    expect(screen.getByRole('dialog', { name: 'Πού εργάζεστε σήμερα;' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Κεντρικά εργαστήρια/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ακύρωση' })).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(workplace.closeChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /^Αιμοδοσία/ }))
    await waitFor(() => expect(workplace.choose).toHaveBeenCalledWith('blood_bank'))
  })
  it('shows nothing once today’s choice is made, for a user who is not hybrid, or in the help preview', () => {
    inTenant(hybrid({ required: false, workplace: 'laboratory' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    cleanup()
    inTenant(hybrid({ applies: false }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    cleanup()
    inTenant(hybrid(), true)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  it('a change during the shift marks the current place and can be cancelled', async () => {
    const workplace = hybrid({ required: false, changing: true, workplace: 'blood_bank' })
    render(<LanguageProvider><WorkplacePicker workplace={workplace}/></LanguageProvider>)
    expect(screen.getByRole('dialog', { name: 'Αλλαγή χώρου εργασίας' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Αιμοδοσία/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: /Κεντρικά εργαστήρια/ }))
    await waitFor(() => expect(workplace.choose).toHaveBeenCalledWith('laboratory'))
    fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση' }))
    expect(workplace.closeChange).toHaveBeenCalled()
  })
})

describe('user menu: «Χώρος εργασίας: Αιμοδοσία · Αλλαγή»', () => {
  it('shows the workplace of the day and opens the change', () => {
    const onChange = vi.fn()
    render(<TopbarUserMenu t={key => key} name="Άννα" roleName="Χρήστης τμήματος" language="el" workplace={{ label: 'Αιμοδοσία', onChange }}/>)
    fireEvent.click(screen.getByRole('button', { name: /Άννα/ }))
    const item = screen.getByRole('menuitem', { name: /Χώρος εργασίας: Αιμοδοσία/ })
    expect(item).toHaveTextContent('Αλλαγή')
    fireEvent.click(item)
    expect(onChange).toHaveBeenCalled()
  })
  it('has no workplace item for other users', () => {
    render(<TopbarUserMenu t={key => key} name="Άννα" language="el"/>)
    fireEvent.click(screen.getByRole('button', { name: /Άννα/ }))
    expect(screen.queryByRole('menuitem', { name: /Χώρος εργασίας/ })).not.toBeInTheDocument()
  })
  it('the shell shows the gate and the menu item, outside the platform screens', () => {
    const shell = readSource('src/app/AppShell.tsx')
    expect(shell).toContain('{!platformMode&&<WorkplaceGate helpPreview={helpPreviewMode}/>}')
    expect(shell).toContain('workplace={workplace?.applies&&!platformMode?')
  })
  it('changes the place as many times as the user wants: every change is a new entry, nothing locks it', () => {
    const service = readSource('src/core/workplace/workplaceService.ts')
    expect(service).toContain("cloud().rpc('choose_my_workplace'")
    expect(service).not.toMatch(/choices\.length\s*>=|MAX_|maxChanges/)
  })
  it('nobody sees who works today (owner 10/12/2026): no «Σήμερα εργάζονται» and no call to workplace_on_duty', () => {
    expect(readSource('src/features/controls/ControlsPage.tsx')).not.toContain('WorkplaceOnDutyStrip')
    const panel = readSource('src/features/workplace/BloodBankSettingPanel.tsx')
    expect(panel).not.toContain('WorkplaceOnDutyStrip')
    expect(panel).not.toContain('Σήμερα εργάζονται')
    expect(readSource('src/core/workplace/workplaceService.ts')).not.toContain("rpc('workplace_on_duty'")
  })
})
