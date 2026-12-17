import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { NO_REQUEST_ROLES } from '../src/features/training/trainingDepartmentPrograms'

describe('training: no participation request for HR Office and Division Director, coloured status', () => {
  it('hides the request for HR Office and Division Director only', () => {
    expect(NO_REQUEST_ROLES.has('hr_office')).toBe(true)
    expect(NO_REQUEST_ROLES.has('division_director')).toBe(true)
    expect(NO_REQUEST_ROLES.has('department_user')).toBe(false)
    expect(readSource('src/features/training/useTrainingOwnActions.tsx')).toContain("if(me==='request'&&!canRequest)return '—'")
    const view = readSource('src/features/training/TrainingMyView.tsx')
    expect(view).toContain('const requestsAllowed=!NO_REQUEST_ROLES.has(String(role))')
    expect(view).toContain('requestsAllowed?requestsTile:certificatesTile')
    expect(readSource('src/features/training/TrainingProgramView.tsx')).toContain('canRequest:!NO_REQUEST_ROLES.has(String(role))')
  })
  it('gives each training status a colour tone', () => {
    const badge = readSource('src/features/training/TrainingStatusBadge.tsx')
    expect(badge).toContain("completed:'active'")
    expect(badge).toContain("overdue:'danger'")
    expect(badge).toContain("planned:'warning'")
    expect(badge).toContain('status-badge ${STATUS_TONE[status]')
  })
})
