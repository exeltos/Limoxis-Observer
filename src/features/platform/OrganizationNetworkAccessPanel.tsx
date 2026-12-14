import './networkAccess.css'
import { useEffect, useState } from 'react'
import { Globe, Pencil, Plus, Save, ShieldCheck, Trash2, Wifi, X } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { CheckboxField } from '../../design-system/CheckboxField'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { roleLabel } from '../../core/permissions/roleLabels'
import { FormSection, type OrganizationMember } from './platformOrganizationShared'
import { EMPTY_NETWORK_ACCESS, isAppOrigin, isNetwork, loadNetworkAccess, saveNetworkAccess, setNetworkExemption, type NetworkAccess } from './networkAccessService'

// Platform Owner › organization › «Πρόσβαση» (ΙΑΣΩ, owner 9/12/2026): the hospital opens only from its own
// address and only from its own networks; «Πρόσβαση από παντού» frees one user from both (networks and address).
// The database enforces both on every table; a user outside them is signed out within 2 minutes.
export function OrganizationNetworkAccessPanel({ organizationId, users, language = 'el' }: { organizationId: string, users: OrganizationMember[], language?: string }) {
  const en = language === 'en', tx = (el: string, enText: string) => en ? enText : el
  const { notify, notifyError, confirm } = useFeedback()
  const [saved, setSaved] = useState<NetworkAccess>(EMPTY_NETWORK_ACCESS), [draft, setDraft] = useState<NetworkAccess>(EMPTY_NETWORK_ACCESS)
  const [loading, setLoading] = useState(true), [editing, setEditing] = useState(false), [saving, setSaving] = useState(false), [busyUser, setBusyUser] = useState('')
  useEffect(() => {
    let live = true
    setLoading(true)
    loadNetworkAccess(organizationId).then(value => { if (live) { setSaved(value); setDraft(value) } }).catch(() => { if (live) { setSaved(EMPTY_NETWORK_ACCESS); setDraft(EMPTY_NETWORK_ACCESS) } }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [organizationId])

  const rows = editing ? draft.networks : saved.networks
  const badNetwork = draft.networks.some(row => row.network.trim() && !isNetwork(row.network))
  const originProblem = draft.appOrigin.trim() && !isAppOrigin(draft.appOrigin) ? tx('Γράψτε τη διεύθυνση όπως https://www.παράδειγμα.gr', 'Write the address like https://www.example.com') : draft.enforceOrigin && !draft.appOrigin.trim() ? tx('Χρειάζεται διεύθυνση.', 'An address is needed.') : ''
  const networksProblem = draft.enforceNetworks && !draft.networks.some(row => isNetwork(row.network)) ? tx('Χρειάζεται τουλάχιστον ένα δίκτυο.', 'At least one network is needed.') : ''
  const canSave = editing && !saving && !badNetwork && !originProblem && !networksProblem
  const shown = editing ? draft : saved
  const exempt = new Set(saved.exemptUserIds)
  const people = users.filter(user => user.status !== 'invited').sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'el'))

  const setRow = (index: number, patch: Partial<{ network: string, label: string }>) => setDraft(value => ({ ...value, networks: value.networks.map((row, i) => i === index ? { ...row, ...patch } : row) }))
  function cancel() { setDraft(saved); setEditing(false) }
  async function save() {
    if (!canSave) return
    const locking = (draft.enforceOrigin && !saved.enforceOrigin) || (draft.enforceNetworks && !saved.enforceNetworks)
    if (locking && !await confirm({
      title: tx('Ενεργοποίηση κλειδώματος', 'Turn the lock on'),
      message: tx('Οι χρήστες του νοσοκομείου που είναι εκτός διεύθυνσης ή δικτύου θα αποσυνδεθούν μέσα σε 2 λεπτά και δεν θα μπορούν να συνδεθούν. Εσείς μπαίνετε από παντού.', 'Hospital users outside the address or network will be signed out within 2 minutes and will not be able to sign in. You can still sign in from anywhere.'),
      confirmLabel: tx('Αποθήκευση', 'Save'),
    })) return
    setSaving(true)
    try {
      const next = await saveNetworkAccess(organizationId, draft)
      setSaved(next); setDraft(next); setEditing(false)
      notify(tx('Οι ρυθμίσεις πρόσβασης αποθηκεύτηκαν.', 'Access settings saved.'), 'success')
    } catch (error) { notifyError(error, 'save', { operation: 'platform_save_organization_network_access' }) } finally { setSaving(false) }
  }
  async function toggleExempt(userId: string, on: boolean) {
    setBusyUser(userId)
    try {
      await setNetworkExemption(organizationId, userId, on)
      setSaved(value => ({ ...value, exemptUserIds: on ? [...value.exemptUserIds, userId] : value.exemptUserIds.filter(id => id !== userId) }))
      setDraft(value => ({ ...value, exemptUserIds: on ? [...value.exemptUserIds, userId] : value.exemptUserIds.filter(id => id !== userId) }))
    } catch (error) { notifyError(error, 'save', { operation: 'platform_set_network_exemption' }) } finally { setBusyUser('') }
  }

  const actions = editing
    ? <><Button variant="secondary" disabled={saving} onClick={cancel}><X size={15}/>{tx('Ακύρωση', 'Cancel')}</Button><Button disabled={!canSave} onClick={save}><Save size={15}/>{saving ? tx('Αποθήκευση…', 'Saving…') : tx('Αποθήκευση', 'Save')}</Button></>
    : <Button variant="secondary" disabled={loading} onClick={() => setEditing(true)}><Pencil size={15}/>{tx('Επεξεργασία', 'Edit')}</Button>

  return <div className="platform-owner-details network-access">
    <FormSection title={<><Globe size={15} aria-hidden="true"/>{tx('Διεύθυνση εφαρμογής', 'App address')}</>} subtitle={tx('Η δική του διεύθυνση του νοσοκομείου. Με το κλείδωμα, οι χρήστες του δεν ανοίγουν την εφαρμογή από άλλη διεύθυνση (π.χ. www.limoxis.com).', 'The hospital’s own address. With the lock on, its users cannot open the app from any other address (e.g. www.limoxis.com).')} actions={actions}>
      <div className="network-access-grid">
        <label className="field"><span>{tx('Διεύθυνση', 'Address')}</span>{editing ? <input value={draft.appOrigin} placeholder="https://www.…" aria-invalid={Boolean(originProblem)} onChange={e => setDraft(value => ({ ...value, appOrigin: e.target.value }))}/> : <strong className="network-access-value">{shown.appOrigin || '—'}</strong>}{editing && originProblem && <small className="field-error">{originProblem}</small>}</label>
        <CheckboxField label={tx('Μόνο από αυτή τη διεύθυνση', 'Only from this address')} checked={shown.enforceOrigin} disabled={!editing} onChange={checked => setDraft(value => ({ ...value, enforceOrigin: checked }))}/>
      </div>
    </FormSection>

    <FormSection title={<><Wifi size={15} aria-hidden="true"/>{tx('Δίκτυα νοσοκομείου', 'Hospital networks')}</>} subtitle={tx('Οι διευθύνσεις δικτύου (IP) από τις οποίες μπαίνουν οι χρήστες. Με το κλείδωμα, εκτός αυτών δεν γίνεται σύνδεση.', 'The network addresses (IP) users sign in from. With the lock on, sign-in is refused anywhere else.')}>
      <CheckboxField label={tx('Μόνο από τα δίκτυα του νοσοκομείου', 'Only from the hospital networks')} checked={shown.enforceNetworks} disabled={!editing} onChange={checked => setDraft(value => ({ ...value, enforceNetworks: checked }))}/>
      {editing && networksProblem && <small className="field-error">{networksProblem}</small>}
      {loading ? <p className="network-access-empty">{tx('Φόρτωση…', 'Loading…')}</p> : !rows.length && !editing ? <p className="network-access-empty">{tx('Δεν έχουν οριστεί δίκτυα.', 'No networks set.')}</p> : <div className="network-access-rows">
        {editing && rows.length > 0 && <div className="network-access-head" aria-hidden="true"><span>{tx('Διεύθυνση IP', 'IP address')}</span><span>{tx('Περιγραφή', 'Description')}</span></div>}
        {rows.map((row, index) => <div key={index} className="network-access-row">
          {editing ? <>
            <input aria-label={tx('Διεύθυνση IP', 'IP address')} value={row.network} placeholder="94.64.59.134" aria-invalid={Boolean(row.network.trim()) && !isNetwork(row.network)} onChange={e => setRow(index, { network: e.target.value })}/>
            <input aria-label={tx('Περιγραφή', 'Description')} value={row.label} placeholder={tx('π.χ. Εσωτερικό δίκτυο', 'e.g. Internal network')} onChange={e => setRow(index, { label: e.target.value })}/>
            <button type="button" className="network-access-remove" aria-label={tx('Αφαίρεση', 'Remove')} title={tx('Αφαίρεση', 'Remove')} onClick={() => setDraft(value => ({ ...value, networks: value.networks.filter((_, i) => i !== index) }))}><Trash2 size={15}/></button>
          </> : <><strong>{row.network}</strong><span>{row.label || '—'}</span></>}
        </div>)}
      </div>}
      {editing && badNetwork && <small className="field-error">{tx('Μια διεύθυνση δεν είναι σωστή IP (π.χ. 94.64.59.134 ή 212.205.80.0/24).', 'An address is not a valid IP (e.g. 94.64.59.134 or 212.205.80.0/24).')}</small>}
      {editing && <Button variant="secondary" onClick={() => setDraft(value => ({ ...value, networks: [...value.networks, { network: '', label: '' }] }))}><Plus size={15}/>{tx('Προσθήκη δικτύου', 'Add network')}</Button>}
    </FormSection>

    <FormSection title={<><ShieldCheck size={15} aria-hidden="true"/>{tx('Πρόσβαση από παντού', 'Access from anywhere')}</>} subtitle={tx('Οι χρήστες που μπαίνουν και εκτός δικτύου του νοσοκομείου (π.χ. από το σπίτι), και από την κύρια διεύθυνση.', 'Users who may also sign in outside the hospital network (e.g. from home), and from the main address.')}>
      {!people.length ? <p className="network-access-empty">{tx('Δεν υπάρχουν χρήστες.', 'No users.')}</p> : <ul className="network-access-people">
        {people.map(user => <li key={user.userId}>
          <CheckboxField label={<><strong>{user.name || user.email}</strong><small>{roleLabel(user.role, language)}</small></>} checked={exempt.has(user.userId)} disabled={busyUser === user.userId} onChange={checked => void toggleExempt(user.userId, checked)}/>
        </li>)}
      </ul>}
    </FormSection>
  </div>
}
