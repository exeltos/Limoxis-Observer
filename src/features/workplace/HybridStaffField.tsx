import { useContext, useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { CheckboxField } from '../../design-system/CheckboxField'
import { DetailList, DetailTicks } from '../../design-system/DetailList'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { TenantContext } from '../../core/tenant/TenantContext'
import { athensDateTime } from '../platform/platformOverviewShared'
import { roleLabel } from '../../core/permissions/roleLabels'
import { choiceLabel, isSecondDepartmentRole, secondDepartmentRole, type WorkplaceChoice, type WorkplaceDepartment } from '../../core/workplace/workplaceModel'
import { loadSecondDepartments, loadWorkplaceHistory, setMemberSecondDepartment } from '../../core/workplace/workplaceService'
import './workplace.css'

// Το κουτάκι είναι σημειωμένο αλλά δεν έχει διαλεχτεί ακόμη τμήμα: η κάρτα δεν αποθηκεύεται.
export const SECOND_DEPARTMENT_PENDING = '__choose__'

// «Εργάζεται και σε δεύτερο τμήμα» στην καρτέλα του χρήστη (Κέντρο Διαχείρισης › Χρήστες, και η καρτέλα χρήστη
// οργανισμού του Ιδιοκτήτη πλατφόρμας), με το ιστορικό «Χώροι εργασίας». Για τους ρόλους τμήματος (Προϊστάμενος
// Τμήματος, Χρήστης Τμήματος, Νοσηλευτής Σύνδεσμος και το προσωπικό του Εργαστηρίου, ιδιοκτήτης 10/12/2026): με το
// κουτάκι εμφανίζεται το «Δεύτερο τμήμα» (όλα τα ενεργά τμήματα εκτός από το κύριο). Το ιστορικό μένει πάντα ορατό.
// Μέρος της φόρμας της κάρτας: η τιμή είναι το πρόχειρο (value/onChange: '' = όχι, id τμήματος, ή
// SECOND_DEPARTMENT_PENDING) και η αλλαγή αποθηκεύεται με το «Αποθήκευση» της κάρτας (saveMemberSecondDepartment).
// onLoaded: η αποθηκευμένη τιμή. view: η κλειδωμένη κάρτα δείχνει «✓ Δεύτερο τμήμα: …» ή «Όχι», χωρίς κουτάκι.
export function HybridStaffField({ organizationId, membershipId, userId, role, mainDepartmentId = null, departments = [], isDemo: demoProp, disabled = false, view = false, className = 'management-user-section', value, onChange, onLoaded, reloadKey = 0 }: { organizationId: string | null | undefined, membershipId: string, userId?: string | null, role?: string | null, mainDepartmentId?: string | null, departments?: readonly { id: string, name: string, nameEn?: string }[], isDemo?: boolean, disabled?: boolean, view?: boolean, className?: string, value?: string | null, onChange?: (next: string) => void, onLoaded?: (saved: string) => void, reloadKey?: number }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const tenantDemo = Boolean(useContext(TenantContext)?.isDemo)
  const isDemo = demoProp ?? tenantDemo
  const [second, setSecond] = useState<WorkplaceDepartment | null>(null)
  const [history, setHistory] = useState<WorkplaceChoice[]>([])
  const [loading, setLoading] = useState(true)
  const loaded = useRef(onLoaded)
  loaded.current = onLoaded
  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([
      loadSecondDepartments(organizationId, { isDemo }).catch(() => new Map<string, WorkplaceDepartment>()),
      loadWorkplaceHistory(organizationId, userId, { isDemo }).catch(() => []),
    ]).then(([members, rows]) => {
      if (!alive) return
      const saved = members.get(membershipId) || null
      setSecond(saved); setHistory(rows); loaded.current?.(saved?.id || '')
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [organizationId, membershipId, userId, isDemo, reloadKey])
  const eligible = isSecondDepartmentRole(role)
  const historyList = <div className="workplace-history">
      <strong>{en ? 'Workplaces' : 'Χώροι εργασίας'}</strong>
      {history.length ? <ul className="workplace-history-list">{history.map(row => <li key={row.id}><time dateTime={row.chosenAt}>{athensDateTime(row.chosenAt)}</time><span>{choiceLabel(row, en)}</span></li>)}</ul> : <p className="workplace-hint">{en ? 'No workplace choice yet.' : 'Δεν έχει γίνει ακόμη επιλογή χώρου εργασίας.'}</p>}
    </div>
  const draft = value ?? second?.id ?? ''
  const checked = Boolean(draft)
  const nameOf = (id: string) => { const found = departments.find(item => item.id === id); return found ? (en ? found.nameEn || found.name : found.name) : id === second?.id ? second.name : '' }
  // Όλα τα τμήματα εκτός από το κύριο· το αποθηκευμένο δεύτερο μένει στη λίστα ακόμη κι αν δεν είναι πια ενεργό.
  const options = [...departments.filter(item => item.id !== mainDepartmentId), ...(second && !departments.some(item => item.id === second.id) ? [{ id: second.id, name: second.name }] : [])]
  const label = en ? 'Also works in a second department' : 'Εργάζεται και σε δεύτερο τμήμα'
  const asRole = roleLabel(secondDepartmentRole(role), language)
  const hint = en ? `On sign-in they choose which of the two departments they work in today; in both as «${asRole}».` : `Με τη σύνδεση δηλώνει σε ποιο από τα δύο τμήματα εργάζεται σήμερα· και στα δύο ως «${asRole}».`
  const sameAsMain = Boolean(mainDepartmentId && draft === mainDepartmentId)
  // Όχι ρόλος τμήματος: χωρίς κουτάκι· μόνο το ιστορικό, αν υπάρχει.
  if (!eligible) return history.length ? <div className={`${className} workplace-hybrid`}>{historyList}</div> : null
  const savedName = second ? nameOf(second.id) || second.name : ''
  return <div className={`${className} workplace-hybrid`}>
    {view ? <DetailList stacked sections={[{ key: 'hybrid', items: [{ key: 'hybrid', label: en ? 'Hybrid staff' : 'Υβριδικό προσωπικό', value: loading ? null : <DetailTicks items={second ? [`${en ? 'Second department' : 'Δεύτερο τμήμα'}: ${savedName}`] : []} none={en ? 'No' : 'Όχι'} /> }] }]} /> : <>
    <div><strong><MapPin size={15} aria-hidden="true" /> {en ? 'Hybrid staff' : 'Υβριδικό προσωπικό'}</strong></div>
    <CheckboxField label={label} hint={hint} checked={checked} disabled={disabled || loading || !onChange} onChange={next => onChange?.(next ? (second?.id && second.id !== mainDepartmentId ? second.id : SECOND_DEPARTMENT_PENDING) : '')} />
    {checked && <label className="field workplace-second-field"><span>{en ? 'Second department' : 'Δεύτερο τμήμα'}</span><select value={draft === SECOND_DEPARTMENT_PENDING ? '' : draft} disabled={disabled || loading || !onChange} onChange={event => onChange?.(event.target.value || SECOND_DEPARTMENT_PENDING)}>
      <option value="">{en ? 'Choose a department…' : 'Επιλέξτε τμήμα…'}</option>
      {options.map(item => <option key={item.id} value={item.id}>{en ? ('nameEn' in item && item.nameEn) || item.name : item.name}</option>)}
    </select></label>}
    {checked && sameAsMain && <p className="workplace-hint" role="alert">{en ? 'The second department must differ from the main department.' : 'Το δεύτερο τμήμα πρέπει να είναι άλλο από το κύριο τμήμα.'}</p>}
    </>}
    {(checked || history.length > 0) && historyList}
  </div>
}

// Το πρόχειρο μπορεί να αποθηκευτεί: όχι σημειωμένο χωρίς τμήμα, όχι ίδιο με το κύριο τμήμα.
export const secondDepartmentDraftValid = (value: string | null | undefined, mainDepartmentId?: string | null): boolean =>
  value !== SECOND_DEPARTMENT_PENDING && !(value && mainDepartmentId && value === mainDepartmentId)

// Η αποθήκευση του «Εργάζεται και σε δεύτερο τμήμα» από το «Αποθήκευση» της κάρτας· το σφάλμα με κείμενο για τον χρήστη.
export async function saveMemberSecondDepartment(organizationId: string | null | undefined, membershipId: string, next: string | null, { isDemo = false, en = false }: { isDemo?: boolean, en?: boolean } = {}): Promise<void> {
  try {
    await setMemberSecondDepartment(organizationId, membershipId, next && next !== SECOND_DEPARTMENT_PENDING ? next : null, { isDemo })
  } catch (error) {
    const code = (error as Error)?.message || ''
    throw new Error(code.includes('NOT_DEPARTMENT_ROLE') ? (en ? 'Only department roles can work in a second department.' : 'Σε δεύτερο τμήμα μπορεί να εργάζεται μόνο ρόλος τμήματος.')
      : code.includes('SAME_AS_MAIN_DEPARTMENT') ? (en ? 'The second department must differ from the main department.' : 'Το δεύτερο τμήμα πρέπει να είναι άλλο από το κύριο τμήμα.')
      : code.includes('MAIN_DEPARTMENT_REQUIRED') ? (en ? 'Save the user’s department first.' : 'Αποθηκεύστε πρώτα το τμήμα του χρήστη.')
      : code.includes('DEPARTMENT_NOT_FOUND') ? (en ? 'The second department was not found among the active departments.' : 'Το δεύτερο τμήμα δεν βρέθηκε στα ενεργά τμήματα.')
      : code.includes('SELF_PRIVILEGE_CHANGE') ? (en ? 'You cannot change your own access.' : 'Δεν μπορείτε να αλλάξετε τη δική σας πρόσβαση.')
      : (en ? 'The «Also works in a second department» change was not saved.' : 'Η αλλαγή «Εργάζεται και σε δεύτερο τμήμα» δεν αποθηκεύτηκε.'))
  }
}
