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

describe('supplier evaluation scores from the earlier register', () => {
  const scores = readSource('supabase/migrations/20261231702300_supplier_evaluation_criteria_scores.sql')
  const page = readSource('src/features/quality/resources/SupplierRecordPage.tsx')
  it('brings every criterion over only where it gives back the recorded total', () => {
    expect(scores).toContain("abs(e.points / e.scale * 100 - e.total_score) < 0.15")
    expect(scores).toContain("case when f.complete then 'complete' else 'partial' end")
    expect(scores).not.toMatch(/\bdelete\b/i)
  })
  it('says «Total only» just when no scores per criterion were found', () => {
    expect(page).toContain("item.criteriaScores === 'not_recorded') && given < 2)")
    expect(page).toContain('όσα κριτήρια δεν είχαν βαθμό εκεί μέτρησαν ως μηδέν')
  })
})
