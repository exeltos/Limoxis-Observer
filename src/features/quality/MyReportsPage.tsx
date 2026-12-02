import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
  const { tenant } = useTenant()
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
    {open && <ObserverDialog eyebrow={open.displayId || open.id} title={title(open)} subtitle={en ? 'Your incident report' : 'Η αναφορά συμβάντος σας'} onClose={() => setOpen(null)}>
      <div className="quality-report-summary">
        <div className="quality-report-summary-status"><span>{t('status')}</span><StatusBadge tone={qualityStatusTone(open.status)}>{t(open.status)}</StatusBadge><small>{statusHint(open.status, en)}</small></div>
        <dl>
          {[[en ? 'Type' : 'Τύπος', vocabularyLabel(INCIDENT_CLASSES, open.incidentClass, language)], [en ? 'Category' : 'Κατηγορία', incidentCategoryLabel(open.category, categories, language)], [en ? 'Department' : 'Τμήμα', en ? open.departmentEn || open.department : open.department], [t('date'), [formatDay(open.date, language), open.eventTime].filter(Boolean).join(' ')]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
        </dl>
        {[[en ? 'Description' : 'Περιγραφή', en ? open.descriptionEn || open.description : open.description], [en ? 'Immediate actions' : 'Άμεσες ενέργειες', en ? open.immediateActionsEn || open.immediateActions : open.immediateActions]].filter(([, text]) => text).map(([label, text]) => <section key={label}><h4>{label}</h4><p>{text}</p></section>)}
      </div>
    </ObserverDialog>}
  </Page>
}
