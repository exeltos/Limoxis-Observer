import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Owner (9/12/2026): words cut on the Home, books that need scrolling, a filter on by default, a tab that looked selected.
describe('Home: nothing is cut', () => {
  it('the department map headings break at a soft hyphen onto two balanced lines', () => {
    const map = readSource('src/features/dashboard/AdminHomeDepartmentMap.tsx')
    for (const label of ['Εκπρό\\u00ADθεσμοι', 'Καθυστε\\u00ADρήσεις', 'Διορθω\\u00ADτικές']) expect(map).toContain(label)
    expect(readSource('src/features/dashboard/adminHome.css')).toContain('.adminhome-map-table thead th{hyphens:manual;text-wrap:balance;')
  })
  it('the week chips wrap instead of ending in «…»', () => {
    const css = readSource('src/features/dashboard/adminHome.css')
    expect(css).toContain('.adminhome-week-chips{display:flex;flex-wrap:wrap;')
    expect(css).not.toContain('.adminhome-week-chips{display:flex;gap:6px;min-width:0;overflow:hidden;white-space:nowrap}')
  })
  it('the organism figures keep their label on up to two lines', () => {
    expect(readSource('src/features/dashboard/departmentHome.css')).toContain('.dephome-organism-figures dt{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;')
  })
})

describe('Regulations: the books fit one row', () => {
  it('the covers are about 60% of their first size', () => {
    expect(readSource('src/features/regulations/regulations.css')).toContain('.reg-shelf{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,148px));')
  })
})

describe('Interviews: no filter on by default', () => {
  it('the list opens with every status', () => {
    expect(readSource('src/features/interviews/InterviewsPage.tsx')).toContain("registry.loadViewState({ query: '', status: 'all', position: 'all' })")
  })
})

describe('Tabs: a hovered tab does not look selected', () => {
  it('hover only darkens the word, with no grey fill', () => {
    const css = readSource('src/styles/responsive.css')
    expect(css).toContain(':hover:not(.active):not(:disabled){color:#3a5065!important;background:transparent!important}')
    expect(css).not.toContain('background:#f5f8fb!important}')
  })
})
