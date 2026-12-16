import { useMemo, useState } from 'react'
import { FigureCards } from '../../design-system/FigureCards'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, EyeOff, Pencil, Plus, RotateCcw, Route, Siren, Trash2, Truck, Undo2 } from 'lucide-react'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { Button } from '../../design-system/Button'
import { IconButton } from '../../design-system/IconButton'
import { SignalBadge } from '../../design-system/StatusBadge'
import { SectionHeader } from '../../design-system/SectionHeader'
import { RegistryTable } from '../../design-system/RegistryTable'
import { RecordDetailsGrid } from '../../design-system/RecordDetailsGrid'
import { FilterBar, FilterDate, FilterSelect } from '../../design-system/FilterBar'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { ExportMenu } from '../../design-system/ExportMenu'
import { FormGrid } from '../../design-system/FormCard'
import { Field } from '../../design-system/Field'
import { ManualDateField } from '../../design-system/ManualDateField'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { reportExports } from '../../core/export/reportDocument'
import { KitchenList, LimitBadge, matches, useKitchenActor, useKitchenTrace, type KitchenFilterProps, type KitchenPanelProps } from './KitchenShared'
import { limitText } from './kitchenLimits'
import { RECEIPT_CHECK_FIELDS, defrostUseBy, receiptItemView, fmtStampShort, menuSummary, mealHeadingLabel, menuUsage, shortDay, RECEIPT_RESULTS, STORAGES, PRODUCT_CATEGORIES, categoryLabel, newReceipt, fmtQty, fmtTemp, haccpReviewDue, receiptResultLabel, receiptResultTone, storageLabel, todayKey, traceBatch, unitLabel, verificationQueue, weekdayLabel, weekdayOf, dayRecords, addDays, newProduct, newMenu } from './kitchenModel'
import { kitchenErrorMessage, removeEntry, reopen, saveSettings, saveSimple, signOff } from './kitchenService'
import { traceabilityDocument } from './kitchenReports'
import { heldBatchIds, newRecall, openRecalls } from './kitchenLiveRecallModel'
import { RecallPlanSection } from './KitchenLiveRecall'
import type { overview } from './kitchenModel'
import type { KitchenBatch, KitchenProduct, KitchenScreenState, KitchenSettings, KitchenState } from './kitchenTypes'
import { hospitalNow } from '../../core/dates/hospitalDate'

export const fmtDay = (value: unknown) => { if (!value) return '—'; const [y, m, d] = String(value).slice(0, 10).split('-'); return `${d}/${m}/${y}` }
export const fmtStamp = (value: string | null | undefined, language: string) => { if (!value) return ''; const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'el-GR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(d) }
const timeOf = (value: string | null | undefined) => { if (!value) return ''; const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : hospitalNow(d).time }
const inPeriod = (date: string, from: string, to: string) => (!from || String(date) >= from) && (!to || String(date).slice(0, 10) <= to)
// What the Today tab shows (overview of the loaded kitchen).
export type KitchenSummary = ReturnType<typeof overview<KitchenState>>
// The product list: the products grouped by supplier, each group under its heading row.
type KitchenHazard = 'hazardBiological' | 'hazardChemical' | 'hazardPhysical' | 'hazardAllergen'

// An entry out of limits can become a quality deviation (the incident report, prefilled).
export function useDeviationReport() {
  const navigate = useNavigate()
  const { language } = useLanguage()
  const en = language === 'en'
  return (title: string | undefined, lines: (string | false | null | undefined)[], date: string) => navigate('/quality/report', { state: { qualitySource: { title: `${en ? 'Kitchen deviation' : 'Απόκλιση κουζίνας (HACCP)'}: ${title}`, description: lines.filter(Boolean).join('\n'), date: String(date || '').slice(0, 10) }, limoxisFrom: { path: '/kitchen', label: en ? 'Kitchen' : 'Κουζίνα' } } })
}

// --- Today ---------------------------------------------------------------------------------------
// What needs action, on one screen: today's day, what is out of limits, the days waiting for verification.

export function OverviewPanel({ state, summary, access, onTab, onStockAttention }: Pick<KitchenPanelProps, 'access'> & { state?: Pick<KitchenState, 'recalls'>, summary: KitchenSummary, onTab: (tab: string) => void, onStockAttention: () => void }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const navigate = useNavigate()
  const report = useDeviationReport()
  const kindLabel: Record<string, string> = { receipt: en ? 'Receipt' : 'Παραλαβή', thermal: en ? 'Heat treatment' : 'Θερμική επεξεργασία', defrost: en ? 'Defrosting' : 'Απόψυξη', pureeing: en ? 'Pureeing' : 'Πολτοποίηση' }
  const production = summary.production
  // Out of limits: the first six; the figure card opens them all (owner, 03/12/2026).
  const [allOut, setAllOut] = useState(false)
  const todayRows = [
    ...summary.receipts.map(row => ({ id: `r-${row.id}`, kind: en ? 'Receipt' : 'Παραλαβή', what: `${shortDay(row.receivedOn)} · ${row.supplierName || '—'}`, when: row.receivedTime, status: row.limitStatus, path: `/kitchen/receipts/${row.id}` })),
    ...summary.thermal.map(row => ({ id: `t-${row.id}`, kind: en ? 'Heat' : 'Ζέστη', what: row.dishName, when: row.processTime, status: row.limitStatus, path: row.productionId ? `/kitchen/days/${row.productionId}` : '' })),
    ...summary.defrosting.map(row => ({ id: `d-${row.id}`, kind: en ? 'Defrost' : 'Απόψυξη', what: `${row.productName}${row.endedAt ? ` · ${en ? 'use by' : 'χρήση έως'} ${fmtStampShort(defrostUseBy(row.endedAt))}` : ` · ${en ? 'in progress' : 'σε εξέλιξη'}`}`, when: timeOf(row.endedAt || row.startedAt), status: row.limitStatus, path: row.productionId ? `/kitchen/days/${row.productionId}` : production ? `/kitchen/days/${production.id}` : '' })),
    ...summary.pureeing.map(row => ({ id: `p-${row.id}`, kind: en ? 'Pureeing' : 'Πολτοποίηση', what: row.productName, when: '', status: row.limitStatus, path: row.productionId ? `/kitchen/days/${row.productionId}` : '' })),
  ]
  return <div className="kitchen-overview">
    <FigureCards className="kitchen-attention" label={en ? 'What needs action' : 'Τι χρειάζεται ενέργεια'}>
      <button type="button" className={summary.outOfLimits.length ? 'is-alert' : ''} aria-pressed={allOut} onClick={() => setAllOut(value => !value)}><strong>{summary.outOfLimits.length}</strong>{en ? 'Out of limits in the last 30 days' : 'Εκτός ορίων τις τελευταίες 30 ημέρες'}</button>
      <button type="button" className={summary.expiring.length ? 'is-alert' : ''} onClick={onStockAttention}><strong>{summary.expiring.length}</strong>{en ? 'Products expiring or expired' : 'Προϊόντα που λήγουν ή έληξαν'}</button>
      <button type="button" className={summary.toVerify ? 'is-alert' : ''} onClick={() => onTab('safety')}><strong>{summary.toVerify}</strong>{en ? 'Production days to verify' : 'Ημέρες παραγωγής προς επαλήθευση'}</button>
      {openRecalls(state || {}).length > 0 && <button type="button" className="is-alert" onClick={() => navigate('/kitchen?tab=safety&view=recalls')}><strong>{openRecalls(state || {}).length}</strong>{en ? 'Open recalls: batches held' : 'Ανοιχτές ανακλήσεις: παρτίδες σε δέσμευση'}</button>}
      {summary.defrostWatch.length > 0 && <button type="button" className={summary.defrostWatch.some(item => item.kind !== 'use') ? 'is-alert' : ''} onClick={() => navigate('/kitchen?tab=production&view=defrosting')} title={defrostWatchText(summary.defrostWatch, en)}><strong>{summary.defrostWatch.length}</strong>{en ? 'Defrosted: use within 24 hours' : 'Αποψυγμένα: χρήση μέσα σε 24 ώρες'}</button>}
    </FigureCards>
    <section className="kitchen-card">
      <SectionHeader title={`${en ? 'Today' : 'Σήμερα'} · ${weekdayLabel(weekdayOf(summary.today), language)} ${fmtDay(summary.today)}`} subtitle={production ? (production.verifiedAt ? `${en ? 'Signed off by' : 'Επαληθεύτηκε από'} ${production.verifiedByName || '—'}` : (en ? 'Production day open' : 'Η ημέρα παραγωγής είναι ανοιχτή')) : (en ? 'No production day yet' : 'Δεν έχει ανοίξει ημέρα παραγωγής')} />
      {production?.menuText && <div className="kitchen-today-menu">{menuSummary(production.menuText, 6, language).map((group, index) => <p key={index}>{group.heading && <strong>{group.heading}</strong>}<span>{group.dishes.join(' · ')}{group.more ? ` +${group.more}` : ''}</span></p>)}</div>}
      <RegistryTable className="kitchen-table" rows={todayRows.slice(0, 4)} rowKey={row => row.id} columns={[{ key: 'kind', label: en ? 'Record' : 'Καταγραφή' }, { key: 'what', label: en ? 'Description' : 'Περιγραφή' }, { key: 'when', label: en ? 'Time' : 'Ώρα' }, { key: 'status', label: en ? 'Limits' : 'Όρια' }]}
        emptyTitle={en ? 'Nothing recorded today' : 'Τίποτα καταγεγραμμένο σήμερα'} emptyText={en ? 'Receipts, heat parameters, defrosting and pureeing of today appear here.' : 'Εδώ εμφανίζονται οι σημερινές παραλαβές, θερμοκρασίες, αποψύξεις και πολτοποιήσεις.'}
        rowProps={row => (row.path ? { className: 'registry-row-clickable', onClick: () => navigate(row.path) } : {})}
        renderRow={row => <><td>{row.kind}</td><td>{row.what}</td><td className="nowrap-cell">{row.when || '—'}</td><td><LimitBadge status={row.status} language={language} /></td></>} />
      {todayRows.length > 4 && <p className="kitchen-muted">{en ? `+${todayRows.length - 4} more in the production day` : `+${todayRows.length - 4} ακόμη στην ημέρα παραγωγής`}</p>}
    </section>
    <div className="kitchen-overview-side">
      <section className="kitchen-card">
        <SectionHeader title={en ? 'Out of limits (30 days)' : 'Εκτός ορίων (30 ημέρες)'} subtitle={en ? `${summary.outOfLimitsAll} in the whole history` : `${summary.outOfLimitsAll} σε όλο το ιστορικό`} />
        <RegistryTable className="kitchen-table" rows={allOut ? summary.outOfLimits : summary.outOfLimits.slice(0, 6)} rowKey={row => `${row.kind}-${row.id}`} columns={[{ key: 'date', label: en ? 'Date' : 'Ημερομηνία' }, { key: 'record', label: en ? 'Record' : 'Καταγραφή' }, { key: 'action', label: en ? 'Corrective action' : 'Διορθωτική ενέργεια' }, { key: 'report', label: '' }]}
          emptyTitle={en ? 'Every measurement within limits' : 'Όλες οι μετρήσεις εντός ορίων'}
          renderRow={row => <>
            <td className="nowrap-cell">{fmtDay(row.date)}</td>
            <td><strong>{row.title}</strong><small>{kindLabel[row.kind]}{row.detail ? ` · ${row.detail}` : ''}</small></td>
            <td className="kitchen-text-cell">{row.action ? <span className="kitchen-clamp" title={row.action}>{row.action}</span> : <SignalBadge tone="danger">{en ? 'Missing' : 'Λείπει'}</SignalBadge>}</td>
            <td>{access.canRecord && <Button variant="secondary" title={en ? 'Report a deviation' : 'Αναφορά απόκλισης'} onClick={() => report(row.title, [`${kindLabel[row.kind]} · ${fmtDay(row.date)}`, row.detail, row.action && `${en ? 'Corrective action' : 'Διορθωτική ενέργεια'}: ${row.action}`], row.date)}><AlertTriangle size={14} />{en ? 'Deviation' : 'Απόκλιση'}</Button>}</td>
          </>} />
        {summary.outOfLimits.length > 6 && <button type="button" className="kitchen-more-link" onClick={() => setAllOut(value => !value)}>{allOut ? (en ? 'Show fewer' : 'Λιγότερα') : (en ? `All ${summary.outOfLimits.length}` : `Όλα τα ${summary.outOfLimits.length}`)}</button>}
      </section>
    </div>
  </div>
}

// The defrosts to watch, one per line (the title of the Today card).
function defrostWatchText(items: KitchenSummary['defrostWatch'], en: boolean) {
  return items.map(item => `${item.row.productName}: ${item.kind === 'running' ? (en ? `defrosting for ${item.hours} h (over 72 h)` : `σε απόψυξη ${item.hours} ώρες (πάνω από 72)`)
    : item.kind === 'overdue' ? (en ? `use time passed ${fmtStampShort(item.useBy)} with stock left` : `έληξε ο χρόνος χρήσης ${fmtStampShort(item.useBy)} με υπόλοιπο`)
    : (en ? `use by ${fmtStampShort(item.useBy)}` : `χρήση έως ${fmtStampShort(item.useBy)}`)}`).join('\n')
}

// part: 'expiry' shows only the expiry notes (the «Expiry» column), 'quantity' only the stock notes (owner, 03/12/2026).
export function StockNotes({ row, language, part }: { row: KitchenBatch, language: string, part?: 'expiry' | 'quantity' }) {
  const en = language === 'en'
  const expiry = part !== 'quantity', quantity = part !== 'expiry'
  return <span className="kitchen-notes">
    {quantity && !row.inStock && <SignalBadge tone="neutral">{en ? 'Rejected' : 'Απορρίφθηκε'}</SignalBadge>}
    {expiry && row.expired && <SignalBadge tone="danger">{en ? 'Expired' : 'Έληξε'}</SignalBadge>}
    {expiry && row.expiring && <SignalBadge tone="warning">{row.daysLeft === 0 ? (en ? 'Expires today' : 'Λήγει σήμερα') : (en ? `Expires in ${row.daysLeft} d` : `Λήγει σε ${row.daysLeft} ημ.`)}</SignalBadge>}
    {expiry && row.defrosted && (row.useExpired ? <SignalBadge tone="danger">{en ? 'Defrosted · use time passed' : 'Αποψυγμένο · έληξε ο χρόνος χρήσης'}</SignalBadge>
      : <SignalBadge tone="info">{en ? 'Defrosted · do not refreeze' : 'Αποψυγμένο · όχι επανακατάψυξη'}</SignalBadge>)}
    {quantity && row.low && <SignalBadge tone="info">{en ? 'Low stock' : 'Χαμηλό απόθεμα'}</SignalBadge>}
    {quantity && row.overused && <SignalBadge tone="warning">{en ? 'To check · used more than received' : 'Προς έλεγχο · υπερκατανάλωση'}</SignalBadge>}
  </span>
}

// --- Receipts -------------------------------------------------------------------------------

export function ReceiptsPanel({ state, access, onDialog, filters, setFilters, switcher = null }: Pick<KitchenPanelProps, 'state' | 'access' | 'onDialog'> & KitchenFilterProps) {
  const { language } = useLanguage()
  const en = language === 'en'
  const navigate = useNavigate()
  const set = (key: string, value: string) => setFilters(current => ({ ...current, [key]: value }))
  const suppliers = useMemo(() => [...new Map<string, string>(state.receipts.map(row => [row.supplierId || row.supplierName, row.supplierName])).entries()].filter(([key]) => key).sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'el')), [state.receipts])
  const rows = state.receipts.filter(row => (filters.result === 'all' || row.result === filters.result) && (filters.supplier === 'all' || (row.supplierId || row.supplierName) === filters.supplier) && (filters.limits === 'all' || row.limitStatus === filters.limits) && inPeriod(row.receivedOn, filters.from, filters.to) && matches(filters.query, row.code, fmtDay(row.receivedOn), row.receivedTime, row.supplierName, row.orderReference, row.receiverName, ...(row.items || []).map(item => `${item.productName} ${item.batchCode}`), ...RECEIPT_CHECK_FIELDS.filter(item => row[item.field] === 'noncompliant').map(item => item.label[en ? 1 : 0]), receiptResultLabel(row.result, language)))
    .sort((a, b) => String(b.receivedOn).localeCompare(String(a.receivedOn)) || String(b.receivedTime || '').localeCompare(String(a.receivedTime || '')) || String(b.code).localeCompare(String(a.code)))
  const active = ['result', 'supplier', 'limits'].filter(key => filters[key] !== 'all').length + (filters.from ? 1 : 0) + (filters.to ? 1 : 0)
  return <KitchenList rows={rows} query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeFilters={active} end={switcher}
    onClear={() => setFilters(current => ({ ...current, query: '', result: 'all', supplier: 'all', limits: 'all', from: '', to: '' }))}
    filters={<>
      <FilterSelect label={en ? 'Result' : 'Αποτέλεσμα'} value={filters.result} onChange={value => set('result', value)}><option value="all">{en ? 'All' : 'Όλα'}</option>{RECEIPT_RESULTS.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
      <FilterSelect label={en ? 'Limits' : 'Όρια'} value={filters.limits} onChange={value => set('limits', value)}><option value="all">{en ? 'All' : 'Όλα'}</option><option value="out">{en ? 'Out of limits' : 'Εκτός ορίων'}</option><option value="in">{en ? 'Within limits' : 'Εντός ορίων'}</option></FilterSelect>
      <FilterSelect label={en ? 'Supplier' : 'Προμηθευτής'} value={filters.supplier} onChange={value => set('supplier', value)}><option value="all">{en ? 'All' : 'Όλοι'}</option>{suppliers.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</FilterSelect>
      <FilterDate label={en ? 'From' : 'Από'} value={filters.from} onChange={value => set('from', value)} />
      <FilterDate label={en ? 'To' : 'Έως'} value={filters.to} onChange={value => set('to', value)} />
    </>}
    columns={[{ key: 'code', label: en ? 'Receipt' : 'Παραλαβή' }, { key: 'supplier', label: en ? 'Supplier' : 'Προμηθευτής' }, { key: 'items', label: en ? 'Products' : 'Προϊόντα' }, { key: 'checks', label: en ? 'Checks' : 'Έλεγχοι' }, { key: 'result', label: en ? 'Result' : 'Αποτέλεσμα' }]}
    empty={!rows.length} emptyTitle={en ? 'No receipts' : 'Δεν υπάρχουν παραλαβές'} emptyText={en ? 'Every delivery is recorded here with its checks and products.' : 'Κάθε παράδοση καταγράφεται εδώ με τους ελέγχους και τα προϊόντα της.'}
    emptyIcon={Truck} emptyAction={access?.canRecord && onDialog ? { label: en ? 'New receipt' : 'Νέα παραλαβή', icon: Plus, onClick: () => onDialog({ type: 'receipt', initial: newReceipt() }) } : null}
    rowProps={row => ({ className: 'registry-row-clickable', onClick: () => navigate(`/kitchen/receipts/${row.id}`) })}
    renderRow={row => { const bad = RECEIPT_CHECK_FIELDS.filter(item => row[item.field] === 'noncompliant'); return <>
      <td className="nowrap-cell"><strong>{fmtDay(row.receivedOn)}{row.receivedTime ? ` · ${row.receivedTime}` : ''}</strong><small>{row.code}</small></td>
      <td>{row.supplierName || '—'}{(() => {
        // A linked order opens from here (owner, 03/12/2026); an old reference (FileMaker) stays text.
        const order = row.orderId ? (state.orders || []).find(item => item.id === row.orderId) : null
        if (order && onDialog) return <small><button type="button" className="kitchen-link" onClick={event => { event.stopPropagation(); onDialog({ type: 'order', initial: order }) }}>{en ? 'Order' : 'Παραγγελία'} {order.code}</button></small>
        return row.orderReference ? <small>{en ? 'Order' : 'Παραγγελία'} {row.orderReference}</small> : null
      })()}</td>
      <td>{(row.items || []).length ? (row.items || []).slice(0, 2).map(item => item.productName).join(' · ') : '—'}{(row.items || []).length > 2 && <small>+{row.items.length - 2}</small>}</td>
      <td>{bad.length ? <span className="kitchen-notes">{bad.map(item => <SignalBadge key={item.field} tone="danger">{item.label[en ? 1 : 0]}</SignalBadge>)}</span> : row.limitStatus === 'out' ? <LimitBadge status="out" language={language} /> : row.limitStatus === 'in' ? (en ? 'All compliant' : 'Όλοι σε συμμόρφωση') : '—'}{row.measuredTemperature !== '' && row.measuredTemperature != null && <small>{fmtTemp(row.measuredTemperature, language)}</small>}</td>
      <td><SignalBadge tone={receiptResultTone(row.result)}>{receiptResultLabel(row.result, language)}</SignalBadge></td>
    </> }} />
}

// --- Stock and catalogue ----------------------------------------------------------------------

// What needs attention comes first: expired or past its use time, then expiring soon (owner, 03/12/2026).
const attentionRank = (row: KitchenBatch) => !row.inStock || !((row.remaining || 0) > 0.0005) ? 2 : row.expired || row.useExpired ? 0 : row.expiring ? 1 : 2

export function StockPanel({ state, stock, access, filters, setFilters, onDialog, onTrace, onLiveRecall, reload, organizationId, view = 'stock', switcher = null }: Pick<KitchenPanelProps, 'state' | 'stock' | 'access' | 'onDialog' | 'onTrace' | 'onLiveRecall' | 'reload' | 'organizationId'> & KitchenFilterProps & { view?: string | null }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { confirm, notify } = useFeedback()
  const set = (key: string, value: string) => setFilters(current => ({ ...current, [key]: value }))
  const suppliers = new Map<string, string>((state.suppliers || []).map(item => [item.id, item.name]))
  // The batches of an open recall are held: marked, and not used in production (owner, 06/12/2026).
  const held = heldBatchIds(state)
  const rows = stock.filter(row => (filters.show === 'all' || (filters.show === 'in' && row.inStock && row.remaining > 0.0005) || (filters.show === 'attention' && (row.expiring || row.expired || row.low || row.overused))) && (filters.storage === 'all' || row.storage === filters.storage) && matches(filters.query, row.productName, row.supplierName, row.batchCode, row.lotLabel, row.receiptCode, fmtDay(row.receivedOn), fmtDay(row.expiryOn), row.storage))
    .sort((a, b) => attentionRank(a) - attentionRank(b) || String(b.receivedOn).localeCompare(String(a.receivedOn)) || String(a.productName).localeCompare(String(b.productName), 'el'))
  // What each product has in stock: the sum of its batches still in stock (owner, 03/12/2026).
  const inStockOf = new Map<string, number>()
  for (const row of stock) if (row.productId && row.inStock && row.remaining > 0.0005) inStockOf.set(row.productId, (inStockOf.get(row.productId) || 0) + row.remaining)
  const products = (state.products || []).map(item => ({ ...item, supplierName: suppliers.get(item.supplierId) || '', categoryLabel: categoryLabel(item.category, language) }))
    .filter(item => (filters.category === 'all' || item.category === filters.category) && (!filters.supplier || filters.supplier === 'all' || (filters.supplier === 'none' ? !item.supplierId : item.supplierId === filters.supplier)) && matches(filters.query, item.name, item.supplierName, item.supplierCode, item.categoryLabel))
    .sort((a, b) => Number(a.active === false) - Number(b.active === false) || a.name.localeCompare(b.name, 'el'))
  // The suppliers of the catalogue, for the «Supplier» filter (owner, 27/11/2026: one list, filtered by company).
  const productSuppliers = [...new Map((state.products || []).filter(item => item.supplierId && suppliers.has(item.supplierId)).map(item => [item.supplierId, suppliers.get(item.supplierId) as string])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'el'))
  // A product already received cannot be deleted (its batches keep the traceability): it is made inactive and leaves new
  // receipts (owner, 27/11/2026); one never received can still be deleted.
  const received = new Set((state.receipts || []).flatMap(receipt => (receipt.items || []).map(item => item.productId)).filter(Boolean))
  async function removeProduct(item: { id: string }) {
    if (!await confirm({ title: en ? 'Delete product' : 'Διαγραφή προϊόντος', message: en ? 'The product leaves the catalogue; receipts keep its name. A product no longer bought is better made inactive.' : 'Το προϊόν φεύγει από τη λίστα· οι παραλαβές κρατούν το όνομά του. Για προϊόν που δεν αγοράζεται πια, προτιμήστε «Ανενεργό».', confirmLabel: en ? 'Delete' : 'Διαγραφή', danger: true })) return
    try { await removeEntry(organizationId, 'kitchen_products', item.id); await reload() } catch (error) { notify(kitchenErrorMessage(error, language), 'error') }
  }
  async function setProductActive(item: KitchenProduct, active: boolean) {
    try { await saveSimple(organizationId, 'kitchen_products', { ...item, active }); await reload() } catch (error) { notify(kitchenErrorMessage(error, language), 'error') }
  }
  // The supplier's code shows only when a product has one (owner, 03/12/2026).
  const hasCodes = products.some(item => item.supplierCode)
  if (view === 'products') return <KitchenList rows={products} query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeFilters={(filters.category !== 'all' ? 1 : 0) + (filters.supplier && filters.supplier !== 'all' ? 1 : 0)}
    onClear={() => setFilters(current => ({ ...current, query: '', category: 'all', supplier: 'all' }))} end={<>{switcher}{access.canManage && <Button onClick={() => onDialog({ type: 'product', initial: newProduct() })}><Plus size={15} />{en ? 'Product' : 'Προϊόν'}</Button>}</>}
    filters={<><FilterSelect label={en ? 'Supplier' : 'Προμηθευτής'} value={filters.supplier || 'all'} onChange={value => set('supplier', value)}><option value="all">{en ? 'All' : 'Όλοι'}</option>{productSuppliers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}<option value="none">{en ? 'No supplier' : 'Χωρίς προμηθευτή'}</option></FilterSelect><FilterSelect label={en ? 'Category' : 'Κατηγορία'} value={filters.category} onChange={value => set('category', value)}><option value="all">{en ? 'All' : 'Όλες'}</option>{PRODUCT_CATEGORIES.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect></>}
    columns={[{ key: 'name', label: en ? 'Product' : 'Ονομασία / περιγραφή προϊόντος' }, ...(hasCodes ? [{ key: 'code', label: en ? 'Supplier code' : 'Κωδικός προμηθευτή' }] : []), { key: 'supplier', label: en ? 'Supplier' : 'Προμηθευτής' }, { key: 'category', label: en ? 'Category' : 'Κατηγορία' }, { key: 'storage', label: en ? 'Storage' : 'Αποθήκευση' }, { key: 'stock', label: en ? 'In stock' : 'Σε απόθεμα' }, { key: 'actions', label: '' }]}
    rowProps={item => ({ className: [item.active === false ? 'kitchen-inactive-row' : '', access.canManage ? 'registry-row-clickable' : ''].filter(Boolean).join(' ') || undefined, onClick: access.canManage ? () => onDialog({ type: 'product', initial: { ...item } }) : undefined })}
    empty={!products.length} emptyTitle={en ? 'No products' : 'Δεν υπάρχουν προϊόντα'} emptyText={en ? 'The products the kitchen receives, with their storage and supplier.' : 'Τα προϊόντα που παραλαμβάνει η κουζίνα, με την αποθήκευση και τον προμηθευτή τους.'}
    renderRow={item => <>
      <td><strong>{item.name}</strong>{item.active === false && <small>{en ? 'Inactive' : 'Ανενεργό'}</small>}</td>
      {hasCodes && <td className="nowrap-cell">{item.supplierCode || '—'}</td>}
      <td>{item.supplierName || '—'}</td>
      <td>{item.categoryLabel}</td><td>{storageLabel(item.storage, language)}</td>
      <td className="nowrap-cell">{(() => {
        const has = inStockOf.get(item.id) || 0
        const limit = item.lowStockQuantity !== '' && item.lowStockQuantity != null ? Number(item.lowStockQuantity) : null
        // Zero stock reads «0 <unit>», not a dash; the low-stock limit is worded the same way above and below it.
        const text = `${fmtQty(has, language)} ${unitLabel(item.unit, language)}`
        if (limit == null) return text
        return has < limit ? <><strong>{text}</strong><small>{en ? 'Low stock · limit' : 'Χαμηλό απόθεμα · όριο'} {fmtQty(limit, language)}</small></> : <>{text}<small>{en ? 'limit' : 'όριο'} {fmtQty(limit, language)}</small></>
      })()}</td>
      <td>{access.canManage && <OverflowMenu label={en ? 'Product actions' : 'Ενέργειες προϊόντος'} items={[
        { id: 'edit', icon: Pencil, label: en ? 'Edit' : 'Επεξεργασία', onClick: () => onDialog({ type: 'product', initial: { ...item } }) },
        received.has(item.id)
          ? (item.active === false
            ? { id: 'activate', icon: RotateCcw, label: en ? 'Make active' : 'Ενεργοποίηση', onClick: () => setProductActive(item, true) }
            : { id: 'deactivate', icon: EyeOff, label: en ? 'Make inactive' : 'Απενεργοποίηση', description: en ? 'It has receipts, so it is not deleted.' : 'Έχει παραλαβές, γι’ αυτό δεν διαγράφεται.', onClick: () => setProductActive(item, false) })
          : { id: 'delete', icon: Trash2, tone: 'danger', label: en ? 'Delete' : 'Διαγραφή', separatorBefore: true, onClick: () => removeProduct(item) },
      ]} />}</td>
    </>} />
  return <KitchenList rows={rows} query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeFilters={(filters.show !== 'in' ? 1 : 0) + (filters.storage !== 'all' ? 1 : 0)}
    onClear={() => setFilters(current => ({ ...current, query: '', show: 'in', storage: 'all' }))} end={switcher}
    filters={<>
      <FilterSelect label={en ? 'Show' : 'Εμφάνιση'} value={filters.show} onChange={value => set('show', value)}><option value="in">{en ? 'In stock' : 'Σε απόθεμα'}</option><option value="attention">{en ? 'Expiry, low, overuse' : 'Λήξεις, χαμηλό, υπερκατανάλωση'}</option><option value="all">{en ? 'Every batch' : 'Όλες οι παρτίδες'}</option></FilterSelect>
      <FilterSelect label={en ? 'Storage' : 'Αποθήκευση'} value={filters.storage} onChange={value => set('storage', value)}><option value="all">{en ? 'All' : 'Όλες'}</option>{STORAGES.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect>
    </>}
    columns={[{ key: 'received', label: en ? 'Received' : 'Ημ/νία παραλαβής' }, { key: 'product', label: en ? 'Product' : 'Προϊόν' }, { key: 'supplier', label: en ? 'Supplier' : 'Προμηθευτής' }, { key: 'qty', label: en ? 'Quantity' : 'Ποσότητα' }, { key: 'used', label: en ? 'Used' : 'Καταναλώσεις' }, { key: 'left', label: en ? 'Remaining' : 'Υπόλοιπο' }, { key: 'expiry', label: en ? 'Expiry' : 'Λήξη' }, { key: 'actions', label: '' }]}
    rowProps={row => (row.receiptItemId ? { className: 'registry-row-clickable', onClick: () => onTrace(row.receiptItemId) } : {})}
    empty={!rows.length} emptyTitle={en ? 'No batches in stock' : 'Δεν υπάρχουν παρτίδες σε απόθεμα'} emptyText={en ? 'Each product of an accepted receipt is a batch here; what production uses comes off it.' : 'Κάθε προϊόν αποδεκτής παραλαβής είναι εδώ μια παρτίδα· ό,τι χρησιμοποιεί η παραγωγή αφαιρείται από αυτήν.'}
    renderRow={row => <>
      <td className="nowrap-cell">{fmtDay(row.receivedOn)}<small>{row.receiptCode}</small></td>
      <td><strong>{row.productName}</strong>{held.has(row.receiptItemId) && <> <SignalBadge tone="danger">{en ? 'Held' : 'Σε δέσμευση'}</SignalBadge></>}<small>{[row.batchCode || row.lotLabel, storageLabel(row.storage, language)].filter(Boolean).join(' · ')}</small></td>
      <td>{row.supplierName || '—'}</td>
      <td className="nowrap-cell">{fmtQty(row.received, language)} {unitLabel(row.unit, language)}</td>
      <td className="nowrap-cell">{row.used ? fmtQty(row.used, language) : '—'}{row.writtenOff > 0 && <small>{en ? 'withdrawn' : 'απόσυρση'} {fmtQty(row.writtenOff, language)}</small>}</td>
      <td className="nowrap-cell"><strong>{fmtQty(row.remaining, language)} {unitLabel(row.unit, language)}</strong><StockNotes row={row} language={language} part="quantity" /></td>
      <td className="nowrap-cell">{row.defrosted && row.useBy ? <>{en ? 'Use by' : 'Χρήση έως'} {fmtStampShort(row.useBy)}<small>{en ? 'Expiry' : 'Λήξη'} {fmtDay(row.expiryOn)}</small></> : fmtDay(row.expiryOn)}<small><StockNotes row={row} language={language} part="expiry" /></small></td>
      <td><OverflowMenu label={en ? 'Batch actions' : 'Ενέργειες παρτίδας'} items={[
        { id: 'trace', icon: Route, label: en ? 'Traceability' : 'Ιχνηλάτηση', onClick: () => onTrace(row.receiptItemId) },
        access.canRecord && row.inStock && row.remaining > 0.0005 && { id: 'withdraw', icon: Undo2, label: en ? 'Withdraw' : 'Απόσυρση', onClick: () => onDialog({ type: 'writeoff', batch: row }) },
        access.canRecord && onLiveRecall && !held.has(row.receiptItemId) && { id: 'recall', icon: Siren, tone: 'danger', label: en ? 'Recall' : 'Ανάκληση', description: en ? 'Holds the batch and opens a recall.' : 'Βάζει την παρτίδα σε δέσμευση και ανοίγει ανάκληση.', separatorBefore: true,
          onClick: () => onLiveRecall(newRecall(state.settings, language, new Date(), { scenario: 'supplier_lot', receiptItemId: row.receiptItemId, productId: row.productId || '', productName: row.productName || '' })) },
      ]} /></td>
    </>} />
}

// The traceability of one batch, with its document.
export function TraceDialog({ state: loaded, organizationId = null, receiptItemId, onClose }: { state: KitchenState, organizationId?: string | null, receiptItemId: string, onClose: () => void }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const navigate = useNavigate()
  // Every use of the batch, also those older than the loaded window.
  const subject = useMemo(() => ({ receiptItemIds: [receiptItemId] }), [receiptItemId])
  const { state } = useKitchenTrace(loaded, organizationId, subject)
  const trace = useMemo(() => traceBatch(state, receiptItemId), [state, receiptItemId])
  const b = trace.batch
  const blocked = () => notify(en ? 'Allow pop-ups to print.' : 'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.', 'error')
  const u = (value: unknown) => `${fmtQty(value, language)} ${unitLabel(b?.unit, language)}`
  return <ObserverDialog width="wide" title={en ? 'Traceability' : 'Ιχνηλάτηση'} subtitle={b ? `${b.productName} · ${b.receiptCode}` : ''} onClose={onClose} footer={<DialogActions><ExportMenu {...reportExports(() => traceabilityDocument(trace, { language }), { onBlocked: blocked })} /></DialogActions>}>
    {b && <div className="kitchen-trace-facts"><RecordDetailsGrid fields={[{ label: en ? 'Supplier' : 'Προμηθευτής', value: b.supplierName }, { label: en ? 'Received' : 'Παραλαβή', value: `${fmtDay(b.receivedOn)} · ${b.receiptCode}` }, { label: en ? 'Batch' : 'Παρτίδα', value: receiptItemView(b).batch || '—' }, { label: en ? 'Expiry' : 'Λήξη', value: fmtDay(b.expiryOn) },
      { label: en ? 'Received qty' : 'Ποσότητα', value: `${fmtQty(b.received, language)} ${unitLabel(b.unit, language)}` }, { label: en ? 'Used' : 'Καταναλώσεις', value: u(b.used) }, { label: en ? 'Withdrawn' : 'Απόσυρση', value: u(b.writtenOff) }, { label: en ? 'Remaining' : 'Υπόλοιπο', value: u(b.remaining) }]} /></div>}
    <SectionHeader title={en ? 'Where it was used' : 'Πού χρησιμοποιήθηκε'} />
    <RegistryTable className="kitchen-table" rows={trace.uses} rowKey={row => row.id} columns={[{ key: 'day', label: en ? 'Day' : 'Ημέρα' }, { key: 'dish', label: en ? 'Dish' : 'Πιάτο' }, { key: 'qty', label: en ? 'Quantity' : 'Ποσότητα' }, { key: 'by', label: en ? 'By' : 'Από' }]}
      emptyTitle={en ? 'Not used yet' : 'Δεν έχει χρησιμοποιηθεί'} rowProps={row => (row.productionId ? { className: 'registry-row-clickable', onClick: () => { onClose(); navigate(`/kitchen/days/${row.productionId}`) } } : {})}
      renderRow={row => <><td className="nowrap-cell">{fmtDay(row.usedOn)}</td><td>{row.dishName || '—'}</td><td className="nowrap-cell">{fmtQty(row.quantity, language)} {unitLabel(row.unit, language)}</td><td>{row.recordedByName || '—'}</td></>} />
    {trace.writeoffs.length > 0 && <><SectionHeader className="kitchen-trace-gap" title={en ? 'Withdrawn / discarded' : 'Απόσυρση / απόρριψη'} />
      <RegistryTable className="kitchen-table" rows={trace.writeoffs} rowKey={row => row.id} columns={[{ key: 'day', label: en ? 'Day' : 'Ημέρα' }, { key: 'qty', label: en ? 'Quantity' : 'Ποσότητα' }, { key: 'notes', label: en ? 'Notes' : 'Σημειώσεις' }]}
        renderRow={row => <><td className="nowrap-cell">{fmtDay(row.writtenOffOn)}</td><td className="nowrap-cell">{u(row.quantity)}</td><td>{row.notes || '—'}</td></>} /></>}
  </ObserverDialog>
}

// --- Menu & plan -----------------------------------------------------------------------------

export function PlanPanel({ state, access, filters, setFilters, onDialog, onOpenDay, view = 'days', switcher = null }: Pick<KitchenPanelProps, 'state' | 'access' | 'onDialog' | 'onOpenDay'> & KitchenFilterProps & { view?: string | null }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const set = (key: string, value: string) => setFilters(current => ({ ...current, [key]: value }))
  if (view === 'menus') {
    // The standard menus as cards, one per weekday: the meals with their dishes and how many days took it; a click opens
    // the menu for editing (owner 29/11/2026, phase B3).
    const menus = [...state.menus].filter(item => matches(filters.query, item.name, item.menuText)).sort((a, b) => (Number(a.weekday) || 9) - (Number(b.weekday) || 9))
    const toolbar = <>{switcher}{access.canManage && <Button onClick={() => onDialog({ type: 'menu', initial: newMenu() })}><Plus size={15} />{en ? 'Menu' : 'Μενού'}</Button>}</>
    if (!menus.length) return <KitchenList rows={[]} query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search menu…' : 'Αναζήτηση μενού…'} onClear={() => set('query', '')} end={toolbar}
      columns={[{ key: 'menu', label: en ? 'Menu' : 'Μενού' }]} renderRow={() => null} empty emptyTitle={en ? 'No standard menus' : 'Δεν υπάρχουν τυπικά μενού'} emptyText={en ? 'One menu per weekday: a new production day starts from it.' : 'Ένα μενού ανά ημέρα της εβδομάδας: από αυτό ξεκινά κάθε νέα ημέρα παραγωγής.'} />
    const open = (item: typeof menus[number]) => onDialog({ type: 'menu', initial: { ...item, weekday: item.weekday ? String(item.weekday) : '' } })
    return <>
      <FilterBar query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search menu…' : 'Αναζήτηση μενού…'} onClear={() => set('query', '')} end={toolbar} />
      <div className="kitchen-menu-cards">
        {menus.map(item => {
          const usage = menuUsage(state, item.id)
          const day = item.weekday ? weekdayLabel(Number(item.weekday), language) : (en ? 'Any day' : 'Οποιαδήποτε ημέρα')
          const body = <>
            <span className="kitchen-menu-card-head"><strong>{item.name}</strong>{day !== item.name && <small>{day}</small>}{item.active === false && <SignalBadge tone="neutral">{en ? 'Inactive' : 'Ανενεργό'}</SignalBadge>}</span>
            {menuSummary(item.menuText, 12, language).map((group, index) => <span key={index} className="kitchen-menu-card-meal">{group.heading && <span className="kitchen-menu-meal">{group.heading}</span>}{group.dishes.map((dish, d) => <span key={d}>{dish}</span>)}</span>)}
            <small className="kitchen-menu-card-use">{usage.days ? `${usage.days} ${usage.days === 1 ? (en ? 'day' : 'ημέρα') : (en ? 'days' : 'ημέρες')} · ${en ? 'last' : 'τελευταία'} ${fmtDay(usage.last)}` : (en ? 'Not used yet' : 'Δεν έχει χρησιμοποιηθεί')}</small>
          </>
          return access.canManage ? <button key={item.id} type="button" className="kitchen-menu-card is-clickable" onClick={() => open(item)}>{body}</button> : <div key={item.id} className="kitchen-menu-card">{body}</div>
        })}
      </div>
    </>
  }
  const today = todayKey()
  const days = state.productions.map(item => ({ ...item, records: dayRecords(state, item) }))
    .filter(item => (filters.when === 'all' || (filters.when === 'upcoming' ? item.productionDate >= today : item.productionDate < today)) && inPeriod(item.productionDate, filters.from, filters.to) && matches(filters.query, item.menuText, item.notes, fmtDay(item.productionDate)))
    .sort((a, b) => String(b.productionDate).localeCompare(String(a.productionDate)))
  const active = (filters.when !== 'all' ? 1 : 0) + (filters.from ? 1 : 0) + (filters.to ? 1 : 0)
  return <KitchenList rows={days} query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeFilters={active} onClear={() => setFilters(current => ({ ...current, query: '', when: 'all', from: '', to: '' }))}
    end={switcher}
    filters={<><FilterSelect label={en ? 'Days' : 'Ημέρες'} value={filters.when} onChange={value => set('when', value)}><option value="all">{en ? 'All' : 'Όλες'}</option><option value="upcoming">{en ? 'Today and planned' : 'Σήμερα και προγραμματισμένες'}</option><option value="past">{en ? 'Past' : 'Περασμένες'}</option></FilterSelect><FilterDate label={en ? 'From' : 'Από'} value={filters.from} onChange={value => set('from', value)} /><FilterDate label={en ? 'To' : 'Έως'} value={filters.to} onChange={value => set('to', value)} /></>}
    columns={[{ key: 'day', label: en ? 'Day' : 'Ημέρα' }, { key: 'menu', label: en ? 'Daily menu' : 'Μενού ημέρας' }, { key: 'records', label: en ? 'Records' : 'Καταγραφές' }, { key: 'verify', label: en ? 'Verification' : 'Επαλήθευση' }]}
    empty={!days.length} emptyTitle={en ? 'No production days' : 'Δεν υπάρχουν ημέρες παραγωγής'} emptyText={en ? 'Open the day from its menu, then record what the production uses and the heat parameters.' : 'Ανοίξτε την ημέρα από το μενού της και καταγράψτε τις πρώτες ύλες και τις παραμέτρους ζέστης.'}
    rowProps={item => ({ className: 'registry-row-clickable', onClick: () => onOpenDay(item.id) })}
    renderRow={item => <>
      <td className="nowrap-cell"><strong>{fmtDay(item.productionDate)}</strong><small>{weekdayLabel(weekdayOf(item.productionDate), language)}{item.productionDate > today ? ` · ${en ? 'planned' : 'προγραμματισμένη'}` : ''}</small></td>
      <td className="kitchen-text-cell">{(item.menuText || '—').split('\n').filter((line: string) => line.trim()).slice(0, 3).map((line: string) => mealHeadingLabel(line.trim(), language)).join(' · ')}</td>
      <td className="nowrap-cell">{item.records.usage.length} {en ? 'materials' : 'α΄ ύλες'} · {item.records.thermal.length} {en ? 'heat' : 'ζέστη'}{item.records.outOfLimits > 0 && <small><SignalBadge tone="danger">{item.records.outOfLimits} {en ? 'out of limits' : 'εκτός ορίων'}</SignalBadge></small>}</td>
      <td>{item.verifiedAt ? <SignalBadge tone="success">{item.verifiedByName || (en ? 'Signed off' : 'Επαληθεύτηκε')}</SignalBadge> : item.productionDate <= today ? <SignalBadge tone="warning">{en ? 'Pending' : 'Εκκρεμεί'}</SignalBadge> : '—'}</td>
    </>} />
}

// --- Verification queue -----------------------------------------------------------------------

export function VerificationPanel({ state, filters, setFilters, onOpenDay, switcher = null }: Pick<KitchenPanelProps, 'state' | 'onOpenDay'> & KitchenFilterProps) {
  const { language } = useLanguage()
  const en = language === 'en'
  const set = (key: string, value: string) => setFilters(current => ({ ...current, [key]: value }))
  const today = todayKey()
  const rows = verificationQueue(state, { today, since: filters.range === 'all' ? '' : addDays(today, -Number(filters.range || 30)) }).map(row => ({ ...row, id: row.production.id }))
    .filter(row => matches(filters.query, row.production.menuText, fmtDay(row.production.productionDate)))
  return <KitchenList end={switcher} rows={rows} query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search…' : 'Αναζήτηση…'} activeFilters={filters.range !== '30' ? 1 : 0} onClear={() => setFilters(current => ({ ...current, query: '', range: '30' }))}
    filters={<FilterSelect label={en ? 'Period' : 'Περίοδος'} value={filters.range} onChange={value => set('range', value)}><option value="7">{en ? 'Last 7 days' : 'Τελευταίες 7 ημέρες'}</option><option value="30">{en ? 'Last 30 days' : 'Τελευταίες 30 ημέρες'}</option><option value="all">{en ? 'Every unverified day' : 'Όλες οι ανεπαλήθευτες ημέρες'}</option></FilterSelect>}
    columns={[{ key: 'day', label: en ? 'Day' : 'Ημέρα' }, { key: 'records', label: en ? 'Records' : 'Καταγραφές' }, { key: 'out', label: en ? 'Out of limits' : 'Εκτός ορίων' }, { key: 'defrost', label: en ? 'Defrosts to sign' : 'Αποψύξεις προς επαλήθευση' }]}
    empty={!rows.length} emptyTitle={en ? 'Nothing to verify' : 'Τίποτα προς επαλήθευση'} emptyText={en ? 'Every production day of the period is signed off.' : 'Όλες οι ημέρες παραγωγής της περιόδου έχουν επαληθευτεί.'}
    rowProps={row => ({ className: 'registry-row-clickable', onClick: () => onOpenDay(row.production.id) })}
    renderRow={row => <>
      <td className="nowrap-cell"><strong>{fmtDay(row.production.productionDate)}</strong><small>{weekdayLabel(weekdayOf(row.production.productionDate), language)}</small></td>
      <td>{[`${row.receipts.length} ${en ? 'receipts' : 'παραλαβές'}`, `${row.usage.length} ${en ? 'materials' : 'α΄ ύλες'}`, `${row.thermal.length} ${en ? 'heat' : 'ζέστη'}`, `${row.pureeing.length} ${en ? 'pureeing' : 'πολτοπ.'}`, `${row.defrosting.length} ${en ? 'defrost' : 'αποψ.'}`].join(' · ')}</td>
      <td>{row.outOfLimits ? <SignalBadge tone="danger">{row.outOfLimits}</SignalBadge> : '—'}</td>
      <td>{row.pendingDefrosts || '—'}</td>
    </>} />
}

// --- HACCP plan, limits, review ---------------------------------------------------------------

const HAZARD_LABELS: [KitchenHazard, string, string][] = [['hazardBiological', 'Βιολογικός', 'Biological'], ['hazardChemical', 'Χημικός', 'Chemical'], ['hazardPhysical', 'Φυσικός', 'Physical'], ['hazardAllergen', 'Αλλεργιογόνα', 'Allergens']]
export function HaccpPanel({ state, access, onDialog }: Pick<KitchenPanelProps, 'access' | 'onDialog'> & { state: KitchenScreenState }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const review = haccpReviewDue(state.settings)
  const limitOf = (key: string) => state.limits.find(item => item.limitKey === key)
  return <div className="kitchen-haccp">
    <section className="kitchen-card">
      <SectionHeader title={en ? 'Review of the HACCP plan' : 'Ανασκόπηση σχεδίου HACCP'} subtitle={en ? 'The HACCP team reviews hazards, CCPs and limits at least yearly and after every change.' : 'Η ομάδα HACCP ανασκοπεί κινδύνους, CCP και όρια τουλάχιστον ετησίως και μετά από κάθε αλλαγή.'} actions={access.canManage && <IconButton label={en ? 'Edit' : 'Επεξεργασία'} onClick={() => onDialog({ type: 'settings' })}><Pencil size={15} /></IconButton>} />
      <RecordDetailsGrid fields={[{ label: en ? 'Last review' : 'Τελευταία ανασκόπηση', value: fmtDay(state.settings?.haccpLastReviewOn) }, { label: en ? 'Next review' : 'Επόμενη ανασκόπηση', value: review ? fmtDay(review) : '—', meta: review && review < todayKey() ? (en ? 'Overdue' : 'Εκπρόθεσμη') : '' }, { label: en ? 'Every (months)' : 'Κάθε (μήνες)', value: String(state.settings?.haccpReviewMonths || 12) }, { label: en ? 'Expiry warning (days)' : 'Ειδοποίηση λήξης (ημέρες)', value: String(state.settings?.expiryWarningDays ?? 2) }, { label: en ? 'Recall drill every (months)' : 'Άσκηση ανάκλησης κάθε (μήνες)', value: String(state.settings?.recallDrillMonths || 12) }, { label: en ? 'HACCP team' : 'Ομάδα HACCP', value: state.settings?.haccpTeam || '—', className: 'kitchen-span-2' }]} />
    </section>
    <RecallPlanSection state={state} canManage={access.canManage} onEdit={() => onDialog({ type: 'recallPlan' })} />
    <section className="kitchen-card">
      <SectionHeader title={en ? 'Critical limits' : 'Κρίσιμα όρια'} subtitle={en ? 'Each measurement is marked within / out of limits automatically; out of limits needs a corrective action.' : 'Κάθε μέτρηση χαρακτηρίζεται αυτόματα εντός / εκτός ορίων· εκτός ορίων χρειάζεται διορθωτική ενέργεια.'} actions={access.canManage && <Button variant="secondary" onClick={() => onDialog({ type: 'limits' })}><Pencil size={15} />{en ? 'Limits' : 'Όρια'}</Button>} />
      <RegistryTable className="kitchen-table" rows={state.limits} rowKey={row => row.limitKey} columns={[{ key: 'what', label: en ? 'Measurement' : 'Μέτρηση' }, { key: 'limit', label: en ? 'Limit' : 'Όριο' }, { key: 'on', label: en ? 'Checked' : 'Ελέγχεται' }]}
        renderRow={row => <><td>{row.label[en ? 1 : 0]}</td><td className="nowrap-cell"><strong>{limitText(row, language)}</strong></td><td>{row.active !== false ? (en ? 'Yes' : 'Ναι') : (en ? 'No' : 'Όχι')}</td></>} />
    </section>
    <section className="kitchen-card kitchen-card-wide">
      <SectionHeader title={en ? 'HACCP plan: hazards and critical control points' : 'Σχέδιο HACCP: κίνδυνοι και κρίσιμα σημεία ελέγχου'} subtitle={en ? 'Per process step: hazards, control measure, CCP and limit, monitoring, corrective action, verification and records.' : 'Ανά στάδιο: κίνδυνοι, μέτρο ελέγχου, CCP και όριο, παρακολούθηση, διορθωτική ενέργεια, επαλήθευση και αρχεία.'}
        actions={access.canManage && <Button variant="secondary" onClick={() => onDialog({ type: 'step', initial: { position: (state.steps.length || 0) + 1, name: '', hazardBiological: true, hazardChemical: false, hazardPhysical: false, hazardAllergen: false, isCcp: false, limitKey: '', active: true } })}><Plus size={15} />{en ? 'Step' : 'Στάδιο'}</Button>} />
      <RegistryTable className="kitchen-table kitchen-plan-table" rows={[...state.steps].sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0))} rowKey={row => row.id}
        columns={[{ key: 'step', label: en ? 'Step' : 'Στάδιο' }, { key: 'hazards', label: en ? 'Hazards' : 'Κίνδυνοι' }, { key: 'ccp', label: 'CCP' }, { key: 'monitor', label: en ? 'Monitoring' : 'Παρακολούθηση' }, { key: 'action', label: en ? 'Corrective action' : 'Διορθωτική ενέργεια' }, { key: 'verify', label: en ? 'Verification · records' : 'Επαλήθευση · αρχεία' }, { key: 'edit', label: '' }]}
        emptyTitle={en ? 'No HACCP plan' : 'Δεν υπάρχει σχέδιο HACCP'}
        renderRow={row => <>
          <td><strong>{row.position}. {row.name}</strong>{row.controlMeasure && <small>{row.controlMeasure}</small>}</td>
          <td><span className="kitchen-notes">{HAZARD_LABELS.filter(([key]) => row[key]).map(([key, el, enLabel]) => <SignalBadge key={key} tone="neutral">{en ? enLabel : el}</SignalBadge>)}</span>{row.hazards && <small>{row.hazards}</small>}</td>
          <td>{row.isCcp ? <SignalBadge tone="neutral">CCP</SignalBadge> : '—'}{row.limitKey && <small>{limitText(limitOf(row.limitKey), language)}</small>}</td>
          <td>{row.monitoring || '—'}{row.frequency && <small>{row.frequency}</small>}</td>
          <td className="kitchen-text-cell">{row.correctiveAction || '—'}</td>
          <td>{row.verification || '—'}{row.records && <small>{row.records}</small>}</td>
          <td>{access.canManage && <IconButton size="sm" label={en ? 'Edit' : 'Επεξεργασία'} onClick={() => onDialog({ type: 'step', initial: { ...row } })}><Pencil size={14} /></IconButton>}</td>
        </>} />
    </section>
  </div>
}

export function SettingsDialog({ state, organizationId, onClose, onSaved }: { state: Pick<KitchenScreenState, 'settings'>, organizationId: string | null | undefined, onClose: () => void, onSaved: () => unknown }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const [draft, setDraft] = useState<Partial<KitchenSettings>>(() => ({ ...state.settings }))
  const [saving, setSaving] = useState(false)
  const set = (next: Partial<KitchenSettings>) => setDraft(current => ({ ...current, ...next }))
  async function save() {
    setSaving(true)
    try { await saveSettings(organizationId, draft); notify(en ? 'Saved.' : 'Αποθηκεύτηκε.', 'success'); await onSaved(); onClose() } catch (error) { console.error(error); notify(kitchenErrorMessage(error, language), 'error') } finally { setSaving(false) }
  }
  return <ObserverDialog title={en ? 'HACCP plan review' : 'Ανασκόπηση σχεδίου HACCP'} onClose={onClose} footer={<DialogActions onSave={save} disabled={saving} />}>
    <FormGrid columns={3}>
      <ManualDateField label={en ? 'Last review' : 'Τελευταία ανασκόπηση'} value={draft.haccpLastReviewOn || ''} onChange={value => set({ haccpLastReviewOn: value })} optional />
      <Field label={en ? 'Review every (months)' : 'Ανασκόπηση κάθε (μήνες)'}><input inputMode="numeric" value={draft.haccpReviewMonths ?? 12} onChange={e => set({ haccpReviewMonths: e.target.value.replace(/\D/g, '') })} /></Field>
      <Field label={en ? 'Expiry warning (days)' : 'Ειδοποίηση λήξης (ημέρες)'}><input inputMode="numeric" value={draft.expiryWarningDays ?? 2} onChange={e => set({ expiryWarningDays: e.target.value.replace(/\D/g, '') })} /></Field>
      <Field label={en ? 'Recall drill every (months)' : 'Άσκηση ανάκλησης κάθε (μήνες)'}><input inputMode="numeric" value={draft.recallDrillMonths ?? 12} onChange={e => set({ recallDrillMonths: e.target.value.replace(/\D/g, '') })} /></Field>
    </FormGrid>
    <Field label={en ? 'HACCP team' : 'Ομάδα HACCP'}><textarea rows={2} value={draft.haccpTeam || ''} onChange={e => set({ haccpTeam: e.target.value })} /></Field>
    <Field label={en ? 'Notes' : 'Σημειώσεις'}><textarea rows={2} value={draft.notes || ''} onChange={e => set({ notes: e.target.value })} /></Field>
  </ObserverDialog>
}

// Sign-off and reopening, shared by the page and the day record.
export function useSignOff(organizationId: string | null | undefined, reload: () => unknown) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { confirm, notify } = useFeedback()
  const actor = useKitchenActor()
  const sign = async (table: string, row: { id: string, productionDate?: string, productName?: string }) => {
    const notes = await confirm({ title: en ? 'Sign-off' : 'Επαλήθευση', message: table === 'kitchen_productions' ? (en ? `You confirm that the records of ${fmtDay(row.productionDate)} were reviewed. The day is locked until reopened.` : `Επιβεβαιώνετε ότι ελέγξατε τις καταγραφές της ${fmtDay(row.productionDate)}. Η ημέρα κλειδώνει ώσπου να ανοίξει ξανά.`) : (en ? `You confirm the defrosting of ${row.productName}. The line is locked until reopened.` : `Επιβεβαιώνετε την απόψυξη «${row.productName}». Η γραμμή κλειδώνει ώσπου να ανοίξει ξανά.`),
      confirmLabel: en ? 'Sign off' : 'Επαλήθευση', input: { label: en ? 'Remarks (optional)' : 'Παρατηρήσεις (προαιρετικά)' } })
    if (notes === false) return
    try { await signOff(organizationId, table, row.id, { actor, notes: typeof notes === 'string' ? notes : '' }); notify(en ? 'Signed off.' : 'Επαληθεύτηκε.', 'success'); await reload() } catch (error) { console.error(error); notify(kitchenErrorMessage(error, language), 'error') }
  }
  const reopenRow = async (table: string, row: { id: string }) => {
    const reason = await confirm({ title: en ? 'Reopen' : 'Άνοιγμα ξανά', message: en ? 'The sign-off is removed and the record can be changed. Give the reason.' : 'Η επαλήθευση αφαιρείται και η εγγραφή μπορεί να αλλάξει. Γράψτε την αιτία.', confirmLabel: en ? 'Reopen' : 'Άνοιγμα', input: { label: en ? 'Reason *' : 'Αιτία *', required: true } })
    if (!reason) return
    try { await reopen(organizationId, table, row.id, reason as string); notify(en ? 'Reopened.' : 'Άνοιξε ξανά.', 'success'); await reload() } catch (error) { console.error(error); notify(kitchenErrorMessage(error, language), 'error') }
  }
  return { sign, reopenRow }
}

