// Print and file preview inside the app (owner, 13/12/2026): every print and
// every attachment opens first in a window over the page, and from there the
// user chooses «Εκτύπωση» or «Αποθήκευση PDF» (or «Λήψη» for a file). Nothing
// opens a new browser tab. The window is drawn by PrintPreviewHost (mounted
// once at the root); without it (a test, a page outside the app) the old new
// window is used, so a print never silently does nothing.

export interface PreviewFile {
  name: string
  mime?: string
  // The file's address (a signed link, a data: or blob: URL); null when it cannot be read.
  load: () => Promise<string | null | undefined> | string | null | undefined
}

export interface PreviewRequest {
  title?: string
  // A whole HTML page (a report), or its promise when the data is read first.
  html?: string | Promise<string>
  file?: PreviewFile
  // Runs on the page once it is shown (e.g. the pocket card fits its text).
  onLoad?: (doc: Document) => void
  onError?: (error: unknown) => void
}

type Host = (request: PreviewRequest) => void
let host: Host | null = null

export function registerPreviewHost(next: Host | null) {
  host = next
  return () => { if (host === next) host = null }
}

export const previewHostReady = () => Boolean(host)

// The fallback: the page in a new window that prints itself (as before).
function printInWindow(request: PreviewRequest) {
  const win = window.open('', '_blank')
  if (!win) return false
  const write = (html: string) => {
    win.document.open()
    win.document.write(html)
    win.document.close()
    win.focus()
    request.onLoad?.(win.document)
    setTimeout(() => { try { win.print() } catch { /* the window was closed */ } }, 400)
  }
  if (typeof request.html === 'string') write(request.html)
  else Promise.resolve(request.html).then(html => write(String(html || ''))).catch(error => { win.close(); request.onError?.(error) })
  return true
}

function fileInWindow(file: PreviewFile, onError?: (error: unknown) => void) {
  const win = window.open('about:blank', '_blank')
  Promise.resolve().then(file.load).then(url => {
    if (!url) { win?.close(); return }
    if (win) { win.opener = null; win.location.href = url } else window.location.assign(url)
  }).catch(error => { win?.close(); onError?.(error) })
  return true
}

// Opens the preview; returns false only when even the fallback window was blocked.
export function openPreview(request: PreviewRequest) {
  if (host) { host(request); return true }
  return request.file ? fileInWindow(request.file, request.onError) : printInWindow(request)
}

export const previewHtml = (html: string | Promise<string>, options: Omit<PreviewRequest, 'html' | 'file'> = {}) => openPreview({ ...options, html })
export const previewFile = (file: PreviewFile, options: Omit<PreviewRequest, 'html' | 'file'> = {}) => openPreview({ ...options, file })

// What the preview can show of a file: a PDF or an image in the window; anything else only downloads.
export function previewKind(name = '', mime = '') {
  const type = String(mime || '').toLowerCase()
  const ext = String(name || '').toLowerCase().split('?')[0].split('.').pop() || ''
  if (type === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image'
  if (type.startsWith('text/') || ['txt', 'csv'].includes(ext)) return 'text'
  return 'other'
}
