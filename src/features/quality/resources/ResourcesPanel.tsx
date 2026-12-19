import { useCallback, useEffect, useMemo, useState, type ReactNode, type Ref } from 'react'
import { FilterBar, FilterSelect } from '../../../design-system/FilterBar'
import { RegistryPagination } from '../../../design-system/RegistryPagination'
import { useSortedPaging, withSort } from '../useSortedPaging'
import { RegistryTable } from '../../../design-system/RegistryTable'
import { StatusBadge } from '../../../design-system/StatusBadge'
import { useLanguage } from '../../../core/i18n/LanguageContext'
import { useTenant } from '../../../core/tenant/TenantContext'
import { formatDay } from '../../../core/i18n/formatDay'
import { can, CAPABILITIES, ROLES } from '../../../core/permissions/roles'
import { isDemoDataEnvironment } from '../../../core/data/dataEnvironment'
import { useDepartments } from '../../management/useLibraries'
import { loadResources } from './resourceService'
import { formatPercent } from './supplierTemplates'
import { APPROVALS, CRITICALITY, DUE_STATES, EQUIPMENT_STATES, SUPPLIER_CATEGORIES, approvalLabel, approvalTone, criticalityLabel, criticalityTone, dueStateLabel, dueStateTone, equipmentStateLabel, equipmentStateTone, eventKindLabel, filterEquipment, filterSuppliers, supplierCategoryLabel, supplierCodeLabel, withEquipmentStatus, withSupplierStatus } from './resourceModel'
import './resources.css'
import type { useRegistryMemory } from '../../../core/navigation/useRegistryMemory'
import type { EquipmentFilters, EquipmentRow, ResourceState, SupplierFilters, SupplierRow, SupplierStatus } from './resourceTypes'

// Who may do what with equipment and suppliers.
export function useResourceAccess() {
  const { role, membership, actualRole, isRolePreview } = useTenant()
  const owner = !isRolePreview && actualRole === ROLES.PLATFORM_OWNER
  const addOns = membership?.capabilities ?? [], custom = membership?.customCapabilities ?? []
  const canManage = owner || can(role, CAPABILITIES.MANAGE_QUALITY, addOns, custom)
  const canViewAll = canManage || can(role, CAPABILITIES.VIEW_QUALITY, addOns, custom)
  // E-mailing suppliers: the Platform Owner or a member with the add-on supplier_renewal_sender.
  const canSend = owner || can(role, CAPABILITIES.SEND_SUPPLIER_RENEWALS, addOns, custom)
  const own = [...(membership?.departmentIds || []), membership?.previewDepartment].filter(Boolean)
  return { canManage, canViewAll, canSend, owner, ownDepartments: own }
}

// The suppliers, the equipment with each device's state and the events, with
// department names. In the cloud the database returns a department only its
// own devices; the demo keeps them to the department here.
export function useResources(enabled = true) {
  const { tenant } = useTenant()
  const { language } = useLanguage()
  const { departments } = useDepartments()
  const access = useResourceAccess()
  const [data, setData] = useState<ResourceState>({ suppliers: [], equipment: [], events: [], templates: [] })
  const [loading, setLoading] = useState(enabled)
  const reload = useCallback(() => {
    if (!enabled) { setLoading(false); return Promise.resolve() }
    setLoading(true)
    return loadResources(tenant?.id).then(setData).catch(error => { console.error(error); setData({ suppliers: [], equipment: [], events: [], templates: [] }) }).finally(() => setLoading(false))
  }, [tenant?.id, enabled])
  useEffect(() => { void reload() }, [reload])
  const scoped = !access.canViewAll && isDemoDataEnvironment()
  const ownKey = access.ownDepartments.join('|')
  const rows = useMemo(() => {
    const names = new Map(departments.map(item => [item.id || item.name, item]))
    const own = new Set(ownKey.split('|').filter(Boolean))
    const equipment = scoped ? data.equipment.filter(item => own.has(item.departmentId)) : data.equipment
    // A department reads the suppliers assigned to it (the database returns only those; the demo filters here).
    const suppliers = access.canViewAll ? data.suppliers : data.suppliers.filter(item => (item.departmentIds || []).some((id: string) => own.has(id)))
    const supplierNames = new Map(data.suppliers.map(item => [item.id, item.name]))
    const devices = withEquipmentStatus(equipment, data.events).map((item): EquipmentRow => { const department = names.get(item.departmentId); return { ...item, department: department?.name || (item.departmentId && !/^[0-9a-f-]{36}$/.test(item.departmentId) ? item.departmentId : ''), departmentEn: department?.nameEn || department?.name || '', supplierName: supplierNames.get(item.supplierId) || '' } })
    return { equipment: devices, suppliers: withSupplierStatus(suppliers, equipment, undefined, data.templates || []), events: data.events, templates: data.templates || [] }
  }, [data, departments, scoped, ownKey, access.canViewAll])
  return { ...rows, loading, reload, departments, language }
}

interface ResourceListProps<F, R> {
  list: ReturnType<typeof useResources>
  registry?: ReturnType<typeof useRegistryMemory> | null
  filters: F
  setFilters: (update: (current: F) => F) => void
  onOpen: (row: R, sorted: R[]) => void
  filterEnd?: ReactNode
}

const NEXT_LABEL = (row: EquipmentRow, language: string) => row.next ? `${eventKindLabel(row.next.kind, language)} · ${formatDay(row.next.nextDue, language)}` : '—'

export function EquipmentList({ list, registry = null, filters, setFilters, onOpen, filterEnd = null, showDepartment = true }: ResourceListProps<EquipmentFilters, EquipmentRow> & { showDepartment?: boolean }) {
  const { t, language } = useLanguage()
  const en = language === 'en'
  const set = (key: string, value: unknown) => setFilters(current => ({ ...current, [key]: value }))
  const rows = useMemo(() => filterEquipment(list.equipment, filters, language), [list.equipment, filters, language])
  const sortBy = { code: (row: EquipmentRow) => row.code, criticality: (row: EquipmentRow) => ({ high: 3, medium: 2, low: 1 } as Record<string, number>)[row.criticality] || 0, device: (row: EquipmentRow) => row.name, department: (row: EquipmentRow) => (en ? row.departmentEn : row.department), next: (row: EquipmentRow) => row.next?.nextDue || null, programme: (row: EquipmentRow) => row.due, status: (row: EquipmentRow) => row.state }
  const paging = useSortedPaging(rows, JSON.stringify(filters), sortBy)
  const usedDepartments = useMemo(() => { const ids = new Set(list.equipment.map(item => item.departmentId).filter(Boolean)); return list.departments.filter(item => ids.has(item.id || item.name)) }, [list.equipment, list.departments])
  const advanced = (['department', 'state', 'due', 'criticality'] as const).filter(key => filters[key] !== 'all').length
  // One department's equipment: no «Department» column, its place goes under the device (owner, 18/12/2026).
  const departmentColumn = showDepartment && usedDepartments.length > 1
  return <>
    <FilterBar query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeAdvancedCount={advanced} onClear={() => setFilters(current => ({ ...current, query: '', department: 'all', state: 'all', due: 'all', criticality: 'all', quick: null }))} end={filterEnd}>
      {showDepartment && usedDepartments.length > 1 && <FilterSelect label={en ? 'Department' : 'Τμήμα'} value={filters.department} onChange={value => set('department', value)}><option value="all">{t('all')}</option>{usedDepartments.map(item => <option key={item.id || item.name} value={item.id || item.name}>{en ? item.nameEn || item.name : item.name}</option>)}</FilterSelect>}
      <FilterSelect label={t('status')} value={filters.state} onChange={value => set('state', value)}><option value="all">{en ? 'In use' : 'Σε χρήση'}</option>{EQUIPMENT_STATES.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
      <FilterSelect label={en ? 'Programme' : 'Πρόγραμμα'} value={filters.due} onChange={value => set('due', value)}><option value="all">{t('all')}</option>{DUE_STATES.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
      <FilterSelect label={en ? 'Criticality' : 'Κρισιμότητα'} value={filters.criticality} onChange={value => set('criticality', value)}><option value="all">{t('all')}</option>{CRITICALITY.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
    </FilterBar>
    <div className="scroll-table" ref={registry?.scrollRef as Ref<HTMLDivElement> | undefined}>
      <RegistryTable sort={paging.sort} onSort={paging.onSort} bare className="quality-table quality-register-table" rows={paging.rows} rowKey={row => row.id} empty={!list.loading && !rows.length} emptyFiltered={list.equipment.length > 0} onClearFilters={() => setFilters(current => ({ ...current, query: '', department: 'all', state: 'all', due: 'all', criticality: 'all', quick: null }))}
        columns={withSort([{ key: 'code', label: t('code') }, { key: 'criticality', label: en ? 'Criticality' : 'Κρισιμότητα' }, { key: 'device', label: en ? 'Device' : 'Εξοπλισμός' }, ...(departmentColumn ? [{ key: 'department', label: en ? 'Department' : 'Τμήμα' }] : []), { key: 'next', label: en ? 'Next check' : 'Επόμενος έλεγχος' }, { key: 'programme', label: en ? 'Programme' : 'Πρόγραμμα' }, { key: 'status', label: t('status') }], sortBy)}
        emptyTitle={en ? 'No equipment' : 'Δεν υπάρχει εξοπλισμός'} emptyText={en ? 'Register the devices whose maintenance and calibration you follow.' : 'Καταχωρίστε τον εξοπλισμό του οποίου παρακολουθείτε τη συντήρηση και τη διακρίβωση.'}
        rowProps={row => ({ ...(registry?.rowProps(row.id) || { className: 'registry-row-clickable' }), onClick: () => onOpen(row, paging.sorted) })}
        renderRow={row => <>
          <td className="code-cell"><strong>{row.code}</strong></td>
          <td><StatusBadge tone={criticalityTone(row.criticality)}>{criticalityLabel(row.criticality, language)}</StatusBadge></td>
          <td>{row.name}<small>{[row.manufacturer, row.model, row.serialNumber && `S/N ${row.serialNumber}`].filter(Boolean).join(' · ') || '—'}</small>{!departmentColumn && row.location && <small>{row.location}</small>}</td>
          {departmentColumn && <td>{(en ? row.departmentEn : row.department) || '—'}{row.location && <small>{row.location}</small>}</td>}
          <td className="nowrap-cell">{NEXT_LABEL(row, language)}{row.next?.days != null && row.next.days < 0 && <small className="quality-overdue-text">{en ? `${-row.next.days} days late` : `${-row.next.days} ημέρες καθυστέρηση`}</small>}</td>
          <td><StatusBadge tone={dueStateTone(row.due)}>{dueStateLabel(row.due, language)}</StatusBadge></td>
          <td><StatusBadge tone={equipmentStateTone(row.state)}>{equipmentStateLabel(row.state, language)}</StatusBadge>{row.downSince && <small>{en ? 'since' : 'από'} {formatDay(row.downSince, language)}</small>}</td>
        </>} />
    </div>
    {rows.length > 0 && <RegistryPagination language={language} {...paging.props} />}
  </>
}

export function SuppliersList({ list, registry = null, filters, setFilters, onOpen, filterEnd = null }: ResourceListProps<SupplierFilters, SupplierRow>) {
  const { t, language } = useLanguage()
  const en = language === 'en'
  // The certificates to renew by e-mail open from «Δημιουργία» of the Quality Center (with the evaluation templates).
  const end = filterEnd
  const set = (key: string, value: unknown) => setFilters(current => ({ ...current, [key]: value }))
  const rows = useMemo(() => filterSuppliers(list.suppliers, filters, language, row => supplierNotes(row, language).map(note => note.label)), [list.suppliers, filters, language])
  const sortBy = { criticality: (row: SupplierRow) => ({ high: 3, medium: 2, low: 1 } as Record<string, number>)[row.criticality] || 0, supplier: (row: SupplierRow) => row.name, evaluation: (row: SupplierRow) => row.latestEvaluation?.evaluatedOn || null, attention: (row: SupplierRow) => supplierNotes(row, language).length, approval: (row: SupplierRow) => row.approval }
  const paging = useSortedPaging(rows, JSON.stringify(filters), sortBy)
  const advanced = (['category', 'approval', 'criticality'] as const).filter(key => filters[key] !== 'all').length + (filters.status !== 'active' ? 1 : 0)
  return <>
    <FilterBar query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeAdvancedCount={advanced} onClear={() => setFilters(current => ({ ...current, query: '', category: 'all', approval: 'all', criticality: 'all', status: 'active', quick: null }))} end={end}>
      <FilterSelect label={en ? 'Category' : 'Κατηγορία'} value={filters.category} onChange={value => set('category', value)}><option value="all">{t('all')}</option>{SUPPLIER_CATEGORIES.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
      <FilterSelect label={en ? 'Approval' : 'Έγκριση'} value={filters.approval} onChange={value => set('approval', value)}><option value="all">{t('all')}</option>{APPROVALS.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
      <FilterSelect label={en ? 'Criticality' : 'Κρισιμότητα'} value={filters.criticality} onChange={value => set('criticality', value)}><option value="all">{t('all')}</option>{CRITICALITY.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
      <FilterSelect label={t('status')} value={filters.status} onChange={value => set('status', value)}><option value="active">{en ? 'Active' : 'Ενεργοί'}</option><option value="inactive">{en ? 'Inactive' : 'Ανενεργοί'}</option><option value="all">{t('all')}</option></FilterSelect>
    </FilterBar>
    <div className="scroll-table" ref={registry?.scrollRef as Ref<HTMLDivElement> | undefined}>
      <RegistryTable sort={paging.sort} onSort={paging.onSort} bare className="quality-table quality-register-table" rows={paging.rows} rowKey={row => row.id} empty={!list.loading && !rows.length} emptyFiltered={list.suppliers.length > 0} onClearFilters={() => setFilters(current => ({ ...current, query: '', category: 'all', approval: 'all', criticality: 'all', status: 'active', quick: null }))}
        columns={withSort([{ key: 'criticality', label: en ? 'Criticality' : 'Κρισιμότητα' }, { key: 'supplier', label: en ? 'Supplier' : 'Προμηθευτής' }, { key: 'evaluation', label: en ? 'Latest evaluation' : 'Τελευταία αξιολόγηση' }, { key: 'attention', label: en ? 'Needs attention' : 'Χρειάζεται προσοχή' }, { key: 'approval', label: en ? 'Approval' : 'Έγκριση' }], sortBy)}
        emptyTitle={en ? 'No suppliers' : 'Δεν υπάρχουν προμηθευτές'} emptyText={en ? 'Register the external providers whose products and services affect care.' : 'Καταχωρίστε τους εξωτερικούς παρόχους των οποίων τα προϊόντα και οι υπηρεσίες επηρεάζουν τη φροντίδα.'}
        rowProps={row => ({ ...(registry?.rowProps(row.id) || { className: 'registry-row-clickable' }), onClick: () => onOpen(row, paging.sorted) })}
        renderRow={row => { const notes = supplierNotes(row, language); return <>
          <td><StatusBadge tone={criticalityTone(row.criticality)}>{criticalityLabel(row.criticality, language)}</StatusBadge></td>
          <td>{row.name}<small>{[supplierCodeLabel(row.code, language), supplierCategoryLabel(row.category, language)].filter(Boolean).join(' · ')}</small></td>
          <td className="nowrap-cell">{row.latestEvaluation ? `${formatDay(row.latestEvaluation.evaluatedOn, language)} · ${formatPercent(row.score, language)}` : '—'}{row.evaluationDue ? <small className="quality-overdue-text">{en ? 'Evaluation due' : 'Οφείλεται αξιολόγηση'}{row.nextEvaluation ? ` · ${formatDay(row.nextEvaluation, language)}` : ''}</small> : row.nextEvaluation && <small>{en ? 'Next' : 'Επόμενη'} {formatDay(row.nextEvaluation, language)}</small>}</td>
          <td>{notes.length ? <span className="resource-notes">{notes.map(note => <StatusBadge key={note.key} tone={note.tone}>{note.label}</StatusBadge>)}</span> : '—'}</td>
          <td><StatusBadge tone={approvalTone(row.approval)}>{approvalLabel(row.approval, language)}</StatusBadge></td>
        </> }} />
    </div>
    {rows.length > 0 && <RegistryPagination language={language} {...paging.props} />}
  </>
}

// The short notes the supplier list shows: open nonconformities, certificates, the contract.
export function supplierNotes(row: SupplierStatus, language = 'el') {
  const en = language === 'en'
  return [
    row.openNonconformities > 0 && { key: 'nc', tone: row.majorOpen ? 'danger' : 'warning', label: en ? `${row.openNonconformities} open nonconformit${row.openNonconformities === 1 ? 'y' : 'ies'}` : `${row.openNonconformities} ανοιχτ${row.openNonconformities === 1 ? 'ή' : 'ές'} μη συμμόρφωσ${row.openNonconformities === 1 ? 'η' : 'εις'}` },
    row.expiredCertificates > 0 && { key: 'expired', tone: 'danger', label: en ? 'Certificate expired' : 'Ληγμένο πιστοποιητικό' },
    row.expiringCertificates > 0 && { key: 'expiring', tone: 'warning', label: en ? 'Certificate expiring' : 'Πιστοποιητικό λήγει' },
    row.contractState === 'expired' && { key: 'contract', tone: 'danger', label: en ? 'Contract ended' : 'Η σύμβαση έληξε' },
    row.contractState === 'expiring' && { key: 'contract', tone: 'warning', label: en ? 'Contract ends soon' : 'Η σύμβαση λήγει' },
  ].filter((note): note is { key: string, tone: string, label: string } => Boolean(note))
}
