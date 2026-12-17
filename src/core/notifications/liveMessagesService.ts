import { cloudClient } from '../supabase/cloudContext'

// Live messages (owner, 13/12/2026): what matters to a user (a training assigned, a new incident report, a corrective
// action assigned...) is written by the database for that user only (public.user_messages) and reaches an open session
// at once through Supabase Realtime; whoever was away sees the ones not answered yet, oldest first, at sign-in.
export interface LiveMessage {
  id: string
  kind: string
  tone: 'info' | 'warning' | 'danger'
  title_el: string
  title_en: string
  body_el: string | null
  body_en: string | null
  link: string | null
  entity_id?: string | null
  created_at: string
  popped_at: string | null
  read_at: string | null
}

export type LiveMessageState = 'popped' | 'read' | 'unread'

const COLUMNS = 'id,kind,tone,title_el,title_en,body_el,body_en,link,entity_id,created_at,popped_at,read_at'
// The bell keeps two weeks of read messages; the unread and unanswered ones stay however old.
const KEEP_DAYS = 14

export async function loadLiveMessages(organizationId: string): Promise<LiveMessage[]> {
  const since = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString()
  const { data, error } = await cloudClient(organizationId).from('user_messages').select(COLUMNS)
    .eq('organization_id', organizationId).or(`read_at.is.null,popped_at.is.null,created_at.gte.${since}`)
    .order('created_at', { ascending: true }).limit(100)
  if (error) throw error
  return (data || []) as LiveMessage[]
}

export async function markLiveMessages(ids: string[], state: LiveMessageState): Promise<void> {
  if (!ids.length) return
  const { error } = await cloudClient().rpc('user_message_mark', { p_ids: ids, p_state: state })
  if (error) throw error
}

// New rows for this user, as they are written. Returns the unsubscribe.
export function subscribeLiveMessages(userId: string, organizationId: string, onMessage: (message: LiveMessage) => void): () => void {
  const client = cloudClient()
  const channel = client.channel(`user-messages-${userId}-${organizationId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'user_messages', filter: `recipient_user_id=eq.${userId}` }, (payload: { new: LiveMessage & { organization_id?: string } }) => {
      if (payload.new?.organization_id === organizationId) onMessage(payload.new)
    })
    .subscribe()
  return () => { void client.removeChannel(channel) }
}

// Indicator messages (owner, 15/12/2026): the month's check runs in the database in small steps (one hospital or
// department and one month each), started here in the background for the roles that receive the hospital's
// indicator messages; once a day per hospital and session is enough (the database keeps what it has done).
export const INDICATOR_ALERT_ROLES = ['platform_owner', 'infection_control_lead', 'infection_control_member', 'quality_manager', 'hospital_admin', 'hospital_director']
const INDICATOR_ALERT_STEPS = 60

export async function runIndicatorAlerts(organizationId: string, today: string): Promise<number> {
  const key = `limoxis.indicatorAlerts.${organizationId}`
  try { if (window.sessionStorage.getItem(key) === today) return 0; window.sessionStorage.setItem(key, today) } catch { /* no storage: run anyway */ }
  let steps = 0
  while (steps < INDICATOR_ALERT_STEPS) {
    const { data, error } = await cloudClient(organizationId).rpc('indicator_alerts_step', { p_organization_id: organizationId })
    if (error || !data) break
    steps += 1
  }
  return steps
}

// The Demo has no database: a few sample messages for the role, so the card can be seen.
export function demoLiveMessages(role: string | null | undefined, now = Date.now()): LiveMessage[] {
  const at = (minutes: number) => new Date(now - minutes * 60000).toISOString()
  const base = { popped_at: null, read_at: null }
  const rows: LiveMessage[] = [
    { ...base, id: 'demo-live-training', kind: 'training_assigned', tone: 'info', title_el: 'Σας ανατέθηκε εκπαίδευση', title_en: 'A training was assigned to you', body_el: 'Υγιεινή χεριών · έως 20/01/2027', body_en: 'Hand hygiene · by 20/01/2027', link: '/training', created_at: at(40) },
    { ...base, id: 'demo-live-capa', kind: 'capa_assigned', tone: 'warning', title_el: 'Σας ανατέθηκε διορθωτική ενέργεια', title_en: 'A corrective action was assigned to you', body_el: 'ΔΕ-2026-014 · ΜΕΘ · έως 15/01/2027', body_en: 'CA-2026-014 · ICU · by 15/01/2027', link: '/quality', created_at: at(12) },
  ]
  if (['quality_manager', 'hospital_admin', 'hospital_director', 'demo'].includes(String(role || ''))) {
    rows.push({ ...base, id: 'demo-live-incident', kind: 'incident_serious', tone: 'danger', title_el: 'Σοβαρό ανεπιθύμητο συμβάν', title_en: 'Serious adverse event', body_el: 'ΣΥΜ-2026-031 · Χειρουργική', body_en: 'INC-2026-031 · Surgery', link: '/quality', created_at: at(2) })
    rows.push({ ...base, id: 'demo-live-indicator', kind: 'indicator_breach', tone: 'danger', title_el: 'Εκτός στόχου: Υγιεινή χεριών', title_en: 'Off target: Hand hygiene', body_el: 'ΜΕΘ · Νοέμβριος: 72% (στόχος 80%) · Οκτώβριος: 84%', body_en: 'ICU · November: 72% (target 80%) · October: 84%', link: '/indicators', created_at: at(1) })
  }
  // Expiry replacement requests (owner, 17/12/2026): the Directorate's request to approve, the pharmacy's medicines to deliver.
  if (['division_director', 'hospital_admin', 'demo'].includes(String(role || ''))) {
    rows.push({ ...base, id: 'demo-live-replacement', kind: 'expiry_replacement_submitted', tone: 'warning', title_el: 'Αίτημα αντικατάστασης ληγμένων', title_en: 'Expired items replacement request', body_el: 'ΜΕΘ · 3 υλικά προς έγκριση', body_en: 'ICU · 3 items to approve', link: '/replacements?request=repl-demo-1', entity_id: null, created_at: at(12) })
  }
  if (role === 'pharmacy') {
    rows.push({ ...base, id: 'demo-live-replacement-medicines', kind: 'expiry_replacement_medicines', tone: 'info', title_el: 'Εγκεκριμένα φάρμακα για αντικατάσταση', title_en: 'Approved medicines to replace', body_el: 'Χειρουργική · 1', body_en: 'Surgery · 1', link: '/pharmacy?tab=replacements', entity_id: null, created_at: at(20) })
  }
  return rows
}
