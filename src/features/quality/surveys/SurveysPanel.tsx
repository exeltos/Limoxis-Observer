import { localCode } from '../../../core/i18n/localCode'
import { useDepartments } from '../../management/useLibraries'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FilterBar, FilterSelect } from '../../../design-system/FilterBar'
import { RegistryPagination } from '../../../design-system/RegistryPagination'
import { useSortedPaging, withSort } from '../useSortedPaging'
import { RegistryTable } from '../../../design-system/RegistryTable'
import { StatusBadge } from '../../../design-system/StatusBadge'
import { useLanguage } from '../../../core/i18n/LanguageContext'
import { useTenant } from '../../../core/tenant/TenantContext'
import { formatDay } from '../../../core/i18n/formatDay'
import { matchesSearch } from '../../../core/i18n/searchMatch'
import { loadResponses, loadSurveys } from './surveyService'
import { SURVEY_AUDIENCES, SURVEY_STATUSES, audienceLabel, isSurveyOpen, satisfactionCounts, surveyStatusLabel, surveyStatusTone } from './surveyModel'
import { hospitalToday } from '../../../core/dates/hospitalDate'
import type { Survey } from './surveyModel'
import type { SatisfactionCounts, SurveyFilters, SurveyListItem, SurveyRegistry } from './surveyTypes'
import type { ReactNode, RefObject } from 'react'

// The surveys the user may see (the database returns a department only the
// surveys that cover it).
export function useSurveys(enabled = true) {
  const { tenant } = useTenant()
  const [surveys, setSurveys] = useState<SurveyListItem[]>([])
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState(false)
  const reload = useCallback(() => {
    if (!enabled) { setLoading(false); return }
    setLoading(true)
    loadSurveys(tenant?.id).then(rows => { setSurveys(rows); setError(false) }).catch(() => { setSurveys([]); setError(true) }).finally(() => setLoading(false))
  }, [tenant?.id, enabled])
  useEffect(() => { reload() }, [reload])
  return { surveys, loading, error, reload }
}

const SOON_DAYS = 14
// The share of satisfied answers (4 or 5) of each questionnaire in the list, read once the list is on screen.
function useSatisfaction(surveys: SurveyListItem[]) {
  const { tenant } = useTenant()
  const [byId, setById] = useState(() => new Map<string, SatisfactionCounts | null>())
  const key = surveys.map(survey => `${survey.id}:${survey.responseCount || 0}`).join(',')
  useEffect(() => {
    if (!key) return undefined
    let live = true
    Promise.all(surveys.filter(survey => survey.responseCount).map(survey => loadResponses(tenant?.id, survey.id).then((responses): [string, SatisfactionCounts | null] => [survey.id, satisfactionCounts(survey, responses)]).catch((): [string, SatisfactionCounts | null] => [survey.id, null])))
      .then(rows => { if (live) setById(new Map(rows)) })
    return () => { live = false }
  }, [key, tenant?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return byId
}
const percentText = (value: number, en: boolean) => new Intl.NumberFormat(en ? 'en-GB' : 'el-GR', { maximumFractionDigits: 1 }).format(value)
const daysUntil = (day: string) => (day ? Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${hospitalToday()}T00:00:00Z`)) / 86400000) : null)
export const surveyClosingSoon = (survey: Survey) => { const days = daysUntil(survey.closesOn); return isSurveyOpen(survey) && days != null && days >= 0 && days <= SOON_DAYS }

// The figures of the Surveys view.
export function surveyCounts(surveys: SurveyListItem[] = []) {
  return {
    open: surveys.filter(survey => isSurveyOpen(survey)).length,
    recent: surveys.reduce((sum, survey) => sum + (survey.recentCount || 0), 0),
    responses: surveys.reduce((sum, survey) => sum + (survey.responseCount || 0), 0),
    closing: surveys.filter(surveyClosingSoon).length,
    drafts: surveys.filter(survey => survey.status === 'draft').length,
  }
}

// `departmentNames`: the names of the departments a questionnaire is about, which the row shows.
export function filterSurveys(surveys: SurveyListItem[], filters: SurveyFilters, language = 'el', departmentNames: (survey: SurveyListItem) => string[] = () => []) {
  return surveys
    .filter(survey => matchesSearch(filters.query, [survey.code, localCode(survey.code, language), survey.title, survey.titleEn, audienceLabel(survey.audience, language), ...departmentNames(survey), formatDay(survey.opensOn, language), formatDay(survey.closesOn, language), surveyClosingSoon(survey) ? (language === 'en' ? 'Closes soon' : 'Λήγει σύντομα') : '', surveyStatusLabel(survey.status, language)]))
    .filter(survey => filters.audience === 'all' || survey.audience === filters.audience)
    .filter(survey => filters.status === 'all' || survey.status === filters.status)
    .filter(survey => !filters.quick || (filters.quick === 'open' ? isSurveyOpen(survey) : filters.quick === 'closing' ? surveyClosingSoon(survey) : filters.quick === 'draft' ? survey.status === 'draft' : true))
    // Open surveys first, then the most recent.
    .sort((a, b) => Number(isSurveyOpen(b)) - Number(isSurveyOpen(a)) || String(b.opensOn || b.createdAt || '').localeCompare(String(a.opensOn || a.createdAt || '')))
}

export function surveysExport(surveys: SurveyListItem[], language: string) {
  const en = language === 'en'
  return {
    name: en ? 'satisfaction-surveys' : 'erevnes-ikanopoiisis',
    headers: en ? ['Code', 'Questionnaire', 'Asks', 'From', 'To', 'Responses', 'Last 30 days', 'Target', 'Status'] : ['Κωδικός', 'Ερωτηματολόγιο', 'Απευθύνεται σε', 'Από', 'Έως', 'Απαντήσεις', 'Τελευταίες 30 ημέρες', 'Στόχος απαντήσεων', 'Κατάσταση'],
    rows: surveys.map(survey => [survey.code, en ? survey.titleEn || survey.title : survey.title, audienceLabel(survey.audience, language), formatDay(survey.opensOn, language), formatDay(survey.closesOn, language), survey.responseCount || 0, survey.recentCount || 0, survey.targetResponses || '', surveyStatusLabel(survey.status, language)]),
  }
}

export function SurveysList({ list, registry = null, filters, setFilters, onOpen, filterEnd = null }: { list: ReturnType<typeof useSurveys>, registry?: SurveyRegistry | null, filters: SurveyFilters, setFilters: (update: (current: SurveyFilters) => SurveyFilters) => void, onOpen: (survey: Survey) => void, filterEnd?: ReactNode }) {
  const { t, language } = useLanguage()
  const en = language === 'en'
  const { departments } = useDepartments()
  // The departments a questionnaire is about, by name (up to three; otherwise how many).
  const departmentsOf = (survey: Survey) => { const names = (survey.departmentIds || []).map((id: string) => departments.find(item => (item.id || item.name) === id)).filter(Boolean).map(item => (en ? item.nameEn || item.name : item.name)); return names.length > 3 ? `${names.length} ${en ? 'departments' : 'τμήματα'}` : names.join(', ') }
  const set = (key: string, value: unknown) => setFilters(current => ({ ...current, [key]: value }))
  const rows = useMemo(() => filterSurveys(list.surveys, filters, language, survey => (survey.departmentIds || []).map((id: string) => departments.find(item => (item.id || item.name) === id)).filter(Boolean).map(item => (item?.nameEn ? `${item.name} ${item.nameEn}` : item?.name || ''))), [list.surveys, filters, language, departments])
  const sortBy: Record<string, (survey: SurveyListItem) => unknown> = { code: (survey: SurveyListItem) => survey.code, survey: (survey: SurveyListItem) => (en ? survey.titleEn || survey.title : survey.title), period: (survey: SurveyListItem) => survey.opensOn, responses: (survey: SurveyListItem) => survey.responseCount || 0, status: (survey: SurveyListItem) => survey.status }
  const satisfaction = useSatisfaction(list.surveys)
  const satisfiedOf = (survey: SurveyListItem) => { const counts = satisfaction.get(survey.id); return counts?.answered ? Math.round((counts.satisfied / counts.answered) * 1000) / 10 : null }
  sortBy.satisfaction = satisfiedOf
  const paging = useSortedPaging(rows, JSON.stringify(filters), sortBy)
  const advanced = (['audience', 'status'] as const).filter(key => filters[key] !== 'all').length
  return <>
    <FilterBar query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeAdvancedCount={advanced} onClear={() => setFilters(current => ({ ...current, query: '', audience: 'all', status: 'all', quick: null }))} end={filterEnd}>
      <FilterSelect label={en ? 'Asks' : 'Απευθύνεται σε'} value={filters.audience} onChange={value => set('audience', value)}><option value="all">{t('all')}</option>{SURVEY_AUDIENCES.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
      <FilterSelect label={t('status')} value={filters.status} onChange={value => set('status', value)}><option value="all">{t('all')}</option>{SURVEY_STATUSES.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
    </FilterBar>
    <div className="scroll-table" ref={registry?.scrollRef as RefObject<HTMLDivElement> | undefined}>
      <RegistryTable sort={paging.sort} onSort={paging.onSort} bare className="quality-table quality-register-table" rows={paging.rows} rowKey={survey => survey.id} error={list.error} onRetry={list.reload} empty={!list.loading && !list.error && !rows.length} emptyFiltered={list.surveys.length > 0} onClearFilters={() => setFilters(current => ({ ...current, query: '', audience: 'all', status: 'all', quick: null }))}
        columns={withSort([{ key: 'survey', label: en ? 'Questionnaire' : 'Ερωτηματολόγιο' }, { key: 'period', label: en ? 'Period' : 'Περίοδος' }, { key: 'responses', label: en ? 'Responses' : 'Απαντήσεις' }, { key: 'satisfaction', label: en ? 'Satisfaction' : 'Ικανοποίηση' }, { key: 'status', label: t('status') }], sortBy)}
        emptyTitle={en ? 'No questionnaires yet' : 'Δεν υπάρχουν ερωτηματολόγια'} emptyText={en ? 'Start one from a template: inpatients, outpatients and emergency, or staff.' : 'Ξεκινήστε από πρότυπο: νοσηλευόμενοι, εξωτερικοί ασθενείς και ΤΕΠ, ή προσωπικό.'}
        rowProps={survey => ({ ...(registry?.rowProps(survey.id) || { className: 'registry-row-clickable' }), onClick: () => onOpen(survey) })}
        renderRow={survey => { const closing = surveyClosingSoon(survey); return <>
          <td><strong>{en ? survey.titleEn || survey.title : survey.title}</strong><small>{[localCode(survey.code, language), audienceLabel(survey.audience, language), departmentsOf(survey), `${survey.questions?.length || 0} ${en ? 'questions' : 'ερωτήσεις'}`].filter(Boolean).join(' · ')}</small></td>
          <td className="nowrap-cell">{survey.opensOn && !survey.closesOn ? `${en ? 'from' : 'από'} ${formatDay(survey.opensOn, language)}` : [formatDay(survey.opensOn, language), formatDay(survey.closesOn, language)].filter(Boolean).join(' – ') || '—'}{closing && <small className="quality-overdue-text">{en ? 'Closes soon' : 'Λήγει σύντομα'}</small>}</td>
          <td>{survey.responseCount || 0}{survey.targetResponses ? ` / ${survey.targetResponses}` : ''}{/* The last 30 days only while it is open (owner, 13/12/2026). */}{survey.status !== 'closed' && <small>{en ? `${survey.recentCount || 0} in 30 days` : `${survey.recentCount || 0} σε 30 ημέρες`}</small>}</td>
          <td>{(() => { const value = satisfiedOf(survey); return value == null ? <span className="indicator-approval-none">—</span> : <><strong className={value < (survey.satisfiedTarget || 0) ? 'quality-overdue-text' : undefined}>{percentText(value, en)}%</strong><small>{en ? 'target' : 'στόχος'} {survey.satisfiedTarget || 80}%</small></> })()}</td>
          <td><StatusBadge tone={surveyStatusTone(survey.status)}>{surveyStatusLabel(survey.status, language)}</StatusBadge></td>
        </> }} />
    </div>
    {rows.length > 0 && <RegistryPagination language={language} {...paging.props} />}
  </>
}
