import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('list tables: one frame, and sort arrows in occupational health', () => {
  it('lets only the list card draw the frame, for every table inside a list card', () => {
    expect(readSource('src/styles/features.css')).toContain('.scroll-table:not(:where(.management-shell .scroll-table,.registry-workspace .scroll-table)),.table-wrap')
    expect(readSource('src/features/occupational-health/OccupationalHealthPage.css')).toContain('.occupational-workspace .occupational-content>.scroll-table{border:0;border-radius:0}')
  })
  it('sorts visits and exposure incidents from the column titles', () => {
    const page = readSource('src/features/occupational-health/OccupationalHealthPage.tsx')
    expect(page).toContain('pageRows=sorted.slice(')
    expect(page).toContain('<SortableTh sortKey="fitness"')
    expect(page).toContain('<tbody>{pageRows.map(x=>{const e=employeeMap[x.employeeId];')
  })
  it('sorts the library guidelines from the column titles', () => {
    const page = readSource('src/features/library/LibraryPage.tsx')
    expect(page).toContain('<SortableTh sortKey="title"')
    expect(page).toContain('<tbody>{sorted.map(item => <tr key={item.id} tabIndex={0} className={`registry-row-clickable lib-guide-row')
  })
})

describe('occupational exposure incidents and the employees table', () => {
  it('lists exposure incidents newest first, in pages, with open ones in orange', () => {
    const page = readSource('src/features/occupational-health/OccupationalHealthPage.tsx')
    expect(page).toContain("status:(x: ExposureIncident)=>x.status},{key:'date',dir:'desc'})")
    expect(page).toContain('<RegistryPagination language={lang} page={safePage}')
    expect(page).toContain("<StatusBadge tone={x.status==='open'?'warning':'neutral'}>")
  })
  it('gives the employee code column a short title so the table fits with the menu open', () => {
    expect(readSource('src/features/employees/EmployeesPage.tsx')).toContain('<SortableTh sortKey="code" label={t(\'employeeCodeShort\')}')
    expect(readSource('src/core/i18n/stringsEl.ts')).toContain("employeeCodeShort:'Κωδικός'")
  })
})
