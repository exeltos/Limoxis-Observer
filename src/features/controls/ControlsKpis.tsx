import { RegistryTotals } from '../../design-system/RegistryTotals'
import { doneOf } from './ControlAdherencePanel'
import { adherenceTone } from './controlAdherence'
import { ADHERENCE_TARGET } from './adherenceTarget'
import type { AdherenceTotals } from './controlAdherence'
import type { TimeFitLine } from './controlTimeFit'
import { inDepartmentsText } from './controlOverdue'

// The «Times» figures (timeFitSummary) while the report loads.
type TimeFitFigures = Partial<ReturnType<typeof timeFitSummary>> & { loading?: boolean }

// The programme counts as kept from 90% on-time adherence (the green of adherenceTone): one target, adherenceTarget.
export { ADHERENCE_TARGET }

// The tone of the headline: green from the target up (adherenceTone).
const RATE_TONE: Record<string, string> = { good: 'good', fair: 'warning', low: 'danger' }

// The key figures of the open tab of «Controls», at most three, beside the search and the period (owner, 11/12/2026:
// no cards above the list). A count that filters the list (overdue, due today) is a button.
// timeFit: { changes, lines } of every line, { rateNow, rateProposed } of the lines the tab shows (its filter).
// overdueDepartments: the departments of the overdue checks, shown («σε M τμήματα») when the list covers more than one.
interface ControlsKpisProps { view: string, language: string, loading: boolean, overdue: number, overdueDepartments?: number | null, dueToday: number, adherence: AdherenceTotals, today?: boolean, timeFit: TimeFitFigures, status: string, onStatus: (status: string) => void }
export function ControlsKpis({ view, language, loading, overdue, overdueDepartments = null, dueToday, adherence, today = false, timeFit, status, onStatus }: ControlsKpisProps) {
  const en = language === 'en'
  const tr = (el: string, english: string) => (en ? english : el)
  const percent = (value: number | null | undefined) => (value == null ? null : `${value}%`)
  const dash = <T,>(value: T) => (loading ? '—' : value)
  // The headline (owner, 11/12/2026, second pass): adherence (done of what was due); «Today» adds the on-time one.
  const doneToday = today && adherence.expected && adherence.onTimeRate != null ? ` · ${tr('εμπρόθεσμα', 'on time')} ${adherence.onTimeRate}%` : ''
  const rate = { key: 'rate', always: true, value: adherence.rate ?? 0, display: dash(percent(adherence.rate) ?? '—'), tone: loading ? undefined : RATE_TONE[adherenceTone(adherence.rate)], title: tr(`Στόχος ${ADHERENCE_TARGET}% · εμπρόθεσμα ${percent(adherence.onTimeRate) ?? '—'}`, `Target ${ADHERENCE_TARGET}% · on time ${percent(adherence.onTimeRate) ?? '—'}`), label: `${tr('τήρηση', 'adherence')}${loading ? '' : doneToday}` }
  let items
  if (view === 'adherence') {
    items = [rate,
      { key: 'done', always: true, value: 1, display: dash(adherence.expected ? `${doneOf(adherence)}/${adherence.expected}` : '—'), label: tr('έγιναν', 'done') },
      { key: 'missed', value: adherence.expected ? adherence.missed : 0, label: tr('χάθηκαν', 'missed') }]
  } else if (view === 'times') {
    const busy = <T,>(value: T) => (timeFit.loading ? '—' : value)
    items = [
      { key: 'changes', always: true, value: timeFit.changes || 0, display: busy(`${timeFit.changes ?? 0}/${timeFit.lines ?? 0}`), label: tr('με πρόταση ώρας', 'with a time proposal') },
      { key: 'now', value: timeFit.rateNow ?? 0, display: busy(percent(timeFit.rateNow)), label: tr('στην ώρα τώρα', 'on time now') },
      { key: 'proposed', value: timeFit.rateProposed ?? 0, display: busy(percent(timeFit.rateProposed)), label: tr('με τις προτάσεις', 'with the proposals') }]
  } else {
    // «Programme»: what is late and what is due today (each narrows the list), and the adherence.
    items = [
      { key: 'overdue', always: true, value: overdue || 0, display: dash(overdue || 0), label: overdue && overdueDepartments != null && !loading ? `${tr('εκπρόθεσμοι', 'overdue')} ${inDepartmentsText(overdueDepartments, language)}` : tr('εκπρόθεσμοι', 'overdue'), active: status === 'overdue', onClick: () => onStatus('overdue') },
      { key: 'dueToday', always: true, value: dueToday || 0, display: dash(dueToday || 0), label: tr('για σήμερα', 'due today'), active: status === 'today', onClick: () => onStatus('today') },
      rate]
  }
  return <RegistryTotals label={tr('Σύνολα', 'Totals')} items={items} />
}

// «Times»: the proposals and the on-time rate now and with them, weighted by entries.
export function timeFitSummary(lines: Pick<TimeFitLine, 'entries' | 'changed' | 'rateNow' | 'rateProposed'>[] = []) {
  const entries = lines.reduce((sum, line) => sum + line.entries, 0)
  const rate = (key: 'rateNow' | 'rateProposed') => (entries ? Math.round(lines.reduce((sum, line) => sum + ((line[key] ?? 0) * line.entries) / 100, 0) / entries * 100) : null)
  return { lines: lines.length, changes: lines.filter((line) => line.changed).length, rateNow: rate('rateNow'), rateProposed: rate('rateProposed') }
}
