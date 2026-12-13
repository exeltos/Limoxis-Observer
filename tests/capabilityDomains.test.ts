import { describe, expect, it } from 'vitest'
import { capabilityCatalogue } from '../src/core/permissions/capabilityCatalogue'
import { readSource } from './helpers/readSource'

describe('capability areas', () => {
  it('puts pharmacy and indicator permissions in their own areas, so the role list names them', () => {
    for (const id of ['view_pharmacy', 'manage_pharmacy', 'record_pharmacy', 'manage_antimicrobial_therapy']) expect(capabilityCatalogue[id]?.domain).toBe('pharmacy')
    for (const id of ['view_indicators', 'manage_indicators']) expect(capabilityCatalogue[id]?.domain).toBe('indicators')
    const panel = readSource('src/features/management/ManagementRolesPanel.tsx')
    expect(panel).toContain("pharmacy:['Φαρμακείο','Pharmacy']")
    expect(panel).toContain("indicators:['Δείκτες','Indicators']")
  })
})
