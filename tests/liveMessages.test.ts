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

  it('the rest of the approved table, checked each morning for what falls due', () => {
    const events = readSource('supabase/migrations/20261231672200_user_live_messages_events.sql')
    for (const kind of ['document_read', 'committee_invitation', 'minutes_approval', 'incident_department', 'capa_department', 'mdr_result', 'isolation_required', 'lab_proposal_completed', 'antimicrobial_approval', 'occupational_exposure', 'training_overdue', 'capa_overdue', 'decision_overdue', 'certificate_expiring', 'vaccination_expiring']) expect(events).toContain(`'${kind}'`)
    expect(events).toContain("select cron.schedule('limoxis-user-messages-daily'")
    // Department roles hear only their own departments.
    expect(events).toContain("m.role::text not in ('department_manager', 'link_nurse')")
    expect(events).not.toMatch(/new\.(patient_full_name|patient_identifier|member_name|employee_name)\b/)
    expect(events).not.toMatch(/^\s*(drop|revoke|delete)\b/im)
  })

  it('an overdue department check reaches the Department Manager and the assignee, every 15 minutes', () => {
    const controls = readSource('supabase/migrations/20261231672300_user_live_messages_controls.sql')
    // The one overdue rule every screen uses, and Controls locked means no message.
    expect(controls).toContain('private.control_overdue_assignments(v_org, null, v_now)')
    expect(controls).toContain("private.org_modules_locked(v_org, array['controls'])")
    expect(controls).toContain("private.user_message_members(v_org, array['department_manager'], r.department_id)")
    expect(controls).toContain("'control_overdue_' || to_char(r.next_due_at")
    expect(controls).toContain("where a.next_due_at > v_now - interval '3 days'")
    expect(controls).toContain("select cron.schedule('limoxis-user-messages-controls', '*/15 * * * *'")
    expect(controls).not.toMatch(/^\s*(drop|revoke|delete)\b/im)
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
