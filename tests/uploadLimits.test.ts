// @vitest-environment jsdom
// Μέγεθος αρχείων και συμπίεση φωτογραφιών πριν από κάθε ανέβασμα στο bucket «attachments» (όριο 50 MB).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readSource } from './helpers/readSource'

const upload = vi.fn()
const insert = vi.fn()
vi.mock('../src/core/supabase/client', () => ({
  supabase: {
    storage: { from: () => ({ upload: (...args: unknown[]) => upload(...args), remove: async () => ({}) }) },
    auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
    from: () => ({ insert: (...args: unknown[]) => { insert(...args); return { select: () => ({ single: async () => ({ data: { id: 'a-1', file_name: 'x', storage_path: 'p', mime_type: '', size_bytes: 1, metadata: {}, created_at: '' }, error: null }) }) } } }),
  },
}))
vi.mock('../src/core/config/env', () => ({ hasSupabaseConfig: true }))
vi.mock('../src/core/data/dataEnvironment', () => ({ isDemoDataEnvironment: () => false }))

const limits = await import('../src/core/attachments/uploadLimits')
const { uploadAttachment } = await import('../src/core/attachments/attachmentService')
const { userFacingError } = await import('../src/core/feedback/userFacingError')

const MB = 1024 * 1024
function fileOf(name: string, type: string, size: number) {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

beforeEach(() => { upload.mockReset(); insert.mockReset() })

describe('upload size limit', () => {
  it('has one 50 MB limit for the attachments bucket', () => {
    expect(limits.ATTACHMENT_MAX_BYTES).toBe(52428800)
  })

  it('names the file, its size and the limit, with a tip by kind (EL/EN)', () => {
    const pdf = fileOf('Οδηγία.pdf', 'application/pdf', 60 * MB)
    expect(limits.fileTooLargeMessage(pdf)).toBe('Το αρχείο «Οδηγία.pdf» είναι 60 MB· το όριο είναι 50 MB. Αποθηκεύστε το ξανά ως PDF μειωμένου μεγέθους (στο Word: Αρχείο → Αποθήκευση ως → PDF, «Ελάχιστο μέγεθος»).')
    expect(limits.fileTooLargeMessage(pdf, limits.ATTACHMENT_MAX_BYTES, 'en')).toContain('The file “Οδηγία.pdf” is 60 MB; the limit is 50 MB.')
    expect(limits.fileTooLargeMessage(fileOf('talk.pptx', '', 70 * MB))).toContain('Στο PowerPoint επιλέξτε Αρχείο → Αποθήκευση ως → PDF ή «Συμπίεση εικόνων».')
    const video = limits.fileTooLargeMessage(fileOf('hand-hygiene.mp4', 'video/mp4', 300 * MB))
    expect(video).toContain('300 MB')
    expect(video).toContain('OneDrive ή στο YouTube')
    expect(limits.fileTooLargeMessage(fileOf('clip.mov', '', 80 * MB), limits.ATTACHMENT_MAX_BYTES, 'en')).toContain('add the link instead of the file')
    expect(limits.formatMegabytes(2.5 * MB)).toBe('2,5 MB')
    expect(limits.formatMegabytes(12.5 * MB, 'en')).toBe('13 MB')
    expect(limits.formatMegabytes(1.25 * MB, 'en')).toBe('1.3 MB')
  })

  it('stops a file over the limit before anything is sent', async () => {
    const big = fileOf('lecture.mp4', 'video/mp4', 51 * MB)
    await expect(limits.prepareUploadFile(big)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', fileName: 'lecture.mp4', limit: limits.ATTACHMENT_MAX_BYTES })
    await expect(uploadAttachment('org-1', 'training_program', 'p-1', big)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' })
    expect(upload).not.toHaveBeenCalled()
    const exact = fileOf('ok.pdf', 'application/pdf', limits.ATTACHMENT_MAX_BYTES)
    await expect(limits.prepareUploadFile(exact)).resolves.toBe(exact)
  })

  it('keeps a stricter limit of a screen and splits the chosen files', async () => {
    const { accepted, rejected, message } = await limits.prepareUploadFiles([fileOf('a.pdf', 'application/pdf', 2 * MB), fileOf('b.pdf', 'application/pdf', 20 * MB)], 15 * MB)
    expect(accepted.map(file => file.name)).toEqual(['a.pdf'])
    expect(rejected.map(file => file.name)).toEqual(['b.pdf'])
    expect(message).toContain('Το αρχείο «b.pdf» είναι 20 MB· το όριο είναι 15 MB.')
    const many = await limits.prepareUploadFiles([fileOf('a.pdf', 'application/pdf', 20 * MB), fileOf('b.docx', '', 20 * MB)], 15 * MB, 'en')
    expect(many.message).toContain('2 files are over the 15 MB limit and were not added: a.pdf, b.docx.')
  })

  it('keeps the original photo where the browser cannot draw (jsdom)', async () => {
    const photo = fileOf('wound.jpg', 'image/jpeg', 6 * MB)
    await expect(limits.compressImageFile(photo)).resolves.toBe(photo)
    await expect(limits.prepareUploadFile(photo)).resolves.toBe(photo)
    const gif = fileOf('anim.gif', 'image/gif', 1 * MB)
    expect(limits.isCompressibleImage(gif)).toBe(false)
    await expect(limits.compressImageFile(gif)).resolves.toBe(gif)
    expect(limits.scaledSize(4000, 3000)).toEqual({ width: 2000, height: 1500 })
    expect(limits.scaledSize(800, 600)).toEqual({ width: 800, height: 600 })
  })

  it('turns the storage refusal into the same Greek message', async () => {
    upload.mockResolvedValueOnce({ error: { message: 'The object exceeded the maximum allowed size', statusCode: '413' } })
    const file = fileOf('scan.pdf', 'application/pdf', 3 * MB)
    const error = await uploadAttachment('org-1', 'quality_supplier', 's-1', file).catch(caught => caught)
    expect(limits.isFileTooLargeError(error)).toBe(true)
    expect(insert).not.toHaveBeenCalled()
    expect(userFacingError(error)).toContain('Το αρχείο «scan.pdf» είναι 3 MB· το όριο είναι 50 MB.')
    expect(userFacingError({ message: 'The object exceeded the maximum allowed size' })).toBe('Το αρχείο ξεπερνά το όριο των 50 MB. Για βίντεο προσθέστε σύνδεσμο (OneDrive, YouTube)· αποθηκεύστε το PDF ή την παρουσίαση σε μειωμένο μέγεθος.')
    expect(userFacingError({ message: 'The object exceeded the maximum allowed size' }, { language: 'en' })).toContain('The file is larger than the 50 MB limit.')
    expect(userFacingError(new limits.FileTooLargeError(fileOf('a.mp4', 'video/mp4', 60 * MB)), { language: 'en' })).toContain('The file “a.mp4” is 60 MB; the limit is 50 MB.')
  })
})

describe('the upload paths use the shared check', () => {
  const src = (path: string) => readSource(path)
  it('checks and compresses in the one attachment upload', () => {
    const service = src('src/core/attachments/attachmentService.ts')
    expect(service).toContain('const file = await prepareUploadFile(chosen, ATTACHMENT_MAX_BYTES)')
    expect(service).toContain('isStorageSizeError(uploadError) ? new FileTooLargeError(file, ATTACHMENT_MAX_BYTES)')
  })
  it('shows the message where files are chosen', () => {
    const field = src('src/design-system/AttachmentField.tsx')
    expect(field).toContain('file=await prepareUploadFile(picked)')
    expect(field).toContain('fileTooLargeErrorMessage(error,language,sizeContext)')
    expect(field).toContain('attachment-size-error')
    expect(src('src/features/quality/QualityFiles.tsx')).toContain('prepareUploadFiles(')
    expect(src('src/features/quality/IncidentReportPage.tsx')).toContain('prepareUploadFiles(')
    expect(src('src/features/controls/ControlEvidence.tsx')).toContain('prepareUploadFiles(')
    expect(src('src/features/quality/resources/SupplierRecordPage.tsx')).toContain('await prepareUploadFile(file)')
    expect(src('src/features/training/TrainingProgramView.tsx')).toContain('await prepareUploadFile(named)')
  })
  it('no other screen uploads to the attachments bucket on its own', () => {
    // The employee photo has its own resize (512 px) and 8 MB limit; every other file goes through uploadAttachment.
    expect(src('src/features/employees/employeePhotoService.ts')).toContain('PHOTO_MAX_BYTES')
    for (const path of ['src/features/quality/resources/supplierDocuments.ts', 'src/features/controls/controlCloudService.ts', 'src/features/training/trainingDepartmentService.ts']) {
      expect(src(path)).toContain('uploadAttachment(')
      expect(src(path)).not.toContain(".storage.from('attachments')")
    }
  })
})
