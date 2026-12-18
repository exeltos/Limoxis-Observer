import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// One department (owner, 18/12/2026): the roster has no «Τμήμα» choice, the title names it.
describe('roster of one department', () => {
  it('hides the department choice', () => {
    expect(readSource('src/features/rosters/RostersPage.tsx')).toContain('{departments.length > 1 && <div className="roster-department">')
  })
})
