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
    expect(choosePdf(pdfLinks('<a href="/media/abc/gtg42-shoulder-dystocia.pdf">PDF</a><a href="/media/form.pdf">form</a>', page), page, 'Shoulder Dystocia (Green-top Guideline No. 42)')).toBe('https://www.rcog.org.uk/media/abc/gtg42-shoulder-dystocia.pdf')
    expect(choosePdf(pdfLinks('<a href="/about">About</a>', page), page, 'Shoulder Dystocia')).toBe('')
  })
  it('takes the article PDF by its id and a guideline PDF by its number', () => {
    const article = 'https://ccforum.biomedcentral.com/articles/10.1186/s13054-023-04327-7'
    expect(choosePdf(pdfLinks('<a href="https://link.springer.com/content/pdf/10.1186/s13054-023-04327-7.pdf">PDF</a>', article), article, 'The European guideline on management of major bleeding')).toBe('https://link.springer.com/content/pdf/10.1186/s13054-023-04327-7.pdf')
    const rcog = 'https://www.rcog.org.uk/guidance/x-green-top-guideline-no-37a/'
    expect(choosePdf(pdfLinks('<a href="/media/m4mbpjwi/gtg-no37a-2015_amended-2023.pdf">PDF</a>', rcog), rcog, 'Reducing the Risk of Thrombosis RCOG Green-top 37a / 37b')).toBe('https://www.rcog.org.uk/media/m4mbpjwi/gtg-no37a-2015_amended-2023.pdf')
  })
  it('does not match on the issuer name that every file of its site carries', () => {
    const page = 'https://iusti.org/treatment-guideline'
    const links = pdfLinks('<a href="https://iusti.org/wp-content/uploads/2026/03/IUSTI-Gonorrhoea-2020.pdf">G</a>', page)
    expect(choosePdf(links, page, '2018 European (IUSTI/WHO) guideline on the management of vaginal discharge IUSTI')).toBe('')
  })
  it('takes no PDF that does not name the guideline (a wrong file is worse than none)', () => {
    const atls = 'https://www.facs.org/quality-programs/trauma/education/advanced-trauma-life-support/'
    expect(choosePdf(pdfLinks('<a href="/media/vbeofsii/intnlpromulgation.pdf">x</a>', atls), atls, 'Advanced Trauma Life Support (ATLS) – ATLS 11')).toBe('')
    const iusti = 'https://iusti.org/treatment-guideline'
    expect(choosePdf(pdfLinks('<a href="/wp-content/uploads/2026/03/2025-european-guideline-on-the-management-of-chlamydia-trachomatis-infections.pdf">x</a>', iusti), iusti, '2018 European guideline on the management of vaginal discharge')).toBe('')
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
