import { describe, expect, it } from 'vitest'
import { currentCertifications, isReplaced, replaceCandidates, replacementOf, supplierStatus } from '../src/features/quality/resources/resourceModel'
import { renewalQueue } from '../src/features/quality/resources/supplierRenewalModel'
import { certificationFromRow, certificationRows } from '../src/features/quality/resources/supplierRelations'
import { readSource } from './helpers/readSource'
import type { Certification, Supplier } from '../src/features/quality/resources/resourceTypes'

const read = (path: string) => readSource(new URL(`../${path}`, import.meta.url))
const cert = (id: string, type: string, expiresOn: string, replacedBy = ''): Certification => ({ id, type, number: '', issuer: '', expiresOn, replacedBy })

// Owner, 04/12/2026: «the old ones, expired and replaced by new ones, are not to be kept in the list».
describe('Supplier certificates: the replaced ones leave the list', () => {
  const certs = [
    cert('iso-old', 'ISO 13485', '2024-03-01'),
    cert('iso-new', 'ISO 13485', '2027-03-01'),
    cert('ce-a', 'CE', '2025-01-10'),
    cert('ce-b', 'CE', '2028-01-10'),
    cert('ce-c', 'CE', '2025-06-01', 'ce-b'),
  ]

  it('an ISO with a newer one of the same standard, and any document marked «Replaced by…»', () => {
    expect(certs.map(item => isReplaced(item, certs))).toEqual([true, false, false, false, true])
    // Many CE can coexist: an old CE stays until marked by hand.
    expect(currentCertifications(certs).map(item => item.id)).toEqual(['iso-new', 'ce-a', 'ce-b'])
    expect(replacementOf(certs[4], certs)?.id).toBe('ce-b')
    // The newer one deleted: the old one comes back.
    expect(isReplaced(certs[4], certs.filter(item => item.id !== 'ce-b'))).toBe(false)
  })

  it('a new document asks about the current ones of its kind, the expired first', () => {
    const added = cert('ce-new', 'CE', '2029-01-01')
    expect(replaceCandidates(added, [...certs, added]).map(item => item.id)).toEqual(['ce-a', 'ce-b'])
    // A later ISO replaces the old one by itself: nothing to ask.
    const iso = cert('iso-2029', 'ISO 13485', '2029-03-01')
    expect(replaceCandidates(iso, [...certs, iso])).toEqual([])
  })

  it('not counted as expired, not asked for renewal', () => {
    const supplier = { id: 's1', name: 'Προμηθευτής', status: 'active', certifications: certs, evaluations: [], nonconformities: [], contacts: [] } as unknown as Supplier
    expect(supplierStatus(supplier, '2026-12-04').expiredCertificates).toBe(1)
    expect(renewalQueue([supplier], [], { today: '2026-12-04' }).map(row => row.key)).toEqual(['ce-a'])
  })

  it('kept in the database as replaced_by, and the Documents tab shows «Older»', () => {
    expect(certificationRows([certs[4]])[0].replaced_by).toBe(null)
    const id = '6f1c3a52-6a51-4a7e-9a0e-0a3c1f2b9d10'
    expect(certificationRows([{ ...certs[4], replacedBy: id }])[0].replaced_by).toBe(id)
    expect(certificationFromRow({ id: 'x', certificate_type: 'CE', replaced_by: id } as never).replacedBy).toBe(id)
    const page = read('src/features/quality/resources/SupplierRecordPage.tsx')
    for (const text of ['Παλαιότερα (', 'Αντικαταστάθηκε από…', 'Αντικαθιστά παλαιότερο;', 'Επαναφορά στη λίστα']) expect(page).toContain(text)
    expect(read('supabase/migrations/20261231647900_supplier_certification_replaced_by.sql')).toContain('add column if not exists replaced_by uuid')
  })

  // Owner, 04/12/2026: «not all the suppliers' files are loaded» (FileMaker).
  it('the nightly import keeps the documents without an expiry and places every file', () => {
    const sql = read('supabase/migrations/20261231648000_fm_sync_supplier_documents.sql')
    expect(sql).toContain("set attach_entity_type = 'quality_supplier'")
    expect(sql).toContain("nullif(d.data->>'Contact Doc Expiration', '') is null")
    expect(sql).toContain('-- A certificate whose file arrived after it: it takes the file.')
    expect(sql).toContain('a.deleted_at is not null')
    expect(sql).not.toMatch(/^\s*(delete|drop|revoke)\b/im)
  })
  // Owner, 04/12/2026: «merge the duplicate suppliers». The nightly import follows the merge.
  it('a supplier merged into another: the import brings its records to the one kept', () => {
    const sql = read('supabase/migrations/20261231648200_supplier_merged_into.sql')
    expect(sql).toContain('add column if not exists merged_into uuid')
    expect(sql.match(/coalesce\(s0\.merged_into, s0\.id\)/g)?.length).toBe(6)
    expect(sql).not.toMatch(/^\s*(delete|drop|revoke)\b/im)
  })

  // Owner, 04/12/2026: a deleted certificate without a file came back with the nightly sync.
  it('a supplier document deleted in the platform is remembered and not brought back', () => {
    const sql = read('supabase/migrations/20261231648300_fm_sync_keeps_deleted_documents.sql')
    expect(sql).toContain('after delete on public.quality_supplier_certifications')
    expect(sql).toContain('not exists (select 1 from private.fm_deleted_supplier_documents z where z.supplier_id = s.id')
    expect(sql).not.toMatch(/^\s*(delete|drop|revoke)\b/im)
  })

  // The FileMaker server hands the documents slowly: the fetch goes on by itself until done.
  it('the file fetch is scheduled every 5 minutes and stops by itself when every source is done', () => {
    const sql = read('supabase/migrations/20261231648400_fm_files_dispatch_until_done.sql')
    expect(sql).toContain("if not exists (select 1 from public.fm_stage_file_sources where status in ('pending', 'running')) then return null; end if;")
    expect(sql).toContain("cron.schedule('limoxis-filemaker-files', '*/5 * * * *'")
    expect(sql).not.toMatch(/^\s*(delete|drop|revoke)\b/im)
  })
})

