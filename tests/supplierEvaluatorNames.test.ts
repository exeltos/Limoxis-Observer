import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

const sql = readSource('supabase/migrations/20261231702200_supplier_evaluator_names.sql')

describe('supplier evaluations from the earlier register', () => {
  it('show the person and the role, not the old account name', () => {
    expect(sql).toContain("when 'qm' then")
    expect(sql).toContain('· Υπεύθυνος Ποιότητας')
    expect(sql).toContain("when 'chef' then")
    expect(sql).toContain('· Προϊστάμενος κουζίνας')
    expect(sql).toContain("if new.source = 'filemaker'")
    expect(sql).not.toMatch(/security definer/i)
  })
})
