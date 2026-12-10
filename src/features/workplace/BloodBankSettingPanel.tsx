import { useEffect, useState } from 'react'
import { SaveButton } from '../../design-system/SaveButton'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useDepartments } from '../management/useLibraries'
import { loadBloodBankDepartment, loadLaboratoryDepartment, setBloodBankDepartment, setLaboratoryDepartment } from '../../core/workplace/workplaceService'
import './workplace.css'

// Κέντρο Διαχείρισης › Νοσοκομείο › «Υβριδικό προσωπικό»: ποιο τμήμα είναι η Αιμοδοσία. Χωρίς αυτό η επιλογή
// «Εργάζεται και στην Αιμοδοσία» στην καρτέλα του χρήστη μένει ανενεργή. Δεν δείχνει ποιος εργάζεται σήμερα (ιδιοκτήτης 10/12/2026).
// Δίπλα της η ρύθμιση «Τμήμα εργαστηρίου» (ιδιοκτήτης 10/12/2026): οι Προϊστάμενοι και οι Χρήστες αυτού του τμήματος
// είναι το προσωπικό του εργαστηρίου (ρόλοι laboratory_head / laboratory, labDepartmentModel).
export function BloodBankSettingPanel() {
  const { language } = useLanguage()
  const en = language === 'en'
  const { notify } = useFeedback()
  const { tenant, isDemo } = useTenant()
  const { departments } = useDepartments()
  const [saved, setSaved] = useState('')
  const [draft, setDraft] = useState('')
  const [labSaved, setLabSaved] = useState('')
  const [labDraft, setLabDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const organizationId = tenant?.id || null
  useEffect(() => {
    let alive = true
    loadBloodBankDepartment(organizationId, { isDemo }).then(found => { if (alive) { setSaved(found?.id || ''); setDraft(found?.id || '') } }).catch(() => {})
    loadLaboratoryDepartment(organizationId, { isDemo }).then(found => { if (alive) { setLabSaved(found?.id || ''); setLabDraft(found?.id || '') } }).catch(() => {})
    return () => { alive = false }
  }, [organizationId, isDemo])
  const labSame = Boolean(labDraft && labDraft === draft)
  async function save() {
    setSaving(true)
    try {
      if (labDraft !== labSaved) { await setLaboratoryDepartment(organizationId, labDraft || null, { isDemo }); setLabSaved(labDraft) }
      if (draft !== saved) { await setBloodBankDepartment(organizationId, draft || null, { isDemo }); setSaved(draft) }
      notify(en ? 'The departments were saved.' : 'Τα τμήματα αποθηκεύτηκαν.', 'success')
    } catch (error) {
      const code = (error as Error)?.message || ''
      notify(code.includes('SAME_AS_BLOOD_BANK') ? (en ? 'The Laboratory and the Blood bank must be different departments.' : 'Το Εργαστήριο και η Αιμοδοσία πρέπει να είναι διαφορετικά τμήματα.') : code || (en ? 'Save failed.' : 'Αποτυχία αποθήκευσης.'), 'error')
    } finally { setSaving(false) }
  }
  const withSaved = (list: typeof departments, id: string) => departments.some(item => item.id === id) || !id ? list : [...list, { id, name: id, nameEn: id, departmentType: 'general' }]
  const options = withSaved(departments, saved)
  const labOptions = withSaved(departments, labSaved)
  return <section className="management-section">
    <div className="section-toolbar"><div><h2>{en ? 'Hybrid staff' : 'Υβριδικό προσωπικό'}</h2><p>{en ? 'Which department is the Laboratory and which the Blood bank. Laboratory staff who also work in the Blood bank say on sign-in where they work today; every change is kept with the time.' : 'Ποιο τμήμα είναι το Εργαστήριο και ποιο η Αιμοδοσία. Το προσωπικό του εργαστηρίου που εργάζεται και στην Αιμοδοσία δηλώνει με τη σύνδεση πού εργάζεται σήμερα· κάθε αλλαγή κρατιέται με την ώρα.'}</p></div></div>
    <div className="workplace-settings">
      <label className="field"><span>{en ? 'Laboratory department' : 'Τμήμα εργαστηρίου'}</span><select value={labDraft} onChange={event => setLabDraft(event.target.value)}><option value="">{en ? 'Not set' : 'Δεν έχει οριστεί'}</option>{labOptions.map(item => <option key={item.id} value={item.id}>{en ? item.nameEn || item.name : item.name}</option>)}</select></label>
      <p className="workplace-hint">{en ? 'The Heads and Users of this department are the laboratory staff: in Users choose «Department Manager» or «Department User» and this department.' : 'Οι Προϊστάμενοι και οι Χρήστες αυτού του τμήματος είναι το προσωπικό του εργαστηρίου: στους Χρήστες διαλέγετε «Προϊστάμενος Τμήματος» ή «Χρήστης Τμήματος» και αυτό το τμήμα.'}</p>
      <label className="field"><span>{en ? 'Blood bank department' : 'Τμήμα Αιμοδοσίας'}</span><select value={draft} onChange={event => setDraft(event.target.value)}><option value="">{en ? 'Not set' : 'Δεν έχει οριστεί'}</option>{options.map(item => <option key={item.id} value={item.id}>{en ? item.nameEn || item.name : item.name}</option>)}</select></label>
      {labSame && <p className="workplace-hint" role="alert">{en ? 'The Laboratory and the Blood bank must be different departments.' : 'Το Εργαστήριο και η Αιμοδοσία πρέπει να είναι διαφορετικά τμήματα.'}</p>}
      <p className="workplace-hint">{en ? 'Mark hybrid users in Users › laboratory user › «Also works in the Blood bank». They also become members of this department, so they can run its checks and cultures.' : 'Τους υβριδικούς χρήστες τους σημειώνετε στους Χρήστες › χρήστης του εργαστηρίου › «Εργάζεται και στην Αιμοδοσία». Γίνονται και μέλη αυτού του τμήματος, ώστε να εκτελούν τους ελέγχους και τις καλλιέργειές του.'}</p>
    </div>
    <div className="inline-edit-footer">{(draft !== saved || labDraft !== labSaved) && <SaveButton loading={saving} disabled={saving || labSame} onClick={() => void save()}>{en ? 'Save' : 'Αποθήκευση'}</SaveButton>}</div>
  </section>
}
