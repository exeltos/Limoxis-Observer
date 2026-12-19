import { previewFile } from '../../design-system/printPreview'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, ExternalLink } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { FilterBar } from '../../design-system/FilterBar'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { RegistryTable } from '../../design-system/RegistryTable'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { StatusBadge } from '../../design-system/StatusBadge'
import { Button } from '../../design-system/Button'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useNotifications } from '../../core/notifications/NotificationContext'
import { formatDay } from '../../core/i18n/formatDay'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { getAttachmentUrl } from '../../core/attachments/attachmentService'
import { groupDocumentFamilies } from './documentService'
import { DOCUMENT_LINK_PREFIX } from './acknowledgementLog'
import type { DocumentRecord } from './documentTypes'
import { documentDepartmentLabel } from './documentDepartment'
import { useDepartments } from '../management/useLibraries'
import { useTableSort } from '../../design-system/useTableSort'

// «Έγγραφα» of the department's roles (owner 02/12/2026, «ναι σε όλα»): only what is in force (approved or published),
// of their own department or of the whole hospital; a simple list with «Διαβάστηκε» for the user, the totals as filters,
// the file opening at once and «Διάβασα» for what was sent to be read. No draft, no Quality's columns.
const IN_FORCE = new Set(['approved', 'published'])
const HOSPITAL_WIDE = new Set(['όλο το νοσοκομείο', 'whole hospital'])

export function DepartmentDocumentsView({ rows, typeLabels }: { rows: DocumentRecord[], typeLabels: Record<string, string> }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const navigate = useNavigate()
  const { notify } = useFeedback()
  const { membership, canAccessRecord } = useTenant()
  const n = useNotifications()
  const { departments } = useDepartments()
  const own = useMemo(() => new Set((membership?.departmentIds || []).map(String)), [membership?.departmentIds])
  const ownNames = useMemo(() => new Set((membership?.departmentNames || []).map((name: string) => name.trim().toLocaleLowerCase('el'))), [membership?.departmentNames])
  // Whole hospital: no department, or the Demo's «Όλο το νοσοκομείο». The department: its id (the database keeps the id
  // in «department» too) or its name, or the role's scope (the previewed department).
  const ofHospital = (doc: DocumentRecord) => (!doc.departmentId && !String(doc.department || '').trim()) || HOSPITAL_WIDE.has(String(doc.department || '').trim().toLocaleLowerCase('el'))
  const ofDepartment = (doc: DocumentRecord) => !ofHospital(doc) && Boolean(
    [doc.departmentId, doc.department].some(value => value && (own.has(String(value)) || ownNames.has(String(value).trim().toLocaleLowerCase('el'))))
    || canAccessRecord({ departmentId: doc.departmentId || doc.department, department: doc.department }))
  const docs = useMemo(() => groupDocumentFamilies(rows)
    .map(family => family.activePublished || (IN_FORCE.has(String(family.current?.status)) ? family.current : null))
    // The hospital's licences and certificates are not the department's (owner 02/12/2026).
    .filter((doc): doc is DocumentRecord => Boolean(doc && IN_FORCE.has(String(doc.status)) && doc.type !== 'licence' && (ofDepartment(doc) || ofHospital(doc)))),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [rows, own, ownNames, canAccessRecord])
  // The user's own read: a distribution (an announcement to acknowledge) pointing at the document.
  const toRead = (doc: DocumentRecord) => (n.visibleAnnouncements || []).find(a => a.requiresAck && a.linkPath === `${DOCUMENT_LINK_PREFIX}${doc.id}`) || null
  const readState = (doc: DocumentRecord) => { const a = toRead(doc); return !a ? 'none' : a.acknowledged ? 'read' : 'pending' }
  const [filter, setFilter] = useState<'' | 'department' | 'hospital' | 'pending'>('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  const [busy, setBusy] = useState('')
  const counts = { all: docs.length, department: docs.filter(ofDepartment).length, hospital: docs.filter(ofHospital).length, pending: docs.filter(doc => readState(doc) === 'pending').length }
  const shown = docs
    .filter(doc => !filter || (filter === 'department' ? ofDepartment(doc) : filter === 'hospital' ? ofHospital(doc) : readState(doc) === 'pending'))
    .filter(doc => matchesSearch(query, [doc.id, doc.title, typeLabels[doc.type] || doc.type, doc.department]))
    .sort((a, b) => Number(readState(b) === 'pending') - Number(readState(a) === 'pending') || String(a.title).localeCompare(String(b.title), 'el'))
  // Every column sorts from its header (owner, 18/12/2026); «Read» puts the ones still to read first.
  const READ_ORDER: Record<string, number> = { pending: 0, read: 1 }
  const { sorted, sort, onSort } = useTableSort(shown, { code: doc => doc.id, title: doc => doc.title, type: doc => typeLabels[doc.type] || doc.type, version: doc => doc.version, department: doc => ofHospital(doc) ? (en ? 'Whole hospital' : 'Όλο το νοσοκομείο') : documentDepartmentLabel(doc, departments, language), effective: doc => doc.effectiveDate, read: doc => READ_ORDER[readState(doc)] ?? 2 })
  const totalPages = Math.max(1, Math.ceil(shown.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const total = (key: typeof filter | 'all', label: string) => ({ key: key || 'all', value: counts[(key || 'all') as keyof typeof counts], label, always: key === 'all', tone: key === 'pending' && counts.pending ? 'warning' : undefined, active: key === 'all' ? !filter : filter === key, onClick: () => { setPage(1); setFilter(current => (key === 'all' || current === key ? '' : key as typeof filter)) } })
  // The file opens at once (the first one); without a file, the document's page.
  async function open(doc: DocumentRecord) {
    const file = (doc.attachments || []).find(item => item.storagePath || item.url)
    if (!file) { navigate(`/documents/${doc.id}`); return }
    // In the preview inside the app (owner, 13/12/2026).
    previewFile({ name: file.name || doc.title || 'file', mime: file.type, load: () => (file.storagePath ? getAttachmentUrl(file.storagePath) : String(file.url)) }, { onError: () => notify(en ? 'The file could not be opened.' : 'Το αρχείο δεν άνοιξε.', 'error') })
  }
  async function read(doc: DocumentRecord) {
    const a = toRead(doc); if (!a || busy) return
    setBusy(doc.id)
    try { await n.acknowledgeAnnouncement(a.id); notify(en ? 'Marked as read.' : 'Καταγράφηκε ότι το διαβάσατε.', 'success') }
    catch { notify(en ? 'It was not saved.' : 'Δεν αποθηκεύτηκε.', 'error') } finally { setBusy('') }
  }
  return <Page fill title={en ? 'Documents' : 'Έγγραφα'} subtitle={en ? 'The documents in force for your department and for the whole hospital.' : 'Τα έγγραφα που ισχύουν για το τμήμα σας και για όλο το νοσοκομείο.'}>
    <section className="surface registry-workspace workspace-column workspace-fill">
      <FilterBar query={query} onQueryChange={value => { setQuery(value); setPage(1) }} placeholder={en ? 'Search code, title, type…' : 'Αναζήτηση κωδικού, τίτλου, τύπου…'} activeAdvancedCount={0} onClear={() => { setQuery(''); setFilter('') }}
        end={<RegistryTotals label={en ? 'Totals' : 'Σύνολα'} items={[total('all', en ? 'all' : 'όλα'), total('department', en ? 'department' : 'του τμήματος'), total('hospital', en ? 'hospital' : 'νοσοκομείου'), total('pending', en ? 'to read' : 'προς ανάγνωση')]} />} />
      <RegistryTable className="department-documents-table" rows={sorted.slice((safePage - 1) * pageSize, safePage * pageSize)} sort={sort} onSort={key => { onSort(key); setPage(1) }} rowKey={doc => doc.id} empty={!shown.length}
        emptyTitle={docs.length ? (en ? 'Nothing matches' : 'Δεν βρέθηκε κάτι') : (en ? 'No document in force' : 'Δεν υπάρχει έγγραφο σε ισχύ')} emptyText=""
        columns={[{ key: 'code', label: en ? 'Code' : 'Κωδικός', sortable: true }, { key: 'title', label: en ? 'Document' : 'Έγγραφο', sortable: true }, { key: 'type', label: en ? 'Type' : 'Τύπος', sortable: true }, { key: 'version', label: en ? 'Version' : 'Έκδοση', sortable: true }, { key: 'department', label: en ? 'Department' : 'Τμήμα', sortable: true }, { key: 'effective', label: en ? 'In force from' : 'Ισχύει από', sortable: true }, { key: 'read', label: en ? 'Read' : 'Διαβάστηκε', sortable: true }, { key: 'open', label: '' }]}
        rowProps={doc => ({ className: 'registry-row-clickable', tabIndex: 0, onClick: () => { void open(doc) } })}
        renderRow={doc => { const state = readState(doc); return <>
          <td className="code-cell"><strong>{doc.id}</strong></td>
          <td>{doc.title}</td>
          <td>{typeLabels[doc.type] || doc.type || '—'}</td>
          <td>{doc.version || '—'}</td>
          <td>{ofHospital(doc) ? (en ? 'Whole hospital' : 'Όλο το νοσοκομείο') : documentDepartmentLabel(doc, departments, language)}</td>
          <td>{formatDay(doc.effectiveDate, language) || '—'}</td>
          <td onClick={event => event.stopPropagation()}>{state === 'read' ? <StatusBadge tone="success">{en ? 'Yes' : 'Ναι'}</StatusBadge> : state === 'pending' ? <Button variant="secondary" disabled={busy === doc.id} onClick={() => read(doc)}><CheckCircle2 size={14} aria-hidden="true" />{en ? 'I have read it' : 'Διάβασα'}</Button> : '—'}</td>
          <td className="department-documents-open"><ExternalLink size={14} aria-label={en ? 'Open' : 'Άνοιγμα'} /></td>
        </> }} />
      <RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={shown.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
    </section>
  </Page>
}
