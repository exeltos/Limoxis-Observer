// Το επίσημο PDF μιας οδηγίας από τη σελίδα του φορέα (ιδιοκτήτης 29/11/2026): για τη νέα έκδοση «Προς έγκριση» ενός
// πρωτοκόλλου, όταν ο φορέας το διαθέτει ελεύθερα (NICE, RCOG, ERC, DAS, ESC…). Pure: η σελίδα → ο σύνδεσμος του PDF.

const PDF_HREF = /href\s*=\s*["']([^"'#]+)["']/gi

// Every link of the page that looks like a PDF (".pdf", NICE «…-pdf-123456»), absolute, each once, in page order.
export function pdfLinks(html: string, pageUrl: string) {
  const out: string[] = []
  for (const match of String(html || '').matchAll(PDF_HREF)) {
    const raw = match[1].replace(/&amp;/g, '&').trim()
    if (!/\.pdf(?:$|[?])|-pdf-\d+(?:$|[/?])|\/pdf(?:$|[/?])|pdfdirect|\/epdf\//i.test(raw)) continue
    try {
      const url = new URL(raw, pageUrl).toString()
      if (!/^https?:/i.test(url) || out.includes(url)) continue
      out.push(url)
    } catch { /* not a URL */ }
  }
  return out
}

// The guideline's own PDF among the links: the NICE «guideline» PDF, else a PDF whose file name shares a word with the
// guideline (its title or issuer label, `hint`). Patient leaflets, appendices, evidence reviews, forms and promotional
// documents are left aside; with nothing that matches, no file (a wrong PDF is worse than none).
const words = (value: string) => new Set(String(value || '').toLowerCase().normalize('NFKD').split(/[^a-z0-9]+/).filter(w => w.length >= 5 && !['guideline', 'guidelines', 'management', 'edition', 'clinical', 'practice', 'european', 'american', 'international', 'national', 'update', 'version', 'society', 'college', 'royal', 'association', 'canadian', 'british'].includes(w)))
export function choosePdf(links: string[], pageUrl: string, hint = '') {
  const skip = /patient|information-for-the-public|appendix|appendices|evidence|equality|consultation|form|leaflet|poster|summary-of-changes|easy-read|translation|promulgation|brochure|flyer/i
  const usable = links.filter(link => !skip.test(link))
  const page = new URL(pageUrl)
  const code = (page.pathname.match(/\/guidance\/([a-z]{2,3}\d+)/i) || [])[1]
  const nice = usable.find(link => code && new RegExp(`/${code}/resources/[^/]*-pdf-\\d+`, 'i').test(link))
  if (nice) return nice
  // The article's own PDF (the page's last path segment, e.g. a DOI suffix), a PDF with the guideline's number («37a», «42»)
  // or one whose name shares a word with the guideline.
  const pageId = decodeURIComponent(page.pathname.split('/').filter(Boolean).pop() || '')
  const numbers = [...new Set(String(hint || '').toLowerCase().match(/\b\d{1,3}[a-z]?\b/g) || [])]
  // The issuer's own name («iusti», «rcog») is in every file of its site: it names no guideline.
  const site = words(page.hostname.replace(/[.-]/g, ' '))
  const wanted = new Set([...words(hint)].filter(w => !site.has(w)))
  return usable.find(link => {
    const path = decodeURIComponent(new URL(link).pathname).toLowerCase()
    const file = path.split('/').pop() || ''
    if (pageId.length >= 8 && path.includes(pageId.toLowerCase())) return true
    if (numbers.some(n => new RegExp(`(^|[^0-9])${n}([^0-9a-z]|$)`).test(file))) return true
    return [...words(file.replace(/[-_.]/g, ' '))].some(w => wanted.has(w))
  }) || ''
}

// A safe file name from the issuer label and the date: «NICE NG235 2026-11-29.pdf».
export function pdfFileName(label: string, day: string) {
  const base = String(label || 'guideline').normalize('NFKD').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'guideline'
  return `${base} ${day}.pdf`
}

// A response body is a PDF when it starts with %PDF.
export const isPdf = (bytes: Uint8Array) => bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46
