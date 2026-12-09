// @vitest-environment jsdom
// Tablet landscape (1024×768): tab bars show an arrow where they hide tabs, and the screens that were cut or wrapped
// (Αρχική, Πρόγραμμα επιθεωρήσεων, Δείκτες, καρτέλα ασθενούς, κωδικοί μητρώων) keep to one line or fewer rows.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { LanguageProvider } from '../src/core/i18n/LanguageContext'
import { ModuleTabs } from '../src/design-system/ModuleTabs'
import { readSource } from './helpers/readSource'

afterEach(cleanup)

describe('tab bar arrows', () => {
  it('adds two arrows that stay out of the tablist semantics and the Tab order', () => {
    const { container } = render(<LanguageProvider><ModuleTabs tabs={[{ id: 'a', label: 'Σύνοψη' }, { id: 'b', label: 'Τμήματα' }]} activeId="a" ariaLabel="Ενότητες" /></LanguageProvider>)
    // A tablist owns tabs only: the arrows are hidden from assistive technology.
    expect(screen.getAllByRole('tab')).toHaveLength(2)
    const wrap = container.querySelector('nav[role="tablist"]>.tab-strip-arrows')
    expect(wrap).toHaveAttribute('aria-hidden', 'true')
    const arrows = [...container.querySelectorAll<HTMLButtonElement>('.tab-strip-arrow')]
    expect(arrows.map(arrow => arrow.getAttribute('aria-label'))).toEqual(['Προηγούμενες καρτέλες', 'Περισσότερες καρτέλες'])
    expect(arrows.every(arrow => arrow.tabIndex === -1 && arrow.type === 'button')).toBe(true)
  })

  it('is in every shared tab bar and shown only for an edge that hides tabs', () => {
    for (const file of ['src/design-system/CanonicalTabs.tsx', 'src/design-system/ModuleTabs.tsx', 'src/design-system/EntityRecordShell.tsx']) expect(readSource(file)).toContain('<TabStripArrows/>')
    const css = readSource('src/design-system/TabStripArrows.css')
    expect(css).toContain('.tab-strip-arrow{display:none}')
    expect(css).toContain('.tab-strip-more-start>.tab-strip-arrows>.tab-strip-arrow.is-start,.tab-strip-more-end>.tab-strip-arrows>.tab-strip-arrow.is-end{display:grid}')
    // The arrows draw the fade: the bar is no longer masked (a mask would hide the arrows too).
    expect(readSource('src/styles/responsive.css')).not.toMatch(/tab-strip-more-(start|end)\{[^}]*mask-image/)
    const hook = readSource('src/design-system/useTabStrip.ts')
    expect(hook).toContain("nav.style.setProperty('--tab-strip-scroll',`${nav.scrollLeft}px`)")
    expect(hook).toContain('new MutationObserver(()=>{revealActive(nav);mark()})')
  })
})

describe('tablet landscape screens', () => {
  it('Αρχική: a shorter comparison on a tablet and a taller department map', () => {
    const period = readSource('src/features/dashboard/DepartmentHomePeriod.tsx')
    expect(period).toContain("useMedia('(max-width:1180px)')")
    expect(period).toContain("'Σύγκριση: προηγ. περίοδος'")
    expect(period).toContain("'Compare: prev. period'")
    const css = readSource('src/features/dashboard/adminHome.css')
    expect(css).toContain('@media(min-width:901px) and (max-width:1100px) and (min-height:641px)')
    expect(css).toContain('.adminhome-columns{flex:1.5 1 0;min-height:250px}')
  })

  it('Πρόγραμμα επιθεωρήσεων: the controls on two grid rows, the table in the rest', () => {
    const css = readSource('src/features/quality/quality.css')
    expect(css).toContain('.quality-programme-summary,.quality-programme-printbar{display:contents}')
    expect(css).toContain('.quality-programme-scroll{grid-area:3/1/4/5;align-self:stretch;min-height:0;overflow:auto}')
    expect(readSource('src/features/quality/QualityAuditParts.tsx')).toContain('<span className="quality-programme-coverage-names">')
  })

  it('Δείκτες: «Στόχος» on a tablet with the full words as its name; status on one line', () => {
    const page = readSource('src/features/indicators/IndicatorsPage.tsx')
    expect(page).toContain("aria-label={t('indicatorsRecords.setYearObjective')}")
    expect(page).toContain('<span className="indicator-set-target-short">{t(\'indicatorsRecords.targetLabel\')}</span>')
    expect(readSource('src/features/indicators/indicatorsScreens.css')).toContain('.indicator-registry .indicator-status{white-space:nowrap}')
  })

  it('Καρτέλα ασθενούς: the admission pill drops the department on a tablet (kept in its title)', () => {
    expect(readSource('src/features/surveillance/ClinicalAdmissionDialogs.tsx')).toContain('<span className="admission-picker-department">')
    expect(readSource('src/features/surveillance/surveillanceScreens.css')).toContain('.admission-picker-department{display:none}')
  })

  it('register codes never break at their hyphen', () => {
    expect(readSource('src/styles/design-system.css')).toContain('.data-table td.nowrap-cell,.data-table td.code-cell>strong{white-space:nowrap}')
    for (const file of ['src/features/committees/CommitteesPage.tsx', 'src/features/legislation/LegislationPage.tsx', 'src/features/quality/resources/ResourcesPanel.tsx', 'src/features/quality/QualityReportRegister.tsx']) {
      // Legislation shows its code through codeLabel (Greek «ΝΟΜ-», owner 9/12/2026).
      expect(readSource(file)).toMatch(/<td className="code-cell"><strong>\{((row|item)\.(id|code)|codeLabel\(item\.code, language\))\}<\/strong>/)
      expect(readSource(file)).not.toMatch(/<td><strong>\{(row|item)\.(id|code)\}<\/strong>/)
    }
  })
})
