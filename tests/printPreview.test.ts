// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { openPreview, previewKind, registerPreviewHost } from '../src/design-system/printPreview'

// Every print and attachment opens first in the preview inside the app (owner, 13/12/2026).
describe('print preview', () => {
  it('hands the page to the preview window when it is mounted', () => {
    const host = vi.fn()
    const unregister = registerPreviewHost(host)
    const open = vi.spyOn(window, 'open')
    expect(openPreview({ title: 'Έντυπο', html: '<p>x</p>' })).toBe(true)
    expect(host).toHaveBeenCalledWith(expect.objectContaining({ title: 'Έντυπο', html: '<p>x</p>' }))
    expect(open).not.toHaveBeenCalled()
    unregister()
    open.mockRestore()
  })
  it('falls back to a new window only when no preview is mounted', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    expect(openPreview({ html: '<p>x</p>' })).toBe(false)
    expect(open).toHaveBeenCalled()
    open.mockRestore()
  })
  it('shows PDFs and images, and only downloads other files', () => {
    expect(previewKind('a.PDF')).toBe('pdf')
    expect(previewKind('photo.jpg')).toBe('image')
    expect(previewKind('x', 'image/png')).toBe('image')
    expect(previewKind('report.docx')).toBe('other')
  })
})
