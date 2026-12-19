import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// The Library links sort by «Organization» and «Topics», inside each group (owner, 19/12/2026).
describe('library links sorting', () => {
  const source = readSource('src/features/library/LibraryPage.tsx')
  it('sorts the links from the two headers and keeps the groups', () => {
    expect(source).toContain(`<SortableTh sortKey="name" label={L('Φορέας', 'Organization')} sort={sort} onSort={onSort} />`)
    expect(source).toContain(`<SortableTh sortKey="topics" label={L('Θέματα', 'Topics')} sort={sort} onSort={onSort} />`)
    expect(source).toContain('<tbody>{shownGroups.map(entry => [')
    expect(source).toContain('withNews.has(item.id) ? 0 : 1}${item.proposed ? 0 : 1}')
  })
})
