import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { Field } from '../../design-system/Field'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { formatDateTime } from '../../core/i18n/formatDay'
import { roleLabel } from '../../core/permissions/roleLabels'
import { addIncidentAction, loadIncidentActions, type IncidentAction } from './incidentActionsService'

// «Δράσεις μετά το συμβάν» of the ΟΔΙΠΥ form (owner 02/12/2026): written by the department's manager, the division
// director, Quality or the administrator; each entry shows its author (name · role · department · date and time),
// stamped automatically and never edited — a correction is a new entry.
export function IncidentActionsSection({ incidentId, language, canWrite, isDemo, demoAuthor, onAdded }: { incidentId: string | null | undefined, language: string, canWrite: boolean, isDemo: boolean, demoAuthor: { name: string, role: string, department: string }, onAdded?: () => void }) {
  const en = language === 'en'
  const { notify } = useFeedback()
  const [rows, setRows] = useState<IncidentAction[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    loadIncidentActions(incidentId, { isDemo }).then(list => { if (alive) setRows(list) }).catch(() => { if (alive) setRows([]) })
    return () => { alive = false }
  }, [incidentId, isDemo])
  async function add() {
    if (!incidentId || !text.trim() || busy) return
    setBusy(true)
    try {
      const entry = await addIncidentAction(incidentId, text, { isDemo, demoAuthor })
      setRows(current => [...current, entry]); setText(''); onAdded?.()
      notify(en ? 'The action was recorded.' : 'Η δράση καταγράφηκε.', 'success')
    } catch (error) { notify((error as Error)?.message || (en ? 'The action was not saved.' : 'Η δράση δεν αποθηκεύτηκε.'), 'error') } finally { setBusy(false) }
  }
  return <section className="quality-incident-actions">
    <h4>{en ? 'Actions after the incident' : 'Δράσεις μετά το συμβάν'}</h4>
    {rows.length ? <ol>{rows.map(row => <li key={row.id}><p>{row.body}</p><small>{[row.authorName, roleLabel(row.authorRole, language), row.authorDepartment, formatDateTime(row.createdAt, language)].filter(Boolean).join(' · ')}</small></li>)}</ol>
      : <p className="muted">{en ? 'No action recorded yet.' : 'Δεν έχει καταγραφεί ακόμη δράση.'}</p>}
    {canWrite && <div className="quality-incident-actions-add">
      <Field label={en ? 'New action' : 'Νέα δράση'} hint={en ? 'Your name, role, department and the time are recorded automatically.' : 'Το όνομα, η ιδιότητα, το τμήμα σας και η ώρα καταγράφονται αυτόματα.'}><textarea rows={2} value={text} onChange={event => setText(event.target.value)} /></Field>
      <div><Button disabled={busy || !text.trim()} onClick={add}><Plus size={15} aria-hidden="true" />{en ? 'Add action' : 'Προσθήκη δράσης'}</Button></div>
    </div>}
  </section>
}
