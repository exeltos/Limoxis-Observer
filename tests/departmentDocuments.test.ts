// Έγγραφα των τμημάτων (ιδιοκτήτης 02/12/2026): μόνο ό,τι ισχύει, του τμήματος και του νοσοκομείου, με «Διαβάστηκε»·
// οι αναγνώσεις του τμήματος για τον Προϊστάμενο.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('documents of the department', () => {
  const view = readSource('src/features/documents/DepartmentDocumentsView.tsx')
  it('lists only documents in force, of the department or of the whole hospital', () => {
    expect(view).toContain("const IN_FORCE = new Set(['approved', 'published'])")
    expect(view).toContain("doc.type !== 'licence' && (ofDepartment(doc) || ofHospital(doc))")
    expect(readSource('src/features/documents/DocumentsPage.tsx')).toContain('if(!canManage&&departmentRoles.has(String(permissionRole)))return <DepartmentDocumentsView')
  })
  it('marks a document read from the list and hides distribution and history from the department', () => {
    expect(view).toContain('await n.acknowledgeAnnouncement(a.id)')
    expect(readSource('src/features/documents/DocumentRecordPage.tsx')).toContain('...(departmentReader ? [] : [')
  })
  it('gives the manager the reads of the department only, from the database', () => {
    const sql = readSource('supabase/migrations/20261231647600_department_document_reads.sql')
    expect(sql).toContain("m.role = 'department_manager' and s.department_id is not null")
    expect(sql).toContain('s.department_id = any (v_departments)')
    expect(readSource('src/features/documents/DocumentAcknowledgementsPage.tsx')).toContain('<DepartmentReadsView ')
  })
})
