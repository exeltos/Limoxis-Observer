// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter } from 'react-router-dom'
import { LanguageProvider } from '../src/core/i18n/LanguageContext'
import type { LabProposal } from '../src/features/laboratory/proposals/labProposalModel'

// The laboratory's form and the department's alert (owner 10/12/2026, phase 2).
const pending: LabProposal[] = [
  { id: 'p1', departmentId: 'd1', departmentName: 'ΜΕΘ', subjectKind: 'patient', patientFullName: 'Δοκιμαστικός Ασθενής', sampleType: 'urine', collectedAt: '2026-12-09T08:00:00Z', organism: 'Escherichia coli', resistance: 'ESBL', status: 'pending', createdAt: '2026-12-09T09:00:00Z' },
]
const create = vi.fn(async () => pending[0])
const context = { proposals: pending, pendingMine: pending, overdue: [], notForDepartment: [], loading: false, loaded: true, canPropose: true, canResolve: true, departmentScoped: true, reload: vi.fn(), create, complete: vi.fn(), dismiss: vi.fn() }
vi.mock('../src/features/laboratory/proposals/LabProposalContext', () => ({ useLabProposals: () => context }))
vi.mock('../src/features/management/useLibraries', async importOriginal => ({ ...(await importOriginal()), useLibraries: () => ({ libraries: { sampleTypes: [], microorganisms: [] }, departments: [{ id: 'd1', name: 'ΜΕΘ', nameEn: 'ICU', departmentType: 'icu' }] }) }))
vi.mock('../src/core/feedback/FeedbackContext', () => ({ useFeedback: () => ({ notify: vi.fn() }), useOptionalFeedback: () => null }))
vi.mock('../src/core/tenant/TenantContext', () => ({ useTenant: () => ({ tenant: { id: 'org' }, isDemo: true }) }))

afterEach(() => { cleanup(); create.mockClear() })
const wrap = (node: React.ReactNode) => render(<LanguageProvider><MemoryRouter>{node}</MemoryRouter></LanguageProvider>)

describe('LabProposalForm', () => {
  it('offers only a patient or an environment and does not send without the microorganism', async () => {
    const { LabProposalForm } = await import('../src/features/laboratory/proposals/LabProposalViews')
    wrap(<LabProposalForm onClose={() => {}} />)
    expect(screen.getByText('Πρόταση θετικού')).toBeInTheDocument()
    expect(screen.queryByText('Εργαζόμενος')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ασθενής/ }))
    expect(screen.getByText('Μικροοργανισμός')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Αποστολή στο τμήμα/ }))
    expect(create).not.toHaveBeenCalled()
  })
})

describe('LabProposalAlert', () => {
  it('stays as an alert dialog with initials only, and Escape makes it a bar at the top', async () => {
    const { LabProposalAlert } = await import('../src/features/laboratory/proposals/LabProposalAlert')
    wrap(<LabProposalAlert />)
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent('Δ.Α.')
    expect(dialog).not.toHaveTextContent('Δοκιμαστικός Ασθενής')
    expect(screen.getByRole('button', { name: 'Ολοκλήρωση καταχώρησης' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Δεν αφορά το τμήμα' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('σε αναμονή για το τμήμα σας')
    fireEvent.click(screen.getByRole('button', { name: 'Άνοιγμα' }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })
})
