// @vitest-environment jsdom
// «Επόμενες 7 ημέρες» of the home for a department's roles (owner 11/12/2026): the department roles and the laboratory's
// roles (a hybrid member: both departments) see only their departments' controls and items, the meetings of the
// committees they sit on and their own trainings and certificates; the hospital-wide roles keep the whole calendar. An
// empty week is one short line. «Ενημερώσεις & ανακοινώσεις» lists the notifications its line counts.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readSource } from './helpers/readSource'
import { hospitalToday } from '../src/core/dates/hospitalDate'
import { addDay } from '../src/features/calendar/calendarView'
import { concernsUser, homeWeekDepartments, ownWeekItemIds, personalWeekRole } from '../src/features/dashboard/userHomeModel'
import { homeUpdates } from '../src/features/dashboard/homeUpdatesModel'

const own = { userId: 'u-me', employeeId: null }
const ev = (id: string, department = '', extra = {}) => ({ id, date: '2026-12-12', kind: 'controls', title: id, state: 'planned', department, ...extra })

describe('the week of a department\'s roles', () => {
  it('is personal for the department and laboratory roles only', () => {
    expect(['department_manager', 'department_user', 'link_nurse', 'laboratory', 'laboratory_head'].every(personalWeekRole)).toBe(true)
    expect(['hospital_admin', 'infection_control_lead', 'quality_manager', 'division_director', null].some(personalWeekRole)).toBe(false)
  })
  it('keeps the user\'s departments, never another department\'s or an item without one', () => {
    const departments = ['κεντρικα εργαστηρια']
    expect(concernsUser(ev('ctrl:1', 'Κεντρικά Εργαστήρια'), departments, own, new Set())).toBe(true)
    expect(concernsUser(ev('ctrl:2', 'Ενδοσκοπικό'), departments, own, new Set())).toBe(false)
    expect(concernsUser(ev('sup-eval:1', ''), departments, own, new Set())).toBe(false)
    expect(concernsUser(ev('dm:1', 'Κεντρικά Εργαστήρια', { kind: 'committees' }), departments, own, new Set())).toBe(true)
  })
  it('keeps the user\'s own certificates, trainings, committee meetings and decisions', () => {
    const sources = {
      training: { programs: [{ id: 'P1', title: 'Α', status: 'active' }, { id: 'P2', title: 'Β', status: 'active' }], assignments: [{ id: 'A1', programId: 'P1', status: 'assigned', userId: 'u-me' }, { id: 'A2', programId: 'P2', status: 'assigned', userId: 'u-other' }] },
      committees: [
        { id: 'K1', memberRefs: [{ id: 'm1', name: 'x', userId: 'u-me', active: true }], meetings: [{ id: 'M1', title: 'Συνεδρίαση', status: 'scheduled' }], decisions: [{ id: 'D1', title: 'Δ', status: 'open', ownerId: 'u-me' }] },
        { id: 'K2', memberRefs: [{ id: 'm2', name: 'y', userId: 'u-other', active: true }, { id: 'm3', name: 'z', userId: 'u-me', active: true, endedAt: '2026-01-01' }], meetings: [{ id: 'M2', title: 'Άλλη', status: 'scheduled' }], decisions: [] },
      ],
    }
    const ids = ownWeekItemIds(sources, own)
    expect([...ids].sort()).toEqual(['dec:K1:D1', 'mtg:K1:M1', 'trn-due:P1', 'trn-start:P1'])
    expect(concernsUser(ev('mtg:K1:M1'), [], own, ids)).toBe(true)
    expect(concernsUser(ev('mtg:K2:M2'), [], own, ids)).toBe(false)
    expect(concernsUser(ev('trn-due:P2', '', { audience: 'Όλο το προσωπικό' }), [], own, ids)).toBe(false)
    expect(concernsUser(ev('trn-eff:P1'), [], own, ids)).toBe(false)
    expect(concernsUser(ev('cert:C1', 'Κεντρικά Εργαστήρια', { personUserId: 'u-other' }), ['κεντρικα εργαστηρια'], own, ids)).toBe(false)
    expect(concernsUser(ev('cert:C2', '', { personUserId: 'u-me' }), [], own, ids)).toBe(true)
  })
  it('reads the laboratory\'s department, the Demo\'s «Εργαστήριο» and both departments of a hybrid member', () => {
    expect(homeWeekDepartments({ role: 'laboratory', scopeDepartments: [], membership: { departmentNames: ['Κεντρικά Εργαστήρια'] } })).toEqual(['κεντρικα εργαστηρια'])
    expect(homeWeekDepartments({ role: 'laboratory_head', scopeDepartments: [], membership: {}, sample: true })).toEqual(['εργαστηριο'])
    expect(homeWeekDepartments({ role: 'department_user', scopeDepartments: ['μεθ'], membership: {}, workplace: { applies: true, mainName: 'ΜΕΘ', secondName: 'Αιμοδοσία' } })).toEqual(['μεθ', 'αιμοδοσια'])
    expect(homeWeekDepartments({ role: 'department_user', scopeDepartments: ['μεθ'], membership: { departmentNames: ['Άλλο'] } })).toEqual(['μεθ'])
  })
})

describe('the updates card', () => {
  it('lists exactly the unread notifications it counts, or the latest announcements without a count', () => {
    const unread = [{ id: 'n1', type: 'expiry', title: 'Λήξη υλικού', message: 'ΜΕΘ', to: '/controls' }, { id: 'n2', type: 'announcement', title: 'Ανακοίνωση', requiresAck: true }, { id: 'n3', title: '' }]
    const result = homeUpdates(unread, [{ id: 'a1', title: 'Παλιά' }])
    expect(result.unread).toBe(2)
    expect(result.items.map(item => [item.id, item.unread, item.needsAnswer])).toEqual([['n1', true, false], ['n2', true, true]])
    const read = homeUpdates([], [{ id: 'a1', title: 'Α' }, { id: 'a2', title: 'Β' }, { id: 'a3', title: 'Γ' }], 2)
    expect(read).toEqual({ unread: 0, items: [expect.objectContaining({ id: 'a1', unread: false, type: 'announcement' }), expect.objectContaining({ id: 'a2' })] })
  })
  it('counts and lists from the same source on the home', () => {
    const page = readSource('src/features/dashboard/DashboardPage.tsx')
    expect(page).toContain('const updates=homeUpdates(nctx.unreadItems,announcements,departmentHome?3:4)')
    expect(page).toContain('subtitle={updates.unread?')
    expect(page).not.toContain('subtitle={nctx.unreadCount?')
  })
})

let tenant
let sources
let unreadItems = []
vi.mock('../src/core/tenant/TenantContext', () => ({ useTenant: () => tenant }))
vi.mock('../src/core/notifications/NotificationContext', () => ({
  useNotifications: () => ({ operational: [], visibleAnnouncements: [], notificationItems: unreadItems, unreadItems, unreadCount: unreadItems.length, markRead: () => {}, markAllRead: () => {} }),
}))
vi.mock('../src/features/quality/review/QualityObjectives', () => ({ useObjectives: () => ({ objectives: [] }) }))
vi.mock('../src/features/calendar/useCalendarSources', () => ({ calendarKindsFor: () => ['controls', 'cultures', 'training', 'committees'], useCalendarSources: (_id, _kinds, _language, { enabled }) => enabled ? sources : null }))
vi.mock('../src/features/laboratory/hooks/useSamplesAwaitingReview', () => ({ useSamplesAwaitingReview: () => ({ rows: [], loading: false }) }))
vi.mock('../src/features/dashboard/dashboardCloudService', () => ({ loadDashboardMetrics: async () => ({}), readStoredDashboardMetrics: async () => null, peekDashboardMetrics: () => undefined }))
vi.mock('../src/features/dashboard/labHeadHomeService', () => ({ loadLabHeadFigures: async () => ({ samplesToday: 0, positivesWeek: 0 }) }))

const { DashboardPage } = await import('../src/features/dashboard/DashboardPage')
const { LanguageProvider } = await import('../src/core/i18n/LanguageContext')
vi.setConfig({ testTimeout: 20000 })
afterEach(() => { cleanup(); unreadItems = [] })

const day = hospitalToday()
const labTenant = (overrides = {}) => ({
  role: 'laboratory', actualRole: 'laboratory', isDemo: false, isRolePreview: true, tenant: { id: 'org-1' },
  membership: { departmentIds: ['dep-lab'], departmentName: 'Κεντρικά Εργαστήρια', departmentNames: ['Κεντρικά Εργαστήρια'], capabilities: [], customCapabilities: [] },
  moduleEnabled: () => true, canAccessRecord: () => true, ...overrides,
})
const open = () => render(<MemoryRouter><LanguageProvider><DashboardPage/></LanguageProvider></MemoryRouter>)
const control = (id: string, title: string, department: string, offset: number) => ({ id, title, category: 'equipment', assignments: { [department]: { nextDueAt: `${addDay(day, offset)}T08:00:00Z`, frequency: { kind: 'monthly' } } } })

describe('the home of a laboratory role', () => {
  it('lists only the laboratory\'s own controls in the next 7 days', async () => {
    sources = { controls: [control('C1', 'Ψυγείο αντιδραστηρίων', 'Κεντρικά Εργαστήρια', 2), control('C2', 'Ενδοσκόπια', 'Ενδοσκοπικό', 1), control('C3', 'Θερμοκοιτίδες', 'ΜΕΝΝ', 3)], training: null }
    tenant = labTenant()
    const { container } = open()
    await waitFor(() => expect(container.querySelector('.dashboard-week .dashboard-week-list')).toBeTruthy())
    const week = container.querySelector('.dashboard-week') as HTMLElement
    expect(week.textContent).toContain('Ψυγείο αντιδραστηρίων')
    expect(week.textContent).not.toContain('Ενδοσκόπια')
    expect(week.textContent).not.toContain('Θερμοκοιτίδες')
  })
  it('shows one short line when nothing concerns the user', async () => {
    sources = { controls: [control('C2', 'Ενδοσκόπια', 'Ενδοσκοπικό', 1)], training: null }
    tenant = labTenant()
    const { container } = open()
    await waitFor(() => expect(container.querySelector('.dashboard-week.is-empty')).toBeTruthy())
    const week = container.querySelector('.dashboard-week') as HTMLElement
    expect(week.querySelector('.dashboard-week-list')).toBeNull()
    expect(week.querySelector('.dashboard-week-none')?.textContent).toBe('Τίποτα για τις επόμενες 7 ημέρες')
  })
  it('keeps the whole hospital\'s week for a hospital-wide role', async () => {
    sources = { controls: [control('C1', 'Ψυγείο αντιδραστηρίων', 'Κεντρικά Εργαστήρια', 2), control('C2', 'Ενδοσκόπια', 'Ενδοσκοπικό', 1)], training: null }
    tenant = labTenant({ role: 'pharmacy', actualRole: 'pharmacy', membership: { departmentIds: [], capabilities: [], customCapabilities: [] } })
    const { container } = open()
    await waitFor(() => expect(container.querySelector('.dashboard-week .dashboard-week-list')).toBeTruthy())
    expect(container.querySelector('.dashboard-week')?.textContent).toContain('Ενδοσκόπια')
  })
  it('lists the unread notifications its line counts', async () => {
    sources = { controls: [], training: null }
    unreadItems = [{ id: 'x1', type: 'expiry', title: 'Λήξη αντιδραστηρίου', message: 'Κεντρικά Εργαστήρια', to: '/controls' }, { id: 'x2', type: 'lab_proposal', title: 'Θετικό δείγμα', message: '' }]
    tenant = labTenant()
    const { container } = open()
    await waitFor(() => expect(container.querySelector('#dashboard-announcements')).toBeTruthy())
    const card = container.querySelector('#dashboard-announcements') as HTMLElement
    expect(card.textContent).toContain('2 μη αναγνωσμένες ειδοποιήσεις')
    expect(card.querySelectorAll('.dashboard-announcements > button')).toHaveLength(2)
    expect(card.textContent).toContain('Λήξη αντιδραστηρίου')
    expect(card.textContent).not.toContain('θα εμφανίζονται εδώ')
  })
})
