import { CheckSquare, ChevronRight, ListChecks, Square } from 'lucide-react'
import { formatDay } from '../../core/i18n/formatDay'
import { RateMeter } from './ControlAdherencePanel'
import { DEFAULT_PERIOD, isToday, periodShort } from './controlAdherence'
import { todayRate } from './controlDepartmentCards'
import type { DepartmentCard } from './controlDepartmentCards'

// What a card shows of a department.
type CardView = Pick<DepartmentCard, 'department' | 'controls' | 'overdue' | 'todayDone' | 'todayDue' | 'todayLater' | 'lastAt' | 'rate' | 'onTimeRate'> & Partial<Pick<DepartmentCard, 'todayRate'>>
// The figures under a card's numbers: the period's rates and, for «Today», the entries due so far.
type Figures = { rate?: number | null, onTimeRate?: number | null, todayDone?: number, todayDue?: number }

// The adherence a card shows under its numbers: the on-time adherence of the chosen period (owner, 11/12/2026),
// or, today, the entries done of those due so far (the fraction the card shows). The missed executions, with their
// dates, are in «Adherence».
function CardFigures({ figures, period, language }: { figures: Figures, period: string, language: string }) {
  const en = language === 'en'
  return <>
    <span className="control-department-card-rate"><span>{isToday(period) ? (en ? 'Done today' : 'Έγιναν σήμερα') : `${en ? 'On-time' : 'Εμπρόθεσμη'} · ${periodShort(period, language)}`}</span><RateMeter rate={isToday(period) ? todayRate({ todayDone: figures.todayDone ?? 0, todayDue: figures.todayDue ?? 0 }) : figures.onTimeRate} /></span>
  </>
}

// What was done of what was due, beside the last entry (the period's second figure).
const doneText = (figures: Figures, period: string, en: boolean) => (isToday(period) || figures.rate == null ? '' : `${en ? 'Done' : 'Έγιναν'} ${figures.rate}% · `)

// «8/9 today» and, smaller, «+1 later»: done of what is due so far, and what is still to come today.
const todayText = (done: number, due: number, later: number) => (due || later ? `${done}/${due}` : '—')
const laterText = (later: number, en: boolean) => (later > 0 ? <small className="control-department-card-later">+{later} {en ? 'later' : 'αργότερα'}</small> : null)

// The «Departments» tab: a card per department (more departments simply add
// rows of cards). The first card opens the whole list; any other opens the
// list of that department's controls. `single`: the one card of a department
// above its own list (a department manager), wide and not a link.
interface ControlDepartmentCardsProps { cards?: CardView[], total?: number, overdue?: number, totals?: { rate?: number | null, onTimeRate?: number | null } | null, period?: string, loading?: boolean, language?: string, onOpen?: (department: string | null) => void, single?: boolean, picking?: boolean, hidden?: Set<string> | null, onToggle?: (department: string) => void, hiddenCount?: number, onShowAll?: () => void, closedCount?: number, departmentName?: (name: string) => string }
export function ControlDepartmentCards({ cards = [], total = 0, overdue = 0, totals = null, period = DEFAULT_PERIOD, loading = false, language = 'el', onOpen, single = false, picking = false, hidden = null, onToggle, hiddenCount = 0, onShowAll, closedCount = 0, departmentName: depName = name => name }: ControlDepartmentCardsProps) {
  const en = language === 'en'
  const numbers = (card: CardView) => <span className="control-department-card-numbers">
    <span><b>{card.controls}</b>{en ? 'checks' : 'έλεγχοι'}</span>
    <span className={card.overdue ? 'is-late' : ''}><b>{card.overdue}</b>{en ? 'overdue' : 'εκπρόθεσμοι'}</span>
    <span><b>{todayText(card.todayDone, card.todayDue, card.todayLater)}{laterText(card.todayLater, en)}</b>{en ? 'today' : 'σήμερα'}</span>
  </span>
  const foot = (card: CardView) => <span className="control-department-card-foot">{doneText(card, period, en)}{card.lastAt ? `${en ? 'Last entry' : 'Τελευταία καταγραφή'}: ${formatDay(card.lastAt, language)}` : en ? 'No entry yet' : 'Καμία καταγραφή ακόμη'}</span>
  if (single) {
    const card = cards[0]
    if (!card) return null
    return <div className={`control-department-card is-single${card.overdue ? ' has-late' : ''}`}>
      <span className="control-department-card-head"><strong>{depName(card.department)}</strong></span>
      {numbers(card)}
      <span className="control-department-card-figures"><CardFigures figures={card} period={period} language={language} /></span>
      {foot(card)}
    </div>
  }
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
      <span className="control-department-card-numbers">
        <span><b>{total}</b>{en ? 'checks' : 'έλεγχοι'}</span>
        <span className={overdue ? 'is-late' : ''}><b>{overdue}</b>{en ? 'overdue' : 'εκπρόθεσμοι'}</span>
        <span><b>{todayText(todayDone, todayDue, todayLater)}{laterText(todayLater, en)}</b>{en ? 'today' : 'σήμερα'}</span>
      </span>
      {totals && <CardFigures figures={{ ...totals, todayDone, todayDue }} period={period} language={language} />}
      <span className="control-department-card-foot">{totals ? doneText(totals, period, en) : ''}{en ? `The whole list · ${cards.length} departments` : `Όλη η λίστα · ${cards.length} τμήματα`}</span>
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
