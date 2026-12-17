import { useCallback, useEffect, useMemo, useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { CheckboxField } from '../../design-system/CheckboxField'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { StatusBadge } from '../../design-system/StatusBadge'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useAuth } from '../../core/auth/AuthContext'
import { formLabel } from '../controls/controlExpiry'
import { rowFindingText } from '../controls/controlVocabulary'
import { loadReplacementRequests, openItemsByRow, replacementErrorText, submitReplacement } from './replacementService'
import { requestStatusText, requestStatusTone } from './ReplacementsBoard'
import type { ExpiryItem } from '../controls/controlExpiry'
import type { ReplacementCategory, ReplacementItem } from './replacementService'

// The department's side of the expiry replacement requests (owner, 17/12/2026): «Προς έγκριση» on the expiry list sends
// the expired, expiring and short items of the checks; each item then shows its status (Προς έγκριση → Εγκρίθηκε).

// The open request items by «<execution id>|<row>», read while the expiry list is in view.
export function useReplacementRows(enabled: boolean) {
  const { tenant, isDemo } = useTenant()
  const [byRow, setByRow] = useState<Map<string, ReplacementItem>>(() => new Map())
  const reload = useCallback(async () => {
    if (!enabled) return
    try { setByRow(openItemsByRow(await loadReplacementRequests(tenant?.id, { isDemo }))) } catch { setByRow(new Map()) }
  }, [enabled, tenant?.id, isDemo])
  useEffect(() => { void reload() }, [reload])
  return { byRow, reload }
}

export const rowKeyOf = (item: Pick<ExpiryItem, 'execution' | 'index'>) => `${item.execution?.id || ''}|${item.index}`
const isOpen = (item?: ReplacementItem | null) => item?.status === 'pending' || item?.status === 'approved'

// What may be sent: an item recorded in a check (not the list's own lines), not removed, expired or expiring or with a
// finding, and not already waiting in a request.
export function replacementCandidates<T extends ExpiryItem>(items: T[], byRow: Map<string, ReplacementItem>, canRequest: (department: string) => boolean): T[] {
  return items.filter(item => item.execution && item.index >= 0 && !item.row.removedAt && canRequest(item.department)
    && (item.state === 'expired' || item.state === 'expiring' || item.state === 'finding' || Boolean(item.row.finding))
    && !isOpen(byRow.get(rowKeyOf(item))))
}

// The status beside an item of the list.
export function ReplacementStatus({ item, language }: { item?: ReplacementItem | null, language: string }) {
  if (!item || item.status === 'delivered') return null
  return <StatusBadge className="replacement-row-status" tone={requestStatusTone(item.status)}>{requestStatusText(item.status, language)}</StatusBadge>
}

const categoryOf = (value: unknown): ReplacementCategory => (value === 'medicine' || value === 'supply' ? value : 'other')

export function ReplacementSubmitDialog<T extends ExpiryItem>({ items, departmentIdOf, onClose, onDone }: { items: T[], departmentIdOf: (department: string) => string | null, onClose: () => void, onDone: () => Promise<void> | void }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { tenant, isDemo } = useTenant()
  const { profile } = useAuth()
  const { notify, notifyError } = useFeedback()
  const [picked, setPicked] = useState<Record<string, { on: boolean, quantity: string }>>(() => Object.fromEntries(items.map(item => [item.key, { on: true, quantity: String(item.row.quantity || '') }])))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const departments = useMemo(() => [...new Set(items.map(item => item.department))], [items])
  const chosen = items.filter(item => picked[item.key]?.on)
  const set = (key: string, patch: Partial<{ on: boolean, quantity: string }>) => setPicked(current => ({ ...current, [key]: { ...current[key], ...patch } }))
  async function send() {
    if (!chosen.length) return
    setBusy(true)
    try {
      for (const department of departments) {
        const own = chosen.filter(item => item.department === department)
        if (!own.length) continue
        const departmentId = isDemo ? department : departmentIdOf(department)
        if (!departmentId) throw new Error('INVALID_DEPARTMENT')
        await submitReplacement(tenant?.id, departmentId, own.map(item => ({ executionId: String(item.execution!.id), index: item.index, quantity: picked[item.key]?.quantity || null })), note.trim(), {
          isDemo, submittedByName: String(profile?.fullName || (en ? 'You' : 'Εσείς')),
          describe: pick => { const item = own.find(row => String(row.execution!.id) === pick.executionId && row.index === pick.index)!; return { executionId: pick.executionId, controlId: null, rowIndex: pick.index, category: categoryOf(item.row.category), item: String(item.row.item || ''), form: item.row.form || null, lot: item.row.lot || null, expiry: item.row.expiry || null, finding: item.row.finding || (item.state === 'expired' || item.state === 'expiring' ? item.state : null), quantityRequested: pick.quantity || null } },
        })
      }
      notify(en ? 'Sent to the Nursing Directorate for approval.' : 'Στάλθηκε στη Νοσηλευτική Διεύθυνση για έγκριση.', 'success')
      await onDone()
    } catch (error) { const text = replacementErrorText(error, language); if (text) notify(text, 'error'); else notifyError(error, 'save', { operation: 'expiry_replacement_submit' }) } finally { setBusy(false) }
  }
  const state = (item: T) => item.state === 'expired' ? (en ? 'Expired' : 'Έληξε') : item.state === 'expiring' ? (en ? 'Expiring' : 'Λήγει') : rowFindingText(item.row, language) || (en ? 'Finding' : 'Εύρημα')
  return <ObserverDialog width="wide" className="replacement-dialog" eyebrow={en ? 'Replacement request' : 'Αίτημα αντικατάστασης'} title={en ? 'For approval' : 'Προς έγκριση'}
    subtitle={en ? 'The Nursing Directorate approves; then the pharmacy (medicines) or the warehouse (supplies) deliver.' : 'Εγκρίνει η Νοσηλευτική Διεύθυνση· μετά παραδίδει το Φαρμακείο (φάρμακα) ή η Αποθήκη (υλικά).'}
    onClose={onClose} footer={<DialogActions><Button variant="secondary" onClick={onClose} disabled={busy}>{en ? 'Cancel' : 'Ακύρωση'}</Button><Button onClick={() => void send()} disabled={busy || !chosen.length}><Send size={15} aria-hidden="true" />{en ? `Send for approval (${chosen.length})` : `Αποστολή προς έγκριση (${chosen.length})`}</Button></DialogActions>}>
    <table className="replacement-items">
      <thead><tr><th>{en ? 'Item' : 'Υλικό'}</th>{departments.length > 1 && <th>{en ? 'Department' : 'Τμήμα'}</th>}<th>{en ? 'Finding' : 'Εύρημα'}</th><th>{en ? 'Quantity' : 'Ποσότητα'}</th></tr></thead>
      <tbody>{items.map(item => {
        const pick = picked[item.key]
        return <tr key={item.key} className={pick?.on ? '' : 'is-removed'}>
          <td><span className="replacement-answer"><CheckboxField label="" ariaLabel={en ? `Include ${item.row.item}` : `Να συμπεριληφθεί: ${item.row.item}`} checked={pick?.on} onChange={checked => set(item.key, { on: checked })} /><span><strong>{item.row.item}</strong><small>{[formLabel(item.row.form, language), item.row.lot && `${en ? 'Lot' : 'Παρτίδα'} ${item.row.lot}`].filter(Boolean).join(' · ')}</small></span></span></td>
          {departments.length > 1 && <td>{item.department}</td>}
          <td>{state(item)}</td>
          <td><input className="replacement-quantity" inputMode="numeric" maxLength={40} aria-label={en ? `Quantity of ${item.row.item}` : `Ποσότητα: ${item.row.item}`} value={pick?.quantity || ''} disabled={!pick?.on} onChange={event => set(item.key, { quantity: event.target.value })} /></td>
        </tr>
      })}</tbody>
    </table>
    <label className="field replacement-reason"><span>{en ? 'Note (optional)' : 'Σημείωση (προαιρετική)'}</span><textarea rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></label>
  </ObserverDialog>
}
