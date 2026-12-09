// The bell's count is one number for the hospital and role, whatever the screen:
// it shows only once every source has answered (owner, 9/12/2026: 9 on
// Surveillance, 12 on Indicators, 13 elsewhere while the sources were loading).
import { describe, expect, it } from 'vitest'
import { BELL_SOURCES, bellBadge, bellSourcesReady } from '../src/core/notifications/NotificationContext'
import { readSource } from './helpers/readSource'

describe('notification bell count', () => {
  it('is hidden until every source has answered for this hospital and role', () => {
    const key = 'org-1|hospital_admin|demo'
    const all = Object.fromEntries(BELL_SOURCES.map(source => [source, key]))
    expect(bellSourcesReady({}, key)).toBe(false)
    expect(bellSourcesReady({ ...all, data: 'org-1|doctor|demo' }, key)).toBe(false)
    expect(bellSourcesReady(all, key)).toBe(true)
    // Expiry alerts still being worked out: not ready yet.
    expect(bellSourcesReady(all, key, true)).toBe(false)
  })

  it('shows the full count only when ready', () => {
    expect(bellBadge(9, false)).toBeNull()
    expect(bellBadge(0, true)).toBeNull()
    expect(bellBadge(13, true)).toBe('13')
    expect(bellBadge(120, true)).toBe('99+')
  })

  it('the top bar reads the one count of the notification context', () => {
    const shell = readSource('src/app/AppShell.tsx')
    expect(shell).toContain('bellBadge(notifications.unreadCount,notifications.ready)')
    const context = readSource('src/core/notifications/NotificationContext.tsx')
    expect(context).toContain(".then(()=>loaded('data'))")
    expect(context).toContain(".then(()=>loaded('legislation'))")
    expect(context).toContain(".then(()=>loaded('announcements'))")
  })
})
