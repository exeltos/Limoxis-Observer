import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// «My department › Meetings» opens from the menu (owner, 18/12/2026): no back arrow, as on every menu page.
describe('department meetings page', () => {
  it('hides the back arrow when the group is the page of the menu', () => {
    expect(readSource('src/features/quality/meetings/MeetingGroups.tsx')).toContain('onBack={goBack} hideBack={Boolean(ownGroupId)}>')
    expect(readSource('src/design-system/EntityRecordShell.tsx')).toContain("{hideBack?<span aria-hidden=\"true\"/>:<BackButton className=\"entity-record-back-left\"")
  })
})

// Every list sorts from its column headers (owner, 18/12/2026): the meetings and the topics of a meeting group.
describe('meeting group lists', () => {
  it('sort by every column', () => {
    const source = readSource('src/features/quality/meetings/MeetingGroups.tsx')
    expect(source).not.toContain('<RegistryTable className="quality-table" sortable={false} rows={topicRows}')
    expect(source).toContain("{ key: 'present', label: en ? 'Present' : 'Παρόντες', sortValue: meeting =>")
    expect(source).toContain("{ key: 'subject', label: en ? 'Topic' : 'Θέμα', sortValue: topic => topic.subject }")
  })
})

// «Summary» folded into the header (owner, 18/12/2026): frequency · duration · lead · next due, two tabs left.
describe('meeting group header', () => {
  it('has no Summary tab', () => {
    const source = readSource('src/features/quality/meetings/MeetingGroups.tsx')
    expect(source).not.toContain("{ id: 'summary', label:")
    expect(source).toContain("status.nextDue ? `${en ? 'Next' : 'Επόμενη'}: ${formatDay(status.nextDue, language)}` : ''].filter(Boolean).join(' · ')}")
  })
})
