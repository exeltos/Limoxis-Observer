// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { DATA_STATUS_DELAY_MS, DataAccessStatus } from '../src/core/data/DataAccessStatus'
import { readSource } from './helpers/readSource'

// Owner (9/12/2026): «Αποθήκευση…» stayed at the bottom right of the Home. The demo data the screens write when they
// open saved locally at once, but the label stayed 900 ms after each save, so it was on screen most of the time.
const emit = (detail: Record<string, unknown> | null) => act(() => { window.dispatchEvent(new CustomEvent('limoxis:data-operation', { detail })) })

beforeEach(() => { vi.useFakeTimers(); document.documentElement.lang = 'el' })
afterEach(() => { cleanup(); vi.useRealTimers(); document.documentElement.lang = '' })

describe('DataAccessStatus', () => {
  it('shows nothing for a save that ends at once (demo, preview)', () => {
    render(<DataAccessStatus/>)
    emit({ table: 'kitchen_local_state', operation: 'save', status: 'saving' })
    emit({ table: 'kitchen_local_state', operation: 'save', status: 'success' })
    act(() => { vi.advanceTimersByTime(DATA_STATUS_DELAY_MS * 3) })
    expect(screen.queryByText('Αποθήκευση…')).not.toBeInTheDocument()
  })

  it('shows «Αποθήκευση…» while a save is still running and removes it as soon as it ends', () => {
    render(<DataAccessStatus/>)
    emit({ table: 'records', operation: 'save', status: 'saving' })
    act(() => { vi.advanceTimersByTime(DATA_STATUS_DELAY_MS) })
    expect(screen.getByText('Αποθήκευση…')).toBeInTheDocument()
    emit({ table: 'records', operation: 'save', status: 'success' })
    expect(screen.queryByText('Αποθήκευση…')).not.toBeInTheDocument()
  })

  it('keeps the label while another save is still running', () => {
    render(<DataAccessStatus/>)
    emit({ table: 'a', operation: 'save', status: 'saving' })
    emit({ table: 'b', operation: 'save', status: 'saving' })
    emit({ table: 'a', operation: 'save', status: 'success' })
    act(() => { vi.advanceTimersByTime(DATA_STATUS_DELAY_MS) })
    expect(screen.getByText('Αποθήκευση…')).toBeInTheDocument()
    emit({ table: 'b', operation: 'save', status: 'success' })
    expect(screen.queryByText('Αποθήκευση…')).not.toBeInTheDocument()
  })

  it('shows a failure at once', () => {
    render(<DataAccessStatus/>)
    emit({ table: 'a', operation: 'save', status: 'saving' })
    emit({ table: 'a', operation: 'save', status: 'error' })
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })
})

describe('the LIRA button sits wholly inside the window', () => {
  it('is not pushed past the right edge', () => {
    const css = readSource('src/features/lira/liraShell.css')
    expect(css).toContain('.lira-assistant-fab{position:fixed;right:16px;bottom:16px;')
    expect(css).not.toContain('translateX(40px)')
  })
})
