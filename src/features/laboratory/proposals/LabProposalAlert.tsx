import './labProposals.css'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FlaskConical, Minus } from 'lucide-react'
import { Button } from '../../../design-system/Button'
import { useLanguage } from '../../../core/i18n/LanguageContext'
import { formatDay } from '../../../core/i18n/formatDay'
import { sampleTypeLabel } from '../laboratoryCloudService'
import { useLabProposals } from './LabProposalContext'
import { proposalSubjectLabel } from './labProposalModel'
import { LabProposalCompleteDialog, LabProposalDismissDialog } from './LabProposalViews'
import type { LabProposal } from './labProposalModel'

// The department's alert (owner 10/12/2026): while the central laboratory has a positive waiting for the department,
// a window stays over the screen for its manager, users and link nurse. It does not close by itself and cannot be
// postponed: it can only be made smaller (× or Escape) into a bar at the top, which stays until someone of the
// department answers. Patients appear by initials only; the full name is shown inside «Complete the registration».
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function LabProposalAlert({ hold = false }: { hold?: boolean }) {
  const { t, language } = useLanguage()
  const en = language === 'en'
  const { pendingMine } = useLabProposals()
  const navigate = useNavigate()
  const location = useLocation()
  const [minimised, setMinimised] = useState(false)
  const [answer, setAnswer] = useState<{ proposal: LabProposal, kind: 'complete' | 'dismiss' } | null>(null)
  const seen = useRef<Set<string>>(new Set())
  const dialogRef = useRef<HTMLDivElement>(null)
  const ids = pendingMine.map(item => item.id).join('|')
  // A new proposal opens the window again, even when it had been made smaller.
  useEffect(() => {
    const fresh = pendingMine.some(item => !seen.current.has(item.id))
    pendingMine.forEach(item => seen.current.add(item.id))
    if (fresh) setMinimised(false)
  }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps
  // The bell's item opens the window (/my-department?labProposals=1).
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('labProposals') !== '1') return
    setMinimised(false)
    params.delete('labProposals')
    navigate({ pathname: location.pathname, search: params.toString() ? `?${params}` : '' }, { replace: true })
  }, [location.search, location.pathname, navigate])
  const open = pendingMine.length > 0 && !minimised && !answer && !hold
  useEffect(() => {
    if (!open) return undefined
    const node = dialogRef.current
    const previous = document.activeElement as HTMLElement | null
    node?.querySelector<HTMLElement>('.lab-proposal-alert-list button')?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setMinimised(true); return }
      if (event.key !== 'Tab' || !node) return
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (!items.length) return
      const first = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      else if (!node.contains(document.activeElement)) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); previous?.focus?.() }
  }, [open])
  if (!pendingMine.length) return null
  const count = pendingMine.length
  const title = count === 1 ? (en ? 'A positive sample from the laboratory' : 'Θετικό δείγμα από το εργαστήριο') : (en ? `${count} positive samples from the laboratory` : `${count} θετικά δείγματα από το εργαστήριο`)
  const lead = en ? 'The central laboratory has proposed these positives to your department. Complete each registration, or answer that it is not for your department.' : 'Το κεντρικό εργαστήριο πρότεινε αυτά τα θετικά στο τμήμα σας. Ολοκληρώστε την καταχώριση ή απαντήστε ότι δεν αφορά το τμήμα.'
  const dialogs = answer && (answer.kind === 'complete'
    ? <LabProposalCompleteDialog proposal={answer.proposal} onClose={() => setAnswer(null)}/>
    : <LabProposalDismissDialog proposal={answer.proposal} onClose={() => setAnswer(null)}/>)
  if (minimised || hold || answer) return <>
    {!answer && <div className="lab-proposal-banner" role="status"><FlaskConical size={16} aria-hidden="true"/><span><strong>{title}</strong> {en ? 'waiting for your department.' : 'σε αναμονή για το τμήμα σας.'}</span><Button onClick={() => setMinimised(false)}>{en ? 'Open' : 'Άνοιγμα'}</Button></div>}
    {dialogs}
  </>
  return <div className="modal-backdrop lab-proposal-alert-backdrop">
    <div ref={dialogRef} className="lab-proposal-alert" role="alertdialog" aria-modal="true" aria-labelledby="lab-proposal-alert-title" aria-describedby="lab-proposal-alert-lead">
      <header className="lab-proposal-alert-head">
        <span className="lab-proposal-alert-icon" aria-hidden="true"><FlaskConical size={22}/></span>
        <div><small>{en ? 'Central laboratory' : 'Κεντρικό εργαστήριο'}</small><h2 id="lab-proposal-alert-title">{title}</h2></div>
        <button type="button" className="lab-proposal-alert-minimise" onClick={() => setMinimised(true)} aria-label={en ? 'Make smaller' : 'Σμίκρυνση'} title={en ? 'Make smaller (Esc)' : 'Σμίκρυνση (Esc)'}><Minus size={18} aria-hidden="true"/></button>
      </header>
      <p id="lab-proposal-alert-lead" className="lab-proposal-alert-lead">{lead}</p>
      <ul className="lab-proposal-alert-list">
        {pendingMine.map(item => <li key={item.id}>
          <div className="lab-proposal-alert-item">
            <strong>{proposalSubjectLabel(item, { language })}</strong>
            <span>{sampleTypeLabel(item.sampleType, t, language)} · <i>{item.organism}</i>{item.resistance ? ` · ${item.resistance}` : ''}</span>
            <small>{`${en ? 'Taken' : 'Λήψη'} ${formatDay(item.collectedAt, language)}`}{item.labNumber ? ` · ${en ? 'Lab no.' : 'Αρ. εργαστηρίου'} ${item.labNumber}` : ''}</small>
          </div>
          <div className="lab-proposal-alert-actions">
            <Button onClick={() => setAnswer({ proposal: item, kind: 'complete' })}>{en ? 'Complete the registration' : 'Ολοκλήρωση καταχώρησης'}</Button>
            <Button variant="secondary" onClick={() => setAnswer({ proposal: item, kind: 'dismiss' })}>{en ? 'Not for this department' : 'Δεν αφορά το τμήμα'}</Button>
          </div>
        </li>)}
      </ul>
    </div>
  </div>
}
