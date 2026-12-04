// «Δράσεις μετά το συμβάν» of an incident (owner 02/12/2026): one entry per action, its author (name, role, department,
// date and time) stamped by the database (add_quality_incident_action); never changed or deleted. The Demo keeps them
// in memory, stamped with the Demo user.
import { cloudClient } from '../../core/supabase/cloudContext'

export interface IncidentAction { id: string, body: string, authorName: string, authorRole: string, authorDepartment: string, createdAt: string }

const demo = new Map<string, IncidentAction[]>()

export async function loadIncidentActions(incidentId: string | null | undefined, { isDemo = false } = {}): Promise<IncidentAction[]> {
  if (!incidentId) return []
  if (isDemo) return [...(demo.get(incidentId) || [])]
  const { data, error } = await cloudClient().from('quality_incident_actions').select('id,body,author_name,author_role,author_department,created_at').eq('incident_id', incidentId).order('created_at')
  if (error) throw error
  return (data || []).map(row => ({ id: row.id, body: row.body, authorName: row.author_name, authorRole: row.author_role, authorDepartment: row.author_department, createdAt: row.created_at }))
}

export async function addIncidentAction(incidentId: string, body: string, { isDemo = false, demoAuthor = { name: '', role: '', department: '' } } = {}): Promise<IncidentAction> {
  if (isDemo) {
    const entry = { id: `demo-${Date.now()}`, body: body.trim(), authorName: demoAuthor.name, authorRole: demoAuthor.role, authorDepartment: demoAuthor.department, createdAt: new Date().toISOString() }
    demo.set(incidentId, [...(demo.get(incidentId) || []), entry])
    return entry
  }
  const { data, error } = await cloudClient().rpc('add_quality_incident_action', { p_incident_id: incidentId, p_body: body })
  if (error) throw error
  const row = (data || {}) as Record<string, string>
  return { id: row.id, body: body.trim(), authorName: row.authorName || '', authorRole: row.authorRole || '', authorDepartment: row.authorDepartment || '', createdAt: row.createdAt || new Date().toISOString() }
}

// How many actions each incident has (the list's «Δράσεις» column): the rows the account may read.
export async function loadIncidentActionCounts({ isDemo = false } = {}): Promise<Map<string, number>> {
  if (isDemo) return new Map([...demo].map(([id, rows]) => [id, rows.length]))
  const { data, error } = await cloudClient().from('quality_incident_actions').select('incident_id')
  if (error) throw error
  const counts = new Map<string, number>()
  for (const row of data || []) counts.set(row.incident_id, (counts.get(row.incident_id) || 0) + 1)
  return counts
}
