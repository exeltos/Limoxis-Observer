// Έλεγχος μιας κλινικής πηγής του Κέντρου ενημερώσεων πλατφόρμας (refresh-clinical-source από το κουμπί, clinical-sources-watch
// κάθε μήνα). Για τις πηγές «protocols» (η επίσημη σελίδα μιας οδηγίας: NICE, RCOG, ACOG, SOGC…) συγκρίνεται μόνο η ένδειξη
// έκδοσης της σελίδας (π.χ. «Last updated: 9 June 2026», «3rd edition», «Reaffirmed 2025»), όχι ολόκληρη η σελίδα, ώστε
// ένα banner ή ένα μενού να μη φαίνεται ως νέα έκδοση (ιδιοκτήτης 29/11/2026). Οι άλλες πηγές συγκρίνονται όπως πριν, με το
// αποτύπωμα (SHA-256) ολόκληρης της σελίδας.

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec'
const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})\\.?,?\\s+\\d{4}|(?:${MONTHS})\\.?\\s+\\d{1,2},?\\s+\\d{4}|(?:${MONTHS})\\.?\\s+\\d{4}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{4})`
// What a guideline page says of its edition: a label and the date or edition that follows it.
const MARKERS = [
  new RegExp(`\\b(last\\s+updated|last\\s+reviewed|updated|published|publication\\s+date|date\\s+of\\s+publication|reaffirmed|reviewed|revised|effective)\\s*(?:on|:|-)?\\s*(${DATE})`, 'gi'),
  /\b(\d+(?:st|nd|rd|th)\s+edition)\b/gi,
  /\b(interim\s+update)\b/gi,
]

// The page as plain text: no scripts, styles or tags, entities decoded, spaces collapsed.
export function pageText(html: string) {
  return String(html || '')
    .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim()
}

// The edition marker of a guideline page: its edition labels and dates, each once, in a stable order; '' when the page
// shows none (then nothing is compared, the page is not taken as changed).
export function extractVersionMarker(html: string) {
  const text = pageText(html)
  const found = new Set<string>()
  for (const pattern of MARKERS) {
    pattern.lastIndex = 0
    for (const match of text.matchAll(pattern)) found.add(match.slice(1).filter(Boolean).join(' ').replace(/\s+/g, ' ').toLowerCase())
  }
  return [...found].sort().join(' · ').slice(0, 400)
}

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export interface SourceRow { id: string, source_url: string, content_area?: string | null, current_version?: string | null, last_content_hash?: string | null, last_changed_at?: string | null }
export interface CheckOutcome { sourceId: string, status: number, ok: boolean, changed: boolean, marker: string | null, note: string }

// What one check found, from the fetched page: changed or not, the new marker / hash and the note of the history row.
export async function compareSource(source: SourceRow, httpStatus: number, body: string) {
  const hash = await sha256(body)
  const ok = httpStatus >= 200 && httpStatus < 300
  if (source.content_area === 'protocols') {
    const marker = ok ? extractVersionMarker(body) : ''
    const before = source.current_version || ''
    const changed = Boolean(ok && marker && before && marker !== before)
    const note = !ok ? `Η σελίδα του φορέα απάντησε ${httpStatus}· δεν ελέγχθηκε αυτόματα.`
      : !marker ? 'Δεν βρέθηκε ένδειξη έκδοσης στη σελίδα· ελέγξτε την χειροκίνητα.'
      : changed ? `Νέα ένδειξη έκδοσης: ${marker} (πριν: ${before}). Χρειάζεται κλινικός έλεγχος.`
      : before ? 'Η έκδοση δεν άλλαξε.' : `Πρώτη ένδειξη έκδοσης: ${marker}.`
    return { hash, ok, changed, marker: marker || before || null, note }
  }
  const changed = Boolean(ok && source.last_content_hash && source.last_content_hash !== hash)
  return { hash, ok, changed, marker: source.current_version ?? null, note: changed ? 'Source content changed; clinical review required.' : 'No source content change detected.' }
}

// Fetch one source, compare and record it (history row, source row). checkedBy is the Platform Owner, or null for the
// monthly check.
// deno-lint-ignore no-explicit-any
export async function checkSource(admin: any, source: SourceRow, checkedBy: string | null): Promise<CheckOutcome> {
  let status = 0, body = ''
  try {
    const response = await fetch(source.source_url, { headers: { 'user-agent': 'Limoxis-Observer-Clinical-Governance/1.0', accept: 'text/html,application/xhtml+xml' }, redirect: 'follow', signal: AbortSignal.timeout(20000) })
    status = response.status
    body = (await response.text()).slice(0, 3_000_000)
  } catch (caught) {
    body = ''
    status = 0
    console.warn('clinical source fetch failed', source.id, String((caught as Error)?.message || caught).slice(0, 200))
  }
  const result = await compareSource(source, status, body)
  const now = new Date().toISOString()
  await admin.from('clinical_content_source_history').insert({
    source_id: source.id, checked_by: checkedBy, http_status: status || null, content_hash: result.hash, previous_hash: source.last_content_hash,
    change_detected: result.changed, note: result.note, review_status: result.changed ? 'pending' : 'none',
  })
  await admin.from('clinical_content_sources').update({
    last_checked_at: now, last_changed_at: result.changed ? now : source.last_changed_at, last_http_status: status || null,
    last_content_hash: result.ok ? result.hash : source.last_content_hash, current_version: result.marker,
    status: result.ok ? (result.changed ? 'changed' : 'current') : 'error', updated_at: now,
  }).eq('id', source.id)
  return { sourceId: source.id, status, ok: result.ok, changed: result.changed, marker: result.marker, note: result.note }
}
