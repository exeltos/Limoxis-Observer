import { useEffect, useRef, useState } from 'react'
import { MailCheck } from 'lucide-react'
import { CheckboxField } from '../../../design-system/CheckboxField'
import { DetailList, DetailTicks } from '../../../design-system/DetailList'
import { useLanguage } from '../../../core/i18n/LanguageContext'
import { loadSupplierRenewalSender, setSupplierRenewalSender } from './supplierRenewalService'
import './resources.css'

// The add-on supplier_renewal_sender of one member: may send (and re-send, remind)
// the renewal requests of expired certificates to suppliers. Only the Platform Owner
// sees and changes it (Management → Users, and the organization record of the platform).
// Part of the card's form (owner 10/12/2026): the tick changes only the draft (value/onChange) and is
// saved by the card's «Αποθήκευση» (saveSupplierRenewalSender). onLoaded: the saved value.
// view: the locked card shows the value as text («✓ Μπορεί να στέλνει…» or «Όχι»), without the tick box.
export function SupplierRenewalSenderField({ membershipId, disabled = false, view = false, className = 'management-user-section', value, onChange, onLoaded, reloadKey = 0 }: { organizationId?: string | null, membershipId: string, userId?: string | null, disabled?: boolean, view?: boolean, className?: string, value?: boolean | null, onChange?: (next: boolean) => void, onLoaded?: (saved: boolean) => void, reloadKey?: number }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const [enabled, setEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const loaded = useRef(onLoaded)
  loaded.current = onLoaded
  useEffect(() => {
    let alive = true
    setLoading(true)
    loadSupplierRenewalSender(membershipId).then(saved => { if (alive) { setEnabled(Boolean(saved)); loaded.current?.(Boolean(saved)) } }).catch(error => console.error(error)).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [membershipId, reloadKey])
  const label = en ? 'May send renewal requests' : 'Μπορεί να στέλνει αιτήματα ανανέωσης'
  if (view) return <div className={`${className} supplier-renewal-sender`}>
    <DetailList stacked sections={[{ key: 'renewal', items: [{ key: 'renewal', label: en ? 'Supplier certificate renewals' : 'Ανανέωση πιστοποιητικών προμηθευτών', value: loading ? null : <DetailTicks items={(value ?? enabled) ? [label] : []} none={en ? 'No' : 'Όχι'} /> }] }]} />
  </div>
  return <div className={`${className} supplier-renewal-sender`}>
    <div><strong><MailCheck size={15} /> {en ? 'Supplier certificate renewals' : 'Ανανέωση πιστοποιητικών προμηθευτών'}</strong><p>{en ? 'May approve, send, resend and remind the emails to suppliers for their expired certificates. Set only by the Platform Owner.' : 'Εγκρίνει, στέλνει, ξαναστέλνει και υπενθυμίζει τα email προς τους προμηθευτές για τα ληγμένα πιστοποιητικά τους. Ορίζεται μόνο από τον Ιδιοκτήτη πλατφόρμας.'}</p></div>
    <CheckboxField label={label} checked={value ?? enabled} disabled={disabled || loading || !onChange} onChange={next => onChange?.(next)} />
  </div>
}

// Saving «Μπορεί να στέλνει αιτήματα ανανέωσης» from the card's «Αποθήκευση»; the error as text for the user.
export async function saveSupplierRenewalSender(organizationId: string | null | undefined, member: { membershipId: string, userId?: string | null }, next: boolean, { en = false }: { en?: boolean } = {}): Promise<void> {
  try { await setSupplierRenewalSender(organizationId, member, next) }
  catch (error) { console.error(error); throw new Error(en ? 'The renewal requests change was not saved.' : 'Η αλλαγή «Μπορεί να στέλνει αιτήματα ανανέωσης» δεν αποθηκεύτηκε.') }
}
