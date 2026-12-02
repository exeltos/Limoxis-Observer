import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EyeOff, Plus } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { ActionButton } from '../../design-system/ActionButton'
import { RegistryTable } from '../../design-system/RegistryTable'
import { StatusBadge } from '../../design-system/StatusBadge'
import { ObserverDialog } from '../../design-system/ObserverDialog'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { formatDay } from '../../core/i18n/formatDay'
import { useAuth } from '../../core/auth/AuthContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { CAPABILITIES, ROLES, can } from '../../core/permissions/roles'
import { IncidentActionsSection } from './IncidentActionsSection'
import { useLibraries } from '../management/useLibraries'
import { loadQualityRecords } from './qualityService'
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
  const newReport = (privacy: 'named' | 'anonymous') => navigate('/quality/report', { state: { privacy, limoxisFrom: { pathname: '/quality/my-reports', search: '', hash: '', state: null } } })
  const title = (row: QualityRecord) => (en ? row.titleEn || row.title : row.title)
  return <Page fill className="quality-my-reports" title={en ? 'Incidents' : 'Συμβάντα'} subtitle={en ? 'Report an incident with your name or anonymously. Below, the reports you made with your name and where each one stands.' : 'Αναφέρετε ένα συμβάν με το όνομά σας ή ανώνυμα. Από κάτω οι επώνυμες αναφορές σας και σε ποια κατάσταση βρίσκεται η καθεμία.'} actions={<><ActionButton tone="primary" label={en ? 'Named report' : 'Επώνυμη αναφορά'} onClick={() => newReport('named')}><Plus size={18} /><span>{en ? 'Named report' : 'Επώνυμη αναφορά'}</span></ActionButton><ActionButton label={en ? 'Anonymous report' : 'Ανώνυμη αναφορά'} onClick={() => newReport('anonymous')}><EyeOff size={18} /><span>{en ? 'Anonymous report' : 'Ανώνυμη αναφορά'}</span></ActionButton></>}>
    <div className="surface registry-workspace workspace-column workspace-fill">
      <RegistryTable className="quality-table" rows={mine} empty={!loading && !mine.length} emptyTitle={en ? 'You have not reported any incident yet' : 'Δεν έχετε αναφέρει ακόμη συμβάν'} emptyText={en ? 'Anything that went wrong or almost did: reporting helps the hospital learn.' : 'Ό,τι πήγε στραβά ή παραλίγο: η αναφορά βοηθά το νοσοκομείο να μαθαίνει.'} columns={[{ key: 'code', label: t('code'), sortValue: row => row.displayId || row.id }, { key: 'title', label: t('title'), sortValue: title }, { key: 'category', label: en ? 'Category' : 'Κατηγορία', sortValue: row => incidentCategoryLabel(row.category, categories, language) }, { key: 'date', label: t('date'), sortValue: row => row.date }, { key: 'status', label: t('status'), sortValue: row => row.status }]} rowProps={row => ({ className: 'clickable-row', onClick: () => setOpen(row) })} renderRow={row => <>
        <td><strong>{row.displayId || row.id}</strong>{row.privacy === 'confidential' && <> <StatusBadge tone="neutral">{en ? 'Confidential' : 'Εμπιστευτική'}</StatusBadge></>}</td>
        <td>{title(row)}</td>
        <td>{incidentCategoryLabel(row.category, categories, language) || '—'}</td>
        <td>{formatDay(row.date, language) || '—'}</td>
        <td><StatusBadge tone={qualityStatusTone(row.status)}>{t(row.status)}</StatusBadge></td>
      </>} />
    </div>
    {teamRole && <div className="surface registry-workspace workspace-column quality-team-reports">
      <h3>{role === ROLES.DIVISION_DIRECTOR ? (en ? 'Incidents of the division' : 'Συμβάντα Διεύθυνσης') : (en ? 'Incidents of the department' : 'Συμβάντα τμήματος')}</h3>
      <RegistryTable className="quality-table" rows={team} empty={!loading && !team.length} emptyTitle={en ? 'No incident reported' : 'Δεν έχει αναφερθεί συμβάν'} emptyText={en ? 'Reports of your department appear here; you record the actions after each one.' : 'Εδώ εμφανίζονται οι αναφορές του τμήματος· καταγράφετε τις δράσεις μετά από κάθε συμβάν.'} rowKey={row => row.id}
        columns={[{ key: 'code', label: en ? 'Code' : 'Κωδικός' }, { key: 'title', label: en ? 'Title' : 'Τίτλος' }, { key: 'category', label: en ? 'Category' : 'Κατηγορία' }, { key: 'department', label: en ? 'Department' : 'Τμήμα' }, { key: 'date', label: en ? 'Date' : 'Ημερομηνία' }, { key: 'status', label: en ? 'Status' : 'Κατάσταση' }]}
        rowProps={row => ({ className: 'registry-row-clickable', tabIndex: 0, onClick: () => setOpen(row) })}
        renderRow={row => <>
          <td><strong>{row.displayId || row.id}</strong>{row.privacy === 'anonymous' && <> <StatusBadge tone="neutral">{en ? 'Anonymous' : 'Ανώνυμη'}</StatusBadge></>}</td>
          <td>{title(row)}</td>
          <td>{incidentCategoryLabel(row.category, categories, language) || '—'}</td>
          <td>{en ? row.departmentEn || row.department : row.department}</td>
          <td>{formatDay(row.date, language) || '—'}</td>
          <td><StatusBadge tone={qualityStatusTone(row.status)}>{t(row.status)}</StatusBadge></td>
        </>} />
    </div>}
    {open && <ObserverDialog eyebrow={open.displayId || open.id} title={title(open)} subtitle={isOwnReport(open, userId) ? (en ? 'Your incident report' : 'Η αναφορά συμβάντος σας') : (en ? 'Incident report' : 'Αναφορά συμβάντος')} onClose={() => setOpen(null)}>
      <div className="quality-report-summary">
        <div className="quality-report-summary-status"><span>{t('status')}</span><StatusBadge tone={qualityStatusTone(open.status)}>{t(open.status)}</StatusBadge><small>{statusHint(open.status, en)}</small></div>
        <dl>
          {[[en ? 'Type' : 'Τύπος', vocabularyLabel(INCIDENT_CLASSES, open.incidentClass, language)], [en ? 'Category' : 'Κατηγορία', incidentCategoryLabel(open.category, categories, language)], [en ? 'Department' : 'Τμήμα', en ? open.departmentEn || open.department : open.department], [t('date'), [formatDay(open.date, language), open.eventTime].filter(Boolean).join(' ')]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
        </dl>
        {[[en ? 'Description' : 'Περιγραφή', en ? open.descriptionEn || open.description : open.description], [en ? 'Immediate actions' : 'Άμεσες ενέργειες', en ? open.immediateActionsEn || open.immediateActions : open.immediateActions]].filter(([, text]) => text).map(([label, text]) => <section key={label}><h4>{label}</h4><p>{text}</p></section>)}
        <IncidentActionsSection incidentId={open.dbId || open.id} language={language} isDemo={Boolean(isDemo)} canWrite={canWriteActions} demoAuthor={{ name: profile?.fullName || '', role: String(role || ''), department: '' }} />
      </div>
    </ObserverDialog>}
  </Page>
}
