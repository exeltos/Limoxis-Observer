import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Pencil, Plus, Trash2, Undo2 } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { IconButton } from '../../design-system/IconButton'
import { SignalBadge } from '../../design-system/StatusBadge'
import { SectionHeader } from '../../design-system/SectionHeader'
import { RegistryTable } from '../../design-system/RegistryTable'
import { RecordDetailsGrid } from '../../design-system/RecordDetailsGrid'
import { FilterSelect } from '../../design-system/FilterBar'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { ExportMenu } from '../../design-system/ExportMenu'
import { FormGrid } from '../../design-system/FormCard'
import { Field } from '../../design-system/Field'
import { ChoiceField } from '../../design-system/ChoiceField'
import { CheckboxField } from '../../design-system/CheckboxField'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { reportExports } from '../../core/export/reportDocument'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { KitchenList, matches, useKitchenActor, useKitchenTrace, type KitchenAccess, type KitchenFilterProps } from './KitchenShared'
import { RecallTraceSections } from './KitchenRecall'
import { fmtQty, options, stockRows, unitLabel } from './kitchenModel'
import { drillSubject, recallTrace } from './kitchenRecallModel'
import { LIVE_RECALL_SCENARIOS, RECALL_OUTCOMES, RECALL_SOURCES, liveRecallProblems, noticeProgress, recallFindings, recallOutcomeLabel, recallPlan, recallSourceLabel } from './kitchenLiveRecallModel'
import { kitchenErrorMessage, removeEntry, saveRecall, saveSettings, saveWriteoff } from './kitchenService'
import { liveRecallDocument, recallNoticeDocument } from './kitchenReports'
import type { KitchenRecall, KitchenRecallBatch, KitchenRecallContact, KitchenRecallNotice, KitchenScreenState, KitchenSettings, KitchenState } from './kitchenTypes'

const fmtDay = (value: unknown) => { if (!value) return '—'; const [y, m, d] = String(value).slice(0, 10).split('-'); return `${d}/${m}/${y}` }
const stamp = (value: string | null | undefined, en: boolean) => { if (!value) return ''; const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(en ? 'en-GB' : 'el-GR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d) }
const selectText = (en: boolean) => ({ emptyLabel: en ? 'No match' : 'Δεν βρέθηκε', clearLabel: en ? 'Clear' : 'Καθαρισμός' })
const qty = (value: unknown, unit: string, language: string) => `${fmtQty(value, language)}${unit && unit !== 'mixed' ? ` ${unitLabel(unit, language)}` : ''}`

// --- The written plan (HACCP plan tab) ------------------------------------------------------------

// «Σχέδιο ανάκλησης» under the HACCP plan: lead, deputy, team, when a recall starts, the steps and the contacts.
// Until the kitchen writes its own, the suggested plan shows, marked as such.
export function RecallPlanSection({ state, canManage, onEdit }: { state: Pick<KitchenScreenState, 'settings'>, canManage: boolean, onEdit: () => void }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const plan = recallPlan(state.settings, language)
  const suggested = <SignalBadge tone="neutral">{en ? 'Suggested' : 'Προτεινόμενο'}</SignalBadge>
  return <section className="kitchen-card kitchen-card-wide kitchen-recall-plan">
    <SectionHeader title={en ? 'Recall plan' : 'Σχέδιο ανάκλησης'} subtitle={en ? 'Who does what when a food must be withdrawn, and whom the kitchen informs.' : 'Ποιος κάνει τι όταν ένα τρόφιμο πρέπει να αποσυρθεί και ποιους ενημερώνει η κουζίνα.'}
      actions={canManage && <IconButton label={en ? 'Edit' : 'Επεξεργασία'} onClick={onEdit}><Pencil size={15} /></IconButton>} />
    <RecordDetailsGrid fields={[{ label: en ? 'Recall lead' : 'Υπεύθυνος ανάκλησης', value: plan.lead || '—' }, { label: en ? 'Deputy' : 'Αναπληρωτής', value: plan.deputy || '—' }, { label: en ? 'Recall team' : 'Ομάδα ανάκλησης', value: plan.team || '—' }]} />
    <div className="kitchen-recall-plan-columns">
      <div><h3>{en ? 'When a recall starts' : 'Πότε ξεκινά μια ανάκληση'} {plan.suggestedTriggers && suggested}</h3><ul>{plan.triggers.map(item => <li key={item}>{item}</li>)}</ul></div>
      <div><h3>{en ? 'Steps' : 'Βήματα'} {plan.suggestedSteps && suggested}</h3><ol>{plan.steps.map(item => <li key={item}>{item}</li>)}</ol></div>
    </div>
    <h3>{en ? 'Contacts' : 'Επαφές'} {plan.suggestedContacts && suggested}</h3>
    <RegistryTable className="kitchen-table" rows={plan.contacts} rowKey={(row, index) => `${row.role}-${index}`} columns={[{ key: 'role', label: en ? 'Role' : 'Ρόλος' }, { key: 'name', label: en ? 'Name' : 'Όνομα' }, { key: 'phone', label: en ? 'Phone' : 'Τηλέφωνο' }, { key: 'email', label: 'Email' }]}
      renderRow={row => <><td><strong>{row.role || '—'}</strong></td><td>{row.name || '—'}</td><td className="nowrap-cell">{row.phone || '—'}</td><td>{row.email || '—'}</td></>} />
    <p className="kitchen-muted">{en ? 'The supplier of each batch comes from the supplier list.' : 'Ο προμηθευτής κάθε παρτίδας έρχεται από τη λίστα προμηθευτών.'}</p>
  </section>
}

// Editing the plan: the suggested text is filled in so the kitchen changes it rather than writes it from nothing.
export function RecallPlanDialog({ state, organizationId, onClose, onSaved }: { state: Pick<KitchenScreenState, 'settings'>, organizationId: string | null | undefined, onClose: () => void, onSaved: () => unknown }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const plan = recallPlan(state.settings, language)
  const [draft, setDraft] = useState<Partial<KitchenSettings>>(() => ({ ...state.settings, recallLead: plan.lead, recallDeputy: plan.deputy, recallTeam: plan.team, recallTriggers: plan.triggers.join('\n'), recallSteps: plan.steps.join('\n'), recallContacts: plan.contacts }))
  const [saving, setSaving] = useState(false)
  const set = (next: Partial<KitchenSettings>) => setDraft(current => ({ ...current, ...next }))
  const contacts = draft.recallContacts || []
  const setContact = (index: number, next: Partial<KitchenRecallContact>) => set({ recallContacts: contacts.map((item, i) => (i === index ? { ...item, ...next } : item)) })
  async function save() {
    setSaving(true)
    try { await saveSettings(organizationId, { ...draft, recallContacts: contacts.filter(item => String(item.role || item.name || item.phone || item.email).trim()) }); notify(en ? 'Saved.' : 'Αποθηκεύτηκε.', 'success'); await onSaved(); onClose() } catch (error) { console.error(error); notify(kitchenErrorMessage(error, language), 'error') } finally { setSaving(false) }
  }
  return <ObserverDialog width="wide" title={en ? 'Recall plan' : 'Σχέδιο ανάκλησης'} onClose={onClose} footer={<DialogActions onSave={save} disabled={saving} />}>
    <FormGrid columns={2}>
      <Field label={en ? 'Recall lead' : 'Υπεύθυνος ανάκλησης'}><input value={draft.recallLead || ''} onChange={e => set({ recallLead: e.target.value })} /></Field>
      <Field label={en ? 'Deputy' : 'Αναπληρωτής'}><input value={draft.recallDeputy || ''} onChange={e => set({ recallDeputy: e.target.value })} /></Field>
    </FormGrid>
    <Field label={en ? 'Recall team' : 'Ομάδα ανάκλησης'}><textarea rows={2} value={draft.recallTeam || ''} onChange={e => set({ recallTeam: e.target.value })} /></Field>
    <Field label={en ? 'When a recall starts' : 'Πότε ξεκινά μια ανάκληση'} hint={en ? 'One per line.' : 'Ένα ανά γραμμή.'}><textarea rows={4} value={draft.recallTriggers || ''} onChange={e => set({ recallTriggers: e.target.value })} /></Field>
    <Field label={en ? 'Steps' : 'Βήματα'} hint={en ? 'One per line, in order.' : 'Ένα ανά γραμμή, με τη σειρά.'}><textarea rows={7} value={draft.recallSteps || ''} onChange={e => set({ recallSteps: e.target.value })} /></Field>
    <SectionHeader title={en ? 'Contacts' : 'Επαφές'} actions={<Button variant="secondary" onClick={() => set({ recallContacts: [...contacts, { role: '', name: '', phone: '', email: '' }] })}><Plus size={15} />{en ? 'Contact' : 'Επαφή'}</Button>} />
    <div className="kitchen-recall-contacts">
      {contacts.map((item, index) => <div key={index} className="kitchen-recall-contact">
        <input aria-label={en ? 'Role' : 'Ρόλος'} placeholder={en ? 'Role' : 'Ρόλος'} value={item.role || ''} onChange={e => setContact(index, { role: e.target.value })} />
        <input aria-label={en ? 'Name' : 'Όνομα'} placeholder={en ? 'Name' : 'Όνομα'} value={item.name || ''} onChange={e => setContact(index, { name: e.target.value })} />
        <input aria-label={en ? 'Phone' : 'Τηλέφωνο'} placeholder={en ? 'Phone' : 'Τηλέφωνο'} inputMode="tel" value={item.phone || ''} onChange={e => setContact(index, { phone: e.target.value })} />
        <input aria-label="Email" placeholder="Email" inputMode="email" value={item.email || ''} onChange={e => setContact(index, { email: e.target.value })} />
        <IconButton size="sm" label={en ? 'Remove' : 'Αφαίρεση'} onClick={() => set({ recallContacts: contacts.filter((_, i) => i !== index) })}><Trash2 size={14} /></IconButton>
      </div>)}
    </div>
  </ObserverDialog>
}

// --- The list (Verification & recall › Recalls) ----------------------------------------------------

export function LiveRecallPanel({ state, filters, setFilters, onOpen, switcher = null }: { state: KitchenState, onOpen: (recall: KitchenRecall) => void } & KitchenFilterProps) {
  const { language } = useLanguage()
  const en = language === 'en'
  const set = (key: string, value: string) => setFilters(current => ({ ...current, [key]: value }))
  const rows = (state.recalls || []).map(row => ({ ...row, subject: drillSubject(row, state, language) }))
    .filter(row => (filters.status === 'all' || row.status === filters.status) && matches(filters.query, row.code, row.subject, row.reason, row.hazard, row.leadName))
    .sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open') || String(b.openedAt).localeCompare(String(a.openedAt)))
  return <KitchenList end={switcher} rows={rows} query={filters.query} onQueryChange={value => set('query', value)} placeholder={en ? 'Search code, product, reason…' : 'Αναζήτηση κωδικού, προϊόντος, αιτίας…'} activeFilters={filters.status !== 'all' ? 1 : 0}
    onClear={() => setFilters(current => ({ ...current, query: '', status: 'all' }))}
    filters={<FilterSelect label={en ? 'Status' : 'Κατάσταση'} value={filters.status} onChange={value => set('status', value)}><option value="all">{en ? 'All' : 'Όλες'}</option><option value="open">{en ? 'Open' : 'Ανοιχτές'}</option><option value="closed">{en ? 'Closed' : 'Κλειστές'}</option></FilterSelect>}
    columns={[{ key: 'code', label: en ? 'Recall' : 'Ανάκληση' }, { key: 'subject', label: en ? 'Product · batch' : 'Προϊόν · παρτίδα' }, { key: 'reason', label: en ? 'Reason' : 'Αιτία' }, { key: 'affected', label: en ? 'Affected' : 'Επηρεαζόμενα' }, { key: 'notices', label: en ? 'Notified' : 'Ειδοποιήσεις' }, { key: 'status', label: en ? 'Status' : 'Κατάσταση' }]}
    empty={!rows.length} emptyTitle={en ? 'No recalls' : 'Δεν υπάρχουν ανακλήσεις'} emptyText={en ? 'A recall starts from a supplier\'s lot or a product: its batches are held until it closes.' : 'Μια ανάκληση ξεκινά από παρτίδα προμηθευτή ή προϊόν· οι παρτίδες της μένουν σε δέσμευση ώσπου να κλείσει.'}
    rowProps={row => ({ className: 'registry-row-clickable', onClick: () => onOpen(row) })}
    renderRow={row => { const progress = noticeProgress(row); return <>
      <td className="nowrap-cell"><strong>{fmtDay(row.openedAt)}</strong><small>{row.code || '—'}</small></td>
      <td><strong>{row.subject}</strong><small>{recallSourceLabel(row.source, language)}</small></td>
      <td className="kitchen-text-cell">{row.reason || '—'}{row.hazard && <small>{row.hazard}</small>}</td>
      <td className="nowrap-cell">{row.affectedDays || 0} {en ? 'days' : 'ημέρες'} · {row.affectedPortions || 0} {en ? 'portions' : 'μερίδες'}</td>
      <td className="nowrap-cell">{progress.done}/{progress.total}</td>
      <td>{row.status === 'open' ? <SignalBadge tone="danger">{en ? 'Open · batches held' : 'Ανοιχτή · σε δέσμευση'}</SignalBadge> : <SignalBadge tone={RECALL_OUTCOMES.find(item => item.value === row.outcome)?.tone || 'neutral'}>{en ? 'Closed' : 'Έκλεισε'} · {recallOutcomeLabel(row.outcome, language)}</SignalBadge>}</td>
    </> }} />
}

// --- The recall ------------------------------------------------------------------------------------

// A real recall: what and why, the trace with the batches held, whom it notified and when, a log of actions,
// withdrawing what is left, and the outcome. A closed recall shows the trace as it was found.
export function LiveRecallDialog({ state: loaded, organizationId, access, initial, onClose, onSaved }: { state: KitchenState, organizationId: string | null | undefined, access: KitchenAccess, initial: KitchenRecall, onClose: () => void, onSaved?: () => unknown }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { confirm, notify } = useFeedback()
  const actor = useKitchenActor()
  const [draft, setDraft] = useState<KitchenRecall>(() => ({ ...initial, leadName: initial.leadName || actor.name, stockCounts: initial.stockCounts || {}, notifications: initial.notifications || [], log: initial.log || [] }))
  const [entry, setEntry] = useState('')
  const [saving, setSaving] = useState(false)
  const closed = draft.status === 'closed'
  const readOnly = closed || !access.canRecord
  const set = (next: Partial<KitchenRecall>) => setDraft(current => ({ ...current, ...next }))
  const { scenario, receiptItemId, productId, productName } = draft
  const subject = useMemo(() => {
    if (closed && draft.traceSnapshot?.batches) return null
    const next = scenario === 'supplier_lot' ? { receiptItemIds: receiptItemId ? [receiptItemId] : [] } : { productId: productId || '', productName: productId ? '' : productName || '' }
    return Object.values(next).some(value => (Array.isArray(value) ? value.length : value)) ? next : null
  }, [closed, draft.traceSnapshot, scenario, receiptItemId, productId, productName])
  const { state, ready } = useKitchenTrace(loaded, organizationId, subject)
  const live = useMemo(() => recallTrace(state, draft), [state, draft])
  const trace = closed && draft.traceSnapshot?.batches ? draft.traceSnapshot : live
  const stock = useMemo(() => stockRows(state), [state])
  const lots = stock.filter(row => row.receiptItemId).sort((a, b) => String(b.receivedOn).localeCompare(String(a.receivedOn)))
  const blocked = () => notify(en ? 'Allow pop-ups to print.' : 'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.', 'error')
  const supplier = (state.suppliers || []).find(item => item.name && item.name === trace.batches[0]?.supplierName)
  const report = reportExports(() => liveRecallDocument(draft, trace, { language }), { word: true, onBlocked: blocked })
  const notice = reportExports(() => recallNoticeDocument(draft, trace, { language }), { word: true, onBlocked: blocked })
  const exportItems = [
    { id: 'report-print', kind: 'print', label: en ? 'Print · recall report' : 'Εκτύπωση · αναφορά ανάκλησης', onClick: report.onPrint },
    { id: 'report-pdf', kind: 'pdf', label: en ? 'PDF · recall report' : 'PDF · αναφορά ανάκλησης', onClick: report.onPdf },
    { id: 'report-word', kind: 'word', label: en ? 'Word · recall report' : 'Word · αναφορά ανάκλησης', onClick: report.onWord },
    { id: 'notice-print', kind: 'print', label: en ? 'Print · notice (EFET, supplier)' : 'Εκτύπωση · ενημέρωση (ΕΦΕΤ, προμηθευτής)', onClick: notice.onPrint },
    { id: 'notice-word', kind: 'word', label: en ? 'Word · notice (EFET, supplier)' : 'Word · ενημέρωση (ΕΦΕΤ, προμηθευτής)', onClick: notice.onWord },
  ]
  const notices = draft.notifications || []
  const setNotice = (index: number, next: Partial<KitchenRecallNotice>) => set({ notifications: notices.map((item, i) => (i === index ? { ...item, ...next } : item)) })
  const addLog = (text: string) => setDraft(current => ({ ...current, log: [...(current.log || []), { at: new Date().toISOString(), text, byName: actor.name }] }))

  async function save(closing: boolean) {
    const problems = liveRecallProblems(draft, language, { closing })
    if (problems.length) { notify(`${en ? 'Missing' : 'Λείπει'}: ${problems.join(', ')}`, 'error'); return }
    if (closing && !await confirm({ title: en ? 'Close the recall' : 'Κλείσιμο ανάκλησης', message: en ? 'The batches are no longer held and the recall is kept as it is now.' : 'Οι παρτίδες βγαίνουν από τη δέσμευση και η ανάκληση κρατιέται όπως είναι τώρα.', confirmLabel: en ? 'Close' : 'Κλείσιμο' })) return
    const next: KitchenRecall = { ...draft, ...(closing ? { status: 'closed', closedAt: new Date().toISOString() } : {}) }
    setSaving(true)
    try {
      await saveRecall(organizationId, { ...next, ...recallFindings(next, live) })
      notify(closing ? (en ? 'Recall closed.' : 'Η ανάκληση έκλεισε.') : (en ? 'Saved: the batches are held.' : 'Αποθηκεύτηκε: οι παρτίδες είναι σε δέσμευση.'), 'success')
      await onSaved?.(); onClose()
    } catch (error) { console.error(error); notify(kitchenErrorMessage(error, language), 'error') } finally { setSaving(false) }
  }
  async function remove() {
    if (!await confirm({ title: en ? 'Delete recall' : 'Διαγραφή ανάκλησης', message: en ? 'The recall and its record are deleted; its batches are no longer held.' : 'Η ανάκληση και η καταγραφή της διαγράφονται· οι παρτίδες της βγαίνουν από τη δέσμευση.', confirmLabel: en ? 'Delete' : 'Διαγραφή', danger: true })) return
    try { await removeEntry(organizationId, 'kitchen_recalls', draft.id); await onSaved?.(); onClose() } catch (error) { console.error(error); notify(kitchenErrorMessage(error, language), 'error') }
  }
  // What is left of a batch leaves the stock with reason «Recall»; the log notes it.
  async function withdraw(batch: KitchenRecallBatch) {
    const amount = qty(batch.remaining, batch.unit, language)
    if (!await confirm({ title: en ? 'Withdraw from stock' : 'Απόσυρση από το απόθεμα', message: en ? `${amount} of ${batch.productName} (${batch.batchCode || batch.receiptCode}) leave the stock with reason «Recall».` : `${amount} από «${batch.productName}» (${batch.batchCode || batch.receiptCode}) φεύγουν από το απόθεμα με αιτία «Ανάκληση».`, confirmLabel: en ? 'Withdraw' : 'Απόσυρση', danger: true })) return
    try {
      await saveWriteoff(organizationId, { receiptItemId: batch.receiptItemId, writtenOffOn: hospitalToday(), quantity: String(batch.remaining), reason: 'recall', notes: [en ? 'Recall' : 'Ανάκληση', draft.code, draft.reason].filter(Boolean).join(' · '), recordedByName: actor.name })
      addLog(en ? `Withdrawn from stock: ${amount} of ${batch.productName}.` : `Απόσυρση από το απόθεμα: ${amount} από «${batch.productName}».`)
      notify(en ? 'Withdrawn from stock. Save the recall to keep the log.' : 'Αποσύρθηκε από το απόθεμα. Αποθηκεύστε την ανάκληση για να κρατηθεί το ημερολόγιο.', 'success'); await onSaved?.()
    } catch (error) { console.error(error); notify(kitchenErrorMessage(error, language), 'error') }
  }

  return <ObserverDialog width="wide" title={draft.code ? `${en ? 'Recall' : 'Ανάκληση'} · ${fmtDay(draft.openedAt)}` : (en ? 'New recall' : 'Νέα ανάκληση')} subtitle={en ? 'A real recall: the batches are held until it closes.' : 'Πραγματική ανάκληση: οι παρτίδες μένουν σε δέσμευση ώσπου να κλείσει.'} onClose={onClose}
    footer={<DialogActions>
      <ExportMenu items={exportItems} />
      {access.canManage && draft.id && <Button variant="secondary" onClick={remove}><Trash2 size={15} />{en ? 'Delete' : 'Διαγραφή'}</Button>}
      {!readOnly && <Button variant="secondary" disabled={saving || !ready} onClick={() => save(false)}>{en ? 'Save' : 'Αποθήκευση'}</Button>}
      {!readOnly && draft.id && <Button disabled={saving || !ready} onClick={() => save(true)}><CheckCircle2 size={15} />{en ? 'Close recall' : 'Κλείσιμο ανάκλησης'}</Button>}
    </DialogActions>}>
    {!closed && trace.batches.length > 0 && <div className="kitchen-recall-warning" role="status"><AlertTriangle size={15} />{en ? `${trace.batches.length} batch(es) held: they cannot be used in production or defrosted while the recall is open.` : `Σε δέσμευση ${trace.batches.length === 1 ? '1 παρτίδα' : `${trace.batches.length} παρτίδες`}: δεν χρησιμοποιούνται στην παραγωγή ούτε αποψύχονται όσο η ανάκληση είναι ανοιχτή.`}</div>}
    {readOnly ? <RecordDetailsGrid fields={[{ label: en ? 'Opened' : 'Άνοιξε', value: stamp(draft.openedAt, en) || '—' }, { label: en ? 'Closed' : 'Έκλεισε', value: draft.closedAt ? stamp(draft.closedAt, en) : (en ? 'Open' : 'Ανοιχτή') }, { label: en ? 'Started from' : 'Από πού ξεκίνησε', value: recallSourceLabel(draft.source, language) }, { label: en ? 'Subject' : 'Αντικείμενο', value: drillSubject(draft, state, language) }, { label: en ? 'Hazard' : 'Κίνδυνος', value: draft.hazard || '—' }, { label: en ? 'Lead' : 'Υπεύθυνος', value: draft.leadName || '—' }, { label: en ? 'Reason' : 'Αιτία', value: draft.reason, className: 'kitchen-span-3' }]} />
      : <div className="kitchen-recall-form"><FormGrid columns={3}>
        <ChoiceField label={en ? 'Recall of *' : 'Ανάκληση για *'} value={draft.scenario} options={options(LIVE_RECALL_SCENARIOS, language)} onChange={value => set({ scenario: value, receiptItemId: '', productId: '', productName: '', stockCounts: {} })} />
        {draft.scenario === 'supplier_lot' && <SearchableSelect label={en ? 'Lot *' : 'Παρτίδα *'} value={draft.receiptItemId} options={lots.map(row => ({ value: row.receiptItemId, label: `${row.productName} · ${row.batchCode || row.lotLabel || '—'}`, description: [row.supplierName, fmtDay(row.receivedOn), `${en ? 'left' : 'υπόλοιπο'} ${qty(Math.max(0, row.remaining), row.unit, language)}`].filter(Boolean).join(' · ') }))}
          onChange={value => { const found = stock.find(row => row.receiptItemId === value); set({ receiptItemId: value || '', productId: found?.productId || '', productName: found?.productName || '', stockCounts: {} }) }} {...selectText(en)} />}
        {draft.scenario === 'product' && <SearchableSelect label={en ? 'Product *' : 'Προϊόν *'} value={draft.productId || draft.productName} allowCustom customLabel={value => `«${value}»`} options={(state.products || []).map(item => ({ value: item.id, label: item.name }))}
          onChange={value => { const found = (state.products || []).find(item => item.id === value); set(found ? { productId: found.id, productName: found.name, stockCounts: {} } : { productId: '', productName: value || '', stockCounts: {} }) }} {...selectText(en)} />}
        <ChoiceField label={en ? 'Started from *' : 'Από πού ξεκίνησε *'} value={draft.source} options={options(RECALL_SOURCES, language)} onChange={value => set({ source: value })} />
        <Field label={en ? 'Hazard' : 'Κίνδυνος'} hint={en ? 'e.g. Salmonella, Listeria, foreign body, allergen' : 'π.χ. Salmonella, Listeria, ξένο σώμα, αλλεργιογόνο'}><input value={draft.hazard || ''} onChange={e => set({ hazard: e.target.value })} /></Field>
        <Field label={en ? 'Recall lead' : 'Υπεύθυνος ανάκλησης'}><input value={draft.leadName || ''} onChange={e => set({ leadName: e.target.value })} /></Field>
      </FormGrid>
      <Field label={en ? 'Reason *' : 'Αιτία *'}><textarea rows={2} value={draft.reason || ''} onChange={e => set({ reason: e.target.value })} /></Field></div>}

    <RecallTraceSections trace={trace} readOnly={readOnly} live chosen={Boolean(draft.receiptItemId || draft.productId || draft.productName)} scenario={draft.scenario} stockCounts={draft.stockCounts} onCounts={stockCounts => set({ stockCounts })} />
    {!readOnly && trace.batches.some(batch => batch.remaining > 0.0005) && <div className="kitchen-notes">{trace.batches.filter(batch => batch.remaining > 0.0005).map(batch => <Button key={batch.receiptItemId} variant="secondary" onClick={() => withdraw(batch)}><Undo2 size={15} />{en ? 'Withdraw' : 'Απόσυρση'} · {batch.productName} · {qty(batch.remaining, batch.unit, language)}</Button>)}</div>}

    <SectionHeader title={en ? 'Notifications' : 'Ειδοποιήσεις'} subtitle={en ? 'Tick whom you informed: the time is kept. The application sends nothing; the notice prints from Export.' : 'Σημειώστε ποιον ενημερώσατε: κρατιέται η ώρα. Η εφαρμογή δεν στέλνει τίποτα· η ενημέρωση τυπώνεται από την Εξαγωγή.'} />
    <RegistryTable className="kitchen-table" rows={notices} rowKey={row => row.key} columns={[{ key: 'who', label: en ? 'Whom' : 'Ποιος' }, { key: 'when', label: en ? 'Notified' : 'Ειδοποιήθηκε' }, { key: 'note', label: en ? 'Note' : 'Σημείωση' }]}
      renderRow={(row, index) => <>
        <td><strong>{row.label || '—'}</strong>{row.key === 'supplier' && <small>{[trace.batches[0]?.supplierName, supplier?.phone, supplier?.email].filter(Boolean).join(' · ') || '—'}</small>}</td>
        <td className="nowrap-cell">{readOnly ? (row.at ? <>{stamp(row.at, en)}<small>{row.byName}</small></> : <SignalBadge tone="warning">{en ? 'Not notified' : 'Δεν ειδοποιήθηκε'}</SignalBadge>)
          : <CheckboxField checked={row.at} onChange={on => setNotice(index, on ? { at: new Date().toISOString(), byName: actor.name } : { at: '', byName: '' })} label={row.at ? `${stamp(row.at, en)} · ${row.byName || ''}` : (en ? 'Notified' : 'Ειδοποιήθηκε')} />}</td>
        <td>{readOnly ? (row.note || '—') : <input aria-label={en ? 'Note' : 'Σημείωση'} value={row.note || ''} onChange={e => setNotice(index, { note: e.target.value })} />}</td>
      </>} />

    <SectionHeader title={en ? 'Log of actions' : 'Ημερολόγιο ενεργειών'} subtitle={en ? 'What was done and when.' : 'Τι έγινε και πότε.'} />
    <RegistryTable className="kitchen-table" rows={draft.log || []} rowKey={(row, index) => `${row.at}-${index}`} columns={[{ key: 'at', label: en ? 'Time' : 'Ώρα' }, { key: 'text', label: en ? 'Action' : 'Ενέργεια' }, { key: 'by', label: en ? 'By' : 'Από' }]}
      emptyTitle={en ? 'No action yet' : 'Καμία ενέργεια ακόμη'}
      renderRow={row => <><td className="nowrap-cell">{stamp(row.at, en)}</td><td className="kitchen-text-cell">{row.text}</td><td>{row.byName || '—'}</td></>} />
    {!readOnly && <div className="kitchen-recall-log-add">
      <input aria-label={en ? 'New action' : 'Νέα ενέργεια'} placeholder={en ? 'e.g. The batch was moved to the hold area' : 'π.χ. Η παρτίδα μεταφέρθηκε σε χωριστό σημείο'} value={entry} onChange={e => setEntry(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && entry.trim()) { e.preventDefault(); addLog(entry.trim()); setEntry('') } }} />
      <Button variant="secondary" disabled={!entry.trim()} onClick={() => { addLog(entry.trim()); setEntry('') }}><Plus size={15} />{en ? 'Add' : 'Προσθήκη'}</Button>
    </div>}

    <SectionHeader title={en ? 'Outcome' : 'Αποτέλεσμα'} subtitle={readOnly ? '' : (en ? 'Filled in when the recall closes.' : 'Συμπληρώνεται όταν κλείνει η ανάκληση.')} />
    {readOnly ? <RecordDetailsGrid fields={[{ label: en ? 'Outcome' : 'Αποτέλεσμα', value: draft.outcome ? recallOutcomeLabel(draft.outcome, language) : '—' }, { label: en ? 'What was done' : 'Τι έγινε', value: draft.outcomeNotes || '—', className: 'kitchen-span-2' }, { label: en ? 'Lessons learned' : 'Συμπεράσματα και βελτιώσεις', value: draft.lessons || '—', className: 'kitchen-span-3' }]} />
      : <><FormGrid columns={3}><ChoiceField label={en ? 'Outcome' : 'Αποτέλεσμα'} value={draft.outcome} options={options(RECALL_OUTCOMES, language)} onChange={value => set({ outcome: value })} /></FormGrid>
        <Field label={en ? 'What was done' : 'Τι έγινε'}><textarea rows={2} value={draft.outcomeNotes || ''} onChange={e => set({ outcomeNotes: e.target.value })} /></Field>
        <Field label={en ? 'Lessons learned' : 'Συμπεράσματα και βελτιώσεις'}><textarea rows={2} value={draft.lessons || ''} onChange={e => set({ lessons: e.target.value })} /></Field></>}
  </ObserverDialog>
}
