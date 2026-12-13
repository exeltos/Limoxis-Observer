import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { demoLiveMessages } from '../src/core/notifications/liveMessagesService'

describe('Live messages (owner, 13/12/2026)', () => {
  const migration = readSource('supabase/migrations/20261231672100_user_live_messages.sql')

  it('the database writes them for one user, who alone reads and marks them', () => {
    expect(migration).toContain('using (recipient_user_id = (select auth.uid()) and public.is_org_member(organization_id))')
    expect(migration).toContain('create policy user_messages_network_gate on public.user_messages as restrictive')
    expect(migration).toContain('grant update (popped_at, read_at) on public.user_messages to authenticated')
    expect(migration).toContain('security invoker')
    expect(migration).not.toMatch(/^\s*(drop|revoke|delete)\b/im)
    expect(migration).toContain('alter publication supabase_realtime add table public.user_messages')
  })

  it('the first events: a training, a corrective action, a new report and a serious adverse event', () => {
    expect(migration).toContain("'training_assigned'")
    expect(migration).toContain("'capa_assigned'")
    expect(migration).toContain("'incident_reported'")
    expect(migration).toContain("'incident_serious'")
    expect(migration).toContain("m.role in ('hospital_director', 'hospital_admin')")
    // never_event is the kind of never event (text), not a flag.
    expect(migration).toContain("nullif(new.never_event, '') is not null")
  })

  it('a message never carries a patient or a free-text title of a record', () => {
    expect(migration).not.toMatch(/new\.(linked_patient_id|patient_reference|involved_people|description)\b/)
    expect(migration).not.toContain('nullif(new.title')
  })

  it('the cards: their own component, not the old message, and the bell keeps the unread ones', () => {
    expect(readSource('src/core/notifications/NotificationPopup.tsx')).toContain("item.type !== 'live'")
    expect(readSource('src/app/AppShell.tsx')).toContain('<LiveMessageCards hold={briefingOpen||birthdayOpen}/>')
    const cards = readSource('src/core/notifications/LiveMessageCards.tsx')
    expect(cards).toContain("n.markLive([String(item.liveId)], 'read')")
    expect(cards).toContain("'popped')")
    const context = readSource('src/core/notifications/NotificationContext.tsx')
    expect(context).toContain('const liveQueue=useMemo(()=>liveItems.filter(item=>!item.popped),[liveItems])')
  })

  it('the Demo shows sample messages for the role, the oldest first', () => {
    const staff = demoLiveMessages('department_user', Date.parse('2026-12-13T10:00:00Z'))
    expect(staff.map(row => row.kind)).toEqual(['training_assigned', 'capa_assigned'])
    const quality = demoLiveMessages('quality_manager', Date.parse('2026-12-13T10:00:00Z'))
    expect(quality.map(row => row.kind)).toContain('incident_serious')
    expect([...quality].sort((a, b) => a.created_at.localeCompare(b.created_at))).toEqual(quality)
  })
})
