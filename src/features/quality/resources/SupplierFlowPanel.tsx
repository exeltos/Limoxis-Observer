import { ArrowRight, Check } from 'lucide-react'
import { Button } from '../../../design-system/Button'
import { formatDay } from '../../../core/i18n/formatDay'
import { formatPercent } from './supplierTemplates'
import { approvalLabel } from './resourceModel'
import type { SupplierRow } from './resourceTypes'
import '../risk/riskAssessment.css'

// The supplier's flow beside its evaluations, as a corrective action has
// (owner, 13/12/2026): evaluation → certificates → nonconformities → approval.
// A step opens where it is done; the button under the steps does the next one.
export type SupplierStepId = 'evaluation' | 'certificates' | 'nonconformities' | 'approval'
type SupplierStep = { id: SupplierStepId, status: string, label: string, note: string }

export function supplierFlow(row: SupplierRow, language = 'el'): SupplierStep[] {
  const en = language === 'en'
  const evaluated = Boolean(row.latestEvaluation)
  const certificates = (row.expiredCertificates || 0) + (row.expiringCertificates || 0)
  const open = row.openNonconformities || 0
  const steps = [
    { id: 'evaluation' as const, done: evaluated && !row.evaluationDue, label: en ? 'Evaluation' : 'Αξιολόγηση',
      note: !evaluated ? (en ? 'Not evaluated yet' : 'Δεν έχει αξιολογηθεί')
        : row.evaluationDue ? `${en ? 'Due' : 'Οφείλεται'}${row.nextEvaluation ? ` ${en ? 'since' : 'από'} ${formatDay(row.nextEvaluation, language)}` : ''}`
        : [formatDay(row.latestEvaluation?.evaluatedOn, language), row.score != null ? formatPercent(row.score, language) : '', row.nextEvaluation ? `${en ? 'next' : 'επόμενη'} ${formatDay(row.nextEvaluation, language)}` : ''].filter(Boolean).join(' · ') },
    { id: 'certificates' as const, done: certificates === 0, label: en ? 'Certificates' : 'Πιστοποιητικά',
      note: certificates === 0 ? (en ? 'Up to date' : 'Σε ισχύ')
        : [row.expiredCertificates ? (en ? `${row.expiredCertificates} expired` : `${row.expiredCertificates} ληγμέν${row.expiredCertificates === 1 ? 'ο' : 'α'}`) : '', row.expiringCertificates ? (en ? `${row.expiringCertificates} expiring` : `${row.expiringCertificates} λήγ${row.expiringCertificates === 1 ? 'ει' : 'ουν'}`) : ''].filter(Boolean).join(' · ') },
    { id: 'nonconformities' as const, done: open === 0, label: en ? 'Nonconformities' : 'Μη συμμορφώσεις',
      note: open === 0 ? (en ? 'None open' : 'Καμία ανοιχτή') : (en ? `${open} open` : `${open} ανοιχτ${open === 1 ? 'ή' : 'ές'}`) },
    { id: 'approval' as const, done: row.approval === 'approved', label: en ? 'Approval' : 'Έγκριση', note: approvalLabel(row.approval, language) },
  ]
  const current = steps.findIndex(step => !step.done)
  return steps.map((step, index) => ({ id: step.id, label: step.label, note: step.note, status: step.done ? 'done' : index === current ? 'current' : 'todo' }))
}

// The next step for whoever manages the supplier, and its button label.
export function nextSupplierStep(steps: SupplierStep[], en: boolean) {
  const current = steps.find(step => step.status === 'current')?.id
  if (current === 'evaluation' || current === 'approval') return { id: current, label: en ? 'New evaluation' : 'Νέα αξιολόγηση' }
  if (current === 'certificates') return { id: current, label: en ? 'Certificates to renew' : 'Πιστοποιητικά προς ανανέωση' }
  if (current === 'nonconformities') return { id: current, label: en ? 'Open nonconformities' : 'Ανοιχτές μη συμμορφώσεις' }
  return null
}

export function SupplierFlowPanel({ row, language = 'el', canAct = false, onOpen, onStep }: { row: SupplierRow, language?: string, canAct?: boolean, onOpen: (id: SupplierStepId) => void, onStep: (id: SupplierStepId) => void }) {
  const en = language === 'en'
  const steps = supplierFlow(row, language)
  const next = canAct ? nextSupplierStep(steps, en) : null
  return (
    <aside className="quality-record-aside">
      <section className="risk-panel quality-panel">
        <header><h3>{en ? 'Flow' : 'Πορεία'}</h3></header>
        <ol className="quality-flow" aria-label={en ? 'Supplier flow' : 'Πορεία προμηθευτή'}>
          {steps.map((step, index) => (
            <li key={step.id} className={`is-${step.status}`}>
              <button type="button" onClick={() => onOpen(step.id)} aria-current={step.status === 'current' ? 'step' : undefined}>
                <span className="quality-flow-mark">{step.status === 'done' ? <Check size={12} /> : index + 1}</span>
                <span className="quality-flow-text"><strong>{step.label}</strong><small>{step.note}</small></span>
              </button>
            </li>
          ))}
        </ol>
        {next && <div className="quality-next-step">
          <Button variant="primary" onClick={() => onStep(next.id)}><ArrowRight size={15} />{next.label}</Button>
        </div>}
      </section>
    </aside>
  )
}
