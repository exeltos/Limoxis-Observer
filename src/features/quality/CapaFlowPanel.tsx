import { ArrowRight, Check } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { formatDay } from '../../core/i18n/formatDay'
import { subActionProgress } from './qualityDeviations'
import { EFFECTIVENESS, vocabularyLabel } from './qualityVocabulary'
import type { QualityRecord } from './qualityTypes'

// The flow of a corrective action beside its details, as a deviation has
// (owner, 12/12/2026): opened → steps → effectiveness → closed. A step opens
// the tab where it is done; the button under the steps does the next one.
type CapaStep = { id: string, status: string, tab: string, label: string, note: string }

export function capaFlow(record: QualityRecord, language = 'el'): CapaStep[] {
  const en = language === 'en'
  const closed = record.status === 'closed'
  const progress = subActionProgress(record.subActions || [])
  const stepsDone = closed || record.status === 'verification' || (progress.total > 0 && progress.done === progress.total)
  const checked = ['effective', 'notEffective'].includes(record.effectivenessStatus as string)
  const effectivenessDone = closed || checked
  const steps = [
    { id: 'opened', done: true, tab: 'details', label: en ? 'Opened' : 'Άνοιξε', note: (opened => opened ? formatDay(opened, language) : '')(record.date || String(record.createdAt || '').slice(0, 10)) },
    { id: 'steps', done: stepsDone, tab: 'steps', label: en ? 'Steps' : 'Βήματα', note: progress.total ? (en ? `${progress.done}/${progress.total} done` : `${progress.done}/${progress.total} ολοκληρώθηκαν`) : (en ? 'Add the steps and who does them' : 'Προσθέστε τα βήματα και ποιος τα κάνει') },
    { id: 'effectiveness', done: effectivenessDone, tab: 'details', label: en ? 'Effectiveness' : 'Αποτελεσματικότητα', note: [vocabularyLabel(EFFECTIVENESS, record.effectivenessStatus || 'pending', language), record.effectivenessDue && !checked ? `${en ? 'by' : 'έως'} ${formatDay(record.effectivenessDue, language)}` : ''].filter(Boolean).join(' · ') },
    { id: 'closed', done: closed, tab: 'details', label: en ? 'Closed' : 'Κλείσιμο', note: closed ? (en ? 'The action is closed' : 'Η ενέργεια έκλεισε') : '' },
  ]
  const current = steps.findIndex(step => !step.done)
  return steps.map((step, index) => ({ id: step.id, tab: step.tab, label: step.label, note: step.note, status: step.done ? 'done' : index === current ? 'current' : 'todo' }))
}

// The next step for whoever manages the action: its label, the tab it opens and whether it opens for editing.
export function nextCapaStep(steps: CapaStep[], en: boolean) {
  const current = steps.find(step => step.status === 'current')?.id
  if (current === 'steps') return { tab: 'steps', edit: false, label: en ? 'Steps and progress' : 'Βήματα και πρόοδος' }
  if (current === 'effectiveness') return { tab: 'details', edit: true, label: en ? 'Check effectiveness' : 'Έλεγχος αποτελεσματικότητας' }
  if (current === 'closed') return { tab: 'details', edit: true, label: en ? 'Close the action' : 'Κλείσιμο ενέργειας' }
  return null
}

export function CapaFlowPanel({ record, language = 'el', activeTab, canAct = false, onOpen }: { record: QualityRecord, language?: string, activeTab: string, canAct?: boolean, onOpen: (tab: string, edit?: boolean) => void }) {
  const en = language === 'en'
  const steps = capaFlow(record, language)
  const next = canAct ? nextCapaStep(steps, en) : null
  return (
    <aside className="quality-record-aside">
      <section className="risk-panel quality-panel">
        <header><h3>{en ? 'Flow' : 'Πορεία'}</h3></header>
        <ol className="quality-flow" aria-label={en ? 'Corrective action flow' : 'Ροή διορθωτικής ενέργειας'}>
          {steps.map((step, index) => (
            <li key={step.id} className={`is-${step.status}${step.tab === activeTab && step.status === 'current' ? ' is-open' : ''}`}>
              <button type="button" onClick={() => onOpen(step.tab)} aria-current={step.status === 'current' ? 'step' : undefined}>
                <span className="quality-flow-mark">{step.status === 'done' ? <Check size={12} /> : index + 1}</span>
                <span className="quality-flow-text"><strong>{step.label}</strong><small>{step.note}</small></span>
              </button>
            </li>
          ))}
        </ol>
        {next && <div className="quality-next-step">
          <Button variant="primary" onClick={() => onOpen(next.tab, next.edit)}><ArrowRight size={15} />{next.label}</Button>
        </div>}
      </section>
    </aside>
  )
}
