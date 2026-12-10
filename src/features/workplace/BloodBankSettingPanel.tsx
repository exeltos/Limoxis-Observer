import { useEffect, useState } from 'react'
import { SaveButton } from '../../design-system/SaveButton'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useDepartments } from '../management/useLibraries'
import { loadBloodBankDepartment, setBloodBankDepartment } from '../../core/workplace/workplaceService'
import { WorkplaceOnDutyStrip } from './WorkplaceOnDutyStrip'
import './workplace.css'

// Κέντρο Διαχείρισης › Νοσοκομείο › «Υβριδικό προσωπικό»: ποιο τμήμα είναι η Αιμοδοσία. Χωρίς αυτό η επιλογή
// «Υβριδικός εργαζόμενος» στην καρτέλα του χρήστη μένει ανενεργή. Από κάτω: ποιος εργάζεται σήμερα πού.
export function BloodBankSettingPanel() {
  const { language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const { tenant, isDemo } = useTenant()
  const { departments } = useDepartments()
  const [saved, setSaved] = useState('')
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [revision, setRevision] = useState(0)
  const organizationId = tenant?.id || null
  useEffect(() => {
    let alive = true
    loadBloodBankDepartment(organizationId, { isDemo }).then(found => { if (alive) { setSaved(found?.id || ''); setDraft(found?.id || '') } }).catch(() => {})
    return () => { alive = false }
  }, [organizationId, isDemo])
  async function save() {
    setSaving(true)
    try {
      await setBloodBankDepartment(organizationId, draft || null, { isDemo })
      setSaved(draft); setRevision(value => value + 1)
      notify(en ? 'The Blood bank department was saved.' : 'Το Τμήμα Αιμοδοσίας αποθηκεύτηκε.', 'success')
    } catch (error) {
      notify((error as Error)?.message || (en ? 'Save failed.' : 'Αποτυχία αποθήκευσης.'), 'error')
    } finally { setSaving(false) }
  }
  const options = departments.some(item => item.id === saved) || !saved ? departments : [...departments, { id: saved, name: saved, nameEn: saved, departmentType: 'general' }]
  return <section className="management-section">
    <div className="section-toolbar"><div><h2>{en ? 'Hybrid staff' : 'Υβριδικό προσωπικό'}</h2><p>{en ? 'Laboratory staff who also work in the Blood bank. On sign-in they say where they work today; every change is kept with the time.' : 'Προσωπικό του εργαστηρίου που εργάζεται και στην Αιμοδοσία. Με τη σύνδεση δηλώνει πού εργάζεται σήμερα· κάθε αλλαγή κρατιέται με την ώρα.'}</p></div></div>
    <div className="workplace-settings">
      <label className="field"><span>{en ? 'Blood bank department' : 'Τμήμα Αιμοδοσίας'}</span><select value={draft} onChange={event => setDraft(event.target.value)}><option value="">{en ? 'Not set' : 'Δεν έχει οριστεί'}</option>{options.map(item => <option key={item.id} value={item.id}>{en ? item.nameEn || item.name : item.name}</option>)}</select></label>
      <p className="workplace-hint">{en ? 'Mark hybrid users in Users › user › «Hybrid staff: Central laboratories and Blood bank». They also become members of this department, so they can run its checks and cultures.' : 'Τους υβριδικούς χρήστες τους σημειώνετε στους Χρήστες › χρήστης › «Υβριδικός εργαζόμενος: Κεντρικά εργαστήρια και Αιμοδοσία». Γίνονται και μέλη αυτού του τμήματος, ώστε να εκτελούν τους ελέγχους και τις καλλιέργειές του.'}</p>
      <WorkplaceOnDutyStrip key={revision} places={['laboratory', 'blood_bank']} />
    </div>
    <div className="inline-edit-footer">{draft !== saved && <SaveButton loading={saving} disabled={saving} onClick={() => void save()}>{en ? 'Save' : 'Αποθήκευση'}</SaveButton>}</div>
  </section>
}
