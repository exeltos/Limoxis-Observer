// @vitest-environment jsdom
// Ρυθμίσεις: μία σελίδα σε όλο το πλάτος με τρεις ομάδες (Οργανισμοί, Demo, Σελίδα παρουσίασης) στη θέση
// των γραναζιών των μητρώων Οργανισμοί και Demo, με μία «Αποθήκευση» για όλη τη σελίδα.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter } from 'react-router-dom'
import { readSource } from './helpers/readSource'

const notify = vi.hoisted(() => vi.fn())
const service = vi.hoisted(() => ({ getPlatformSettings: vi.fn(), updatePlatformSettings: vi.fn() }))
vi.mock('../src/features/platform/platformSettingsService', async importOriginal => ({ ...(await importOriginal<object>()), ...service }))
vi.mock('../src/core/feedback/FeedbackContext', async importOriginal => ({ ...(await importOriginal<object>()), useFeedback: () => ({ notify, notifyError: vi.fn() }) }))
const { PlatformSettingsPage } = await import('../src/features/platform/PlatformSettingsPage')
const { LanguageProvider } = await import('../src/core/i18n/LanguageContext')

const SETTINGS = { id: 'global', supportEmail: 'support@example.org', defaultDemoDurationDays: 30, demoAutoPurgeAfterDays: 14, organizationDeletionGraceDays: 30, maxDemoUsers: 5, maintenanceNoticeEnabled: false, maintenanceNoticeEl: '', maintenanceNoticeEn: '', publicName: 'Exeltos', publicEmail: 'info@exeltos.com', publicPhone: '694 247 1022', publicWebsite: 'https://exeltos.com/', updatedAt: null }
afterEach(() => { cleanup(); vi.clearAllMocks() })
// A field's label holds its name first, then the hint under it.
const field = (name: string) => new RegExp(`^${name}`)
const renderPage = (entry = '/platform/settings') => render(<MemoryRouter initialEntries={[entry]}><LanguageProvider><PlatformSettingsPage/></LanguageProvider></MemoryRouter>)

describe('PlatformSettingsPage', () => {
  it('shows the three groups on one screen with one «Save» for the whole page', async () => {
    service.getPlatformSettings.mockResolvedValue(SETTINGS)
    service.updatePlatformSettings.mockImplementation(async values => ({ ...SETTINGS, ...values, maxDemoUsers: Number(values.maxDemoUsers) }))
    renderPage()
    expect(screen.getByRole('heading', { name: 'Ρυθμίσεις' })).toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(await screen.findByLabelText(field('Περίοδος χάριτος διαγραφής'))).toHaveValue(30)
    expect(screen.getByLabelText(field('Διεύθυνση email υποστήριξης'))).toHaveValue('support@example.org')
    expect(screen.getByLabelText(field('Διάρκεια νέου Demo'))).toHaveValue(30)
    for (const label of ['Εταιρεία', 'Διεύθυνση email επικοινωνίας', 'Τηλέφωνο', 'Ιστοσελίδα']) expect(screen.getByLabelText(field(label))).toBeInTheDocument()
    const saves = () => screen.getAllByRole('button', { name: 'Αποθήκευση' })
    // One «Αποθήκευση», off while nothing changed.
    expect(saves()).toHaveLength(1)
    const save = saves()[0]
    expect(save).toBeDisabled()

    fireEvent.change(screen.getByLabelText(field('Χρήστες ανά Demo')), { target: { value: '40' } })
    expect(screen.getByText('Επιτρέπονται 1–20.')).toBeInTheDocument()
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText(field('Χρήστες ανά Demo')), { target: { value: '8' } })
    fireEvent.change(screen.getByLabelText(field('Εταιρεία')), { target: { value: 'Exeltos Α.Ε.' } })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    await waitFor(() => expect(service.updatePlatformSettings).toHaveBeenCalledWith(expect.objectContaining({ maxDemoUsers: '8', supportEmail: 'support@example.org', publicName: 'Exeltos Α.Ε.' })))
    expect(service.updatePlatformSettings).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Οι ρυθμίσεις αποθηκεύτηκαν.', 'success', expect.anything()))

    fireEvent.change(screen.getByLabelText(field('Διεύθυνση email επικοινωνίας')), { target: { value: 'not-an-email' } })
    expect(screen.getByText('Μη έγκυρο email.')).toBeInTheDocument()
    expect(saves()[0]).toBeDisabled()
    // The obvious hints are gone; the ones that state a rule or a limit stay.
    expect(screen.queryByText('Ανοίγει σε νέα καρτέλα.')).not.toBeInTheDocument()
    expect(screen.getByText('Το πολύ τόσοι λογαριασμοί σε κάθε Demo, μαζί με όσους προσθέτει ο Διαχειριστής του.')).toBeInTheDocument()
  })

  it('sits in the owner menu under Settings, behind the platform capability, and the registries have no gear', () => {
    const shell = readSource('src/app/AppShell.tsx')
    expect(shell).toContain("{key:'platformNav.settings',label:'platformNav.menuSettings',path:'/platform/settings',hash:'',icon:Settings,group:'settings'}")
    // The last entry of the menu, after Legislation & sources.
    expect(shell.indexOf("key:'platformNav.settings'")).toBeGreaterThan(shell.indexOf("key:'platformNav.legislation'"))
    expect(readSource('src/core/i18n/stringsEl.ts')).toContain("menuSettings:'Ρυθμίσεις'")
    expect(readSource('src/core/i18n/stringsEn.ts')).toContain("menuSettings:'Settings'")
    const app = readSource('src/app/App.tsx')
    expect(app).toContain('<Route path="platform/settings" element={gate(CAPABILITIES.VIEW_PLATFORM,<PlatformSettingsPage/>)}/>')
    expect(app).toContain("import('../features/platform/PlatformSettingsPage'), 'PlatformSettingsPage'")
    for (const file of ['src/features/platform/PlatformOrganizationsRegistry.tsx', 'src/features/platform/PlatformDemosRegistry.tsx', 'src/features/workspaces/PlatformCenterPage.tsx']) {
      const source = readSource(file)
      expect(source).not.toMatch(/onSettings|settingsKind|PlatformSettingsDialog|<Settings /)
    }
    // The Demo defaults still load from the platform settings when the Platform Center opens.
    expect(readSource('src/features/workspaces/PlatformCenterPage.tsx')).toContain('const settings=await getPlatformSettings();if(!active)return;applyDemoSettings(settings)')
  })
})
