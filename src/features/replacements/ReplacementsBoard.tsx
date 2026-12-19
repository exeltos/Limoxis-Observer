import './replacements.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, PackageCheck, XCircle } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { CheckboxField } from '../../design-system/CheckboxField'
import { FilterBar } from '../../design-system/FilterBar'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { RegistryTable } from '../../design-system/RegistryTable'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { StatusBadge } from '../../design-system/StatusBadge'
import { useTableSort } from '../../design-system/useTableSort'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { useTenant } from '../../core/tenant/TenantContext'
import { formLabel } from '../controls/controlExpiry'
import { rowFindingText } from '../controls/controlVocabulary'
import { decideReplacement, deliverReplacement, loadReplacementRequests, replacementErrorText } from './replacementService'
import type { ReplacementItem, ReplacementRequest, ReplacementRequestStatus } from './replacementService'

// «Αντικαταστάσεις» (owner, 17/12/2026). view 'requests': the requests of the departments the reader sees (the Nursing
// Directorate decides the pending ones; a department reads its own). view 'medicine' / 'supply': the approved items the
// pharmacy / the warehouse deliver («Παραδόθηκε»), and those already delivered.
type View = 'requests' | 'medicine' | 'supply'
const day = (value: string | null | undefined) => { const [y, m, d] = String(value || '').slice(0, 10).split('-'); return y && m && d ? `${d}/${m}/${y}` : '—' }

export function requestStatusText(status: ReplacementRequestStatus | ReplacementItem['status'], language: string) {
  const en = language === 'en'
  return ({
    pending: en ? 'For approval' : 'Προς έγκριση', approved: en ? 'Approved' : 'Εγκρίθηκε', rejected: en ? 'Rejected' : 'Απορρίφθηκε',
    completed: en ? 'Delivered' : 'Παραδόθηκε', delivered: en ? 'Delivered' : 'Παραδόθηκε',
  } as Record<string, string>)[status] || status
}
export const requestStatusTone = (status: string) => (status === 'pending' ? 'warning' : status === 'rejected' ? 'danger' : status === 'approved' ? 'info' : 'success')
const categoryText = (item: ReplacementItem, en: boolean) => item.category === 'medicine' ? (en ? 'Medicine' : 'Φάρμακο') : item.category === 'supply' ? (en ? 'Supply' : 'Υλικό') : (en ? 'Other' : 'Λοιπά')
const itemDetails = (item: ReplacementItem, language: string) => [formLabel(item.form, language), item.lot && `${language === 'en' ? 'Lot' : 'Παρτίδα'} ${item.lot}`, item.expiry && `${language === 'en' ? 'Exp.' : 'Λήξη'} ${day(item.expiry)}`].filter(Boolean).join(' · ')

export function ReplacementsBoard({ view, canDecide = false, canDeliver = false, onCounts }: { view: View, canDecide?: boolean, canDeliver?: boolean, onCounts?: (pending: number) => void }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { tenant, isDemo } = useTenant()
  const { notify, notifyError } = useFeedback()
  const [params, setParams] = useSearchParams()
  const [requests, setRequests] = useState<ReplacementRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<string>(view === 'requests' ? (canDecide ? 'pending' : 'all') : 'approved')
  const [busy, setBusy] = useState(false)
  const reload = useCallback(async () => {
    try { setRequests(await loadReplacementRequests(tenant?.id, { isDemo })) } catch (error) { notifyError(error, 'load', { operation: 'expiry_replacements_load' }) } finally { setLoading(false) }
  }, [tenant?.id, isDemo, notifyError])
  useEffect(() => { void reload() }, [reload])

  const deliverItems = useMemo(() => view === 'requests' ? [] : requests.flatMap(request => request.items.filter(item => (view === 'medicine' ? item.category === 'medicine' : item.category !== 'medicine') && (item.status === 'approved' || item.status === 'delivered')).map(item => ({ ...item, request }))), [requests, view])
  const pendingCount = view === 'requests' ? requests.filter(request => request.status === 'pending').length : deliverItems.filter(item => item.status === 'approved').length
  useEffect(() => { onCounts?.(pendingCount) }, [onCounts, pendingCount])

  // A message's link opens its request (/replacements?request=<id>).
  const linked = params.get('request')
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => { if (linked && requests.some(request => request.id === linked)) { setOpenId(linked); setStatus('all') } }, [linked, requests])
  const close = () => { setOpenId(null); if (linked) setParams(current => { const copy = new URLSearchParams(current); copy.delete('request'); return copy }, { replace: true }) }
  const open = requests.find(request => request.id === openId) || null

  const department = (request: ReplacementRequest) => (en ? request.departmentNameEn : request.departmentName) || request.departmentName
  const requestRows = useMemo(() => requests.filter(request => (status === 'all' || request.status === status) && matchesSearch(query, [department(request), request.submittedByName, ...request.items.map(item => item.item)])), [requests, status, query, en]) // eslint-disable-line react-hooks/exhaustive-deps
  const itemRows = useMemo(() => deliverItems.filter(item => (status === 'all' || item.status === status) && matchesSearch(query, [item.item, department(item.request), item.lot])), [deliverItems, status, query, en]) // eslint-disable-line react-hooks/exhaustive-deps
  const requestSort = useTableSort(requestRows, { date: row => row.submittedAt, department: row => department(row), items: row => row.items.length, status: row => ['pending', 'approved', 'completed', 'rejected'].indexOf(row.status) }, { key: 'date', dir: 'desc' })
  const itemSort = useTableSort(itemRows, { item: row => row.item, department: row => department(row.request), quantity: row => Number(row.quantityApproved || row.quantityRequested) || 0, approved: row => row.request.decidedAt, status: row => (row.status === 'approved' ? 0 : 1) }, { key: 'approved', dir: 'desc' })

  const count = (value: string) => view === 'requests' ? requests.filter(request => request.status === value).length : deliverItems.filter(item => item.status === value).length
  const toggle = (value: string) => setStatus(current => (current === value ? 'all' : value))
  const totals = <RegistryTotals label={en ? 'Replacements' : 'Αντικαταστάσεις'} items={(view === 'requests' ? ['pending', 'approved', 'completed', 'rejected'] : ['approved', 'delivered']).map(value => ({
    key: value, value: count(value), active: status === value, onClick: () => toggle(value), tone: value === 'pending' && count(value) > 0 ? 'warning' : undefined,
    label: view !== 'requests' && value === 'approved' ? (en ? 'To deliver' : 'Προς παράδοση') : requestStatusText(value as ReplacementRequestStatus, language),
  }))} />

  async function deliver(ids: string[]) {
    setBusy(true)
    try {
      await deliverReplacement(tenant?.id, ids, { isDemo, deliveredByName: en ? 'You' : 'Εσείς' })
      notify(en ? 'Marked as delivered: the items left the department’s expiry list.' : 'Σημειώθηκε «Παραδόθηκε»: τα υλικά βγήκαν από τη λίστα λήξεων του τμήματος.', 'success')
      await reload()
    } catch (error) { const text = replacementErrorText(error, language); if (text) notify(text, 'error'); else notifyError(error, 'save', { operation: 'expiry_replacement_deliver' }) } finally { setBusy(false) }
  }

  const placeholder = en ? 'Item, department, person' : 'Υλικό, τμήμα, πρόσωπο'
  return <div className="replacements-board workspace-column workspace-fill">
    <FilterBar query={query} onQueryChange={setQuery} placeholder={placeholder} end={totals} />
    {view === 'requests'
      ? <RegistryTable bare sort={requestSort.sort} onSort={requestSort.onSort} loading={loading}
          columns={[{ key: 'date', label: en ? 'Date' : 'Ημερομηνία', sortable: true }, { key: 'department', label: en ? 'Department' : 'Τμήμα', sortable: true }, { key: 'items', label: en ? 'Items' : 'Υλικά', sortable: true }, { key: 'status', label: en ? 'Status' : 'Κατάσταση', sortable: true }]}
          rows={requestSort.sorted} rowKey={row => row.id}
          emptyTitle={en ? 'No replacement requests.' : 'Δεν υπάρχουν αιτήματα αντικατάστασης.'}
          emptyText={en ? 'They come from the departments’ expiry checks («For approval»).' : 'Έρχονται από τους ελέγχους λήξεων των τμημάτων («Προς έγκριση»).'}
          emptyIcon={PackageCheck}
          rowProps={row => ({ className: 'clickable-row', tabIndex: 0, onClick: () => setOpenId(row.id), onKeyDown: event => { if (event.key === 'Enter') setOpenId(row.id) } })}
          renderRow={row => <>
            <td>{day(row.submittedAt)}<small>{row.submittedByName || ''}</small></td>
            <td>{department(row)}</td>
            <td><strong>{row.items.length}</strong><small className="replacements-names">{row.items.map(item => item.item).join(', ')}</small></td>
            <td><StatusBadge tone={requestStatusTone(row.status)}>{requestStatusText(row.status, language)}</StatusBadge></td>
          </>} />
      : <RegistryTable bare sort={itemSort.sort} onSort={itemSort.onSort} loading={loading}
          columns={[{ key: 'item', label: view === 'medicine' ? (en ? 'Medicine' : 'Φάρμακο') : (en ? 'Supply' : 'Υλικό'), sortable: true }, { key: 'department', label: en ? 'Department' : 'Τμήμα', sortable: true }, { key: 'quantity', label: en ? 'Quantity' : 'Ποσότητα', sortable: true }, { key: 'approved', label: en ? 'Approved' : 'Εγκρίθηκε', sortable: true }, { key: 'status', label: en ? 'Status' : 'Κατάσταση', sortable: true }]}
          rows={itemSort.sorted} rowKey={row => row.id}
          emptyTitle={view === 'medicine' ? (en ? 'No approved medicines to deliver.' : 'Δεν υπάρχουν εγκεκριμένα φάρμακα για παράδοση.') : (en ? 'No approved supplies to deliver.' : 'Δεν υπάρχουν εγκεκριμένα υλικά για παράδοση.')}
          emptyText={en ? 'They appear once the Nursing Directorate approves a department’s request.' : 'Εμφανίζονται μόλις η Νοσηλευτική Διεύθυνση εγκρίνει αίτημα τμήματος.'}
          emptyIcon={PackageCheck}
          renderRow={row => <>
            <td><strong>{row.item}</strong><small>{[view === 'supply' && row.category === 'other' ? categoryText(row, en) : '', itemDetails(row, language)].filter(Boolean).join(' · ')}</small></td>
            <td>{department(row.request)}</td>
            <td>{row.quantityApproved || row.quantityRequested || '—'}</td>
            <td>{day(row.request.decidedAt)}<small>{row.request.decidedByName || ''}</small></td>
            <td>{row.status === 'approved' && canDeliver
              ? <Button variant="secondary" disabled={busy} onClick={() => void deliver([row.id])}><CheckCircle2 size={14} aria-hidden="true" />{en ? 'Delivered' : 'Παραδόθηκε'}</Button>
              : <StatusBadge tone={requestStatusTone(row.status)}>{row.status === 'approved' ? (en ? 'To deliver' : 'Προς παράδοση') : `${requestStatusText(row.status, language)} ${day(row.deliveredAt)}`}</StatusBadge>}</td>
          </>} />}
    {open && <ReplacementDecisionDialog request={open} canDecide={canDecide && open.status === 'pending'} onClose={close} onDone={async () => { close(); await reload() }} />}
  </div>
}

// A request: its items, and for the Nursing Directorate the decision (quantity per item, items taken out, approve or
// reject with a reason).
function ReplacementDecisionDialog({ request, canDecide, onClose, onDone }: { request: ReplacementRequest, canDecide: boolean, onClose: () => void, onDone: () => Promise<void> }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { tenant, isDemo } = useTenant()
  const { notify, notifyError } = useFeedback()
  const [answers, setAnswers] = useState<Record<string, { quantity: string, keep: boolean }>>(() => Object.fromEntries(request.items.map(item => [item.id, { quantity: item.quantityRequested || '', keep: true }])))
  const [note, setNote] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const kept = request.items.filter(item => answers[item.id]?.keep !== false).length
  const set = (id: string, patch: Partial<{ quantity: string, keep: boolean }>) => setAnswers(current => ({ ...current, [id]: { ...current[id], ...patch } }))
  async function decide(approve: boolean) {
    if (!approve && note.trim().length < 3) { notify(en ? 'Write the reason for the rejection.' : 'Γράψτε την αιτιολογία της απόρριψης.', 'error'); return }
    setBusy(true)
    try {
      await decideReplacement(tenant?.id, request.id, approve, request.items.map(item => ({ id: item.id, quantity: answers[item.id]?.quantity || null, keep: answers[item.id]?.keep !== false })), note.trim(), { isDemo, decidedByName: en ? 'You' : 'Εσείς' })
      notify(approve ? (en ? 'Request approved.' : 'Το αίτημα εγκρίθηκε.') : (en ? 'Request rejected.' : 'Το αίτημα απορρίφθηκε.'), 'success')
      await onDone()
    } catch (error) { const text = replacementErrorText(error, language); if (text) notify(text, 'error'); else notifyError(error, 'save', { operation: 'expiry_replacement_decide' }) } finally { setBusy(false) }
  }
  const department = (en ? request.departmentNameEn : request.departmentName) || request.departmentName
  const footer = canDecide
    ? <DialogActions>
        {rejecting
          ? <><Button variant="secondary" onClick={() => setRejecting(false)} disabled={busy}>{en ? 'Back' : 'Πίσω'}</Button><Button variant="danger" onClick={() => void decide(false)} disabled={busy}><XCircle size={15} aria-hidden="true" />{en ? 'Reject' : 'Απόρριψη'}</Button></>
          : <><Button variant="secondary" onClick={() => setRejecting(true)} disabled={busy}>{en ? 'Reject…' : 'Απόρριψη…'}</Button><Button onClick={() => void decide(true)} disabled={busy || kept === 0}><CheckCircle2 size={15} aria-hidden="true" />{en ? `Approve (${kept})` : `Έγκριση (${kept})`}</Button></>}
      </DialogActions>
    : <DialogActions><Button variant="secondary" onClick={onClose}>{en ? 'Close' : 'Κλείσιμο'}</Button></DialogActions>
  return <ObserverDialog width="wide" className="replacement-dialog" eyebrow={en ? 'Replacement request' : 'Αίτημα αντικατάστασης'} title={department}
    subtitle={[`${day(request.submittedAt)}${request.submittedByName ? ` · ${request.submittedByName}` : ''}`, requestStatusText(request.status, language)].join(' · ')} onClose={onClose} footer={footer}>
    {request.note && <p className="replacement-note"><strong>{en ? 'Note' : 'Σημείωση'}:</strong> {request.note}</p>}
    {request.decisionNote && <p className="replacement-note"><strong>{request.status === 'rejected' ? (en ? 'Reason' : 'Αιτιολογία') : (en ? 'Directorate' : 'Διεύθυνση')}:</strong> {request.decisionNote}</p>}
    <table className="replacement-items">
      <thead><tr><th>{en ? 'Item' : 'Υλικό'}</th><th>{en ? 'Finding' : 'Εύρημα'}</th><th>{en ? 'Asked' : 'Ζητήθηκαν'}</th><th>{canDecide ? (en ? 'Approve' : 'Έγκριση') : (en ? 'Status' : 'Κατάσταση')}</th></tr></thead>
      <tbody>{request.items.map(item => {
        const answer = answers[item.id]
        return <tr key={item.id} className={answer?.keep === false ? 'is-removed' : ''}>
          <td><strong>{item.item}</strong><small>{[categoryText(item, en), itemDetails(item, language)].filter(Boolean).join(' · ')}</small></td>
          <td>{rowFindingText({ finding: item.finding || '' }, language) || '—'}</td>
          <td>{item.quantityRequested || '—'}</td>
          <td>{canDecide
            ? <span className="replacement-answer"><CheckboxField label="" ariaLabel={en ? `Approve ${item.item}` : `Έγκριση: ${item.item}`} checked={answer?.keep !== false} onChange={checked => set(item.id, { keep: checked })} /><input className="replacement-quantity" inputMode="numeric" aria-label={en ? `Quantity of ${item.item}` : `Ποσότητα: ${item.item}`} value={answer?.quantity || ''} disabled={answer?.keep === false} maxLength={40} onChange={event => set(item.id, { quantity: event.target.value })} /></span>
            : <StatusBadge tone={requestStatusTone(item.status)}>{requestStatusText(item.status, language)}{item.quantityApproved && item.status !== 'rejected' ? ` · ${item.quantityApproved}` : ''}</StatusBadge>}</td>
        </tr>
      })}</tbody>
    </table>
    {canDecide && <label className="field replacement-reason"><span>{rejecting ? (en ? 'Reason for the rejection (required)' : 'Αιτιολογία απόρριψης (υποχρεωτική)') : (en ? 'Note to the department (optional)' : 'Σημείωση προς το τμήμα (προαιρετική)')}</span><textarea rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></label>}
  </ObserverDialog>
}
