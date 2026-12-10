import { useContext, useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { CheckboxField } from '../../design-system/CheckboxField'
import { DetailList, DetailTicks } from '../../design-system/DetailList'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { TenantContext } from '../../core/tenant/TenantContext'
import { athensDateTime } from '../platform/platformOverviewShared'
import { ROLES } from '../../core/permissions/roles'
import { isLabRole, workplaceLabel, type BloodBankDepartment, type WorkplaceChoice } from '../../core/workplace/workplaceModel'
import { loadBloodBankDepartment, loadHybridMembers, loadWorkplaceHistory, setMemberHybrid } from '../../core/workplace/workplaceService'
import './workplace.css'

// «Εργάζεται και στην Αιμοδοσία» στην καρτέλα του χρήστη (Κέντρο Διαχείρισης › Χρήστες, και η καρτέλα χρήστη
// οργανισμού του Ιδιοκτήτη πλατφόρμας), με το ιστορικό «Χώροι εργασίας». Φαίνεται μόνο όταν το τμήμα του χρήστη
// είναι το Τμήμα εργαστηρίου, δηλαδή με ρόλο εργαστηρίου (ιδιοκτήτης 10/12/2026)· το ιστορικό μένει πάντα ορατό.
// Χρειάζεται ορισμένο Τμήμα Αιμοδοσίας και ρόλο εργαστηρίου· αλλιώς είναι ανενεργό με οδηγία.
// Μέρος της φόρμας της κάρτας (ιδιοκτήτης 10/12/2026): το κουτάκι αλλάζει μόνο το πρόχειρο (value/onChange)
// και η αλλαγή αποθηκεύεται με το «Αποθήκευση» της κάρτας (saveMemberHybrid). onLoaded: η αποθηκευμένη τιμή.
// view: η κλειδωμένη κάρτα δείχνει την τιμή ως κείμενο («✓ Εργάζεται και στην Αιμοδοσία» ή «Όχι»), χωρίς κουτάκι.
export function HybridStaffField({ organizationId, membershipId, userId, role, isDemo: demoProp, disabled = false, view = false, className = 'management-user-section', value, onChange, onLoaded, reloadKey = 0 }: { organizationId: string | null | undefined, membershipId: string, userId?: string | null, role?: string | null, isDemo?: boolean, disabled?: boolean, view?: boolean, className?: string, value?: boolean | null, onChange?: (next: boolean) => void, onLoaded?: (saved: boolean) => void, reloadKey?: number }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const tenantDemo = Boolean(useContext(TenantContext)?.isDemo)
  const isDemo = demoProp ?? tenantDemo
  const [bloodBank, setBloodBank] = useState<BloodBankDepartment | null>(null)
  const [hybrid, setHybrid] = useState(false)
  const [history, setHistory] = useState<WorkplaceChoice[]>([])
  const [loading, setLoading] = useState(true)
  const loaded = useRef(onLoaded)
  loaded.current = onLoaded
  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([
      loadBloodBankDepartment(organizationId, { isDemo }).catch(() => null),
      loadHybridMembers(organizationId, { isDemo }).catch(() => new Set<string>()),
      loadWorkplaceHistory(organizationId, userId, { isDemo }).catch(() => []),
    ]).then(([department, members, rows]) => {
      if (!alive) return
      const saved = members.has(membershipId)
      setBloodBank(department); setHybrid(saved); setHistory(rows); loaded.current?.(saved)
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [organizationId, membershipId, userId, isDemo, reloadKey])
  const labRole = isLabRole(role)
  const historyList = <div className="workplace-history">
      <strong>{en ? 'Workplaces' : 'Χώροι εργασίας'}</strong>
      {history.length ? <ul className="workplace-history-list">{history.map(row => <li key={row.id}><time dateTime={row.chosenAt}>{athensDateTime(row.chosenAt)}</time><span>{row.workplace === 'blood_bank' && bloodBank?.name && bloodBank.name !== workplaceLabel(row.workplace, en) ? `${workplaceLabel(row.workplace, en)} · ${bloodBank.name}` : workplaceLabel(row.workplace, en)}</span></li>)}</ul> : <p className="workplace-hint">{en ? 'No workplace choice yet.' : 'Δεν έχει γίνει ακόμη επιλογή χώρου εργασίας.'}</p>}
    </div>
  const checked = value ?? hybrid
  // Ο Προϊστάμενος εργαστηρίου μπαίνει στην Αιμοδοσία ως Προϊστάμενος του τμήματος (workplaceModel: applyWorkplace).
  const asHead = role === ROLES.LABORATORY_HEAD
  const hint = !bloodBank ? (en ? 'Set the Blood bank department first: Management Centre › Hospital › Hybrid staff.' : 'Ορίστε πρώτα το Τμήμα Αιμοδοσίας: Κέντρο Διαχείρισης › Νοσοκομείο › Υβριδικό προσωπικό.')
    : !labRole ? (en ? 'Only for staff of the Laboratory department.' : 'Μόνο για το προσωπικό του Τμήματος εργαστηρίου.')
    : asHead ? (en ? `On sign-in they choose where they work today; in the Blood bank they work as Head of the department «${bloodBank.name}».` : `Με τη σύνδεση δηλώνει πού εργάζεται σήμερα· στην Αιμοδοσία δουλεύει ως Προϊστάμενος του τμήματος «${bloodBank.name}».`)
    : (en ? `On sign-in they choose where they work today; in the Blood bank they work as a user of «${bloodBank.name}».` : `Με τη σύνδεση δηλώνει πού εργάζεται σήμερα· στην Αιμοδοσία δουλεύει ως χρήστης του τμήματος «${bloodBank.name}».`)
  const label = en ? 'Also works in the Blood bank' : 'Εργάζεται και στην Αιμοδοσία'
  // Όχι ρόλος εργαστηρίου (το τμήμα δεν είναι το Τμήμα εργαστηρίου): χωρίς κουτάκι· μόνο το ιστορικό, αν υπάρχει.
  if (!labRole) return history.length ? <div className={`${className} workplace-hybrid`}>{historyList}</div> : null
  return <div className={`${className} workplace-hybrid`}>
    {view ? <DetailList stacked sections={[{ key: 'hybrid', items: [{ key: 'hybrid', label: en ? 'Hybrid staff' : 'Υβριδικό προσωπικό', value: loading ? null : <DetailTicks items={checked ? [label] : []} none={en ? 'No' : 'Όχι'} /> }] }]} /> : <>
    <div><strong><MapPin size={15} aria-hidden="true" /> {en ? 'Hybrid staff' : 'Υβριδικό προσωπικό'}</strong></div>
    <CheckboxField label={label} hint={hint} checked={checked} disabled={disabled || loading || !onChange || (!hybrid && !checked && (!bloodBank || !labRole))} onChange={next => onChange?.(next)} />
    </>}
    {(checked || history.length > 0) && historyList}
  </div>
}

// Η αποθήκευση του «Εργάζεται και στην Αιμοδοσία» από το «Αποθήκευση» της κάρτας· το σφάλμα με κείμενο για τον χρήστη.
export async function saveMemberHybrid(organizationId: string | null | undefined, membershipId: string, next: boolean, { isDemo = false, en = false }: { isDemo?: boolean, en?: boolean } = {}): Promise<void> {
  try {
    await setMemberHybrid(organizationId, membershipId, next, { isDemo })
  } catch (error) {
    const code = (error as Error)?.message || ''
    throw new Error(code.includes('BLOOD_BANK_NOT_SET') ? (en ? 'Set the Blood bank department first.' : 'Ορίστε πρώτα το Τμήμα Αιμοδοσίας.') : code.includes('NOT_LABORATORY_ROLE') ? (en ? 'Only staff of the Laboratory department can also work in the Blood bank.' : 'Στην Αιμοδοσία μπορεί να εργάζεται μόνο προσωπικό του Τμήματος εργαστηρίου.') : code.includes('SELF_PRIVILEGE_CHANGE') ? (en ? 'You cannot change your own access.' : 'Δεν μπορείτε να αλλάξετε τη δική σας πρόσβαση.') : (en ? 'The «Also works in the Blood bank» change was not saved.' : 'Η αλλαγή «Εργάζεται και στην Αιμοδοσία» δεν αποθηκεύτηκε.'))
  }
}
