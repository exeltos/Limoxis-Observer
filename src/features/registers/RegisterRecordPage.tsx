import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { BarChart3, CalendarRange, ClipboardList, History, Lock, Plus, Settings2, Upload } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { useRegistryMemory } from '../../core/navigation/useRegistryMemory'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { ExportMenu } from '../../design-system/ExportMenu'
import { RecordTabPanel } from '../../design-system/RecordTabPanel'
import { RegistryTable } from '../../design-system/RegistryTable'
import { ActionButton } from '../../design-system/ActionButton'
import { StatusBadge } from '../../design-system/StatusBadge'
import { HistoryTimeline } from '../../design-system/HistoryTimeline'
import { FilterBar, FilterSelect } from '../../design-system/FilterBar'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useContextualNavigation } from '../../core/navigation/useContextualNavigation'
import { formatDay } from '../../core/i18n/formatDay'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { exportRegistry } from '../../core/export/registryExports'
import { downloadReportWord, printReport } from '../../core/export/reportDocument'
import { entriesDocument, entriesInRange } from './registerReport'
import { RegisterPrintDialog, type RegisterPrintChoice } from './RegisterPrintDialog'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { loadEntries, loadLateInfectionCandidates, loadRegister } from './registerService'
import { useRegisterAccess } from './registerAccess'
import { computeValues, formatValue, isTreatmentRegister, textOf } from './registerEngine'
import { cellsOf } from './registerTypes'
import { registerStatusLabel } from './registerText'
import { RegisterSheet, dailyFromOf } from './RegisterSheet'
import { caseMarker, registerThemeKey, themeIcon } from './registerThemes'
import { RegisterIndicators } from './RegisterIndicators'
import { RegisterBuilder } from './RegisterBuilder'
import './registers.css'
import { hospitalToday } from '../../core/dates/hospitalDate'
import type { ExportApi, Register, RegisterEntry, RegisterField, SheetEntry } from './registerTypes'

// One department register: its entries (cases, or the monthly sheet), its
// indicators with the report, its definition and its history.
export function RegisterRecordPage() {
  const { registerId } = useParams()
  const location = useLocation()
  const { language } = useLanguage()
  const en = language === 'en'
  const { tenant } = useTenant()
  const { notify } = useFeedback()
  const navigate = useNavigate()
  const { goBack } = useContextualNavigation('/registers')
  const access = useRegisterAccess()
  // ΜΕΝΝ Ν6β: how many positive blood cultures ≥ 72 h after admission still wait for a decision in Surveillance.
  const [lateWaiting, setLateWaiting] = useState(0)
  // «Πιθανές» (owner, 19/11/2026): the entries with a late-onset blood culture not rejected (waiting or confirmed).
  const [latePossible, setLatePossible] = useState<Set<string>>(() => new Set())
  const [register, setRegister] = useState<Register | null>(null)
  const [entries, setEntries] = useState<RegisterEntry[]>([])
  const [loading, setLoading] = useState(true)
  // «Εκτύπωση εγγραφών»: the period and the layout are asked first (owner, 18/11/2026).
  const [entriesPrint, setEntriesPrint] = useState(false)
  const [tab, setTab] = useState(() => location.state?.registerTab || 'entries')
  // «Set a target» in Indicators opens that indicator in Definition.
  const [defineIndicator, setDefineIndicator] = useState<string | null>(null)
  const [newDayTick, setNewDayTick] = useState(0)
  // The indicators tab's export handlers, shown in the header like the entries' export.
  const [indicatorExport, setIndicatorExport] = useState<ExportApi | null>(null)
  // The sheet's export handlers: what is on screen (the day, the month, the year or the list).
  const [sheetExport, setSheetExport] = useState<ExportApi | null>(null)
  const withIdentity = register ? access.canSeeIdentity(register) : false
  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const next = await loadRegister(tenant?.id, registerId)
      setRegister(next)
      setEntries(next ? await loadEntries(tenant?.id, next.id, { withIdentity: access.canSeeIdentity(next), register: next }) : [])
    } catch (error) {
      console.error(error)
      setRegister(null)
    } finally { setLoading(false) }
  }, [tenant?.id, registerId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!register || register.templateKey !== 'nicu') return undefined
    let live = true
    loadLateInfectionCandidates(register).then(rows => { if (live) { setLateWaiting(rows.filter(row => !row.decision).length); setLatePossible(new Set(rows.filter(row => row.decision !== 'rejected').map(row => row.entryId))) } }).catch(() => { if (live) { setLateWaiting(0); setLatePossible(new Set()) } })
    return () => { live = false }
  }, [register])
  useEffect(() => { void reload() }, [reload])

  if (loading && !register) return <Page fill><div className="inline-empty">{en ? 'Loading register…' : 'Φόρτωση μητρώου…'}</div></Page>
  if (!register || !access.canSee(register)) return <Page fill><div className="registry-empty-state"><strong>{en ? 'Register not found' : 'Το μητρώο δεν βρέθηκε'}</strong><span>{en ? 'It does not exist or belongs to another department.' : 'Δεν υπάρχει ή ανήκει σε άλλο τμήμα.'}</span></div></Page>

  const sheet = register.kind === 'sheet'
  const tabs = [
    { id: 'entries', label: sheet ? (en ? `Days ${entries.length}` : `Ημέρες ${entries.length}`) : (en ? `Cases ${entries.length}` : `Περιστατικά ${entries.length}`), icon: sheet ? CalendarRange : ClipboardList },
    { id: 'indicators', label: en ? `Indicators ${register.indicators.length}` : `Δείκτες ${register.indicators.length}`, icon: BarChart3 },
    { id: 'definition', label: en ? 'Definition' : 'Ορισμός', icon: Settings2 },
    { id: 'history', label: en ? 'History' : 'Ιστορικό', icon: History },
  ]
  // The cases of the register: print, PDF and Excel from the same rows (owner, 2/11/2026).
  const casesMenu = entries.length ? { onPrint: () => setEntriesPrint(true), onPdf: () => setEntriesPrint(true), onExcel: () => exportRegistry(registerExport(register, entries, { language, withIdentity })) } : null
  function printEntries({ detail, from, to, word }: RegisterPrintChoice) {
    if (!register) return
    const shown = entriesInRange(register, entries, from, to)
    const exported = registerExport(register, shown, { language, detail, print: true })
    const doc = entriesDocument({ register, headers: exported.headers, rows: exported.rows, language, from, to, detail })
    setEntriesPrint(false)
    if (word) { downloadReportWord(doc); return }
    if (!printReport(doc)) notify(en ? 'Allow pop-ups to print.' : 'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.', 'error')
  }
  // The header on Entries and on Indicators: «Export ▾» (the entries, or the indicator report) and the primary action.
  const liveExport = tab === 'indicators' ? indicatorExport : sheet ? sheetExport : null
  // A sheet prints its months on the shared document too (the period and layout first); its Excel stays the sheet's own.
  const exportMenu = tab === 'indicators' ? <ExportMenu disabled={!liveExport || liveExport.disabled} onExcel={liveExport?.excel} onPdf={liveExport?.pdf} pdfBusy={Boolean(liveExport?.busy)} /> : sheet ? <ExportMenu disabled={!entries.length} onExcel={liveExport?.excel} onPrint={() => setEntriesPrint(true)} onPdf={() => setEntriesPrint(true)} /> : casesMenu && <ExportMenu {...casesMenu} />
  const importButton = tab === 'entries' && !sheet && access.canRecord(register) && withIdentity && <ActionButton label={en ? 'Import from file' : 'Εισαγωγή από αρχείο'} onClick={() => navigate(`/registers/${register.id}/import`)}><Upload size={16} /><span>{en ? 'Import' : 'Εισαγωγή'}</span></ActionButton>
  const beforeDaily = hospitalToday() < dailyFromOf(register)
  // «New day» opens today's sheet (from the first day of the daily sheets), also from the indicators tab.
  const primaryAction = access.canRecord(register) && (sheet
    ? <ActionButton tone="primary" label={en ? 'New day' : 'Νέα ημέρα'} title={beforeDaily ? (en ? `The sheet takes one total a month until ${formatDay(dailyFromOf(register), language)}, then one a day` : `Το φύλλο παίρνει ένα σύνολο τον μήνα μέχρι ${formatDay(dailyFromOf(register), language)}, και μετά ένα την ημέρα`) : undefined} onClick={() => { setTab('entries'); setNewDayTick(tick => tick + 1) }}><Plus size={17} /><span>{en ? 'New day' : 'Νέα ημέρα'}</span></ActionButton>
    : <ActionButton tone="primary" label={en ? 'New case' : 'Νέο περιστατικό'} onClick={() => navigate(`/registers/${register.id}/entries/new`)}><Plus size={17} /><span>{en ? 'New case' : 'Νέο περιστατικό'}</span></ActionButton>)
  const headerActions = (tab === 'entries' || tab === 'indicators') && (exportMenu || importButton || primaryAction) ? <div className="row-actions">{exportMenu}{importButton}{primaryAction}</div> : undefined
  const status = <StatusBadge tone={register.status === 'active' ? 'success' : 'neutral'}>{registerStatusLabel(register.status, language)}</StatusBadge>
  const context = <span className="register-context">{en ? register.departmentEn : register.department}{!withIdentity && !sheet && <span className="register-privacy"><Lock size={13} />{en ? 'Names visible only to the department' : 'Τα ονόματα τα βλέπει μόνο το τμήμα'}</span>}</span>
  return <Page fill><EntityRecordShell className="register-record-shell workspace-fill" avatar={(() => { const key = registerThemeKey(register); const Icon = key ? themeIcon(key) : sheet ? CalendarRange : ClipboardList; return <Icon size={19} /> })()} eyebrow={register.code} title={en ? register.nameEn : register.name} context={context} status={status} tabs={tabs} activeTab={tab} onTabChange={next => { setTab(next); setNewDayTick(0) }} onBack={goBack} headerActions={headerActions}
>
    {tab === 'entries' && (sheet ? <RegisterSheet register={register} entries={entries as SheetEntry[]} onSaved={reload} newDayTick={newDayTick} onExportApi={setSheetExport} /> : <RegisterCases register={register} entries={entries} withIdentity={withIdentity} canRecord={access.canRecord(register)} loading={loading} />)}
    {tab === 'indicators' && <RegisterIndicators possible={latePossible.size ? { late_infection_rate: latePossible } : undefined} notes={lateWaiting ? { late_infection_rate: en ? `${lateWaiting} blood cultures wait for a decision in Surveillance › To review` : `${lateWaiting} αιμοκαλλιέργειες περιμένουν απόφαση στην Επιτήρηση › Προς έλεγχο` } : undefined} register={register} entries={entries} onExportApi={setIndicatorExport} onDefineTarget={access.canDefine ? (indicatorId: string) => { setDefineIndicator(indicatorId); setTab('definition') } : null} />}
    {tab === 'definition' && <RegisterBuilder entries={entries} register={register} canEdit={access.canDefine} entryCount={entries.length} openIndicator={defineIndicator} onSaved={(next: Register | null) => setRegister(next)} />}
    {tab === 'history' && <HistoryTimeline title={en ? 'History' : 'Ιστορικό'} subtitle={en ? 'Changes to the register’s definition.' : 'Αλλαγές στον ορισμό του μητρώου.'} events={[...(register.history || [])].reverse().map(event => ({ at: event.at, title: historyTitle(event.action, language), meta: [event.actor] }))} when={value => formatDay(value, language)} emptyText={en ? 'No changes yet.' : 'Δεν υπάρχουν αλλαγές ακόμη.'} />}
    {entriesPrint && <RegisterPrintDialog mode="entries" language={language} onPrint={printEntries} onClose={() => setEntriesPrint(false)} />}
  </EntityRecordShell></Page>
}

const historyTitle = (action: string, language: string) => ((language === 'en' ? { created: 'Register created', updated: 'Definition changed', archived: 'Register archived', activated: 'Register activated' } : { created: 'Δημιουργία μητρώου', updated: 'Αλλαγή ορισμού', archived: 'Αρχειοθέτηση μητρώου', activated: 'Ενεργοποίηση μητρώου' }) as Record<string, string>)[action] || action

// The columns of the case list: the date the case counts on, then the fields
// marked `list` (or the first four).
// What a case's row shows: the name and number (when the role sees them), the short code, the state and every column.
export function entrySearchParts(register: Register, entry: RegisterEntry, language: string) {
  const en = language === 'en'
  const values = computeValues(register.fields, entry.values, entry.entryDate)
  return [entry.identity?.patientName, entry.identity?.caseNumber, String(entry.id).slice(-6).toUpperCase(), isTreatmentRegister(register) ? (entry.values?.end_date ? (en ? 'Completed' : 'Ολοκλήρωσε') : (en ? 'Active' : 'Ενεργός')) : '',
    ...listFields(register).map(field => { const marker = field.key === 'category' ? caseMarker(register, values, language) : null; return marker ? marker.label : field.key === 'discharge_date' && !values[field.key] ? (en ? 'Still in' : 'Νοσηλεύεται') : formatValue(field, values[field.key], language, values) })]
}

export function listFields(register: Register): RegisterField[] {
  const dateField = register.fields.find(field => field.key === register.settings?.entryDateField)
  const marked = register.fields.filter(field => field.list && field !== dateField)
  return [dateField, ...(marked.length ? marked : register.fields.filter(field => field !== dateField && field.type !== 'text').slice(0, 4))].filter(Boolean)
}

interface RegisterCasesProps { register: Register, entries: RegisterEntry[], withIdentity: boolean, canRecord: boolean, loading: boolean }
function RegisterCases({ register, entries, withIdentity, canRecord, loading }: RegisterCasesProps) {
  const { language } = useLanguage()
  const en = language === 'en'
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [year, setYear] = useState('all')
  // Registers of stays have a discharge date: «Still in» are the cases without one.
  const stays = register.fields.some(field => field.key === 'discharge_date')
  const [stay, setStay] = useState('all')
  // Registers of treatments (chemotherapy) keep every patient: active until an end date is set.
  const treatment = isTreatmentRegister(register)
  const [state, setState] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  const columns = listFields(register)
  const years = useMemo(() => [...new Set(entries.map(entry => String(entry.entryDate || '').slice(0, 4)).filter(Boolean))].sort().reverse(), [entries])
  const rows = useMemo(() => [...entries]
    .filter(entry => year === 'all' || String(entry.entryDate).startsWith(year))
    .filter(entry => !stays || stay === 'all' || (stay === 'in') === !entry.values?.discharge_date)
    .filter(entry => !treatment || state === 'all' || (state === 'active') === !entry.values?.end_date)
    // Everything the row shows (owner, 19/11/2026: the searches find everything).
    .filter(entry => matchesSearch(query, entrySearchParts(register, entry, language)))
    .sort((a, b) => (treatment ? Number(Boolean(a.values?.end_date)) - Number(Boolean(b.values?.end_date)) : 0) || String(b.entryDate).localeCompare(String(a.entryDate))), [entries, year, query, stay, stays, state, treatment, register, language])
  useEffect(() => setPage(1), [query, year, stay, state, pageSize])
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paged = rows.slice((safePage - 1) * pageSize, safePage * pageSize)
  // The cases open in the list's order, so the case page steps to the previous and next one.
  const registry = useRegistryMemory(`register-cases-${register.id}`)
  const open = (entry: RegisterEntry) => registry.openRecord(navigate, `/registers/${register.id}/entries/${entry.id}`, entry.id, rows.map(item => item.id))
  return <RecordTabPanel className="register-cases" title={en ? 'Cases' : 'Περιστατικά'} subtitle={withIdentity ? (en ? 'Your department’s cases. The case number and name stay inside the department.' : 'Τα περιστατικά του τμήματος. Αριθμός περιστατικού και όνομα μένουν στο τμήμα.') : (en ? 'The values the indicators read, without names.' : 'Οι τιμές που διαβάζουν οι δείκτες, χωρίς ονόματα.')}
    footer={<RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={rows.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />}>
    <FilterBar query={query} onQueryChange={setQuery} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeAdvancedCount={(year !== 'all' ? 1 : 0) + (stay !== 'all' ? 1 : 0) + (state !== 'all' ? 1 : 0)} onClear={() => { setQuery(''); setYear('all'); setStay('all'); setState('all') }}>
      <FilterSelect label={en ? 'Year' : 'Έτος'} value={year} onChange={setYear}><option value="all">{en ? 'All years' : 'Όλα τα έτη'}</option>{years.map(item => <option key={item} value={item}>{item}</option>)}</FilterSelect>
      {stays && <FilterSelect label={en ? 'Stay' : 'Νοσηλεία'} value={stay} onChange={setStay}><option value="all">{en ? 'All' : 'Όλα'}</option><option value="in">{en ? 'Still in' : 'Νοσηλεύονται'}</option><option value="out">{en ? 'Discharged' : 'Έχουν βγει'}</option></FilterSelect>}
      {treatment && <FilterSelect label={en ? 'Status' : 'Κατάσταση'} value={state} onChange={setState}><option value="all">{en ? 'All patients' : 'Όλοι οι ασθενείς'}</option><option value="active">{en ? 'Active' : 'Ενεργοί'}</option><option value="ended">{en ? 'Completed' : 'Ολοκλήρωσαν'}</option></FilterSelect>}
    </FilterBar>
    <RegistryTable sortable={false} className="register-table" rows={paged} columns={[{ key: 'who', label: withIdentity ? (en ? 'Case' : 'Περιστατικό') : '#' }, ...(treatment ? [{ key: 'state', label: en ? 'Status' : 'Κατάσταση' }] : []), ...columns.map(field => ({ key: field.key, label: textOf(field, language) }))]}
      rowProps={entry => ({ className: `registry-row-clickable${entry.values?.category && registerThemeKey(register) === 'icu' ? ` is-category-${entry.values.category}` : ''}`, onClick: () => open(entry), tabIndex: 0, onKeyDown: event => { if (event.key === 'Enter') open(entry) } })}
      renderRow={entry => {
        const values = computeValues(register.fields, entry.values, entry.entryDate)
        return <>
          <td>{withIdentity ? <><strong>{entry.identity?.patientName || '—'}</strong><small>{entry.identity?.caseNumber || ''}</small></> : <strong>{String(entry.id).slice(-6).toUpperCase()}</strong>}</td>
          {treatment && <td><StatusBadge tone={entry.values?.end_date ? 'neutral' : 'success'}>{entry.values?.end_date ? (en ? 'Completed' : 'Ολοκλήρωσε') : (en ? 'Active' : 'Ενεργός')}</StatusBadge></td>}
          {columns.map(field => { const marker = field.key === 'category' ? caseMarker(register, values, language) : null; return <td key={field.key}>{marker ? <StatusBadge tone={marker.tone} icon={marker.Icon}>{marker.label}</StatusBadge> : field.key === 'discharge_date' && !values[field.key] ? <StatusBadge tone="info">{en ? 'Still in' : 'Νοσηλεύεται'}</StatusBadge> : formatValue(field, values[field.key], language, values)}</td> })}
        </>
      }}
      emptyTitle={!loading && !rows.length ? (en ? 'No cases' : 'Δεν υπάρχουν περιστατικά') : ''} emptyText={canRecord ? (en ? 'Record the first case with «New case».' : 'Καταχωρίστε το πρώτο με «Νέο περιστατικό».') : ''} />
  </RecordTabPanel>
}

// CSV for Excel: the values of every entry (no names, whoever exports).
// detail: «Συνοπτική» keeps the columns of the list (fields marked «list»), «Αναλυτική» every field (owner, 18/11/2026).
// print: the printed document (owner, 18/11/2026) — its «Αναλυτική» keeps the clinical text fields the Excel leaves out.
// «12/11/2026» for a day, «11/2026» for a month, «01/2026 – 02/2026» for a total of several months.
export function sheetPeriodText(entry: RegisterEntry) {
  const start = String(entry.periodStart || '').slice(0, 10)
  const end = String(entry.periodEnd || start).slice(0, 10)
  const month = (day: string) => `${day.slice(5, 7)}/${day.slice(0, 4)}`
  if (!start) return ''
  if (start === end) return start.split('-').reverse().join('/')
  return start.slice(0, 7) === end.slice(0, 7) ? month(start) : `${month(start)} – ${month(end)}`
}

export function registerExport(register: Register, entries: RegisterEntry[], { language = 'el', detail = 'full', print = false }: { language?: string, withIdentity?: boolean, detail?: string, print?: boolean } = {}) {
  const en = language === 'en'
  const title = en ? register.nameEn : register.name
  if (register.kind === 'sheet') {
    const rows = register.sheet.rows || [], measures = register.sheet.measures || []
    // A daily sheet's day keeps its date; a month's total its month; a total over several months both ends.
    return { name: `${register.code}_${title}`, headers: [en ? 'Period' : 'Περίοδος', ...rows.flatMap(row => measures.map(measure => `${textOf(row, language)}${measures.length > 1 ? ` · ${textOf(measure, language)}` : ''}`))], rows: [...entries].sort((a, b) => String(a.periodStart).localeCompare(String(b.periodStart))).map(entry => [sheetPeriodText(entry), ...rows.flatMap(row => measures.map(measure => cellsOf(entry.values?.[row.key])?.[measure.key] ?? ''))]) }
  }
  const all = register.fields.filter(field => print || field.type !== 'text')
  // The summary has the columns of the list on screen: the date the case counts on, then the marked fields.
  const fields = detail === 'summary' ? listFields(register) : all
  return { name: `${register.code}_${title}`, headers: ['#', ...fields.map(field => textOf(field, language))], rows: entries.map(entry => { const values = computeValues(register.fields, entry.values, entry.entryDate); return [String(entry.id).slice(-6).toUpperCase(), ...fields.map(field => { const value = values[field.key]; return value == null || value === '' ? '' : ['number', 'computed'].includes(field.type) ? Number(value) : formatValue(field, value, language) })] }) }
}
