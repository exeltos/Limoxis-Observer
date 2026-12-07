import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { checkSource } from '../_shared/clinicalSourceCheck.ts'

// The monthly check of the Platform update center (owner 29/11/2026): every clinical source, and the official pages of the
// protocols (content_area «protocols»), as the «Check now» button does. Called by pg_cron
// (private.clinical_sources_dispatch) with the scheduler secret from Vault, never by a browser. A source found changed waits
// for review in the update center; nothing in the protocols changes until the Platform Owner approves it.

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const PARALLEL = 4

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)
  const url = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !service) return reply({ error: 'Function is not configured' }, 500)
  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } })

  const secret = req.headers.get('x-limoxis-scheduler') || ''
  const { data: valid, error: secretError } = await admin.rpc('platform_scheduler_secret_valid', { p_secret: secret })
  if (secretError || valid !== true) return reply({ error: 'Unauthorized' }, 401)

  const { data: run } = await admin.from('platform_update_runs').insert({ trigger: 'scheduled', status: 'running' }).select('id').single()
  try {
    const { data: sources, error } = await admin.from('clinical_content_sources').select('*').order('authority')
    if (error) throw error
    const queue = [...(sources || [])]
    let checked = 0, changed = 0, errors = 0
    const changes: string[] = []
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      for (let source = queue.shift(); source; source = queue.shift()) {
        const result = await checkSource(admin, source, null)
        checked += 1
        if (!result.ok) errors += 1
        if (result.changed) { changed += 1; changes.push(source.name) }
      }
    }))
    if (run?.id) await admin.from('platform_update_runs').update({ status: 'completed', completed_at: new Date().toISOString(), checked_count: checked, changed_count: changed, error_count: errors, summary: { changes } }).eq('id', run.id)
    return reply({ ok: true, checked, changed, errors })
  } catch (caught) {
    const message = String((caught as Error)?.message || caught).slice(0, 300)
    if (run?.id) await admin.from('platform_update_runs').update({ status: 'failed', completed_at: new Date().toISOString(), summary: { error: message } }).eq('id', run.id)
    return reply({ ok: false, error: message }, 500)
  }
})
