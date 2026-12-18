import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Medicines/supplies entry (owner, 17/12/2026): guidance in the line above, notes/evidence/add in the result row.
// Platform «Users» (owner, 17/12/2026): the password state of each member, as on the hospital's accounts.
describe('compact medicines/supplies entry and the password state on the platform users', () => {
  it('the medicines/supplies entry gives the list the room', () => {
    const form = readSource('src/features/controls/ControlExecutionForm.tsx')
    // Since 18/12/2026 the guidance sits behind «Οδηγίες» in the page header.
    expect(form).toContain('className="control-entry-meta-guide"')
    expect(form).toContain('{isEditing&&!expiryControl&&guidance.length>0&&')
    expect(form).toContain('<ExpirySummary rows={rows}')
    expect(readSource('src/features/controls/ControlRecordPage.tsx')).toContain('onHeaderMeta={setEntryMeta}')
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

describe('the expiry tab export has three choices', () => {
  it('list, return form and Excel only', () => {
    const panel = readSource('src/features/controls/ControlExpiryPanel.tsx')
    expect(panel).toContain("`Λίστα λήξεων (${listCount})`")
    expect(panel).toContain("`Έντυπο επιστροφής (${returnCount})`")
    expect(panel).not.toContain("id:'list-pdf'")
    expect(panel).not.toContain("id:'return-pdf'")
    expect(readSource('src/features/controls/ControlRecordPage.tsx')).toContain("{currentTab==='expiry'&&expiryExport?<ExportMenu menuWidth={260} items={expiryExport}/>")
  })
})
