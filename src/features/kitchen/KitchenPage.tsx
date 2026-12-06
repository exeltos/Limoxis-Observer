import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Blend, CalendarClock, ChefHat, ClipboardList, LayoutDashboard, Package, Scale, ShieldAlert, ShieldCheck, Siren, Snowflake, Truck, Utensils } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { Button } from '../../design-system/Button'
import { ModeSwitch } from '../../design-system/ModeSwitch'
import { CanonicalTabs } from '../../design-system/CanonicalTabs'
import { ExportMenu } from '../../design-system/ExportMenu'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { reportExports } from '../../core/export/reportDocument'
import { useKitchen, useKitchenAccess, type KitchenDialog, type KitchenFilterProps, type KitchenFilters } from './KitchenShared'
import { HaccpPanel, OverviewPanel, PlanPanel, ReceiptsPanel, SettingsDialog, StockPanel, TraceDialog, VerificationPanel } from './KitchenPanels'
import { DefrostListPanel, PureeingListPanel, defrostListRows, pureeingListRows } from './KitchenProductionLists'
import { OrderDialog, OrdersPanel, orderListRows } from './KitchenOrders'
import { SENT_VIA, orderStageLabel } from './kitchenOrders'
import { newOrder } from './kitchenOrders'
import { DefrostDialog, LimitsDialog, MenuDialog, ProductDialog, ProductionDialog, PureeingDialog, ReceiptDialog, StepDialog, ThermalDialog, UsageDialog, WriteoffDialog } from './KitchenDialogs'
import { KITCHEN_PRIMARY_ACTION, addDays, categoryLabel, unitLabel, verificationQueue, newProduction, newReceipt, overview, productionForDay, resolveKitchenLocation, stockRows, todayKey } from './kitchenModel'
import { dailyHaccpDocument, exportKitchenList, haccpPlanDocument, kitchenListExport, receiptsLogDocument, weeklyMenuDocument } from './kitchenReports'
import { registryMenu } from '../../core/export/registryExports'
import { RecallDialog, RecallPanel } from './KitchenRecall'
import { LiveRecallDialog, LiveRecallPanel, RecallPlanDialog } from './KitchenLiveRecall'
import { newRecall, openRecalls } from './kitchenLiveRecallModel'
import { KitchenLegislationPanel, filterFoodLegislation, foodLegislationExport, useFoodLegislation } from './KitchenLegislation'
import { drillSubject, newRecallDrill, recallSummary } from './kitchenRecallModel'
import type { KitchenListRow, KitchenRecall, KitchenRecallDrill, KitchenReceipt, KitchenScreenState, KitchenStockRow } from './kitchenTypes'

const initialFilters = () => ({
  receipts: { query: '', result: 'all', supplier: 'all', limits: 'all', from: '', to: '' },
  orders: { query: '', stage: 'all', supplier: 'all' },
  stock: { query: '', show: 'in', storage: 'all', category: 'all', supplier: 'all' },
  plan: { query: '', when: 'all', from: '', to: '' },
  legislation: { query: '', state: 'all', kind: 'all' },
  defrosting: { query: '', from: '', to: '', limits: 'all' },
  pureeing: { query: '', from: '', to: '', limits: 'all', group: 'day' },
  verification: { query: '', range: '30' },
  recall: { query: '', result: 'all', scenario: 'all' },
  recalls: { query: '', status: 'all' },
})

// Κουζίνα (HACCP): the production day is the hub, the receipt the stock entry point.
export function KitchenPage() {
  const { language } = useLanguage()
  const en = language === 'en'
  const navigate = useNavigate()
  const { notify } = useFeedback()
  const [params, setParams] = useSearchParams()
  // The tab and its view; an address of the old eleven tabs (?tab=thermal, ?tab=recall…) is rewritten to its new place.
  const { tab, view } = resolveKitchenLocation(params.get('tab'), params.get('view'))
  const setLocation = (next: string, nextView: string | null | undefined = '') => setParams(current => { const copy = new URLSearchParams(current); copy.set('tab', next); if (nextView) copy.set('view', nextView); else copy.delete('view'); return copy }, { replace: true })
  const setTab = (next: string) => setLocation(next, resolveKitchenLocation(next).view)
  const wantsRewrite = params.get('tab') !== tab || (view || '') !== (params.get('view') || '')
  useEffect(() => { if (params.get('tab') && wantsRewrite) setLocation(tab, view) }, [wantsRewrite, tab, view]) // eslint-disable-line react-hooks/exhaustive-deps
  const access = useKitchenAccess()
  const { state, loading, reload, organizationId, showSince } = useKitchen()
  const foodLegislation = useFoodLegislation(organizationId, tab === 'haccp' && view === 'legislation')
  const [filters, setAllFilters] = useState<Record<string, KitchenFilters>>(initialFilters)
  // The lists show the loaded window; a «From» date (or a longer verification period) before it reads further back.
  const today = todayKey()
  const wantSince = useMemo(() => (filters.verification.range === 'all' ? null : [addDays(today, -Number(filters.verification.range || 30)), ...['receipts', 'plan'].map(key => filters[key].from)].filter(Boolean).sort()[0]), [filters, today])
  useEffect(() => { showSince(wantSince) }, [wantSince, showSince])
  const filtersFor = (key: string): FilterPair => [filters[key], updater => setAllFilters(current => ({ ...current, [key]: typeof updater === 'function' ? updater(current[key]) : updater }))]
  const [dialog, setDialog] = useState<KitchenDialog | null>(null)
  const [trace, setTrace] = useState<string | null>(null)
  const [recallDraft, setRecall] = useState<KitchenRecallDrill | null>(null)
  const [liveRecall, setLiveRecall] = useState<KitchenRecall | null>(null)
  // An address of the old Recall / Verification tabs scrolls to its section of the shared tab.
    const stock = useMemo(() => (state ? stockRows(state, today) : []), [state, today])
  const summary = useMemo(() => (state ? overview(state, today) : null), [state, today])
  const dishes = useMemo(() => (state ? [...new Set([...state.thermal.map(row => row.dishName), ...state.productions.flatMap(row => (row.meals || []).map(meal => meal.dish))].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'el')).slice(0, 400) : []), [state])
  const openDay = (id: string) => navigate(`/kitchen/days/${id}`)
  const blocked = () => notify(en ? 'Allow pop-ups to print.' : 'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.', 'error')

  if (!state) return <Page fill title={en ? 'Kitchen' : 'Κουζίνα'}><div className="inline-empty">{loading ? (en ? 'Loading…' : 'Φόρτωση…') : (en ? 'The kitchen could not be loaded.' : 'Δεν ήταν δυνατή η φόρτωση της κουζίνας.')}</div></Page>

  // One export control per page: what the tab shows.
  const todayProduction = productionForDay(state, today) || [...state.productions].filter(item => item.productionDate <= today).sort((a, b) => b.productionDate.localeCompare(a.productionDate))[0]
  const [receiptFilters] = filtersFor('receipts')
  const receiptsInView = state.receipts.filter(row => (!receiptFilters.from || row.receivedOn >= receiptFilters.from) && (!receiptFilters.to || row.receivedOn <= receiptFilters.to)).sort((a, b) => String(a.receivedOn).localeCompare(String(b.receivedOn)))
  const logFrom = receiptFilters.from || addDays(today, -30), logTo = receiptFilters.to || today
  const productRows = () => state.products.map(item => ({ ...item, supplierName: state.suppliers.find(s => s.id === item.supplierId)?.name || '', categoryLabel: categoryLabel(item.category, language) }))
    .sort((a, b) => (a.supplierName ? 0 : 1) - (b.supplierName ? 0 : 1) || a.supplierName.localeCompare(b.supplierName, 'el') || a.name.localeCompare(b.name, 'el'))
  // A kitchen list: print, PDF and Excel from the same rows (rowsOf is read on click).
  const kitchenListMenu = (kind: string, rowsOf: () => KitchenListRow[], title: string) => registryMenu(() => kitchenListExport(kind, rowsOf(), language), { language, kind: en ? 'Kitchen' : 'Κουζίνα', title: `${en ? 'Kitchen' : 'Κουζίνα'} · ${title}`, onBlocked: blocked })
  const dayDocument = todayProduction ? reportExports(() => dailyHaccpDocument(state, todayProduction, { language }), { word: true, onBlocked: blocked }) : {}
  const exportsFor: Record<string, ComponentProps<typeof ExportMenu>> = {
    today: dayDocument,
    // The period lists of the records (heat, defrosting, pureeing, materials in use) are Excel files here: they are recorded in the production day.
    // The lists print what they show: their filters (owner 29/11/2026, phase C).
    production: view === 'defrosting' ? kitchenListMenu('defrosting', () => defrostListRows(state, filters.defrosting, language), en ? 'Defrosting' : 'Αποψύξεις')
      : view === 'pureeing' ? kitchenListMenu('pureeing', () => pureeingListRows(state, filters.pureeing, language), en ? 'Pureeing' : 'Πολτοποιήσεις')
      : view === 'menus' ? reportExports(() => weeklyMenuDocument(state.menus, { language }), { word: true, onBlocked: blocked }) : { ...dayDocument, items: [
      ...([
        ['thermal', en ? 'Heat treatments' : 'Θερμικές επεξεργασίες', () => state.thermal],
        ['defrosting', en ? 'Defrosting' : 'Αποψύξεις', () => state.defrosting],
        ['pureeing', en ? 'Pureeing' : 'Πολτοποιήσεις', () => state.pureeing],
        ['usage', en ? 'Materials in use' : 'Υλικά σε χρήση', () => state.usage.map(row => ({ ...row, batch: stock.find(item => item.receiptItemId === row.receiptItemId) }))],
      ] as [string, string, () => KitchenListRow[]][]).flatMap(([kind, label, rowsOf]) => [
        { id: `p-${kind}`, kind: 'print', label: `${en ? 'Print' : 'Εκτύπωση'} · ${label}`, onClick: () => kitchenListMenu(kind, rowsOf, label).onPrint() },
        { id: `x-${kind}`, kind: 'excel', label: `Excel · ${label}`, onClick: () => exportKitchenList(kind, rowsOf(), language) },
      ]),
    ] },
    receipts: view === 'orders' ? kitchenListMenu('orders', () => orderListRows(state, filters.orders).map(row => ({ code: row.code, orderedOn: row.orderedOn, supplierName: row.supplierName, expectedOn: row.expectedOn || '', notes: row.notes || '', stageLabel: orderStageLabel(row.progress.stage, language),
      sentText: row.sentAt ? [SENT_VIA[row.sentVia || '']?.[en ? 1 : 0], row.sentByName, String(row.sentAt).slice(0, 10)].filter(Boolean).join(' · ') : '',
      linesText: (row.items || []).map(line => `${line.productName} ${line.quantity ?? ''} ${unitLabel(String(line.unit || ''), language)}`.trim()).join('; ') })), en ? 'Orders' : 'Παραγγελίες') : { ...reportExports(() => receiptsLogDocument(receiptsInView.filter(row => row.receivedOn >= logFrom && row.receivedOn <= logTo), { from: logFrom, to: logTo, language }), { onBlocked: blocked }), onExcel: () => exportKitchenList('receipts', receiptsInView, language) },
    storage: view === 'products' ? kitchenListMenu('products', productRows, en ? 'Products' : 'Προϊόντα') : kitchenListMenu('stock', () => stock, en ? 'Stock' : 'Απόθεμα'),
    safety: view === 'verification' ? kitchenListMenu('verification', () => verificationQueue(state, { today, since: filters.verification.range === 'all' ? '' : addDays(today, -Number(filters.verification.range || 30)) }).map(row => ({
      productionDate: row.production.productionDate, outCount: row.outOfLimits, pendingDefrosts: row.pendingDefrosts,
      recordsText: [`${row.receipts.length} ${en ? 'receipts' : 'παραλαβές'}`, `${row.usage.length} ${en ? 'materials' : 'α΄ ύλες'}`, `${row.thermal.length} ${en ? 'heat' : 'ζέστη'}`, `${row.pureeing.length} ${en ? 'pureeing' : 'πολτοποιήσεις'}`, `${row.defrosting.length} ${en ? 'defrosts' : 'αποψύξεις'}`].join(' · '),
      verifiedText: en ? 'Pending' : 'Εκκρεμεί' })), en ? 'Days to verify' : 'Ημέρες προς επαλήθευση')
      : view === 'recalls' ? kitchenListMenu('recalls', () => (state.recalls || []).map(row => ({ ...row, subject: drillSubject(row, state, language) })), en ? 'Recalls' : 'Ανακλήσεις')
      : kitchenListMenu('recall', () => (state.recallDrills || []).map(row => ({ ...row, subject: drillSubject(row, state, language) })), en ? 'Recall drills' : 'Ασκήσεις ανάκλησης'),
    haccp: view === 'legislation' ? registryMenu(() => foodLegislationExport(filterFoodLegislation(foodLegislation.entries, filters.legislation.query, filters.legislation.state, language, filters.legislation.kind), language), { language, kind: en ? 'Kitchen' : 'Κουζίνα', title: `${en ? 'Kitchen' : 'Κουζίνα'} · ${en ? 'Legislation' : 'Νομοθεσία'}`, onBlocked: blocked })
      : reportExports(() => haccpPlanDocument(state, { language }), { word: true, onBlocked: blocked }),
  }
  const exportProps = exportsFor[tab] || {}
  // One button per action: Export, and the one primary action of the tab.
  const primary = access.canRecord ? (tab === 'receipts' && view === 'orders' ? 'order' : tab === 'safety' && view === 'recalls' ? 'liveRecall' : KITCHEN_PRIMARY_ACTION[tab]) : null
  const primaryButton = ({
    production: <Button onClick={() => (summary!.production ? openDay(summary!.production.id) : setDialog({ type: 'production', initial: newProduction(today) }))}><ChefHat size={15} />{summary!.production ? (en ? 'Today\'s production' : 'Σημερινή παραγωγή') : (en ? 'Open today' : 'Άνοιγμα ημέρας')}</Button>,
    day: <Button onClick={() => setDialog({ type: 'production', initial: newProduction(today) })}><ChefHat size={15} />{en ? 'New day' : 'Νέα ημέρα'}</Button>,
    order: <Button onClick={() => setDialog({ type: 'order', initial: null })}><ClipboardList size={15} />{en ? 'New order' : 'Νέα παραγγελία'}</Button>,
    receipt: <Button onClick={() => setDialog({ type: 'receipt', initial: newReceipt() })}><Truck size={15} />{en ? 'Receipt' : 'Παραλαβή'}</Button>,
    drill: <Button onClick={() => setRecall(newRecallDrill())}><Siren size={15} />{en ? 'New drill' : 'Νέα άσκηση'}</Button>,
    liveRecall: <Button onClick={() => setLiveRecall(newRecall(state.settings, language))}><ShieldAlert size={15} />{en ? 'New recall' : 'Νέα ανάκληση'}</Button>,
  } as Record<string, ReactNode>)[primary as string]
  const actions = <div className="row-actions">
    {Object.keys(exportProps).length > 0 && <ExportMenu {...exportProps} />}
    {primaryButton}
  </div>

  const recall = recallSummary(state, today)
  const openRecallCount = openRecalls(state).length
  const tabs = [
    { value: 'today', label: en ? 'Today' : 'Σήμερα', icon: LayoutDashboard },
    { value: 'receipts', label: en ? 'Orders & receipts' : 'Παραγγελίες & Παραλαβές', icon: Truck },
    { value: 'storage', label: en ? 'Storage' : 'Αποθήκη', icon: Package, count: summary!.expiring.filter(row => row.expired).length, countTitle: en ? 'Expired batches in stock: {n}' : 'Παρτίδες σε απόθεμα που έληξαν: {n}' },
    { value: 'production', label: en ? 'Production' : 'Παραγωγή', icon: CalendarClock },
    { value: 'safety', label: en ? 'Verification & recall' : 'Επαλήθευση & Ανάκληση', icon: ShieldCheck, count: summary!.toVerify + (recall.overdue ? 1 : 0) + openRecallCount, countTitle: `${en ? 'To act on: {n}' : 'Προς ενέργεια: {n}'} (${[summary!.toVerify ? (en ? `production days to verify ${summary!.toVerify}` : `ημέρες παραγωγής προς επαλήθευση ${summary!.toVerify}`) : '', openRecallCount ? (en ? `open recalls ${openRecallCount}` : `ανοιχτές ανακλήσεις ${openRecallCount}`) : '', recall.overdue ? (en ? 'overdue recall drill' : 'άσκηση ανάκλησης που καθυστερεί') : ''].filter(Boolean).join(', ')})` },
    { value: 'haccp', label: en ? 'HACCP plan' : 'Σχέδιο HACCP', icon: ClipboardList },
  ]
  // One row of views under a tab (no switch inside a switch).
  const viewSwitch = (owner: string, options: { value: string, label: string, icon: typeof Package }[]) => <ModeSwitch ariaLabel={en ? 'View' : 'Προβολή'} value={view || options[0].value} onChange={value => setLocation(owner, value)} options={options} />
  const receiptsSwitch = viewSwitch('receipts', [{ value: 'orders', label: en ? 'Orders' : 'Παραγγελίες', icon: ClipboardList }, { value: 'receipts', label: en ? 'Receipts' : 'Παραλαβές', icon: Truck }])
  const storageSwitch = viewSwitch('storage', [{ value: 'stock', label: en ? 'Stock' : 'Απόθεμα', icon: Package }, { value: 'products', label: en ? 'Products' : 'Προϊόντα', icon: ClipboardList }])
  const productionSwitch = viewSwitch('production', [{ value: 'days', label: en ? 'Days' : 'Ημέρες', icon: ChefHat }, { value: 'defrosting', label: en ? 'Defrosting' : 'Αποψύξεις', icon: Snowflake }, { value: 'pureeing', label: en ? 'Pureeing' : 'Πολτοποιήσεις', icon: Blend }, { value: 'menus', label: en ? 'Menus' : 'Μενού', icon: Utensils }])
  const safetySwitch = viewSwitch('safety', [{ value: 'verification', label: en ? 'Days to verify' : 'Προς επαλήθευση', icon: ShieldCheck }, { value: 'recalls', label: en ? 'Recalls' : 'Ανακλήσεις', icon: ShieldAlert }, { value: 'recall', label: en ? 'Recall drills' : 'Ασκήσεις ανάκλησης', icon: Siren }])
  const haccpSwitch = viewSwitch('haccp', [{ value: 'plan', label: en ? 'Plan' : 'Σχέδιο', icon: ClipboardList }, { value: 'legislation', label: en ? 'Legislation' : 'Νομοθεσία', icon: Scale }])
  const props = { state, access, reload, organizationId, onDialog: setDialog, onOpenDay: openDay, onTrace: setTrace, onRecall: setRecall, onLiveRecall: setLiveRecall, stock }
  return <Page fill className="registry-fill-page kitchen-page" title={en ? 'Kitchen' : 'Κουζίνα'} subtitle={en ? 'HACCP food safety: receipts and stock, the production day, critical limits, verification and traceability.' : 'Ασφάλεια τροφίμων HACCP: παραλαβές και απόθεμα, ημέρα παραγωγής, κρίσιμα όρια, επαλήθευση και ιχνηλασιμότητα.'} actions={actions}>
    <CanonicalTabs items={tabs} value={tab} onChange={setTab} ariaLabel={en ? 'Kitchen' : 'Κουζίνα'} />
    <section className={`surface registry-workspace workspace-column workspace-fill kitchen-workspace kitchen-tab-${tab}`}>
      {tab === 'today' && <OverviewPanel {...props} summary={summary!} onTab={setTab} onStockAttention={() => { setAllFilters(current => ({ ...current, stock: { ...current.stock, show: 'attention' } })); setLocation('storage', 'stock') }} />}
      {tab === 'receipts' && (view === 'orders' ? <OrdersPanel {...props} {...pair(filtersFor('orders'))} switcher={receiptsSwitch} /> : <ReceiptsPanel {...props} {...pair(filtersFor('receipts'))} switcher={receiptsSwitch} />)}
      {tab === 'storage' && <StockPanel {...props} {...pair(filtersFor('stock'))} view={view} switcher={storageSwitch} />}
      {tab === 'production' && (view === 'defrosting' ? <DefrostListPanel {...props} {...pair(filtersFor('defrosting'))} switcher={productionSwitch} />
        : view === 'pureeing' ? <PureeingListPanel {...props} {...pair(filtersFor('pureeing'))} switcher={productionSwitch} />
        : <PlanPanel {...props} {...pair(filtersFor('plan'))} view={view} switcher={productionSwitch} />)}
      {tab === 'safety' && (view === 'recalls' ? <LiveRecallPanel state={state} {...pair(filtersFor('recalls'))} onOpen={setLiveRecall} switcher={safetySwitch} />
        : view === 'recall'
        ? <RecallPanel {...props} {...pair(filtersFor('recall'))} switcher={safetySwitch} />
        : <VerificationPanel {...props} {...pair(filtersFor('verification'))} switcher={safetySwitch} />)}
      {tab === 'haccp' && (view === 'legislation'
        ? <KitchenLegislationPanel entries={foodLegislation.entries} loading={foodLegislation.loading} query={filters.legislation.query} state={filters.legislation.state} kind={filters.legislation.kind} onFilters={next => setAllFilters(current => ({ ...current, legislation: { ...current.legislation, ...next } }))} onOpen={id => navigate(`/kitchen/legislation/${id}`)} switcher={haccpSwitch} />
        : <><div className="kitchen-view-bar">{haccpSwitch}</div><HaccpPanel {...props} /></>)}
    </section>
    <KitchenDialogHost dialog={dialog} setDialog={setDialog} state={state} stock={stock} dishes={dishes} organizationId={organizationId} reload={reload} onOpenDay={openDay} />
    {trace && <TraceDialog state={state} organizationId={organizationId} receiptItemId={trace} onClose={() => setTrace(null)} />}
    {recallDraft && <RecallDialog key={recallDraft.id || 'new'} state={state} organizationId={organizationId} access={access} initial={recallDraft} onClose={() => setRecall(null)} onSaved={reload} onRealRecall={init => { setRecall(null); setLiveRecall(newRecall(state.settings, language, new Date(), init)) }} />}
    {liveRecall && <LiveRecallDialog key={liveRecall.id || 'new'} state={state} organizationId={organizationId} access={access} initial={liveRecall} onClose={() => setLiveRecall(null)} onSaved={reload} />}
  </Page>
}

type FilterPair = [KitchenFilters, KitchenFilterProps['setFilters']]
const pair = ([filters, setFilters]: FilterPair) => ({ filters, setFilters })

// The dialogs of the kitchen, shared by the page and the records.
interface KitchenDialogHostProps { dialog: KitchenDialog | null; setDialog: (dialog: KitchenDialog | null) => void; state: KitchenScreenState; stock: KitchenStockRow[]; dishes: string[]; organizationId: string | null; reload: () => Promise<unknown>; onOpenDay?: (id: string) => void }
export function KitchenDialogHost({ dialog, setDialog, state, stock, dishes, organizationId, reload, onOpenDay }: KitchenDialogHostProps) {
  const access = useKitchenAccess()
  if (!dialog) return null
  const close = () => setDialog(null)
  const common = { state, organizationId, onClose: close, onSaved: reload }
  switch (dialog.type) {
    case 'receipt': return <ReceiptDialog {...common} initial={dialog.initial} />
    case 'order': return <OrderDialog {...common} initial={dialog.initial || newOrder()} canRecord={access.canRecord} canManage={access.canManage} onReceive={receipt => setDialog({ type: 'receipt', initial: receipt as KitchenReceipt })} />
    case 'thermal': return <ThermalDialog {...common} initial={dialog.initial} dishes={dishes} />
    case 'defrost': return <DefrostDialog {...common} initial={dialog.initial} stock={stock} />
    case 'pureeing': return <PureeingDialog {...common} initial={dialog.initial} dishes={dishes} />
    case 'usage': return <UsageDialog {...common} initial={dialog.initial} stock={stock} dishes={dishes} />
    case 'writeoff': return <WriteoffDialog {...common} batch={dialog.batch} />
    case 'product': return <ProductDialog {...common} initial={dialog.initial} />
    case 'menu': return <MenuDialog {...common} initial={dialog.initial} />
    case 'limits': return <LimitsDialog {...common} />
    case 'step': return <StepDialog {...common} initial={dialog.initial} />
    case 'settings': return <SettingsDialog {...common} />
    case 'recallPlan': return <RecallPlanDialog {...common} />
    case 'production': return <ProductionDialog {...common} initial={dialog.initial} onSaved={async (id?: string) => { close(); await reload(); if (id && onOpenDay) onOpenDay(id) }} />
    default: return null
  }
}
