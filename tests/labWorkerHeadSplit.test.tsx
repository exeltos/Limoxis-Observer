// @vitest-environment jsdom
// Εργαζόμενος και Προϊστάμενος εργαστηρίου στο «Εργαστήριο» (ιδιοκτήτης 10/12/2026): «+ Νέο», «Εξαγωγή»,
// «Δηλωτέα νοσήματα», κλείδωμα επικυρωμένου αποτελέσματος (και στη βάση), γκρι σημείωση επικοινωνίας και ένα «⋯»
// στην καρτέλα «Μικροβιολογικό αποτέλεσμα». Προβολή ως ρόλος στο δείγμα Demo, όπως οι άλλοι έλεγχοι εγγραφών.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { readSource } from './helpers/readSource'

vi.mock('../src/core/auth/AuthContext', () => {
  const auth = () => ({ user: { id: 'owner-1' }, profile: { id: 'owner-1', isPlatformOwner: true, fullName: 'Platform Owner', isDemo: false }, isAuthenticated: true, isDemoSession: false, loading: false })
  return { useAuth: auth, useOptionalAuth: auth }
})
vi.setConfig({ testTimeout: 20000 })

const { LanguageProvider } = await import('../src/core/i18n/LanguageContext')
const { FeedbackProvider } = await import('../src/core/feedback/FeedbackContext')
const { TenantProvider, useTenant } = await import('../src/core/tenant/TenantContext')
const { NotificationProvider } = await import('../src/core/notifications/NotificationContext')
const { LabProposalProvider } = await import('../src/features/laboratory/proposals/LabProposalContext')
const { LaboratoryPage } = await import('../src/features/laboratory/LaboratoryPage')
const { LaboratorySampleRecordView } = await import('../src/features/laboratory/LaboratorySampleRecordView')
const { laboratorySamples } = await import('../src/features/laboratory/laboratoryDemoData')
const { isLabWorker, labCanExport, labCommunicationNoteTone, labNewChoices, labResultLockedFor, labShowsNotifiableTab } = await import('../src/features/laboratory/labRolePolicy')
const { applyWorkplace } = await import('../src/core/workplace/workplaceModel')
const pristineSamples = structuredClone(laboratorySamples)

async function renderAs(role: string, path: string, element: React.ReactNode, route: string) {
  let api
  function Capture() { api = useTenant(); return null }
  render(<MemoryRouter initialEntries={[path]}><LanguageProvider><FeedbackProvider><TenantProvider><NotificationProvider><LabProposalProvider><Capture/>
    <Routes><Route path={route} element={element}/></Routes>
  </LabProposalProvider></NotificationProvider></TenantProvider></FeedbackProvider></LanguageProvider></MemoryRouter>)
  await waitFor(() => expect(api?.enterSampleDemo).toBeTypeOf('function'))
  act(() => { api.enterSampleDemo() })
  await waitFor(() => expect(api.isDemo).toBe(true))
  act(() => { api.startRolePreview(role) })
  await waitFor(() => expect(api.role).toBe(role))
}
const openLaboratory = (role: string, path = '/laboratory') => renderAs(role, path, <LaboratoryPage/>, '/laboratory')
async function openSample(role: string, id: string) {
  await renderAs(role, `/laboratory/${id}`, <LaboratorySampleRecordView/>, '/laboratory/:sampleId')
  await waitFor(() => expect(screen.queryAllByRole('tab').length).toBeGreaterThan(0), { timeout: 8000 })
  fireEvent.click(screen.getByRole('tab', { name: 'Μικροβιολογικό αποτέλεσμα' }))
}
const body = () => document.querySelector<HTMLElement>('.entity-record-body') as HTMLElement
const header = () => document.querySelector<HTMLElement>('.entity-record-header') as HTMLElement
// An item with a second line (the organism of an AST / AMR action) reads «action · organism».
const menuItems = () => screen.getAllByRole('menuitem').map(item => { const small = item.querySelector('small'); return small ? `${item.querySelector('span')?.firstChild?.textContent} · ${small.textContent}` : item.textContent?.trim() })

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  laboratorySamples.splice(0, laboratorySamples.length, ...structuredClone(pristineSamples))
  localStorage.clear()
})

describe('worker and head rules', () => {
  it('takes from the worker only, never from the head or the other roles', () => {
    expect(isLabWorker('laboratory')).toBe(true)
    for (const role of ['laboratory_head', 'hospital_admin', 'infection_control_lead', 'platform_owner']) {
      expect(isLabWorker(role)).toBe(false)
      expect(labCanExport(role)).toBe(true)
      expect(labResultLockedFor(role, true)).toBe(false)
      expect(labCommunicationNoteTone(role)).toBe('warning')
    }
    expect(labCanExport('laboratory')).toBe(false)
    expect(labShowsNotifiableTab('laboratory')).toBe(false)
    for (const role of ['laboratory_head', 'hospital_admin', 'infection_control_lead', 'infection_control_member']) expect(labShowsNotifiableTab(role)).toBe(true)
    expect(labResultLockedFor('laboratory', true)).toBe(true)
    expect(labResultLockedFor('laboratory', false)).toBe(false)
    expect(labCommunicationNoteTone('laboratory')).toBe('note')
  })

  it('leaves the hybrid worker in the Blood bank a department user', () => {
    const membership = { id: 'm', role: 'laboratory', departmentIds: ['lab', 'bb'] }
    const { role } = applyWorkplace(membership as never, 'laboratory', 'second', { main: null, second: { id: 'bb', name: 'Αιμοδοσία' } })
    expect(role).toBe('department_user')
    expect(isLabWorker(role)).toBe(false)
  })

  it('offers only the allowed choices of «+ Νέο»', () => {
    expect(labNewChoices({ canCreate: true, canPropose: true, en: false }).map(choice => choice.label)).toEqual(['Καταχώριση δείγματος', 'Πρόταση θετικού'])
    expect(labNewChoices({ canCreate: true, canPropose: true, en: true }).map(choice => choice.label)).toEqual(['Register sample', 'Propose a positive'])
    expect(labNewChoices({ canCreate: false, canPropose: true, en: false }).map(choice => choice.id)).toEqual(['proposal'])
    expect(labNewChoices({ canCreate: false, canPropose: false, en: false })).toEqual([])
  })
})

describe('Laboratory page', () => {
  for (const role of ['laboratory', 'laboratory_head']) {
    it(`shows one «+ Νέο» with both choices to the ${role}`, async () => {
      await openLaboratory(role)
      await screen.findByRole('tab', { name: 'Δείγματα' })
      expect(screen.queryByRole('button', { name: 'Πρόταση θετικού' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Καταχώριση δείγματος' })).not.toBeInTheDocument()
      fireEvent.click(within(document.body).getByRole('button', { name: 'Νέο' }))
      expect(menuItems()).toEqual(['Καταχώριση δείγματος', 'Πρόταση θετικού'])
    })
  }

  it('hides «Εξαγωγή» and «Δηλωτέα νοσήματα» from the worker, also through ?tab=notifiable', async () => {
    await openLaboratory('laboratory', '/laboratory?tab=notifiable')
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Δείγματα' })).toHaveAttribute('aria-selected', 'true'))
    expect(screen.queryByRole('tab', { name: 'Δηλωτέα νοσήματα' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Εξαγωγή' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Τρυβλία' })).toBeInTheDocument()
  })

  it('keeps «Εξαγωγή» and «Δηλωτέα νοσήματα» for the head', async () => {
    await openLaboratory('laboratory_head', '/laboratory?tab=notifiable')
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Δηλωτέα νοσήματα' })).toHaveAttribute('aria-selected', 'true'))
    expect(screen.getByRole('button', { name: 'Εξαγωγή' })).toBeInTheDocument()
  })
})

describe('sample record', () => {
  it('locks a validated result for the worker and hides «Εξαγωγή»', async () => {
    await openSample('laboratory', 'LAB-260827-001')
    expect(within(header()).queryByRole('button', { name: 'Εξαγωγή' })).not.toBeInTheDocument()
    expect(within(body()).queryAllByRole('button', { name: 'Περισσότερες ενέργειες' })).toHaveLength(0)
    expect(within(body()).queryByRole('button', { name: /Επεξεργασία αποτελέσματος|Προσθήκη αντιβιογράμματος/ })).not.toBeInTheDocument()
  })

  it('keeps editing a validated result for the head, in one «⋯» at the top of the result card', async () => {
    await openSample('laboratory_head', 'LAB-260827-001')
    expect(within(header()).getByRole('button', { name: 'Εξαγωγή' })).toBeInTheDocument()
    const menus = within(body()).getAllByRole('button', { name: 'Περισσότερες ενέργειες' })
    expect(menus).toHaveLength(1)
    expect(menus[0].closest('.lab-result-card')).not.toBeNull()
    fireEvent.click(menus[0])
    expect(menuItems()).toEqual(['Επεξεργασία αποτελέσματος', 'Προσθήκη αντιβιογράμματος · Klebsiella pneumoniae', 'Ταξινόμηση AMR · Klebsiella pneumoniae', 'Καταγραφή επικοινωνίας'])
  })

  it('lets the worker work on a result that is not validated yet', async () => {
    const sample = laboratorySamples.find(item => item.id === 'LAB-260827-001')
    if (sample) { sample.resultStatus = 'draft'; sample.status = 'processing' }
    await openSample('laboratory', 'LAB-260827-001')
    fireEvent.click(within(body()).getByRole('button', { name: 'Περισσότερες ενέργειες' }))
    expect(menuItems()).toEqual(['Επεξεργασία αποτελέσματος', 'Προσθήκη αντιβιογράμματος · Klebsiella pneumoniae', 'Ταξινόμηση AMR · Klebsiella pneumoniae'])
  })

  it('shows the missing communication of a critical result as a grey note to the worker and in red to the head', async () => {
    await openSample('laboratory', 'LAB-260819-012')
    const note = await screen.findByText('Δεν έχει καταγραφεί ακόμη επικοινωνία.')
    expect(note).toHaveClass('lab-inline-note')
    expect(note.querySelector('svg')).toBeNull()
    expect(body().querySelector('.lab-inline-warning')).toBeNull()
    cleanup()
    await openSample('laboratory_head', 'LAB-260819-012')
    expect((await screen.findByText('Δεν έχει καταγραφεί ακόμη επικοινωνία.')).closest('.lab-inline-warning')).not.toBeNull()
  })
})

describe('the database lock of a validated result', () => {
  const sql = readSource('supabase/migrations/20261231670300_lab_validated_result_lock.sql')
  it('guards result updates, amendments, AST and AMR of a validated result for the worker only', () => {
    expect(sql).toMatch(/create or replace function public\.guard_lab_worker_validated_result\(\)/)
    expect(sql).toMatch(/create or replace trigger guard_lab_worker_validated_result before insert or update on public\.microbiology_results/)
    expect(sql).toMatch(/create or replace trigger guard_lab_worker_validated_amr before insert or update on public\.amr_classifications/)
    expect(sql).toMatch(/create or replace trigger guard_lab_worker_validated_ast before insert or update on public\.antimicrobial_susceptibility_results/)
    expect(sql).toContain("old.validation_status in ('validated', 'amended')")
    expect(sql).toContain('new.amended_from is not null')
    // Worker = «laboratory» but not «laboratory_head» (current_user_has_org_role maps the head to «laboratory»), no validate capability.
    expect(sql).toContain("public.current_user_has_org_role(target_org, array['laboratory']::public.app_role[])")
    expect(sql).toContain("not public.current_user_has_org_role(target_org, array['laboratory_head']::public.app_role[])")
    expect(sql).toContain("not public.current_user_has_capability(target_org, 'validate_lab_results')")
  })

  it('lets the service role, system functions, other triggers and the recycle bin through', () => {
    expect(sql).toContain("current_user = 'authenticated'")
    expect(sql).toContain('auth.uid() is not null')
    expect(sql).toContain('pg_trigger_depth() > 1')
    expect(sql).toContain("current_setting('limoxis.bin', true) is distinct from 'on'")
    // Plain SECURITY INVOKER functions: nothing new for the security-definer manifest.
    expect(sql.split('\n').filter(line => !line.trim().startsWith('--')).join('\n')).not.toMatch(/security definer/i)
  })

  it('runs no drop, revoke, delete or alter policy', () => {
    const code = sql.split('\n').filter(line => !line.trim().startsWith('--')).join('\n')
    expect(code).not.toMatch(/\b(drop|revoke|delete|alter\s+policy)\b/i)
    expect(readSource('docs/sql/lab_validated_lock_revoke.sql')).toContain('revoke all on function public.guard_lab_worker_validated_result() from public, anon, authenticated')
  })
})
