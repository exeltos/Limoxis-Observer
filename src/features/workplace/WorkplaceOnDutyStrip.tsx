import { useEffect, useState } from 'react'
import { UsersRound } from 'lucide-react'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { athensTime } from '../platform/platformOverviewShared'
import { onDutyByWorkplace, readsWorkplaces, workplaceLabel, workplaceOfViewer, type BloodBankDepartment, type Workplace, type WorkplaceChoice } from '../../core/workplace/workplaceModel'
import { loadBloodBankDepartment, loadOnDuty } from '../../core/workplace/workplaceService'
import './workplace.css'

// «Σήμερα εργάζονται» (υβριδικό προσωπικό): ποιος είναι σήμερα στα Κεντρικά εργαστήρια και ποιος στην Αιμοδοσία,
// από τις επιλογές της ημέρας. Ο καθένας βλέπει τον δικό του χώρο· η διαχείριση και ο έλεγχος λοιμώξεων και
// τους δύο. Τίποτα όταν το νοσοκομείο δεν έχει ορίσει Αιμοδοσία.
export function WorkplaceOnDutyStrip({ places: forced }: { places?: Workplace[] } = {}) {
  const { language } = useLanguage()
  const en = language === 'en'
  const { tenant, isDemo, role, membership } = useTenant()
  const [bloodBank, setBloodBank] = useState<BloodBankDepartment | null>(null)
  const [rows, setRows] = useState<WorkplaceChoice[] | null>(null)
  const organizationId = tenant?.id || null
  const viewer = workplaceOfViewer(membership, role, bloodBank)
  const allowed = Boolean(forced?.length || viewer || readsWorkplaces(role))
  useEffect(() => {
    let alive = true
    setBloodBank(null); setRows(null)
    loadBloodBankDepartment(organizationId, { isDemo }).then(found => { if (alive) setBloodBank(found) }).catch(() => { if (alive) setBloodBank(null) })
    return () => { alive = false }
  }, [organizationId, isDemo])
  useEffect(() => {
    if (!bloodBank || !allowed) return undefined
    let alive = true
    loadOnDuty(organizationId, { isDemo }).then(found => { if (alive) setRows(found) }).catch(() => { if (alive) setRows(null) })
    return () => { alive = false }
  }, [bloodBank, allowed, organizationId, isDemo])
  if (!bloodBank || !allowed || !rows) return null
  const onDuty = onDutyByWorkplace(rows, hospitalToday())
  const places: Workplace[] = forced?.length ? forced : viewer ? [viewer] : ['laboratory', 'blood_bank']
  return <div className="workplace-on-duty" aria-label={en ? 'On duty today' : 'Σήμερα εργάζονται'}>
    <strong><UsersRound size={15} aria-hidden="true" />{en ? 'On duty today' : 'Σήμερα εργάζονται'}</strong>
    {places.map(place => <span key={place} className="workplace-on-duty-place">
      <span>{place === 'blood_bank' && bloodBank.name ? bloodBank.name : workplaceLabel(place, en)}:</span>
      {onDuty[place].length ? onDuty[place].map(person => <span key={person.userId} className="workplace-on-duty-person">{person.name || (en ? 'User' : 'Χρήστης')}<small>{en ? 'since' : 'από'} {athensTime(person.chosenAt)}</small></span>) : <span className="workplace-on-duty-empty">{en ? 'nobody has chosen yet' : 'καμία επιλογή ακόμη'}</span>}
    </span>)}
  </div>
}
