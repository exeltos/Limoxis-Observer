// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { LanguageProvider } from '../src/core/i18n/LanguageContext'
import { NotifiableDiseasesMenu } from '../src/features/reporting/NotifiableDiseasesMenu'
import { readSource } from './helpers/readSource'

afterEach(() => cleanup())

const renderMenu = () => render(<LanguageProvider><NotifiableDiseasesMenu /></LanguageProvider>)

// «Υποχρεωτικώς δηλούμενα»: the whole ΕΟΔΥ catalogue, read-only, from a small button.
describe('NotifiableDiseasesMenu', () => {
  it('opens the catalogue in three groups of 57 diseases, filters by name and closes with Escape', () => {
    renderMenu()
    const button = screen.getByRole('button', { name: 'Υποχρεωτικώς δηλούμενα' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const dialog = screen.getByRole('dialog', { name: 'Νοσήματα υποχρεωτικής δήλωσης (ΕΟΔΥ)' })
    const headings = within(dialog).getAllByRole('heading', { level: 4 }).map(node => node.textContent)
    expect(headings).toEqual(['Αμέσως (19)', 'Εντός 24 ωρών (19)', 'Εντός εβδομάδας (19)'])
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(57)
    expect(dialog).toHaveTextContent('Υ.Α. Δ1α/Γ.Π.οικ. 16711/2022')

    // Accents and capitals do not matter.
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'λυσσα' } })
    const items = within(dialog).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('34Λύσσα')
    expect(within(dialog).getAllByRole('heading', { level: 4 })).toHaveLength(1)
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(within(dialog).queryAllByRole('listitem')).toHaveLength(0)
    expect(dialog).toHaveTextContent('Κανένα νόσημα δεν ταιριάζει με την αναζήτηση.')

    fireEvent.keyDown(within(dialog).getByRole('searchbox'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('closes with a click outside the list', () => {
    renderMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Υποχρεωτικώς δηλούμενα' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('sits beside the notifiable reports lists and in the record section', () => {
    const uses = (file: string) => readSource(file).includes('<NotifiableDiseasesMenu />')
    expect(uses('src/features/laboratory/NotifiableReportsPanel.tsx')).toBe(true)
    expect(uses('src/features/reporting/ReportingPanel.tsx')).toBe(true)
    const section = readSource('src/features/surveillance/forms/sections/notifiableSection.tsx')
    // In the «Δηλωτέο νόσημα» section of the record and in its notification window.
    expect(section.match(/<NotifiableDiseasesMenu \/>/g)).toHaveLength(2)
  })
})
