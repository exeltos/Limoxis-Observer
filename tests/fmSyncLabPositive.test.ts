// Τα θετικά δείγματα του FileMaker στο Εργαστήριο (ιδιοκτήτης 01/12/2026, «ναι σε όλα»): μόνο τα θετικά, από 21/10/2026,
// μία φορά το καθένα, στον νυχτερινό συγχρονισμό.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('FileMaker positive samples', () => {
  const sql = readSource('supabase/migrations/20261231647200_fm_sync_lab_positive.sql')
  it('takes only the positive samples after the Excel import', () => {
    expect(sql).toContain("l.data->>'Result' = 'Θετικό' and l.data->>'SampleDate' >= '2026-10-21'")
  })
  it('passes each FileMaker record once and matches a sample that already exists', () => {
    expect(sql).toContain("k.base_table = 'Lab' and k.record_id = l.record_id and k.target_table = 'laboratory_samples'")
    expect(sql).toContain("'matched', 'ίδιος ασθενής, ημέρα και μικροοργανισμός'")
  })
  it('runs only without a user, in the nightly sync', () => {
    expect(sql).toContain("if (select auth.uid()) is not null then raise exception 'Not allowed'")
    expect(sql).toContain("'lab', private.fm_sync_lab(),")
  })
})
