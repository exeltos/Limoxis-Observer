// @vitest-environment jsdom
// Νέες ειδοποιήσεις ως μήνυμα (ιδιοκτήτης 02/12/2026): «Θα το δω αργότερα» τις αφήνει στο καμπανάκι, «Ολοκληρώθηκε» τις
// σημειώνει διαβασμένες· όσες υπήρχαν στη σύνδεση είναι της πρωινής ενημέρωσης.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter } from 'react-router-dom'

const state = { unreadItems: [] as Record<string, unknown>[], operational: [] as Record<string, unknown>[], markRead: vi.fn() }
vi.mock('../src/core/notifications/NotificationContext', () => ({ useNotifications: () => state }))
const { LanguageProvider } = await import('../src/core/i18n/LanguageContext')
const { NotificationPopup } = await import('../src/core/notifications/NotificationPopup')

const view = () => render(<MemoryRouter><LanguageProvider><NotificationPopup userKey="u1" hold={false} /></LanguageProvider></MemoryRouter>)

afterEach(() => { cleanup(); sessionStorage.clear(); vi.useRealTimers(); state.markRead.mockReset() })

describe('notification popup', () => {
  it('leaves what was there at sign-in to the briefing and shows only what arrives later', async () => {
    vi.useFakeTimers()
    state.unreadItems = [{ id: 'a', title: 'Παλιά', type: 'operational' }]
    const { rerender } = view()
    await act(async () => { vi.advanceTimersByTime(4500) })
    expect(screen.queryByText('Παλιά')).toBeNull()
    state.unreadItems = [{ id: 'a', title: 'Παλιά', type: 'operational' }, { id: 'b', title: 'Νέα αναφορά συμβάντος στο τμήμα', type: 'announcement' }]
    rerender(<MemoryRouter><LanguageProvider><NotificationPopup userKey="u1" hold={false} /></LanguageProvider></MemoryRouter>)
    expect(screen.getAllByText('Νέα αναφορά συμβάντος στο τμήμα').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Ολοκληρώθηκε' }))
    expect(state.markRead).toHaveBeenCalledWith('b')
    expect(screen.queryByText('Θα το δω αργότερα')).toBeNull()
  })
  it('never shows the day’s counters (controls today, overdue controls)', async () => {
    vi.useFakeTimers()
    sessionStorage.setItem('limoxis.popup.seen.u1', '[]')
    state.unreadItems = [{ id: 'controlsDueToday', title: 'Έλεγχοι για σήμερα', count: 9 }]
    state.operational = [{ id: 'controlsDueToday', title: 'Έλεγχοι για σήμερα', count: 9 }]
    view()
    await act(async () => { vi.advanceTimersByTime(4500) })
    expect(screen.queryByText('Έλεγχοι για σήμερα')).toBeNull()
    state.operational = []
  })
  it('keeps a notification unread with «Θα το δω αργότερα»', async () => {
    vi.useFakeTimers()
    sessionStorage.setItem('limoxis.popup.seen.u1', '[]')
    state.unreadItems = [{ id: 'c', title: 'Υπενθύμιση', type: 'announcement' }]
    view()
    await act(async () => { vi.advanceTimersByTime(4500) })
    fireEvent.click(screen.getByRole('button', { name: 'Θα το δω αργότερα' }))
    expect(state.markRead).not.toHaveBeenCalled()
    expect(screen.queryByText('Υπενθύμιση')).toBeNull()
  })
})
