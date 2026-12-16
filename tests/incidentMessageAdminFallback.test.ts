import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('new incident report message without a Quality Manager', () => {
  it('goes to the hospital admin only when the hospital has no active Quality Manager', () => {
    const sql = readSource('supabase/migrations/20261231702400_incident_message_admin_without_quality_manager.sql')
    expect(sql).toContain("q.status = 'active' and q.role = 'quality_manager'")
    expect(sql).toContain("or (not v_has_quality and m.role = 'hospital_admin'))")
  })
})
