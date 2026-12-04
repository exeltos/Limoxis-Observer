import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { choosePdf, isPdf, pdfFileName, pdfLinks } from '../_shared/protocolPdf.ts'

// The issuer's PDF for the new versions «For approval» of protocols (owner 29/11/2026). Called by pg_cron / the database
// (private.protocol_pdf_dispatch) with the scheduler secret from Vault, never by a browser. For each document asked (or every
// protocol in «review» with an official link and no file): the official page → its PDF → the attachments bucket and an
// attachments row. A page that needs a membership or blocks automated access is left with its link only.

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const BUCKET = 'attachments'
const MAX_BYTES = 25 * 1024 * 1024
const UA = 'Limoxis-Observer-Clinical-Governance/1.0'
// Storage keys take ASCII only: «ΕΟΠΕ 11η έκδοση 2026-11-29.pdf» → «11_2026-11-29.pdf»; the attachment keeps its Greek name.
const storageName = (name: string) => name.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_+/, '') || 'guideline.pdf'

async function fetchPdf(sourceUrl: string, hint: string): Promise<{ bytes: Uint8Array, url: string } | { error: string }> {
  const head = await fetch(sourceUrl, { headers: { 'user-agent': UA, accept: 'text/html,application/pdf' }, redirect: 'follow', signal: AbortSignal.timeout(25000) })
  if (!head.ok) return { error: `page ${head.status}` }
  const type = head.headers.get('content-type') || ''
  if (/application\/pdf/i.test(type)) {
    const bytes = new Uint8Array(await head.arrayBuffer())
    return isPdf(bytes) ? { bytes, url: head.url || sourceUrl } : { error: 'not a PDF' }
  }
  const html = await head.text()
  const pdfUrl = choosePdf(pdfLinks(html, head.url || sourceUrl), head.url || sourceUrl, hint)
  if (!pdfUrl) return { error: 'no PDF on the page' }
  const res = await fetch(pdfUrl, { headers: { 'user-agent': UA, accept: 'application/pdf' }, redirect: 'follow', signal: AbortSignal.timeout(60000) })
  if (!res.ok) return { error: `pdf ${res.status}` }
  const length = Number(res.headers.get('content-length') || 0)
  if (length > MAX_BYTES) return { error: 'PDF too large' }
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.length > MAX_BYTES) return { error: 'PDF too large' }
  return isPdf(bytes) ? { bytes, url: res.url || pdfUrl } : { error: 'not a PDF' }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)
  const url = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !service) return reply({ error: 'Function is not configured' }, 500)
  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data: valid, error: secretError } = await admin.rpc('platform_scheduler_secret_valid', { p_secret: req.headers.get('x-limoxis-scheduler') || '' })
  if (secretError || valid !== true) return reply({ error: 'Unauthorized' }, 401)

  const body = await req.json().catch(() => ({}))
  const ids: string[] = Array.isArray(body?.documentIds) ? body.documentIds.filter((id: unknown) => typeof id === 'string').slice(0, 200) : []
  let query = admin.from('controlled_documents').select('id,organization_id,code,title,source_issuer,source_url,status').eq('document_type', 'protocol').eq('status', 'review').not('source_url', 'is', null)
  if (ids.length) query = query.in('id', ids)
  const { data: docs, error } = await query.limit(200)
  if (error) return reply({ ok: false, error: error.message }, 500)

  const day = new Date().toISOString().slice(0, 10)
  const results: { code: string, ok: boolean, note: string }[] = []
  const cache = new Map<string, Promise<{ bytes: Uint8Array, url: string } | { error: string }>>()
  for (const doc of docs || []) {
    const { count } = await admin.from('attachments').select('id', { count: 'exact', head: true }).eq('entity_type', 'controlled_document').eq('entity_id', doc.id).is('deleted_at', null)
    if ((count || 0) > 0) { results.push({ code: doc.code, ok: true, note: 'has a file already' }); continue }
    try {
      if (!cache.has(doc.source_url)) cache.set(doc.source_url, fetchPdf(doc.source_url, `${doc.title || ''} ${doc.source_issuer || ''}`))
      const found = await cache.get(doc.source_url)!
      if ('error' in found) { results.push({ code: doc.code, ok: false, note: found.error }); continue }
      const name = pdfFileName(doc.source_issuer || doc.code, day)
      const path = `${doc.organization_id}/controlled_document/${doc.id}/${Date.now()}-${storageName(name)}`
      const { error: upError } = await admin.storage.from(BUCKET).upload(path, found.bytes, { contentType: 'application/pdf', upsert: false })
      if (upError) { results.push({ code: doc.code, ok: false, note: `upload: ${upError.message}` }); continue }
      const { error: rowError } = await admin.from('attachments').insert({
        organization_id: doc.organization_id, entity_type: 'controlled_document', entity_id: doc.id, file_name: name, storage_path: path,
        mime_type: 'application/pdf', size_bytes: found.bytes.length,
        metadata: { source: 'issuer', category: 'generalDocument', source_url: found.url, page_url: doc.source_url, fetched_at: new Date().toISOString(), description: `Επίσημο PDF του φορέα (${doc.source_issuer || ''}), λήψη ${day}.` },
      })
      results.push({ code: doc.code, ok: !rowError, note: rowError ? `row: ${rowError.message}` : `${Math.round(found.bytes.length / 1024)} KB` })
    } catch (caught) {
      results.push({ code: doc.code, ok: false, note: String((caught as Error)?.message || caught).slice(0, 120) })
    }
  }
  return reply({ ok: true, checked: results.length, attached: results.filter(r => r.ok && r.note !== 'has a file already').length, results })
})
