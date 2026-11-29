// Πρωτόκολλα: το επίσημο PDF του φορέα στη νέα έκδοση (owner, 29/11/2026).
import { describe, expect, it } from 'vitest'
import { choosePdf, isPdf, pdfFileName, pdfLinks } from '../supabase/functions/_shared/protocolPdf.ts'
import { readSource } from './helpers/readSource'

describe('the issuer PDF of a guideline page', () => {
  it('finds the NICE guideline PDF, not the patient information', () => {
    const page = 'https://www.nice.org.uk/guidance/ng235'
    const html = `<a href="/guidance/ng235/resources/information-for-the-public-pdf-111">Info</a>
      <a href="/guidance/ng235/resources/intrapartum-care-pdf-66143958279109">Download guidance (PDF)</a>
      <a href="/guidance/ng235/evidence/a-evidence-review-pdf-222">Evidence</a>`
    const links = pdfLinks(html, page)
    expect(links).toHaveLength(3)
    expect(choosePdf(links, page)).toBe('https://www.nice.org.uk/guidance/ng235/resources/intrapartum-care-pdf-66143958279109')
  })
  it('takes a guideline PDF on other sites and nothing when there is none', () => {
    const page = 'https://www.rcog.org.uk/guidance/x/'
    expect(choosePdf(pdfLinks('<a href="/media/abc/gtg42-shoulder-dystocia.pdf">PDF</a><a href="/media/form.pdf">form</a>', page), page)).toBe('https://www.rcog.org.uk/media/abc/gtg42-shoulder-dystocia.pdf')
    expect(choosePdf(pdfLinks('<a href="/about">About</a>', page), page)).toBe('')
  })
  it('names the file by the issuer and the day and checks the PDF signature', () => {
    expect(pdfFileName('NICE NG235', '2026-11-29')).toBe('NICE NG235 2026-11-29.pdf')
    expect(pdfFileName('ERC 2025 – Adult ALS / Paediatric', '2026-11-29')).toBe('ERC 2025 Adult ALS Paediatric 2026-11-29.pdf')
    expect(isPdf(new TextEncoder().encode('%PDF-1.7 ...'))).toBe(true)
    expect(isPdf(new TextEncoder().encode('<html>'))).toBe(false)
  })
  it('an approved source change also fetches the new PDF', () => {
    const sql = readSource('supabase/migrations/20261231646400_protocol_pdf_fetch.sql')
    expect(sql).toMatch(/perform private\.protocol_pdf_dispatch\(v_ids\)/)
    expect(sql).not.toMatch(/\bdrop\s|\bdelete\s+from\b/i)
  })
})
