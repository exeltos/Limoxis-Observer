import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Medicines/supplies entry (owner, 17/12/2026): guidance in the line above, notes/evidence/add in the result row.
// Platform «Users» (owner, 17/12/2026): the password state of each member, as on the hospital's accounts.
describe('compact medicines/supplies entry and the password state on the platform users', () => {
  it('the medicines/supplies entry gives the list the room', () => {
    const form = readSource('src/features/controls/ControlExecutionForm.tsx')
    expect(form).toContain('{expiryControl&&controlGuidance(record,en).map(')
    expect(form).toContain('{!expiryControl&&guidance.length>0&&')
    expect(form).toContain('<span className="control-expiry-outcome-tools">{extraButtons}')
    expect(readSource('src/features/controls/ControlExpiryEntry.tsx')).not.toContain('<SectionHeader')
  })
  it('the platform users show the password state and export it', () => {
    const source = readSource('src/features/platform/PlatformUsersRegistry.tsx')
    expect(source).toContain('<AccessCell stateLabel={stateLabel(state)}')
    expect(source).toContain('loadMemberAccess(id)')
    expect(source).toContain("tx('Κωδικός', 'Password')")
  })
})
