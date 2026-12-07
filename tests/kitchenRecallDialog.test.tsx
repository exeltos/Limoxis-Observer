// @vitest-environment jsdom
// The recall drill on screen (demo mode): the list, a completed drill and a new one.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter } from 'react-router-dom'
import { LanguageProvider } from '../src/core/i18n/LanguageContext'
import type { ComponentProps, ComponentType } from 'react'
import type { RecallDialog as RecallDialogComponent, RecallPanel as RecallPanelComponent } from '../src/features/kitchen/KitchenRecall'

const feedback = { notify: vi.fn(), notifyError: vi.fn(), confirm: vi.fn(async () => true) }
vi.mock('../src/core/supabase/client', () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }))
vi.mock('../src/core/tenant/TenantContext', () => ({ useTenant: () => ({ tenant: { id: 'org-1' }, membership: { employeeId: '' }, role: 'hospital_admin' }) }))
vi.mock('../src/core/feedback/FeedbackContext', () => ({ useFeedback: () => feedback, useOptionalFeedback: () => feedback }))
vi.mock('../src/core/audit/useAuditActor', () => ({ useAuditActor: () => ({ id: 'u-actor', name: 'Ελένη Γεωργίου' }) }))

const { RecallDialog, RecallPanel } = await import('../src/features/kitchen/KitchenRecall') as { RecallDialog: typeof RecallDialogComponent, RecallPanel: ComponentType<ComponentProps<typeof RecallPanelComponent> & { access: object }> }
const { kitchenDemoState } = await import('../src/features/kitchen/kitchenDemoData')
const { newRecallDrill } = await import('../src/features/kitchen/kitchenRecallModel')
const { LiveRecallDialog, LiveRecallPanel, RecallPlanSection } = await import('../src/features/kitchen/KitchenLiveRecall')
const { newRecall } = await import('../src/features/kitchen/kitchenLiveRecallModel')

const state = kitchenDemoState()
const access = { canView: true, canRecord: true, canManage: true }
const wrap = node => render(<MemoryRouter><LanguageProvider>{node}</LanguageProvider></MemoryRouter>)
afterEach(cleanup)

describe('Kitchen recall drill screens', () => {
  it('lists the drills and opens one', () => {
    const onRecall = vi.fn()
    wrap(<RecallPanel state={state} access={access} filters={{ query: '', result: 'all', scenario: 'all' }} setFilters={vi.fn()} onRecall={onRecall} />)
    expect(screen.getByText('ANK-0002')).toBeInTheDocument()
    expect(screen.getByText('ANK-0001')).toBeInTheDocument()
    fireEvent.click(screen.getByText('ANK-0002'))
    expect(onRecall).toHaveBeenCalledWith(expect.objectContaining({ code: 'ANK-0002' }))
  })

  it('shows a completed drill as it was found, read only', () => {
    const onRealRecall = vi.fn()
    wrap(<RecallDialog state={state} organizationId={null} access={access} initial={state.recallDrills.find(row => row.code === 'ANK-0002')} onClose={vi.fn()} onSaved={vi.fn()} onRealRecall={onRealRecall} />)
    expect(screen.getByText('Ισοζύγιο μάζας')).toBeInTheDocument()
    expect(screen.getAllByText('100 %').length).toBeGreaterThan(0)
    expect(screen.getByText('01:35:00')).toBeInTheDocument()
    expect(screen.queryByText('Ολοκλήρωση άσκησης')).toBeNull()
    expect(screen.getByText('Πραγματική ανάκληση (όχι άσκηση)')).toBeInTheDocument()
    // A real recall is opened for the same lot, not a write-off from inside the drill.
    fireEvent.click(screen.getByText('Έναρξη πραγματικής ανάκλησης'))
    expect(onRealRecall).toHaveBeenCalledWith(expect.objectContaining({ scenario: 'supplier_lot', receiptItemId: 'kri-1' }))
  })

  it('starts a new drill with the clock running and asks for the subject', () => {
    wrap(<RecallDialog state={state} organizationId={null} access={access} initial={newRecallDrill()} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.getByText('Νέα άσκηση ανάκλησης')).toBeInTheDocument()
    expect(screen.getByRole('timer')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Ολοκλήρωση άσκησης'))
    expect(feedback.notify).toHaveBeenCalledWith(expect.stringContaining('η παρτίδα'), 'error')
  })

  it('warns in the list when no drill was done', () => {
    wrap(<RecallPanel state={{ ...state, recallDrills: [] }} access={access} filters={{ query: '', result: 'all', scenario: 'all' }} setFilters={vi.fn()} onRecall={vi.fn()} />)
    expect(screen.getByText(/Δεν έχει γίνει άσκηση ανάκλησης/)).toBeInTheDocument()
  })
})

describe('Kitchen real recall screens', () => {
  it('lists the recalls and opens one', () => {
    const onOpen = vi.fn()
    wrap(<LiveRecallPanel state={state} filters={{ query: '', status: 'all' }} setFilters={vi.fn()} onOpen={onOpen} />)
    fireEvent.click(screen.getByText('ANA-0001'))
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ code: 'ANA-0001' }))
  })

  it('shows the suggested plan with its contacts', () => {
    wrap(<RecallPlanSection state={state} canManage onEdit={vi.fn()} />)
    expect(screen.getByText('Σχέδιο ανάκλησης')).toBeInTheDocument()
    expect(screen.getByText('ΕΦΕΤ (Περιφερειακή Διεύθυνση)')).toBeInTheDocument()
    expect(screen.getAllByText('Προτεινόμενο').length).toBe(3)
  })

  it('opens a new recall from a lot: the batch is held, the supplier is the first to notify', () => {
    wrap(<LiveRecallDialog state={state} organizationId={null} access={access} initial={newRecall(state.settings, 'el', new Date(), { receiptItemId: 'kri-1', productId: 'kp-1', productName: 'Στήθος κοτόπουλο φιλέτο' })} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.getByText('Νέα ανάκληση')).toBeInTheDocument()
    expect(screen.getByText(/Σε δέσμευση 1 παρτίδα/)).toBeInTheDocument()
    expect(screen.getByText('Προμηθευτής')).toBeInTheDocument()
    // A new recall is saved before it closes.
    expect(screen.queryByText('Κλείσιμο ανάκλησης')).toBeNull()
  })

  it('shows a closed recall read only, with its log', () => {
    wrap(<LiveRecallDialog state={state} organizationId={null} access={access} initial={state.recalls[0]} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.queryByText('Αποθήκευση')).toBeNull()
    expect(screen.getByText('Ημερολόγιο ενεργειών')).toBeInTheDocument()
    expect(screen.getByText(/Ο ΕΦΕΤ ενημερώθηκε γραπτά/)).toBeInTheDocument()
  })
})
