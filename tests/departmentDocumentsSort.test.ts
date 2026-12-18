import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// The department's documents sort from every column header (owner, 18/12/2026).
describe('department documents sorting', () => {
  const source = readSource('src/features/documents/DepartmentDocumentsView.tsx')
  it('sorts every column of the list, before the page', () => {
    for (const key of ['code', 'title', 'type', 'version', 'department', 'effective', 'read']) expect(source).toMatch(new RegExp(`\\{ key: '${key}', label: [^}]*sortable: true \\}`))
    expect(source).toContain('rows={sorted.slice((safePage - 1) * pageSize, safePage * pageSize)} sort={sort}')
    expect(source).toContain("const READ_ORDER: Record<string, number> = { pending: 0, read: 1 }")
  })
})
