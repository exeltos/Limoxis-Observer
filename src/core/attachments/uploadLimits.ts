// Every file the app uploads to the `attachments` bucket passes through here first: photos are made smaller in the
// browser, and a file over the limit is stopped at once with a message that says how big it is and what to do (the
// bucket itself refuses anything over 50 MB with an English storage error). Other buckets keep their own, stricter
// limits (library 10 MB, announcements 10 MB, employee photo 8 MB).

// The one limit of the `attachments` bucket (52428800 bytes, set on the bucket in the database).
export const ATTACHMENT_MAX_BYTES = 50 * 1024 * 1024
// Photos: the longer side at most this many pixels, re-encoded as JPEG at this quality.
export const IMAGE_MAX_EDGE = 2000
export const IMAGE_QUALITY = 0.82

const MB = 1024 * 1024
const COMPRESSIBLE = ['image/jpeg', 'image/png', 'image/webp']

type FileLike = { name?: string, size?: number, type?: string }
export type UploadFileKind = 'video' | 'presentation' | 'document' | 'image' | 'other'
// Where the file goes, when the advice depends on it: the training material has «Προσθήκη συνδέσμου» beside the upload.
export type UploadContext = 'training_material'
export const uploadContextOf = (entityType?: string | null): UploadContext | undefined => entityType === 'training_program' ? 'training_material' : undefined

// «60 MB», «12,5 MB» (Greek decimal comma), «0,4 MB».
export function formatMegabytes(bytes: number, language = 'el') {
  const value = Math.max(0, Number(bytes) || 0) / MB
  const text = value >= 10 ? String(Math.round(value)) : String(Math.round(value * 10) / 10)
  return `${language === 'en' ? text : text.replace('.', ',')} MB`
}

const extensionOf = (name?: string) => (String(name || '').match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase()

export function uploadFileKind(file: FileLike): UploadFileKind {
  const type = String(file?.type || '').toLowerCase(), ext = extensionOf(file?.name)
  if (type.startsWith('video/') || ['mp4', 'mov', 'avi', 'mkv', 'wmv', 'webm', 'm4v', 'mpg', 'mpeg', '3gp'].includes(ext)) return 'video'
  if (type.includes('presentation') || type.includes('powerpoint') || ['ppt', 'pptx', 'pps', 'ppsx', 'odp', 'key'].includes(ext)) return 'presentation'
  if (type === 'application/pdf' || type.includes('word') || ['pdf', 'doc', 'docx', 'odt', 'rtf'].includes(ext)) return 'document'
  if (type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'tif', 'tiff', 'bmp'].includes(ext)) return 'image'
  return 'other'
}

// One short sentence on how to make the file fit, by its kind (a video of the training material: «Προσθήκη συνδέσμου»).
export function fileTooLargeTip(file: FileLike, language = 'el', context?: UploadContext) {
  const en = language === 'en'
  switch (uploadFileKind(file)) {
    case 'video':
      if (context === 'training_material') return en ? 'For a video, upload it to OneDrive or YouTube and add it with “Add link”.' : 'Για βίντεο, ανεβάστε το στο OneDrive ή στο YouTube και προσθέστε τον σύνδεσμο με «Προσθήκη συνδέσμου».'
      return en ? 'For a video, upload it to OneDrive or YouTube and add the link instead of the file.' : 'Για βίντεο, ανεβάστε το στο OneDrive ή στο YouTube και προσθέστε τον σύνδεσμο αντί για το αρχείο.'
    case 'presentation': return en ? 'In PowerPoint use File → Save As → PDF, or “Compress Pictures”.' : 'Στο PowerPoint επιλέξτε Αρχείο → Αποθήκευση ως → PDF ή «Συμπίεση εικόνων».'
    case 'document': return en ? 'Save it again as a reduced-size PDF (in Word: File → Save As → PDF, “Minimum size”).' : 'Αποθηκεύστε το ξανά ως PDF μειωμένου μεγέθους (στο Word: Αρχείο → Αποθήκευση ως → PDF, «Ελάχιστο μέγεθος»).'
    case 'image': return en ? 'Take the photo at a lower resolution or make it smaller before uploading.' : 'Τραβήξτε τη φωτογραφία σε μικρότερη ανάλυση ή μικρύνετέ τη πριν την ανεβάσετε.'
    default: return en ? 'Split it into smaller files.' : 'Χωρίστε το σε μικρότερα αρχεία.'
  }
}

// «Το αρχείο «x.pdf» είναι 60 MB· το όριο είναι 50 MB.» and the tip.
export function fileTooLargeMessage(file: FileLike, limitBytes = ATTACHMENT_MAX_BYTES, language = 'el', context?: UploadContext) {
  const en = language === 'en', name = String(file?.name || '').trim(), size = formatMegabytes(Number(file?.size) || 0, language), limit = formatMegabytes(limitBytes, language)
  const head = name
    ? (en ? `The file “${name}” is ${size}; the limit is ${limit}.` : `Το αρχείο «${name}» είναι ${size}· το όριο είναι ${limit}.`)
    : (en ? `The file is larger than the ${limit} limit.` : `Το αρχείο ξεπερνά το όριο των ${limit}.`)
  return `${head} ${fileTooLargeTip(file, language, context)}`
}

// The line under a file picker: the limit and the photo compression.
export function uploadLimitHint(limitBytes = ATTACHMENT_MAX_BYTES, language = 'el') {
  const limit = formatMegabytes(limitBytes, language)
  return language === 'en' ? `Up to ${limit} per file; photos are made smaller automatically.` : `Έως ${limit} ανά αρχείο· οι φωτογραφίες μικραίνουν αυτόματα.`
}

// The error an upload over the limit throws, so every screen can show the same message (userFacingError).
export class FileTooLargeError extends Error {
  code = 'FILE_TOO_LARGE'
  fileName: string
  size: number
  type: string
  limit: number
  constructor(file: FileLike, limit = ATTACHMENT_MAX_BYTES) {
    super('FILE_TOO_LARGE')
    this.name = 'FileTooLargeError'
    this.fileName = String(file?.name || '')
    this.size = Number(file?.size) || 0
    this.type = String(file?.type || '')
    this.limit = limit
  }
}

export function isFileTooLargeError(error: unknown): error is FileTooLargeError {
  return Boolean(error && typeof error === 'object' && (error as { code?: string }).code === 'FILE_TOO_LARGE')
}

export function fileTooLargeErrorMessage(error: FileTooLargeError, language = 'el', context?: UploadContext) {
  return fileTooLargeMessage({ name: error.fileName, size: error.size, type: error.type }, error.limit, language, context)
}

// The storage service's own refusal («The object exceeded the maximum allowed size», HTTP 413).
export function isStorageSizeError(error: unknown) {
  const e = (error && typeof error === 'object' ? error : {}) as { message?: string, statusCode?: string | number, status?: string | number, error?: string }
  const text = `${e.message || ''} ${e.error || ''} ${typeof error === 'string' ? error : ''}`.toLowerCase()
  return text.includes('exceeded the maximum allowed size') || text.includes('payload too large') || String(e.statusCode || e.status || '') === '413'
}

// The limit check alone: the file, or a FileTooLargeError.
export function assertUploadSize(file: FileLike, limitBytes = ATTACHMENT_MAX_BYTES) {
  if ((Number(file?.size) || 0) > limitBytes) throw new FileTooLargeError(file, limitBytes)
}

export const isCompressibleImage = (file: FileLike) => COMPRESSIBLE.includes(String(file?.type || '').toLowerCase())

// Scale so the longer side is at most `maxEdge`; never enlarge.
export function scaledSize(width: number, height: number, maxEdge = IMAGE_MAX_EDGE) {
  const w = Math.max(1, Number(width) || 1), h = Math.max(1, Number(height) || 1)
  const scale = Math.min(1, maxEdge / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}

const renamed = (name: string, type: string) => {
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'
  const base = String(name || 'photo').replace(/\.[a-z0-9]+$/i, '')
  const current = extensionOf(name)
  const same = ext === 'jpg' ? ['jpg', 'jpeg'].includes(current) : current === ext
  return same ? name : `${base}.${ext}`
}

// A file already prepared is not decoded again when it reaches uploadAttachment.
const prepared = new WeakSet<object>()

// A JPEG, PNG or WebP photo is redrawn in the browser at most IMAGE_MAX_EDGE on its longer side and saved as JPEG
// (a PNG with transparency stays PNG, or becomes WebP when that is smaller). The new file replaces the original only
// when it is smaller; the name stays, with the extension of the new type. Where the browser cannot draw (a test, an
// old browser) the original file is kept as it is.
export async function compressImageFile(file: File, { maxEdge = IMAGE_MAX_EDGE, quality = IMAGE_QUALITY } = {}): Promise<File> {
  if (!file || !isCompressibleImage(file)) return file
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return file
  try {
    const bitmap = await createImageBitmap(file)
    const size = scaledSize(bitmap.width, bitmap.height, maxEdge)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) { bitmap.close?.(); return file }
    const png = file.type === 'image/png'
    const transparent = png && hasTransparency(bitmap, context)
    if (!transparent) { context.fillStyle = '#fff'; context.fillRect(0, 0, size.width, size.height) }
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    bitmap.close?.()
    const encode = (type: string, q?: number) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, q))
    let blob: Blob | null
    if (transparent) {
      const asPng = await encode('image/png'), asWebp = await encode('image/webp', quality)
      blob = asWebp && asWebp.type === 'image/webp' && (!asPng || asWebp.size < asPng.size) ? asWebp : asPng
    } else blob = await encode('image/jpeg', quality)
    if (!blob || !blob.size || blob.size >= file.size) return file
    const type = blob.type || 'image/jpeg'
    return new File([blob], renamed(file.name, type), { type, lastModified: file.lastModified })
  } catch {
    return file
  }
}

// Transparency of a PNG: drawn alone on the canvas and read back (any pixel not fully opaque).
function hasTransparency(bitmap: ImageBitmap, context: CanvasRenderingContext2D) {
  try {
    const { width, height } = context.canvas
    context.clearRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    const data = context.getImageData(0, 0, width, height).data
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) { context.clearRect(0, 0, width, height); return true }
    context.clearRect(0, 0, width, height)
    return false
  } catch {
    return true
  }
}

// Before an upload: the photo made smaller, then the size checked (throws FileTooLargeError).
export async function prepareUploadFile(file: File, limitBytes = ATTACHMENT_MAX_BYTES): Promise<File> {
  const ready = prepared.has(file) ? file : await compressImageFile(file)
  if (ready && typeof ready === 'object') prepared.add(ready)
  assertUploadSize(ready, limitBytes)
  return ready
}

// Files chosen together (a form that uploads after saving): the photos made smaller, the files over the limit set
// apart with their message.
export async function prepareUploadFiles(files: Iterable<File>, limitBytes = ATTACHMENT_MAX_BYTES, language = 'el'): Promise<{ accepted: File[], rejected: File[], message: string }> {
  const accepted: File[] = [], rejected: File[] = []
  for (const file of files) {
    try { accepted.push(await prepareUploadFile(file, limitBytes)) } catch { rejected.push(file) }
  }
  const message = rejected.length === 1 ? fileTooLargeMessage(rejected[0], limitBytes, language)
    : rejected.length ? `${language === 'en' ? `${rejected.length} files are over the ${formatMegabytes(limitBytes, language)} limit and were not added: ${rejected.map(file => file.name).join(', ')}.` : `${rejected.length} αρχεία ξεπερνούν το όριο των ${formatMegabytes(limitBytes, language)} και δεν προστέθηκαν: ${rejected.map(file => file.name).join(', ')}.`} ${fileTooLargeTip(rejected[0], language)}`
    : ''
  return { accepted, rejected, message }
}
