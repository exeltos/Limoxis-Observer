import { useEffect, useRef, useState } from 'react'
import { Download, FileDown, Printer } from 'lucide-react'
import { Button } from './Button'
import { ObserverDialog } from './ObserverDialog'
import { useLanguage } from '../core/i18n/LanguageContext'
import { previewKind, registerPreviewHost } from './printPreview'
import type { PreviewRequest } from './printPreview'
import './printPreview.css'

// The one window where every print and every attachment is seen first (owner,
// 13/12/2026): the page or the file in a frame, then «Εκτύπωση», «Αποθήκευση
// PDF» (the print window with «Save as PDF») or, for a file, «Λήψη».
type Shown = { request: PreviewRequest, html?: string, url?: string, objectUrl?: string, failed?: boolean }

export function PrintPreviewHost() {
  const { language } = useLanguage()
  const en = language === 'en'
  const [shown, setShown] = useState<Shown | null>(null)
  const frame = useRef<HTMLIFrameElement | null>(null)
  const token = useRef(0)

  useEffect(() => registerPreviewHost(request => {
    const mine = ++token.current
    setShown({ request })
    const settle = (next: Partial<Shown>) => { if (token.current === mine) setShown(current => current && { ...current, ...next }) }
    if (request.file) {
      const file = request.file
      Promise.resolve().then(file.load).then(async url => {
        if (!url) { settle({ failed: true }); return }
        // Read into this page (blob:), so the frame prints and the download keeps the file's name.
        try { const blob = await (await fetch(url)).blob(); settle({ url, objectUrl: URL.createObjectURL(blob) }) }
        catch { settle({ url }) }
      }).catch(error => { settle({ failed: true }); request.onError?.(error) })
    } else {
      Promise.resolve(request.html).then(html => settle({ html: String(html || '') })).catch(error => { settle({ failed: true }); request.onError?.(error) })
    }
  }), [])

  useEffect(() => () => { if (shown?.objectUrl) URL.revokeObjectURL(shown.objectUrl) }, [shown?.objectUrl])

  if (!shown) return null
  const { request } = shown
  const file = request.file
  const kind = file ? previewKind(file.name, file.mime) : 'page'
  const source = shown.objectUrl || shown.url
  const ready = file ? Boolean(source) : shown.html != null
  const close = () => { token.current++; setShown(null) }
  const print = () => {
    try { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print() }
    // A file read from another address cannot be printed from here: it opens on its own.
    catch { if (source) window.open(source, '_blank', 'noopener') }
  }
  const download = () => {
    if (!source) return
    const link = document.createElement('a')
    link.href = source
    link.download = file?.name || 'file'
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }
  const canFrame = kind !== 'other'
  const footer = <div className="print-preview-footer">
    {!file && <small>{en ? 'For a PDF file, choose «Save as PDF» as the printer.' : 'Για αρχείο PDF, επιλέξτε ως εκτυπωτή «Αποθήκευση ως PDF».'}</small>}
    <div className="row-actions">
      <Button variant="secondary" onClick={close}>{en ? 'Close' : 'Κλείσιμο'}</Button>
      {file
        ? <>{canFrame && <Button variant="secondary" disabled={!ready} onClick={print}><Printer size={15} />{en ? 'Print' : 'Εκτύπωση'}</Button>}<Button variant="primary" disabled={!ready} onClick={download}><Download size={15} />{en ? 'Download' : 'Λήψη'}</Button></>
        : <><Button variant="secondary" disabled={!ready} onClick={print}><FileDown size={15} />{en ? 'Save PDF' : 'Αποθήκευση PDF'}</Button><Button variant="primary" disabled={!ready} onClick={print}><Printer size={15} />{en ? 'Print' : 'Εκτύπωση'}</Button></>}
    </div>
  </div>
  return <ObserverDialog width="wide" fixedHeight className="print-preview-dialog" eyebrow={file ? (en ? 'File' : 'Αρχείο') : (en ? 'Print preview' : 'Προεπισκόπηση εκτύπωσης')} title={file?.name || request.title || (en ? 'Document' : 'Έντυπο')} onClose={close} footer={footer}>
    <div className="print-preview-stage">
      {shown.failed && <p className="print-preview-note is-error">{file ? (en ? 'The file could not be opened.' : 'Δεν ήταν δυνατό το άνοιγμα του αρχείου.') : (en ? 'The document could not be prepared.' : 'Το έντυπο δεν ετοιμάστηκε.')}</p>}
      {!shown.failed && !ready && <p className="print-preview-note">{file ? (en ? 'Opening the file…' : 'Άνοιγμα αρχείου…') : (en ? 'Preparing the document…' : 'Προετοιμασία του εντύπου…')}</p>}
      {!shown.failed && ready && !canFrame && <p className="print-preview-note">{en ? 'This kind of file is not shown here. Download it to open it.' : 'Αυτό το είδος αρχείου δεν προβάλλεται εδώ. Κατεβάστε το για να το ανοίξετε.'}</p>}
      {!shown.failed && ready && canFrame && (file
        ? <iframe ref={frame} className="print-preview-frame" title={file.name} src={source} />
        : <iframe ref={frame} className="print-preview-frame" title={request.title || 'preview'} srcDoc={shown.html} onLoad={() => { const doc = frame.current?.contentDocument; if (doc && request.onLoad) request.onLoad(doc) }} />)}
    </div>
  </ObserverDialog>
}
