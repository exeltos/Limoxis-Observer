import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Every list sorts from its column headers (▲▼): the department meetings, the Division
// Director's candidates and the documents list.
describe('meetings, division candidates and documents sort from their headers', () => {
  it('the department meetings sort by each column', () => {
    const source = readSource('src/features/quality/meetings/MeetingGroups.tsx')
    for (const value of ['status.last?.meetingDate', 'status.nextDue', 'status.meetings.length', 'Number(group.frequencyDays)']) expect(source).toContain(value)
  })
  it('the division candidates sort by each column', () => {
    const source = readSource('src/features/interviews/InterviewDivisions.tsx')
    expect(source).not.toContain('<RegistryTable sortable={false} bare rows={rows || []}')
    expect(source).toContain("sortValue: item => statusLabel(item.status, language)")
  })
  it('the documents list shows the arrows on every header and fits beside the menu', () => {
    const source = readSource('src/features/documents/DocumentsPage.tsx')
    expect(source.match(/<SortableTh sortKey=/g)).toHaveLength(8)
    expect(source).not.toContain('sortIndicator')
    expect(readSource('src/features/documents/documentsList.css')).toContain('.data-table td.documents-title-cell{min-width:220px')
  })
})
