import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { meetingAccess } from '../src/features/quality/meetings/meetingModel'

// The Department User reads the department's meetings and writes none (owner, 18/12/2026).
describe('department user meetings read-only', () => {
  const access = { seesAll: false, isMember: () => true }
  it('lets a member write unless read-only, and Quality always', () => {
    const place = { departmentId: 'icu', department: 'ICU' }
    expect(meetingAccess(access as never, false).canWrite(place)).toBe(true)
    expect(meetingAccess(access as never, false, true).canWrite(place)).toBe(false)
    expect(meetingAccess(access as never, false, true).canSee(place)).toBe(true)
    expect(meetingAccess(access as never, true, true).canWrite(place)).toBe(true)
  })
  it('makes the Department User read-only and the screens ask canWrite', () => {
    expect(readSource('src/features/quality/meetings/MeetingsPanel.tsx')).toContain('const readOnly = role === ROLES.DEPARTMENT_USER')
    expect(readSource('src/features/quality/meetings/MeetingGroups.tsx')).toContain('data.meetings.access.canWrite({ departmentId: group.departmentId')
    expect(readSource('src/features/quality/meetings/MeetingRecordPage.tsx')).toContain('list.access.canWrite({ departmentId: department.id')
  })
  it('closes the writes in the database too', () => {
    const sql = readSource('supabase/migrations/20261231703600_department_user_meetings_read_only.sql')
    expect(sql).toContain("and om.role = 'department_user'")
    expect(sql).toContain("'quality_department_meetings','quality_department_meeting_participants','quality_department_meeting_topics'")
    expect(sql).toContain('as restrictive for insert')
  })
})
