import { CheckSquare, ChevronRight, ListChecks, Square } from 'lucide-react'
import { formatDay } from '../../core/i18n/formatDay'
import { adherenceTone, DEFAULT_PERIOD, periodShort } from './controlAdherence'
import type { DepartmentCard } from './controlDepartmentCards'

// What a card shows of a department.
type CardView = Pick<DepartmentCard, 'department' | 'controls' | 'overdue' | 'todayDone' | 'todayDue' | 'todayLater' | 'lastAt' | 'rate' | 'onTimeRate'> & Partial<Pick<DepartmentCard, 'todayRate' | 'expected' | 'counted'>>
// The period's figures of a card: done and on time, of what was due.
type Figures = { rate?: number | null, onTimeRate?: number | null, expected?: number, counted?: number }

// The headline of a card (owner, 11/12/2026, second pass): the adherence of the chosen period (done of what was
// due), coloured by the 90% target (adherenceTarget), with «έγιναν X/Y» and a bar; below it, smaller, the on-time
// adherence (done by the next set time of the day). The missed executions, with their dates, are in «Adherence».
function CardFigures({ figures, period, language }: { figures: Figures, period: string, language: string }) {
  const en = language === 'en', rate = figures.rate, tone = adherenceTone(rate)
  return <span className="control-department-card-rate">
    <span className="control-department-card-rate-label">{en ? 'Adherence' : 'Τήρηση'} · {periodShort(period, language)}</span>
    <span className="control-department-card-rate-line">
      <strong className={`control-department-card-percent ${tone}`}>{rate == null ? '—' : `${rate}%`}</strong>
      {figures.expected ? <small>{en ? 'done' : 'έγιναν'} {figures.counted ?? 0}/{figures.expected}</small> : null}
      <i className={`control-department-card-meter ${tone}`} aria-hidden="true"><b style={{ width: `${rate ?? 0}%` }} /></i>
    </span>
    {figures.onTimeRate != null && <span className="control-department-card-ontime">{en ? 'On time' : 'Εμπρόθεσμα'}: <b>{figures.onTimeRate}%</b></span>}
  </span>
}

// «8/9 today» and, smaller, «+1 later»: done of what is due so far, and what is still to come today.
const todayText = (done: number, due: number, later: number) => (due || later ? `${done}/${due}` : '—')
const laterText = (later: number, en: boolean) => (later > 0 ? <small className="control-department-card-later"> · +{later} {en ? 'later' : 'αργότερα'}</small> : null)

// The «Departments» tab, the landing view of «Controls» (owner, 11/12/2026: the cards as they were): a card per
// department (more departments simply add rows of cards). The first card opens the whole list; any other opens the
// «Programme» list of that department's checks. `picking`: «Departments I see», every card with a tick.
interface ControlDepartmentCardsProps { cards?: CardView[], total?: number, overdue?: number, totals?: { rate?: number | null, onTimeRate?: number | null, expected?: number, performed?: number, counted?: number } | null, period?: string, loading?: boolean, language?: string, onOpen?: (department: string | null) => void, picking?: boolean, hidden?: Set<string> | null, onToggle?: (department: string) => void, hiddenCount?: number, onShowAll?: () => void, closedCount?: number, departmentName?: (name: string) => string }
export function ControlDepartmentCards({ cards = [], total = 0, overdue = 0, totals = null, period = DEFAULT_PERIOD, loading = false, language = 'el', onOpen, picking = false, hidden = null, onToggle, hiddenCount = 0, onShowAll, closedCount = 0, departmentName: depName = name => name }: ControlDepartmentCardsProps) {
  const en = language === 'en'
  const numbers = (card: Pick<CardView, 'controls' | 'overdue' | 'todayDone' | 'todayDue' | 'todayLater'>) => <span className="control-department-card-numbers">
    <span><b>{card.controls}</b>{en ? 'checks' : 'έλεγχοι'}</span>
    <span className={card.overdue ? 'is-late' : ''}><b>{card.overdue}</b>{en ? 'overdue' : 'εκπρόθεσμοι'}</span>
    <span><b>{todayText(card.todayDone, card.todayDue, card.todayLater)}</b><span className="control-department-card-today">{en ? 'today' : 'σήμερα'}{laterText(card.todayLater, en)}</span></span>
  </span>
  const foot = (card: CardView) => <span className="control-department-card-foot">{card.lastAt ? `${en ? 'Last entry' : 'Τελευταία καταγραφή'}: ${formatDay(card.lastAt, language)}` : en ? 'No entry yet' : 'Καμία καταγραφή ακόμη'}</span>
  if (loading) return <div className="control-department-cards" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="control-department-card is-loading" />)}</div>
  const todayDone = cards.reduce((sum, card) => sum + card.todayDone, 0), todayDue = cards.reduce((sum, card) => sum + card.todayDue, 0), todayLater = cards.reduce((sum, card) => sum + card.todayLater, 0)
  // «Departments I see»: while choosing, every department's card carries a tick; a card without one is hidden.
  if (picking) return <div className="control-department-cards is-picking">
    {cards.map((card) => { const shown = !hidden?.has(card.department); return <button key={card.department} type="button" aria-pressed={shown} className={`control-department-card${shown ? '' : ' is-hidden'}`} onClick={() => onToggle?.(card.department)}>
      <span className="control-department-card-head">{shown ? <CheckSquare size={18} aria-hidden="true" className="control-department-pick" /> : <Square size={18} aria-hidden="true" className="control-department-pick" />}<strong>{depName(card.department)}</strong></span>
      {numbers(card)}
      <CardFigures figures={card} period={period} language={language} />
      {foot(card)}
    </button> })}
  </div>
  const hiddenLine = hiddenCount > 0 && <p className="control-department-hidden-line">{en ? `${hiddenCount} hidden ${hiddenCount === 1 ? 'department' : 'departments'}` : `${hiddenCount} ${hiddenCount === 1 ? 'κρυμμένο τμήμα' : 'κρυμμένα τμήματα'}`} · <button type="button" onClick={onShowAll}>{en ? 'Show' : 'Εμφάνιση'}</button></p>
  return <div className="control-department-cards">
    <button type="button" className="control-department-card is-all" onClick={() => onOpen?.('all')}>
      <span className="control-department-card-head"><ListChecks size={18} aria-hidden="true" /><strong>{en ? 'All checks' : 'Όλοι οι έλεγχοι'}</strong><ChevronRight size={18} aria-hidden="true" /></span>
      {numbers({ controls: total, overdue, todayDone, todayDue, todayLater })}
      {totals && <CardFigures figures={{ rate: totals.rate, onTimeRate: totals.onTimeRate, expected: totals.expected, counted: totals.counted ?? Math.min(totals.performed ?? 0, totals.expected ?? 0) }} period={period} language={language} />}
      <span className="control-department-card-foot">{en ? `The whole list · ${cards.length} departments` : `Όλη η λίστα · ${cards.length} τμήματα`}</span>
    </button>
    {cards.map((card) => <button key={card.department} type="button" className={`control-department-card${card.overdue ? ' has-late' : ''}`} onClick={() => onOpen?.(card.department)}>
      <span className="control-department-card-head"><strong>{depName(card.department)}</strong><ChevronRight size={18} aria-hidden="true" /></span>
      {numbers(card)}
      <CardFigures figures={card} period={period} language={language} />
      {foot(card)}
    </button>)}
    {!cards.length && <div className="inline-empty">{en ? 'No departments with checks.' : 'Δεν υπάρχουν τμήματα με ελέγχους.'}</div>}
    {hiddenLine}
    {closedCount > 0 && <p className="control-department-hidden-line">{en ? `${closedCount} ${closedCount === 1 ? 'department works' : 'departments work'} Monday–Friday: not shown today` : `${closedCount} ${closedCount === 1 ? 'τμήμα λειτουργεί' : 'τμήματα λειτουργούν'} Δευτέρα–Παρασκευή: δεν εμφανίζονται σήμερα`}</p>}
  </div>
}
