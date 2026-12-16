import { useEffect, useMemo, useRef, useState } from 'react'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { AlertOctagon, AlertTriangle, ArrowDownRight, ArrowLeft, ArrowUpRight, ArrowUpDown, Check, CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, Minus, Stethoscope, Target, Users } from 'lucide-react'
import { CanonicalTabs } from '../../design-system/CanonicalTabs'
import { IconButton } from '../../design-system/IconButton'
import { RecordTabPanel } from '../../design-system/RecordTabPanel'
import { PeriodStepper } from '../../design-system/PeriodStepper'
import { StatusBadge } from '../../design-system/StatusBadge'
import { Sparkline } from '../../design-system/MiniCharts'
import { ExportMenu } from '../../design-system/ExportMenu'
import { KpiCard, KpiFigures, KpiStrip } from '../../design-system/KpiCard'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { exportRegistry } from '../../core/export/registryExports'
import { downloadReportWord, printReport } from '../../core/export/reportDocument'
import { comparePeriod, comparisonFor, indicatorsDocument } from './registerReport'
import { RegisterPrintDialog, type RegisterPrintChoice } from './RegisterPrintDialog'
import { PERIODS, breakdown, computeIndicator, isActiveCensus, sheetBreakdowns, sheetCoverage, filterText, indicatorReport, monthlySeries, optionsOf, periodLabel, periodLength, periodOf, shiftPeriod, textOf, treatmentByChoice } from './registerEngine'
import { dailyFromOf } from './RegisterSheet'
import { caseMarker, registerThemeKey } from './registerThemes'
import { formatIndicatorValue, indicatorStatusLabel, indicatorStatusTone, shortUnit } from './registerText'
import { hospitalDate, hospitalToday } from '../../core/dates/hospitalDate'
import type { ExportApi, FieldOption, IndicatorFilter, Register, RegisterEntry, RegisterIndicator } from './registerTypes'
import type { BreakdownRow, IndicatorResult, Period } from './registerEngine'
import type { LucideIcon } from 'lucide-react'

// A row of the report: the indicator this period, the previous one and the same period last year.
type ReportRow = ReturnType<typeof indicatorReport>[number]
// A breakdown of the period: by a list field (case) or by the sheet's rows and measures.
type Split = { key: string, label: string, rows: BreakdownRow[] }
// A choice of the ICU's kind of patient (all, or one category with its symbol).
type CategoryChoice = { value: string, label: string, Icon?: LucideIcon }

const PERIOD_MONTHS: Record<string, number> = { month: 1, quarter: 3, half: 6, year: 12 }
// Worst first when sorting by status.
const STATUS_RANK: Record<string, number> = { breach: 0, attention: 1, onTarget: 2, context: 3 }
// The date an indicator counts on, in words («ανά ημερομηνία εξόδου»): shown when a register's indicators do not all count on the same one.
const basisOf = (register: Register, indicator: RegisterIndicator, language: string) => {
  if (isActiveCensus(register, indicator)) return language === 'en' ? 'on the last day' : 'την τελευταία ημέρα'
  const field = (register.fields || []).find(item => item.key === (indicator.dateField || register.settings?.entryDateField))
  return field ? `${language === 'en' ? 'by' : 'ανά'} ${textOf(field, language).toLowerCase()}` : ''
}
const lastMonth = () => { const date = new Date(`${hospitalDate().slice(0, 7)}-01T12:00:00Z`); date.setUTCMonth(date.getUTCMonth() - 1); return date.toISOString().slice(0, 7) }

// The report of a register: every indicator for a period, compared with the
// previous period and the same period last year, its trend month by month
// (with the target line) and its split by the register's list fields.
// onDefineTarget(indicatorId): opens the indicator in «Definition» (for those who may define the register).
// `notes`: a line under an indicator's value (ΜΕΝΝ: blood cultures still waiting for a decision in Surveillance).
interface RegisterIndicatorsProps { possible?: Record<string, Set<string>>, register: Register, entries: RegisterEntry[], onDefineTarget?: ((indicatorId: string) => void) | null, onExportApi?: ((api: ExportApi | null) => void) | null, notes?: Record<string, string> }
export function RegisterIndicators({ register, entries: allEntries, onDefineTarget = null, onExportApi = null, notes: givenNotes = {}, possible = {} }: RegisterIndicatorsProps) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { notifyError } = useFeedback()
  const reportRef = useRef<HTMLDivElement>(null)
  // The NICU, the ICU and any register with rates per 1,000 days have few events a month: they open on the quarter. The ICU can be read for one kind of patient.
  const [kind, setKind] = useState(() => (registerThemeKey(register) || register.indicators.some(item => ['rate', 'smr'].includes(item.aggregation)) ? 'quarter' : 'month'))
  const [category, setCategory] = useState('all')
  const categories = registerThemeKey(register) === 'icu' ? (register.fields.find(field => field.key === 'category')?.options || []) : []
  const entries = useMemo(() => (category === 'all' ? allEntries : allEntries.filter(entry => entry.values?.category === category)), [allEntries, category])
  const [month, setMonth] = useState(lastMonth)
  // A register that has gone quiet opens on the last stretch with data, not on an empty period (once, when the entries arrive).
  const settled = useRef(false)
  useEffect(() => {
    if (settled.current || !allEntries.length) return
    settled.current = true
    const today = hospitalToday()
    const days = allEntries.map(entry => String(entry.periodStart || entry.entryDate || '').slice(0, 10)).filter(day => day && day <= today).sort()
    const latest = days[days.length - 1]
    if (!latest) return
    const shown = periodOf(kind, `${lastMonth()}-01`)
    if (!days.some(day => day >= shown.from && day <= shown.to)) setMonth(latest.slice(0, 7))
  }, [allEntries]) // eslint-disable-line react-hooks/exhaustive-deps
  const [openId, setOpenId] = useState<string | null>(null)
  // A doctor's card opens «Active patients» on the split by doctor.
  const [firstSplit, setFirstSplit] = useState<string | null>(null)
  const [exporting] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  // The cards above the table filter it by status; the search and the sort work on the shown rows.
  const [statusFilter, setStatusFilter] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: string | null, dir: string }>({ key: null, dir: 'asc' })
  const period = periodOf(kind, `${month}-01`)
  const report = useMemo(() => indicatorReport(register, entries, period), [register, entries, period.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const open = report.find(row => row.indicator.id === openId) || null
  // ΜΕΝΝ (owner, 19/11/2026): beside the confirmed late-onset infections, the «Πιθανές»: every entry with a late-onset blood
  // culture not rejected, counted as if confirmed, on the same days; the target is judged on the confirmed ones.
  const possibleText = useMemo(() => Object.fromEntries(Object.entries(possible).map(([id, ids]) => {
    const indicator = register.indicators.find(item => item.id === id)
    if (!indicator) return [id, '']
    const marked = entries.map(entry => (ids.has(entry.id) ? { ...entry, values: { ...entry.values, late_infection: true } } : entry))
    const result = computeIndicator(register, indicator, marked, period)
    const value = formatIndicatorValue(result.value, indicator, language)
    const ratio = result.numerator != null && result.denominator != null ? ` (${result.numerator} / ${result.denominator} ${en ? 'days' : 'ημ.'})` : ''
    return [id, `${en ? 'Possible' : 'Πιθανές'}: ${value}${ratio} · ${en ? 'the value above: confirmed' : 'η τιμή επάνω: επιβεβαιωμένες'}`]
  })), [possible, register, entries, period.key, language]) // eslint-disable-line react-hooks/exhaustive-deps
  const notes = useMemo(() => {
    const merged: Record<string, string> = { ...givenNotes }
    for (const [id, text] of Object.entries(possibleText)) if (text) merged[id] = [text, givenNotes[id]].filter(Boolean).join(' · ')
    return merged
  }, [givenNotes, possibleText])
  // First the indicators that are judged (better higher or lower), then the ones shown for context.
  const count = (status: string) => report.filter(row => row.current.status === status).length
  const shown = report
    .filter(row => !statusFilter || row.current.status === statusFilter)
  const sortValue = ({ name: (row: ReportRow) => textOf(row.indicator, language).toLowerCase(), value: (row: ReportRow) => row.current.value, status: (row: ReportRow) => STATUS_RANK[row.current.status ?? ''] ?? 9 } as Record<string, (row: ReportRow) => string | number | null>)[sort.key ?? '']
  const sorted = !sortValue ? shown : [...shown].sort((a, b) => {
    const x = sortValue(a), y = sortValue(b)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return (typeof x === 'string' ? x.localeCompare(String(y), language) : x - Number(y)) * (sort.dir === 'asc' ? 1 : -1)
  })
  const toggleSort = (key: string) => setSort(current => current.key !== key ? { key, dir: 'asc' } : current.dir === 'asc' ? { key, dir: 'desc' } : { key: null, dir: 'asc' })
  const sortHead = (key: string, label: string, className?: string) => <th className={className} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}><button type="button" className={`register-sort ${sort.key === key ? 'is-sorted' : ''}`} onClick={() => toggleSort(key)}>{label}<ArrowUpDown size={12} aria-hidden="true" /></button></th>
  const figure = (key: string, icon: typeof CheckCircle2, status: string, label: string, tone: string | null) => ({ key, icon, value: count(status), label, status: tone && count(status) > 0 ? tone : null, active: statusFilter === status, go: () => setStatusFilter(current => current === status ? null : status) })
  const figures = [
    figure('onTarget', CheckCircle2, 'onTarget', en ? 'On target' : 'Εντός στόχου', 'good'),
    figure('attention', AlertTriangle, 'attention', en ? 'Below target' : 'Εκτός στόχου', 'warning'),
    figure('breach', AlertOctagon, 'breach', en ? 'Past the limit' : 'Πέρα από το όριο', 'danger'),
    figure('context', CircleDashed, 'context', en ? 'No target' : 'Χωρίς στόχο', null),
  ]
  // Chemotherapy (owner, 8/12/2026): a treatment register without targets shows one card per doctor instead of the
  // counts by status (always «no target»): patients in treatment on the last day, with those who started and ended.
  const doctors = useMemo(() => treatmentByChoice(register, entries, period, 'physician'), [register, entries, period.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const census = report.find(row => isActiveCensus(register, row.indicator)) || null
  const showDoctors = doctors.length > 0 && !report.some(row => row.indicator.direction === 'higher' || row.indicator.direction === 'lower')
  const openDoctors = census ? () => { setFirstSplit('physician'); setOpenId(census.indicator.id) } : undefined
  // First the indicators that are judged (better higher or lower), then the ones shown for context.
  const judged = sorted.filter(row => row.indicator.direction === 'higher' || row.indicator.direction === 'lower')
  const context = sorted.filter(row => !judged.includes(row))
  const groups = [{ key: 'judged', label: en ? 'With a direction or target' : 'Με στόχο ή κατεύθυνση', rows: judged }, { key: 'context', label: en ? 'For context' : 'Πληροφοριακοί', rows: context }].filter(group => group.rows.length)
  // A sorted list is one list: the groups would break the order.
  const grouped = !sort.key ? groups : [{ key: 'all', label: '', rows: sorted }].filter(group => group.rows.length)
  const mixedBasis = register.kind === 'case' && new Set(register.indicators.map(item => item.dateField || register.settings?.entryDateField || '')).size > 1
  const title = `${en ? register.nameEn : register.name} · ${periodLabel(period, language)}`
  // The detail steps through the indicators in the table's order.
  const ordered = grouped.flatMap(group => group.rows)
  // A step moves by the period shown: a month, a quarter, a half-year or a year.
  const step = (direction: number) => setMonth(shiftPeriod(period, direction * PERIOD_MONTHS[kind]).from.slice(0, 7))
  function exportCsv() {
    exportRegistry({ name: `${register.code}_${period.from}_${period.to}`, headers: en ? ['Indicator', 'Value', 'Numerator', 'Denominator', 'Previous period', 'Same period last year', 'Target', 'Limit', 'Status'] : ['Δείκτης', 'Τιμή', 'Αριθμητής', 'Παρονομαστής', 'Προηγούμενη περίοδος', 'Ίδια περίοδος πέρσι', 'Στόχος', 'Όριο', 'Κατάσταση'], rows: report.map(({ indicator, current, previous, lastYear }) => [textOf(indicator, language), current.value ?? '', current.numerator ?? '', current.denominator ?? '', previous.value ?? '', lastYear.value ?? '', indicator.target ?? '', indicator.threshold ?? '', indicatorStatusLabel(current.status, language)]) })
  }
  // «Εκτύπωση / PDF» (owner, 18/11/2026): the shared document (real text, not a picture of the screen), after
  // the owner chooses the period to compare with.
  function exportPdf() { setPrintOpen(true) }
  function printIndicators({ compare, detail, from, to, word }: RegisterPrintChoice) {
    const other = comparePeriod(compare, period, { from, to })
    const inPeriod = entries.filter(entry => { const day = String(entry.entryDate || '').slice(0, 10); return day >= period.from && day <= period.to }).length
    const categoryLabel = category === 'all' ? '' : textOf(categories.find((option: FieldOption) => option.value === category) || { label: category }, language)
    const doc = indicatorsDocument({ register, rows: report, period, language, entries: register.kind === 'case' ? inPeriod : undefined, department: en ? register.departmentEn || register.department : register.department, category: categoryLabel, notes, comparisons: other ? [comparisonFor(register, entries, other, language)] : [], detail })
    setPrintOpen(false)
    if (word) { downloadReportWord(doc); return }
    if (!printReport(doc)) notifyError(new Error(en ? 'Allow pop-ups to print.' : 'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.'), 'export', { operation: 'register_indicators_print' })
  }
  // The record's header shows «Export ▾» for this tab too: the page gets the handlers.
  useEffect(() => { onExportApi?.({ excel: exportCsv, pdf: exportPdf, busy: exporting, disabled: !report.length }); return () => onExportApi?.(null) }, [report, exporting]) // eslint-disable-line react-hooks/exhaustive-deps
  // A register with no entry yet shows a line, not its indicators without values (owner, 16/12/2026).
  const listed = report.length > 0 && allEntries.length > 0
  return <RecordTabPanel className="register-indicators" title={en ? 'Indicators' : 'Δείκτες'} subtitle={register.kind === 'sheet' ? (en ? 'Computed from the totals of the sheet.' : 'Υπολογίζονται από τα σύνολα του φύλλου.') : (en ? 'Computed from the entries; names never leave the department.' : 'Υπολογίζονται από τις καταχωρίσεις· τα ονόματα δεν φεύγουν από το τμήμα.')}
    actions={<div className="register-indicator-actions">
      <SearchableSelect hideLabel className="register-period-select" label={en ? 'Period' : 'Περίοδος'} value={kind} onChange={next=>next&&(setKind)(next)} options={optionsOf(PERIODS, language)}/>
      <PeriodStepper label={periodLabel(period, language)} onPrevious={() => step(-1)} onNext={() => step(1)} nextDisabled={shiftPeriod(period, PERIOD_MONTHS[kind]).from > hospitalToday()} />
      {!onExportApi && <ExportMenu disabled={!report.length} onExcel={exportCsv} onPdf={exportPdf} pdfBusy={exporting} />}
    </div>}>
    <div ref={reportRef} className="register-indicator-report">
      {exporting && <h3 className="register-report-title">{title}</h3>}
      {!open && categories.length > 0 && <div className="register-category-filter" role="group" aria-label={en ? 'Kind of patient' : 'Είδος ασθενούς'}>
        {([{ value: 'all', label: en ? 'All' : 'Όλοι' }, ...categories.map((option: FieldOption) => { const marker = caseMarker(register, { category: option.value }, language); return { value: option.value, label: marker?.label || textOf(option, language), Icon: marker?.Icon } })] as CategoryChoice[]).map(({ value, label, Icon }) => <button key={value} type="button" className={`is-${value}${category === value ? ' is-selected' : ''}`} aria-pressed={category === value} onClick={() => setCategory(value)}>{Icon && <Icon size={15} aria-hidden="true" />}{label}</button>)}
      </div>}
      {!open && listed && !showDoctors && <KpiFigures label={en ? 'Indicators by status' : 'Δείκτες ανά κατάσταση'} figures={figures} />}
      {!open && showDoctors && <KpiStrip label={en ? 'Patients by doctor' : 'Ασθενείς ανά ιατρό'} columns={Math.min(4, doctors.length + 1)} className="register-doctor-cards">
        {doctors.map(row => <KpiCard key={row.option.value} icon={Stethoscope} value={row.active} label={textOf(row.option, language)} target={en ? `new ${row.started} · ended ${row.ended}` : `νέοι ${row.started} · λήξεις ${row.ended}`} onOpen={openDoctors} />)}
        <KpiCard icon={Users} value={census?.current.value ?? doctors.reduce((sum, row) => sum + row.active, 0)} label={en ? 'All in treatment' : 'Σύνολο ενεργών'} target={en ? 'on the last day' : 'την τελευταία ημέρα'} onOpen={openDoctors} />
      </KpiStrip>}
      {open && <IndicatorDetail firstSplit={open.indicator.id === census?.indicator.id ? firstSplit : null} basis={mixedBasis ? basisOf(register, open.indicator, language) : ''} register={register} entries={entries} onPickMonth={value => { setKind('month'); setMonth(value) }} row={open} period={period} language={language} order={ordered} onOpen={setOpenId} onClose={() => { setOpenId(null); setFirstSplit(null) }} onDefineTarget={onDefineTarget} />}
      {!open && listed && <table className="data-table register-indicator-table">
        <thead><tr>{sortHead('name', en ? 'Indicator' : 'Δείκτης')}{sortHead('value', en ? 'Value' : 'Τιμή', 'register-num')}{sortHead('status', en ? 'Target' : 'Στόχος')}<th>{en ? 'Last 12 months' : 'Τάση 12 μηνών'}</th><th>{en ? 'Compared with' : 'Σύγκριση με'}</th></tr></thead>
        {grouped.map(group => <tbody key={group.key}>
          {grouped.length > 1 && <tr className="register-indicator-group"><th colSpan={5}>{group.label}</th></tr>}
          {group.rows.map(row => <IndicatorRow key={row.indicator.id} note={notes[row.indicator.id]} basis={mixedBasis ? basisOf(register, row.indicator, language) : ''} row={row} register={register} entries={entries} period={period} language={language} active={row.indicator.id === openId} onOpen={() => setOpenId(row.indicator.id)} onDefineTarget={onDefineTarget} />)}
        </tbody>)}
      </table>}
      {!open && listed && !shown.length && <div className="inline-empty">{en ? 'No indicator in this group. Press the card again to see all.' : 'Κανένας δείκτης σε αυτή την ομάδα. Πατήστε ξανά την κάρτα για να δείτε όλους.'}</div>}
      {report.length > 0 && !allEntries.length && <div className="inline-empty">{en ? `This register has no entries yet. Its ${report.length} indicators will be computed once the first patients are entered.` : `Το μητρώο δεν έχει ακόμη καταχωρίσεις. Οι ${report.length} δείκτες του θα υπολογίζονται μόλις καταχωριστούν οι πρώτοι ασθενείς.`}</div>}
      {!report.length && <div className="inline-empty">{en ? 'This register has no indicators yet. Add them in «Definition».' : 'Το μητρώο δεν έχει ακόμη δείκτες. Προσθέστε τους στον «Ορισμό».'}</div>}
    </div>
    {printOpen && <RegisterPrintDialog language={language} onPrint={printIndicators} onClose={() => setPrintOpen(false)} />}
  </RecordTabPanel>
}

interface ChangeProps { now: number | null, before: number | null, indicator: RegisterIndicator, language: string }
function Change({ now, before, indicator, language }: ChangeProps) {
  const en = language === 'en'
  if (now == null || before == null) return <span className="register-change">—</span>
  const diff = Number((now - before).toFixed(2))
  const better = indicator.direction === 'lower' ? diff < 0 : diff > 0 // no direction (a plain count): up is green, down is red
  const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : Minus
  return <span className={`register-change ${better == null || diff === 0 ? '' : better ? 'is-better' : 'is-worse'}`} title={en ? 'Change' : 'Μεταβολή'}><Icon size={13} />{diff > 0 ? '+' : diff < 0 ? '−' : ''}{formatIndicatorValue(Math.abs(diff), { ...indicator, unit: '', unitEn: '' }, language)}{indicator.unit === '%' ? (en ? ' pts' : ' μον.') : ''}</span>
}

// The twelve months up to the end of the period, for the card's sparkline.
function lastTwelveMonths(register: Register, indicator: RegisterIndicator, entries: RegisterEntry[], period: Period) {
  const year = Number(period.to.slice(0, 4)), month = Number(period.to.slice(5, 7))
  const months = [...monthlySeries(register, indicator, entries, year - 1), ...monthlySeries(register, indicator, entries, year)]
  return months.slice(month, month + 12).map(point => point.value)
}

interface IndicatorRowProps { note?: string, basis: string, row: ReportRow, register: Register, entries: RegisterEntry[], period: Period, language: string, active: boolean, onOpen: () => void, onDefineTarget?: ((indicatorId: string) => void) | null }
function IndicatorRow({ note, basis, row, register, entries, period, language, active, onOpen, onDefineTarget }: IndicatorRowProps) {
  const en = language === 'en'
  const { indicator, current, previous } = row
  const target = indicator.target === '' || indicator.target == null ? null : Number(indicator.target)
  const unit = en ? indicator.unitEn || indicator.unit : indicator.unit
  // The comparison: the previous period of the same length, named, with its value and the difference.
  const previousLabel = periodLabel(shiftPeriod(period, -periodLength(period)), language)
  const trend = useMemo(() => lastTwelveMonths(register, indicator, entries, period), [register, indicator, entries, period.key]) // eslint-disable-line react-hooks/exhaustive-deps
  // How the indicator is counted reads on hover, so the row stays short.
  const rule = register.kind === 'case' && indicator.filters && indicator.filters.length > 0 ? indicator.filters.map((filter: IndicatorFilter) => filterText(register, filter, language)).join(' · ') : ''
  const ratio = (indicator.aggregation === 'percent' || indicator.aggregation === 'rate' || indicator.aggregation === 'smr') && current.numerator != null && current.denominator != null ? `${current.numerator} / ${current.denominator}${indicator.aggregation === 'rate' ? (en ? ' days' : ' ημ.') : ''}` : ''
  return <tr className={`registry-row-clickable register-indicator-row is-${current.status} ${active ? 'active' : ''}`} onClick={onOpen} tabIndex={0} aria-expanded={active} title={rule || undefined} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen() } }}>
    <td><strong>{textOf(indicator, language)}</strong>{basis && <small className="register-indicator-basis">{basis}</small>}{current.small && <small className="register-indicator-small"><AlertTriangle size={12} />{en ? 'Few cases: read with caution' : 'Λίγα περιστατικά: με επιφύλαξη'}</small>}</td>
    <td className="register-num register-indicator-value"><strong>{current.notRecorded ? <span className="register-not-recorded" title={en ? 'The register has no entry that records this.' : 'Το μητρώο δεν έχει καμία εγγραφή που να το καταγράφει.'}>{en ? 'Not recorded' : 'Δεν καταγράφεται'}</span> : formatIndicatorValue(current.value, { ...indicator, unit: unit === '%' ? '%' : '', unitEn: '' }, language)}{current.value != null && unit && unit !== '%' && <small> {shortUnit(unit)}</small>}</strong>{ratio && <small>{ratio}</small>}{!current.notRecorded && current.missing ? <small className="register-indicator-missing">{en ? `entry missing (${current.missing})` : `λείπει καταχώριση (${current.missing})`}</small> : null}{note && <small className="register-indicator-missing">{note}</small>}</td>
    <td>{current.status !== 'context' && <StatusBadge tone={indicatorStatusTone(current.status)}>{indicatorStatusLabel(current.status, language)}</StatusBadge>}{target != null && <small>{indicator.direction === 'higher' ? '≥' : '≤'} {formatIndicatorValue(target, { ...indicator, unit: shortUnit(indicator.unit) }, language)}</small>}{target == null && (onDefineTarget ? <button type="button" className="register-define-target" onClick={event => { event.stopPropagation(); onDefineTarget(indicator.id) }}><Target size={12} />{en ? 'Set a target' : 'Ορισμός στόχου'}</button> : current.status === 'context' && <span className="register-muted">—</span>)}</td>
    <td><Sparkline width={110} height={28} points={trend} target={target} label={en ? `${textOf(indicator, language)}: the last 12 months` : `${textOf(indicator, language)}: οι τελευταίοι 12 μήνες`} /></td>
    <td className="register-change-cell">{([[previousLabel, previous]] as [string, IndicatorResult][]).map(([label, other]) => <span key={label}><small>{label}:</small><b>{formatIndicatorValue(other.value, { ...indicator, unit: unit === '%' ? '%' : '', unitEn: '' }, language)}</b><Change now={current.value} before={other.value} indicator={indicator} language={language} /></span>)}</td>
  </tr>
}

interface IndicatorDetailProps { basis: string, register: Register, entries: RegisterEntry[], onPickMonth: (month: string) => void, row: ReportRow, period: Period, language: string, order: ReportRow[], onOpen: (id: string) => void, onClose: () => void, onDefineTarget?: ((indicatorId: string) => void) | null, firstSplit?: string | null }
function IndicatorDetail({ basis, register, entries, onPickMonth, row, period, language, order, onOpen, onClose, onDefineTarget, firstSplit = null }: IndicatorDetailProps) {
  const en = language === 'en'
  const { indicator, current, previous, lastYear } = row
  const year = period.from.slice(0, 4)
  const series = monthlySeries(register, indicator, entries, year)
  const values = series.map(point => point.value).filter((value): value is number => value != null)
  const target = indicator.target === '' || indicator.target == null ? null : Number(indicator.target)
  const top = Math.max(1, ...values, target ?? 0)
  const short = (month: number) => new Intl.DateTimeFormat(en ? 'en-GB' : 'el-GR', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(Number(year), month - 1, 1)))
  // The breakdowns: a case register's list fields; a sheet's rows and measures (per procedure, per shift).
  const splits: Split[] = register.kind === 'case'
    ? (register.settings?.breakdowns || []).map((key: string) => { const field = register.fields.find(item => item.key === key); return field && { key, label: `${en ? 'By' : 'Ανά'} ${textOf(field, language).replace(/^./, first => first.toLowerCase())}`, rows: breakdown(register, indicator, entries, period, key) } }).filter(Boolean).filter(split => split.rows.length)
    : indicator.aggregation === 'count' ? [] : sheetBreakdowns(register, indicator, entries, period).map(split => ({ ...split, label: en ? split.labelEn : split.label }))
  const [splitKey, setSplitKey] = useState<string | null>(firstSplit)
  const split = splits.find(item => item.key === splitKey) || splits[0] || null
  const index = order.findIndex(item => item.indicator.id === indicator.id)
  const unit = en ? indicator.unitEn || indicator.unit : indicator.unit
  return <section className="register-indicator-detail">
    <nav className="register-indicator-detail-nav">
      <button type="button" className="register-indicator-back" onClick={onClose}><ArrowLeft size={14} />{en ? 'All indicators' : 'Όλοι οι δείκτες'}</button>
      <span className="register-indicator-detail-steps">
        <IconButton size="sm" label={en ? 'Previous indicator' : 'Προηγούμενος δείκτης'} disabled={index <= 0} onClick={() => onOpen(order[index - 1].indicator.id)}><ChevronLeft size={15} /></IconButton>
        <small>{index + 1} / {order.length}</small>
        <IconButton size="sm" label={en ? 'Next indicator' : 'Επόμενος δείκτης'} disabled={index >= order.length - 1} onClick={() => onOpen(order[index + 1].indicator.id)}><ChevronRight size={15} /></IconButton>
      </span>
    </nav>
    <header><h4>{textOf(indicator, language)}</h4>{basis && <small className="register-indicator-basis">{basis}</small>}{(en ? indicator.noteEn || indicator.note : indicator.note) && <p>{en ? indicator.noteEn || indicator.note : indicator.note}</p>}</header>
    <div className="register-indicator-detail-figures">
      <span><small>{periodLabel(period, language)}</small><strong>{current.notRecorded ? (en ? 'Not recorded' : 'Δεν καταγράφεται') : formatIndicatorValue(current.value, { ...indicator, unit: unit === '%' ? '%' : '', unitEn: '' }, language)}{current.value != null && unit && unit !== '%' && <em> {shortUnit(unit)}</em>}</strong>{(indicator.aggregation === 'percent' || indicator.aggregation === 'rate' || indicator.aggregation === 'smr') && current.numerator != null && current.denominator != null && <small>{current.numerator} / {current.denominator}</small>}</span>
      <span><small>{en ? 'Target' : 'Στόχος'}</small><strong>{target == null ? '—' : `${indicator.direction === 'higher' ? '≥' : '≤'} ${formatIndicatorValue(target, { ...indicator, unit: unit === '%' ? '%' : '' }, language)}`}</strong>{target == null && onDefineTarget && <button type="button" className="register-define-target" onClick={() => onDefineTarget(indicator.id)}><Target size={12} />{en ? 'Set a target' : 'Ορισμός στόχου'}</button>}{current.status !== 'context' && <StatusBadge tone={indicatorStatusTone(current.status)}>{indicatorStatusLabel(current.status, language)}</StatusBadge>}</span>
      <span><small>{en ? 'vs previous' : 'Έναντι προηγ.'}</small><strong><Change now={current.value} before={previous.value} indicator={indicator} language={language} /></strong></span>
      <span><small>{en ? 'vs last year' : 'Έναντι πέρσι'}</small><strong><Change now={current.value} before={lastYear.value} indicator={indicator} language={language} /></strong></span>
    </div>
    <div className="register-trend" role="group" aria-label={en ? `Trend ${year}: pick a month to see it` : `Τάση ${year}: επιλέξτε μήνα για να τον δείτε`}>
      {target != null && <span className="register-trend-target" style={{ bottom: `${(target / top) * 100}%` }}><em>{en ? 'target' : 'στόχος'}</em></span>}
      {series.map(point => {
        const shownValue = formatIndicatorValue(point.value, { ...indicator, unit: indicator.unit === '%' ? '%' : '' }, language)
        const inPeriod = point.period.from >= period.from && point.period.to <= period.to
        return <button type="button" key={point.month} className={`register-trend-bar is-${point.status} ${point.value == null ? 'is-empty' : ''} ${inPeriod ? 'is-current' : ''}`} onClick={() => onPickMonth(`${year}-${String(point.month).padStart(2, '0')}`)} aria-label={`${short(point.month)} ${year}: ${point.value == null ? (en ? 'no data' : 'χωρίς στοιχεία') : formatIndicatorValue(point.value, indicator, language)}`} aria-pressed={inPeriod} title={point.value == null ? (en ? 'No data' : 'Χωρίς στοιχεία') : formatIndicatorValue(point.value, indicator, language)}>
          <i style={{ height: point.value == null ? undefined : `${Math.max(2, (point.value / top) * 100)}%` }} />
          <b>{point.value == null ? '' : shownValue}</b>
          <small>{short(point.month)}</small>
        </button>
      })}
    </div>
    {register.kind === 'sheet' && <SheetCoverage entries={entries} period={period} dailyFrom={dailyFromOf(register)} language={language} />}
    {split && <div className="register-split">
      {splits.length > 1 ? <CanonicalTabs className="lo-subtabs" items={splits.map(item => ({ value: item.key, label: item.label }))} value={split.key} onChange={setSplitKey} ariaLabel={en ? 'Breakdown of the period' : 'Κατανομή της περιόδου'} /> : <h5>{split.label}</h5>}
      <table className="data-table"><tbody>{split.rows.map(item => <tr key={item.option.value || 'none'}><td className="register-row-label">{textOf(item.option, language)}</td><td className="register-num">{item.count}</td><td className="register-num">{item.share == null ? '—' : `${new Intl.NumberFormat(en ? 'en-GB' : 'el-GR').format(item.share)}%`}</td><td className="register-split-bar"><i style={{ width: `${item.share || 0}%` }} /></td></tr>)}</tbody></table>
    </div>}
  </section>
}

// How much of the period the sheet has: a value over few days is read with that in mind.
interface SheetCoverageProps { entries: RegisterEntry[], period: Period, dailyFrom: string, language: string }
function SheetCoverage({ entries, period, dailyFrom, language }: SheetCoverageProps) {
  const en = language === 'en'
  const coverage = sheetCoverage(entries, period, hospitalToday(), dailyFrom)
  if (!coverage) return null
  const missing = coverage.expected - coverage.recorded
  const unit = coverage.unit === 'day' ? (en ? 'days' : 'ημέρες') : (en ? 'months' : 'μήνες')
  const recordedLabel = coverage.unit === 'day' ? 'Καταχωρισμένες ημέρες' : 'Καταχωρισμένοι μήνες'
  return <p className={`register-coverage ${missing > 0 ? 'is-partial' : ''}`}>
    {missing > 0 ? <AlertTriangle size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
    <span><strong>{en ? `Recorded ${unit}` : recordedLabel}: {coverage.recorded} / {coverage.expected}</strong>{missing > 0 ? (en ? ` — ${missing} missing, so the value rests on part of the period.` : ` — λείπουν ${missing}, η τιμή στηρίζεται σε μέρος της περιόδου.`) : ''}</span>
  </p>
}
