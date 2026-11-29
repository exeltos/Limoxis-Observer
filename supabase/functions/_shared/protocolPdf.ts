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

// The guideline's own PDF among the links: the NICE «guideline» PDF, a link that names the guideline, else the first one.
// Patient leaflets, appendices, evidence reviews and forms are left aside.
export function choosePdf(links: string[], pageUrl: string) {
  const skip = /patient|information-for-the-public|appendix|appendices|evidence|equality|consultation|form|leaflet|poster|summary-of-changes|easy-read|translation/i
  const usable = links.filter(link => !skip.test(link))
  const page = new URL(pageUrl)
  const code = (page.pathname.match(/\/guidance\/([a-z]{2,3}\d+)/i) || [])[1]
  return usable.find(link => code && new RegExp(`/${code}/resources/[^/]*-pdf-\\d+`, 'i').test(link))
    || usable.find(link => /guideline|green-top|gtg|guidance/i.test(link))
    || usable[0]
    || ''
}

// A safe file name from the issuer label and the date: «NICE NG235 2026-11-29.pdf».
export function pdfFileName(label: string, day: string) {
  const base = String(label || 'guideline').normalize('NFKD').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'guideline'
  return `${base} ${day}.pdf`
}

// A response body is a PDF when it starts with %PDF.
export const isPdf = (bytes: Uint8Array) => bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46
