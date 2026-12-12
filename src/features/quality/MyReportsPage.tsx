import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { ActionButton } from '../../design-system/ActionButton'
import { Button } from '../../design-system/Button'
import { RegistryTable } from '../../design-system/RegistryTable'
import { StatusBadge } from '../../design-system/StatusBadge'
import { ObserverDialog } from '../../design-system/ObserverDialog'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { formatDay } from '../../core/i18n/formatDay'
import { useAuth } from '../../core/auth/AuthContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { CAPABILITIES, ROLES, can } from '../../core/permissions/roles'
import { IncidentActionsSection } from './IncidentActionsSection'
import { loadIncidentActionCounts } from './incidentActionsService'
import { SegmentedControl } from '../../design-system/SegmentedControl'
import { FilterBar } from '../../design-system/FilterBar'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { useLibraries } from '../management/useLibraries'
import { anonymousReportStatus, loadQualityRecords } from './qualityService'
import { INCIDENT_CLASSES, incidentCategoryLabel, qualityStatusTone, vocabularyLabel } from './qualityVocabulary'
import './quality.css'
import type { QualityDraft, QualityRecord } from './qualityTypes'

// The reports the signed-in user sent, and where each one stands. Anonymous
// reports carry no name, so they never appear here; a confidential one does.
export function isOwnReport(record: QualityDraft | null | undefined, userId: string | null | undefined) {
  return Boolean(userId && record && !record.anonymous && record.reportedById === userId)
}

// What each status means to the person who reported.
function statusHint(status: string, en: boolean) {
  if (status === 'closed') return en ? 'Quality has completed the review.' : 'Η Ποιότητα ολοκλήρωσε την αξιολόγηση.'
  if (status === 'underReview') return en ? 'Quality is looking into it.' : 'Η Ποιότητα το διερευνά.'
  return en ? 'Received; it will be reviewed by Quality.' : 'Παραλήφθηκε· θα αξιολογηθεί από την Ποιότητα.'
}

export function MyReportsPage() {
  const navigate = useNavigate()
  const { t, language } = useLanguage()
  const en = language === 'en'
  const { user, profile } = useAuth()
  const { tenant, role, membership, isDemo, canAccessRecord } = useTenant()
  const { libraries } = useLibraries()
  const categories = libraries.incidentCategories || []
  const userId = profile?.id || user?.id || null
  const [rows, setRows] = useState<QualityRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState<QualityRecord | null>(null)
  useEffect(() => {
    let active = true
    loadQualityRecords('incidents', tenant?.id).then(data => { if (active) setRows(data) }).catch(() => { if (active) setRows([]) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [tenant?.id])
  const mine = useMemo(() => rows.filter(row => isOwnReport(row, userId)).sort((a, b) => String(b.date).localeCompare(String(a.date))), [rows, userId])
  // «Συμβάντα τμήματος» (owner 02/12/2026): the Department Manager's department, the Division Director's division (the
  // database lets them read only those; anonymous reports never reach the Department Manager). They write the actions.
  const teamRole = role === ROLES.DEPARTMENT_MANAGER || role === ROLES.DIVISION_DIRECTOR
  const team = useMemo(() => teamRole ? rows.filter(row => !isOwnReport(row, userId) && (row.departmentId || row.department) && canAccessRecord(row) && (role !== ROLES.DEPARTMENT_MANAGER || row.privacy !== 'anonymous')).sort((a, b) => String(b.date).localeCompare(String(a.date))) : [], [rows, userId, teamRole, role, canAccessRecord])
  const canWriteActions = teamRole || role === ROLES.HOSPITAL_ADMIN || can(role, CAPABILITIES.MANAGE_QUALITY, membership?.capabilities ?? [], membership?.customCapabilities ?? [])
  // The bell's link (/quality/my-reports?incident=…) opens that report.
  const [params] = useSearchParams()
  const asked = params.get('incident')
  useEffect(() => { if (asked && rows.length) { const found = rows.find(row => row.dbId === asked || row.id === asked); if (found) setOpen(found) } }, [asked, rows])
  // «Συμβάντα» (owner 02/12/2026): a named or an anonymous report, then the user's own reports below.
  // One «Νέα αναφορά» (owner, 12/12/2026): named, confidential or anonymous is chosen first in the form.
  const newReport = (privacy: 'named' | 'anonymous') => navigate('/quality/report', { state: { privacy, limoxisFrom: { pathname: '/quality/my-reports', search: '', hash: '', state: null } } })
  const title = (row: QualityRecord) => (en ? row.titleEn || row.title : row.title)
  // One list (owner 02/12/2026): «Του τμήματος | Οι δικές μου» (the Division Director: «Της Διεύθυνσης»), the totals as
  // filters, search, pages. The Department Manager opens on the department; everyone else sees their own reports.
  const [scope, setScope] = useState<'team' | 'mine'>(() => (teamRole ? 'team' : 'mine'))
  const [kind, setKind] = useState<'' | 'incident' | 'nearMiss' | 'noAction'>('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  const [actionCounts, setActionCounts] = useState<Map<string, number>>(new Map())
  const reloadCounts = useCallback(() => { loadIncidentActionCounts({ isDemo: Boolean(isDemo) }).then(setActionCounts).catch(() => setActionCounts(new Map())) }, [isDemo])
  useEffect(() => { reloadCounts() }, [reloadCounts, rows])
  const actionsOf = (row: QualityRecord) => actionCounts.get(String(row.dbId || row.id)) || 0
  const base = scope === 'team' && teamRole ? team : mine
  const isNearMiss = (row: QualityRecord) => row.incidentClass === 'nearMiss'
  const counts = { all: base.length, incident: base.filter(row => row.incidentClass && !isNearMiss(row)).length, nearMiss: base.filter(isNearMiss).length, noAction: base.filter(row => !actionsOf(row)).length }
  const shown = base
    .filter(row => !kind || (kind === 'incident' ? row.incidentClass && !isNearMiss(row) : kind === 'nearMiss' ? isNearMiss(row) : !actionsOf(row)))
    .filter(row => matchesSearch(query, [row.displayId, row.id, title(row), incidentCategoryLabel(row.category, categories, language), row.department, row.departmentEn, formatDay(row.date, language)]))
  useEffect(() => { setPage(1) }, [scope, kind, query, pageSize])
  const totalPages = Math.max(1, Math.ceil(shown.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paged = shown.slice((safePage - 1) * pageSize, safePage * pageSize)
  const oneDepartment = new Set(base.map(row => row.departmentId || row.department)).size <= 1
  const kindText = (row: QualityRecord) => !row.incidentClass ? '—' : isNearMiss(row) ? (en ? 'Near miss' : 'Παρ’ ολίγον') : (en ? 'Incident' : 'Συμβάν')
  const teamLabel = role === ROLES.DIVISION_DIRECTOR ? (en ? 'Division' : 'Της Διεύθυνσης') : (en ? 'Department' : 'Του τμήματος')
  const total = (key: typeof kind | 'all', label: string, tone?: string) => ({ key: key || 'all', value: counts[(key || 'all') as keyof typeof counts], label, tone: key === 'noAction' && counts.noAction ? 'warning' : tone, active: key === 'all' ? !kind : kind === key, always: key === 'all', onClick: () => setKind(current => (key === 'all' || current === key ? '' : key as typeof kind)) })
  const columns = [{ key: 'code', label: en ? 'Code' : 'Κωδικός' }, { key: 'title', label: en ? 'Title' : 'Τίτλος' }, { key: 'kind', label: en ? 'Kind' : 'Είδος' }, { key: 'category', label: en ? 'Category' : 'Κατηγορία' },
    ...(oneDepartment ? [] : [{ key: 'department', label: en ? 'Department' : 'Τμήμα' }]), { key: 'date', label: en ? 'Date' : 'Ημερομηνία' }, { key: 'actions', label: en ? 'Actions' : 'Δράσεις' }, { key: 'status', label: en ? 'Status' : 'Κατάσταση' }]
  return <Page fill className="quality-my-reports" title={en ? 'Incidents' : 'Συμβάντα'} subtitle={scope === 'team' && teamRole ? (en ? 'The incidents of your department and the actions after each one. Report an incident with «New report»: named, confidential or anonymous.' : 'Τα συμβάντα του τμήματος και οι δράσεις μετά από καθένα. Αναφέρετε ένα συμβάν με «Νέα αναφορά»: επώνυμα, εμπιστευτικά ή ανώνυμα.') : (en ? 'Report an incident with «New report»: named, confidential or anonymous. Below, your reports and where each one stands; an anonymous one is found by its code.' : 'Αναφέρετε ένα συμβάν με «Νέα αναφορά»: επώνυμα, εμπιστευτικά ή ανώνυμα. Από κάτω οι αναφορές σας και σε ποια κατάσταση βρίσκεται η καθεμία· μια ανώνυμη βρίσκεται με τον κωδικό της.')}
    actions={<div className="row-actions">{teamRole && <SegmentedControl ariaLabel={en ? 'Which incidents' : 'Ποια συμβάντα'} value={scope} onChange={value => setScope(value as 'team' | 'mine')} options={[{ value: 'team', label: teamLabel }, { value: 'mine', label: en ? 'Mine' : 'Οι δικές μου' }]} />}
      <ActionButton tone="primary" label={en ? 'New report' : 'Νέα αναφορά'} onClick={() => newReport('named')}><Plus size={18} /><span>{en ? 'New report' : 'Νέα αναφορά'}</span></ActionButton></div>}>
    <div className="surface registry-workspace workspace-column workspace-fill">
      <FilterBar query={query} onQueryChange={setQuery} placeholder={en ? 'Search code, title, category…' : 'Αναζήτηση κωδικού, τίτλου, κατηγορίας…'} activeAdvancedCount={0} onClear={() => { setQuery(''); setKind('') }}
        end={<RegistryTotals label={en ? 'Totals' : 'Σύνολα'} items={[total('all', en ? 'all' : 'όλα'), total('incident', en ? 'incidents' : 'συμβάντα'), total('nearMiss', en ? 'near misses' : 'παρ’ ολίγον'), total('noAction', en ? 'without action' : 'χωρίς δράση')]} />} />
      <RegistryTable className="quality-table" rows={paged} empty={!loading && !shown.length} emptyTitle={base.length ? (en ? 'Nothing matches' : 'Δεν βρέθηκε κάτι') : scope === 'team' && teamRole ? (en ? 'No incident reported' : 'Δεν έχει αναφερθεί συμβάν') : (en ? 'You have not reported any incident yet' : 'Δεν έχετε αναφέρει ακόμη συμβάν')} emptyText={base.length ? '' : (en ? 'Anything that went wrong or almost did: reporting helps the hospital learn.' : 'Ό,τι πήγε στραβά ή παραλίγο: η αναφορά βοηθά το νοσοκομείο να μαθαίνει.')} rowKey={row => row.id}
        columns={columns}
        rowProps={row => ({ className: 'registry-row-clickable', tabIndex: 0, onClick: () => setOpen(row) })}
        renderRow={row => <>
          <td><strong>{row.displayId || row.id}</strong>{row.privacy === 'confidential' && <> <StatusBadge tone="neutral">{en ? 'Confidential' : 'Εμπιστευτική'}</StatusBadge></>}{row.privacy === 'anonymous' && <> <StatusBadge tone="neutral">{en ? 'Anonymous' : 'Ανώνυμη'}</StatusBadge></>}</td>
          <td>{title(row)}</td>
          <td>{kindText(row)}</td>
          <td>{incidentCategoryLabel(row.category, categories, language) || '—'}</td>
          {!oneDepartment && <td>{en ? row.departmentEn || row.department : row.department}</td>}
          <td>{formatDay(row.date, language) || '—'}</td>
          <td>{actionsOf(row) ? actionsOf(row) : <StatusBadge tone="warning">{en ? 'No action' : 'Χωρίς δράση'}</StatusBadge>}</td>
          <td><StatusBadge tone={qualityStatusTone(row.status)}>{t(row.status)}</StatusBadge></td>
        </>} />
      <RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={shown.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      <AnonymousReportLookup organizationId={tenant?.id} en={en} statusLabel={status => t(status)} />
    </div>
    {open && <ObserverDialog eyebrow={open.displayId || open.id} title={title(open)} subtitle={isOwnReport(open, userId) ? (en ? 'Your incident report' : 'Η αναφορά συμβάντος σας') : (en ? 'Incident report' : 'Αναφορά συμβάντος')} onClose={() => setOpen(null)}>
      <div className="quality-report-summary">
        <div className="quality-report-summary-status"><span>{t('status')}</span><StatusBadge tone={qualityStatusTone(open.status)}>{t(open.status)}</StatusBadge><small>{statusHint(open.status, en)}</small></div>
        <dl>
          {[[en ? 'Type' : 'Τύπος', vocabularyLabel(INCIDENT_CLASSES, open.incidentClass, language)], [en ? 'Category' : 'Κατηγορία', incidentCategoryLabel(open.category, categories, language)], [en ? 'Department' : 'Τμήμα', en ? open.departmentEn || open.department : open.department], [t('date'), [formatDay(open.date, language), open.eventTime].filter(Boolean).join(' ')]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
        </dl>
        {[[en ? 'Description' : 'Περιγραφή', en ? open.descriptionEn || open.description : open.description], [en ? 'Immediate actions' : 'Άμεσες ενέργειες', en ? open.immediateActionsEn || open.immediateActions : open.immediateActions]].filter(([, text]) => text).map(([label, text]) => <section key={label}><h4>{label}</h4><p>{text}</p></section>)}
        <IncidentActionsSection incidentId={open.dbId || open.id} language={language} isDemo={Boolean(isDemo)} canWrite={canWriteActions} demoAuthor={{ name: profile?.fullName || '', role: String(role || ''), department: '' }} onAdded={reloadCounts} />
      </div>
    </ObserverDialog>}
  </Page>
}

// «Βρείτε την αναφορά σας με τον κωδικό» (owner, 12/12/2026): an anonymous report keeps no name, so its author follows it
// only by the code they were given. Only its status is shown, nothing else of the report.
function AnonymousReportLookup({ organizationId, en, statusLabel }: { organizationId?: string | null, en: boolean, statusLabel: (status: string) => string }) {
  const [code, setCode] = useState('')
  const [result, setResult] = useState<{ status: string | null } | null>(null)
  const [busy, setBusy] = useState(false)
  async function find() {
    if (!code.trim() || busy) return
    setBusy(true)
    try { setResult({ status: await anonymousReportStatus(organizationId, code) }) } catch { setResult({ status: null }) } finally { setBusy(false) }
  }
  return <form className="quality-report-lookup" onSubmit={event => { event.preventDefault(); void find() }}>
    <label htmlFor="anonymous-report-code">{en ? 'Anonymous report? Find it by its code' : 'Ανώνυμη αναφορά; Βρείτε την με τον κωδικό'}</label>
    <input id="anonymous-report-code" value={code} onChange={event => { setCode(event.target.value); setResult(null) }} placeholder="INC-…" autoComplete="off" />
    <Button variant="secondary" type="submit" disabled={!code.trim() || busy}>{en ? 'Find' : 'Εύρεση'}</Button>
    {result && <output aria-live="polite">{result.status ? <><StatusBadge tone={qualityStatusTone(result.status)}>{statusLabel(result.status)}</StatusBadge> {statusHint(result.status, en)}</> : (en ? 'No anonymous report with this code.' : 'Δεν βρέθηκε ανώνυμη αναφορά με αυτόν τον κωδικό.')}</output>}
  </form>
}
