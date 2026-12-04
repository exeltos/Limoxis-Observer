// Κέντρο ενημερώσεων πλατφόρμας › Πρωτόκολλα (owner, 29/11/2026): a guideline page is compared by its edition marker,
// not by its whole content.
import { describe, expect, it } from 'vitest'
import { compareSource, extractVersionMarker, pageText } from '../supabase/functions/_shared/clinicalSourceCheck.ts'
import { readSource } from './helpers/readSource'

const nice = (updated: string, banner = '') => `<html><head><script>var x = "Last updated: 1 January 2000"</script></head><body>${banner}<h1>Intrapartum care</h1><p>NICE guideline [NG235] Published: 29 September 2023 Last updated: ${updated}</p></body></html>`

describe('edition marker of a guideline page', () => {
  it('reads the dates and editions the page shows, not the scripts', () => {
    expect(pageText('<p>A&nbsp;&amp;&#66;</p><style>p{}</style>')).toBe('A &B')
    expect(extractVersionMarker(nice('9 June 2026'))).toBe('last updated 9 june 2026 · published 29 september 2023')
    expect(extractVersionMarker('<p>Shoulder Dystocia (Green-top Guideline No. 42) 3rd edition. Published 27/08/2026</p>')).toBe('3rd edition · published 27/08/2026')
    expect(extractVersionMarker('<p>Committee Opinion 736, May 2018. Reaffirmed 2025</p>')).toBe('reaffirmed 2025')
    expect(extractVersionMarker('<p>No dates here</p>')).toBe('')
  })

  it('a new banner is not a new edition; a new date is', async () => {
    const source = { id: 's', source_url: 'https://www.nice.org.uk/guidance/ng235', content_area: 'protocols', current_version: extractVersionMarker(nice('9 June 2026')), last_content_hash: 'x' }
    const same = await compareSource(source, 200, nice('9 June 2026', '<div>Cookie banner, new menu</div>'))
    expect(same.changed).toBe(false)
    const next = await compareSource(source, 200, nice('2 March 2027'))
    expect(next.changed).toBe(true)
    expect(next.marker).toBe('last updated 2 march 2027 · published 29 september 2023')
    expect(next.note).toMatch(/Νέα ένδειξη έκδοσης/)
  })

  it('a blocked page or one without a marker is not taken as changed', async () => {
    const source = { id: 's', source_url: 'https://www.jogc.com/x', content_area: 'protocols', current_version: 'published 2020', last_content_hash: 'x' }
    expect((await compareSource(source, 403, 'blocked')).changed).toBe(false)
    expect((await compareSource(source, 200, '<p>nothing</p>')).changed).toBe(false)
    const first = await compareSource({ ...source, current_version: null }, 200, nice('9 June 2026'))
    expect(first.changed).toBe(false)
    expect(first.note).toMatch(/Πρώτη ένδειξη έκδοσης/)
  })

  it('other sources are still compared by their whole content', async () => {
    const source = { id: 's', source_url: 'https://www.rcp.ac.uk/news2', content_area: 'clinical_scales', last_content_hash: 'old' }
    expect((await compareSource(source, 200, '<p>x</p>')).changed).toBe(true)
  })

  it('the protocols join the update center, are checked monthly and an approved change opens a revision', () => {
    const sql = readSource('supabase/migrations/20261231646200_protocol_sources_update_center.sql')
    expect(sql).toMatch(/content_area = 'protocols'/)
    expect(sql).toMatch(/cron\.schedule\('limoxis-clinical-sources-watch', '23 5 1 \* \*'/)
    expect(sql).toMatch(/'review', split_part/)
    expect(sql).not.toMatch(/\bdrop\s|\bdelete\s+from\b/i)
  })
})
