import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('department meetings list: attendance not recorded', () => {
  it('shows a dash, not 0, when no attendance was recorded', () => {
    const source = readSource('src/features/quality/meetings/MeetingGroups.tsx')
    expect(source).toContain("(meeting.participants || []).length ? `${presentOf(meeting)} / ${meeting.participants.length}` : <span title={en ? 'Attendance not recorded' : 'Δεν καταγράφηκαν οι παρόντες'}>—</span>")
  })
})
