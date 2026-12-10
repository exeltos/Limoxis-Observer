import { useContext, useEffect, useState } from 'react'
import { MapPin } from 'lucide-react'
import { CheckboxField } from '../../design-system/CheckboxField'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { TenantContext } from '../../core/tenant/TenantContext'
import { athensDateTime } from '../platform/platformOverviewShared'
import { isLabRole, workplaceLabel, type BloodBankDepartment, type WorkplaceChoice } from '../../core/workplace/workplaceModel'
import { loadBloodBankDepartment, loadHybridMembers, loadWorkplaceHistory, setMemberHybrid } from '../../core/workplace/workplaceService'
import './workplace.css'

// «Υβριδικός εργαζόμενος: Κεντρικά εργαστήρια και Αιμοδοσία» στην καρτέλα του χρήστη (Κέντρο Διαχείρισης ›
// Χρήστες, και η καρτέλα χρήστη οργανισμού του Ιδιοκτήτη πλατφόρμας), με το ιστορικό «Χώροι εργασίας».
// Χρειάζεται ορισμένο Τμήμα Αιμοδοσίας και ρόλο εργαστηρίου· αλλιώς είναι ανενεργό με οδηγία.
export function HybridStaffField({ organizationId, membershipId, userId, role, isDemo: demoProp, disabled = false, className = 'management-user-section' }: { organizationId: string | null | undefined, membershipId: string, userId?: string | null, role?: string | null, isDemo?: boolean, disabled?: boolean, className?: string }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const tenantDemo = Boolean(useContext(TenantContext)?.isDemo)
  const isDemo = demoProp ?? tenantDemo
  const [bloodBank, setBloodBank] = useState<BloodBankDepartment | null>(null)
  const [hybrid, setHybrid] = useState(false)
  const [history, setHistory] = useState<WorkplaceChoice[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([
      loadBloodBankDepartment(organizationId, { isDemo }).catch(() => null),
      loadHybridMembers(organizationId, { isDemo }).catch(() => new Set<string>()),
      loadWorkplaceHistory(organizationId, userId, { isDemo }).catch(() => []),
    ]).then(([department, members, rows]) => {
      if (!alive) return
      setBloodBank(department); setHybrid(members.has(membershipId)); setHistory(rows)
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [organizationId, membershipId, userId, isDemo])
  const labRole = isLabRole(role)
  const hint = !bloodBank ? (en ? 'Set the Blood bank department first: Management Centre › Hospital › Hybrid staff.' : 'Ορίστε πρώτα το Τμήμα Αιμοδοσίας: Κέντρο Διαχείρισης › Νοσοκομείο › Υβριδικό προσωπικό.')
    : !labRole ? (en ? 'Only for users with a laboratory role.' : 'Μόνο για χρήστες με ρόλο εργαστηρίου.')
    : (en ? `On sign-in they choose where they work today; in the Blood bank they work as a user of «${bloodBank.name}».` : `Με τη σύνδεση δηλώνει πού εργάζεται σήμερα· στην Αιμοδοσία δουλεύει ως χρήστης του τμήματος «${bloodBank.name}».`)
  async function change(next: boolean) {
    if (busy) return
    setBusy(true)
    try {
      await setMemberHybrid(organizationId, membershipId, next, { isDemo })
      setHybrid(next)
      notify(next ? (en ? 'The user is now hybrid staff.' : 'Ο χρήστης είναι πλέον υβριδικός εργαζόμενος.') : (en ? 'The user is no longer hybrid staff.' : 'Ο χρήστης δεν είναι πλέον υβριδικός εργαζόμενος.'), 'success')
    } catch (error) {
      const code = (error as Error)?.message || ''
      notify(code.includes('BLOOD_BANK_NOT_SET') ? (en ? 'Set the Blood bank department first.' : 'Ορίστε πρώτα το Τμήμα Αιμοδοσίας.') : code.includes('NOT_LABORATORY_ROLE') ? (en ? 'Only users with a laboratory role can be hybrid.' : 'Υβριδικοί μπορούν να είναι μόνο χρήστες με ρόλο εργαστηρίου.') : code.includes('SELF_PRIVILEGE_CHANGE') ? (en ? 'You cannot change your own access.' : 'Δεν μπορείτε να αλλάξετε τη δική σας πρόσβαση.') : (en ? 'The change was not saved.' : 'Η αλλαγή δεν αποθηκεύτηκε.'), 'error')
    } finally { setBusy(false) }
  }
  return <div className={`${className} workplace-hybrid`}>
    <div><strong><MapPin size={15} aria-hidden="true" /> {en ? 'Hybrid staff' : 'Υβριδικό προσωπικό'}</strong></div>
    <CheckboxField label={en ? 'Hybrid staff: Central laboratories and Blood bank' : 'Υβριδικός εργαζόμενος: Κεντρικά εργαστήρια και Αιμοδοσία'} hint={hint} checked={hybrid} disabled={disabled || loading || busy || (!hybrid && (!bloodBank || !labRole))} onChange={value => void change(value)} />
    {(hybrid || history.length > 0) && <div className="workplace-history">
      <strong>{en ? 'Workplaces' : 'Χώροι εργασίας'}</strong>
      {history.length ? <ul className="workplace-history-list">{history.map(row => <li key={row.id}><time dateTime={row.chosenAt}>{athensDateTime(row.chosenAt)}</time><span>{row.workplace === 'blood_bank' && bloodBank?.name && bloodBank.name !== workplaceLabel(row.workplace, en) ? `${workplaceLabel(row.workplace, en)} · ${bloodBank.name}` : workplaceLabel(row.workplace, en)}</span></li>)}</ul> : <p className="workplace-hint">{en ? 'No workplace choice yet.' : 'Δεν έχει γίνει ακόμη επιλογή χώρου εργασίας.'}</p>}
    </div>}
  </div>
}
