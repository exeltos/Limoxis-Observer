import { useEffect, useRef, useState } from 'react'
import { Building2, FlaskConical, MapPin } from 'lucide-react'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useOptionalFeedback } from '../../core/feedback/FeedbackContext'
import { secondDepartmentRole, workplaceSlotName, type WorkplaceSlot } from '../../core/workplace/workplaceModel'
import { roleLabel } from '../../core/permissions/roleLabels'
import type { HybridWorkplace } from '../../core/workplace/useHybridWorkplace'
import './workplace.css'

// «Πού εργάζεστε σήμερα;» (υβριδικό προσωπικό, ιδιοκτήτης 10/12/2026): ο χρήστης με δεύτερο τμήμα διαλέγει ένα από
// τα δύο τμήματά του, με το όνομά τους. Χωρίς επιλογή για σήμερα δεν μπορεί να το παραλείψει (είναι η αρχή της
// βάρδιας)· από το μενού χρήστη ανοίγει ξανά για αλλαγή μέσα στη βάρδια, τότε με «Ακύρωση». Κάθε επιλογή γράφεται
// ως νέα εγγραφή του ιστορικού.
export function WorkplaceGate({ helpPreview = false }: { helpPreview?: boolean }) {
  const { workplace } = useTenant()
  // Στο παράθυρο προεπισκόπησης του Κέντρου βοήθειας δεν εμφανίζεται.
  if (!workplace?.applies || helpPreview) return null
  if (!workplace.required && !workplace.changing) return null
  return <WorkplacePicker workplace={workplace} />
}

export function WorkplacePicker({ workplace }: { workplace: HybridWorkplace }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const feedback = useOptionalFeedback()
  const [busy, setBusy] = useState<WorkplaceSlot | null>(null)
  const firstRef = useRef<HTMLButtonElement>(null)
  const required = workplace.required
  useEffect(() => { firstRef.current?.focus() }, [])
  async function pick(next: WorkplaceSlot) {
    if (busy) return
    if (!required && next === workplace.workplace) { workplace.closeChange(); return }
    setBusy(next)
    try {
      await workplace.choose(next)
      feedback?.notify(en ? `Workplace: ${workplaceSlotName(workplace, next, true)}.` : `Χώρος εργασίας: ${workplaceSlotName(workplace, next, false)}.`, 'success')
    } catch (error) {
      feedback?.notify((error as Error)?.message === 'NETWORK_ACCESS_BLOCKED' ? (en ? 'The choice is recorded only from the hospital network.' : 'Η επιλογή καταγράφεται μόνο από το δίκτυο του νοσοκομείου.') : (en ? 'The choice was not saved. Try again.' : 'Η επιλογή δεν αποθηκεύτηκε. Δοκιμάστε ξανά.'), 'error')
    } finally {
      setBusy(null)
    }
  }
  // Ο ρόλος στο δεύτερο τμήμα (ο Προϊστάμενος εργαστηρίου εκεί είναι Προϊστάμενος Τμήματος).
  const secondRole = roleLabel(secondDepartmentRole(workplace.role), language)
  const mainName = workplaceSlotName(workplace, 'main', en), secondName = workplace.secondName
  const options: { id: WorkplaceSlot, icon: typeof FlaskConical, hint: string }[] = [
    { id: 'main', icon: workplace.mainLaboratory ? FlaskConical : Building2, hint: workplace.mainLaboratory ? (en ? 'Samples, results and the laboratory’s checks.' : 'Δείγματα, αποτελέσματα και οι έλεγχοι του εργαστηρίου.') : (en ? `Your department: checks, cultures and documents of «${mainName}».` : `Το τμήμα σας: έλεγχοι, καλλιέργειες και έγγραφα του τμήματος «${mainName}».`) },
    { id: 'second', icon: Building2, hint: en ? `Second department, as ${secondRole}: checks, cultures and documents of «${secondName}».` : `Δεύτερο τμήμα, ως ${secondRole}: έλεγχοι, καλλιέργειες και έγγραφα του τμήματος «${secondName}».` },
  ]
  return <div className="workplace-gate" role="dialog" aria-modal="true" aria-labelledby="workplace-gate-title" onKeyDown={event => { if (event.key === 'Escape' && !required) { event.preventDefault(); workplace.closeChange() } }}>
    <div className="workplace-gate-card">
      <span className="workplace-gate-icon" aria-hidden="true"><MapPin size={24} /></span>
      <h2 id="workplace-gate-title">{required ? (en ? 'Where are you working today?' : 'Πού εργάζεστε σήμερα;') : (en ? 'Change workplace' : 'Αλλαγή χώρου εργασίας')}</h2>
      <p>{required ? (en ? 'Choose where your shift starts. It is recorded with the date and time; you can change it during the shift from your user menu.' : 'Επιλέξτε πού ξεκινά η βάρδιά σας. Καταγράφεται με ημερομηνία και ώρα· μπορείτε να την αλλάξετε μέσα στη βάρδια από το μενού χρήστη.') : (en ? 'The change is recorded with the time, so it is known who worked where.' : 'Η αλλαγή καταγράφεται με την ώρα, ώστε να είναι γνωστό ποιος εργάστηκε πού.')}</p>
      <div className="workplace-gate-options">
        {options.map((option, index) => {
          const Icon = option.icon
          const current = workplace.workplace === option.id
          return <button key={option.id} ref={index === 0 ? firstRef : undefined} type="button" className={`workplace-gate-option${current ? ' is-current' : ''}`} aria-pressed={current} disabled={Boolean(busy)} onClick={() => void pick(option.id)}>
            <Icon size={26} aria-hidden="true" />
            <strong>{option.id === 'second' ? secondName : mainName}</strong>
            <small>{option.hint}</small>
            {current && <b className="workplace-gate-now">{en ? 'Now' : 'Τώρα'}</b>}
            {busy === option.id && <b className="workplace-gate-now">{en ? 'Saving…' : 'Αποθήκευση…'}</b>}
          </button>
        })}
      </div>
      {!required && <button type="button" className="workplace-gate-cancel" onClick={workplace.closeChange}>{en ? 'Cancel' : 'Ακύρωση'}</button>}
    </div>
  </div>
}
