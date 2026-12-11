import { CheckSquare, Eye, ListChecks, Square } from 'lucide-react'
import { adherenceTone, DEFAULT_PERIOD, isToday } from './controlAdherence'
import type { DepartmentCard } from './controlDepartmentCards'

// What a department's button shows.
type CardView = Pick<DepartmentCard, 'department' | 'controls' | 'overdue' | 'todayDone' | 'todayDue' | 'todayLater' | 'lastAt' | 'rate' | 'onTimeRate'> & Partial<Pick<DepartmentCard, 'todayRate'>>

// «8/9»: today's entries done of those due so far ('—' when nothing is due today).
const todayText = (done: number, due: number, later: number) => (due || later ? `${done}/${due}` : '—')

// One number per department (owner, 11/12/2026): the on-time adherence of the chosen period, coloured by the 90% target
// (adherenceTarget); smaller under it today's entries, «έγιναν 4/5» on «Today» and «σήμερα 4/5» on the other periods.
function Figures({ onTimeRate, done, due, later, period, en }: { onTimeRate?: number | null, done: number, due: number, later: number, period: string, en: boolean }) {
  return <span className="control-department-chip-figures">
    <strong className={`control-department-chip-rate ${adherenceTone(onTimeRate)}`}>{onTimeRate == null ? '—' : `${onTimeRate}%`}</strong>
    <small>{isToday(period) ? (en ? 'done' : 'έγιναν') : (en ? 'today' : 'σήμερα')} {todayText(done, due, later)}{later > 0 ? ` +${later}` : ''}</small>
  </span>
}

// The red count of a department's overdue checks, beside its name.
const lateBadge = (overdue: number, en: boolean) => (overdue > 0 ? <b className="control-department-chip-late" title={en ? `${overdue} overdue` : `${overdue} ${overdue === 1 ? 'εκπρόθεσμος' : 'εκπρόθεσμοι'}`}>{overdue}</b> : null)

// The departments above the «Programme» list (owner, 11/12/2026: «Departments» and «Programme» are one tab): one compact
// button per department on one line; a click narrows the list to it, «All checks» shows them all again.
// `picking`: «Departments I see», every department with a tick; a department without one leaves every tab.
interface ControlDepartmentCardsProps { cards?: CardView[], total?: number, overdue?: number, totals?: { rate?: number | null, onTimeRate?: number | null } | null, period?: string, loading?: boolean, language?: string, onOpen?: (department: string | null) => void, selected?: string, picking?: boolean, onPick?: () => void, hidden?: Set<string> | null, onToggle?: (department: string) => void, hiddenCount?: number, onShowAll?: () => void, closedCount?: number, departmentName?: (name: string) => string }
export function ControlDepartmentCards({ cards = [], total = 0, overdue = 0, totals = null, period = DEFAULT_PERIOD, loading = false, language = 'el', onOpen, selected = 'all', picking = false, onPick, hidden = null, onToggle, hiddenCount = 0, onShowAll, closedCount = 0, departmentName: depName = name => name }: ControlDepartmentCardsProps) {
  const en = language === 'en'
  const pick = onPick && <button type="button" className={`control-department-strip-pick${picking || hiddenCount ? ' active' : ''}`} aria-pressed={picking} aria-label={picking ? undefined : (en ? 'Show / hide departments' : 'Εμφάνιση / απόκρυψη τμημάτων')} title={en ? 'Departments I see' : 'Τμήματα που βλέπω'} onClick={onPick}>{picking ? <span>{en ? 'Done' : 'Τέλος'}</span> : <><Eye size={16} aria-hidden="true" />{hiddenCount > 0 && <b>{hiddenCount}</b>}</>}</button>
  if (loading) return <div className="control-department-bar"><div className="control-department-strip" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <span key={i} className="control-department-chip is-loading" />)}</div></div>
  // «Departments I see»: while choosing, every department carries a tick; one without it is hidden.
  if (picking) return <div className="control-department-bar"><div className="control-department-strip is-picking" role="group" aria-label={en ? 'Departments I see' : 'Τμήματα που βλέπω'}>
    {cards.map((card) => { const shown = !hidden?.has(card.department); return <button key={card.department} type="button" aria-pressed={shown} className={`control-department-chip${shown ? '' : ' is-hidden'}`} onClick={() => onToggle?.(card.department)}>
      <span className="control-department-chip-head">{shown ? <CheckSquare size={16} aria-hidden="true" className="control-department-pick" /> : <Square size={16} aria-hidden="true" className="control-department-pick" />}<strong>{depName(card.department)}</strong></span>
    </button> })}
  </div>{pick}</div>
  const todayDone = cards.reduce((sum, card) => sum + card.todayDone, 0), todayDue = cards.reduce((sum, card) => sum + card.todayDue, 0), todayLater = cards.reduce((sum, card) => sum + card.todayLater, 0)
  return <div className="control-department-bar"><div className="control-department-strip" role="group" aria-label={en ? 'Departments' : 'Τμήματα'}>
    <button type="button" className={`control-department-chip is-all${selected === 'all' ? ' is-active' : ''}`} aria-pressed={selected === 'all'} title={en ? `The whole list · ${total} checks · ${cards.length} departments` : `Όλη η λίστα · ${total} έλεγχοι · ${cards.length} τμήματα`} onClick={() => onOpen?.('all')}>
      <span className="control-department-chip-head"><ListChecks size={15} aria-hidden="true" /><strong>{en ? 'All checks' : 'Όλοι οι έλεγχοι'}</strong>{lateBadge(overdue, en)}</span>
      <Figures onTimeRate={totals?.onTimeRate} done={todayDone} due={todayDue} later={todayLater} period={period} en={en} />
    </button>
    {cards.map((card) => <button key={card.department} type="button" aria-pressed={selected === card.department} className={`control-department-chip${card.overdue ? ' has-late' : ''}${selected === card.department ? ' is-active' : ''}`} title={en ? `${card.controls} checks` : `${card.controls} έλεγχοι`} onClick={() => onOpen?.(selected === card.department ? 'all' : card.department)}>
      <span className="control-department-chip-head"><strong>{depName(card.department)}</strong>{lateBadge(card.overdue, en)}</span>
      <Figures onTimeRate={card.onTimeRate} done={card.todayDone} due={card.todayDue} later={card.todayLater} period={period} en={en} />
    </button>)}
    {!cards.length && <span className="control-department-strip-note">{en ? 'No departments with checks.' : 'Δεν υπάρχουν τμήματα με ελέγχους.'}</span>}
    {hiddenCount > 0 && <span className="control-department-strip-note control-department-hidden-line">{en ? `${hiddenCount} hidden` : `${hiddenCount} ${hiddenCount === 1 ? 'κρυμμένο τμήμα' : 'κρυμμένα τμήματα'}`} · <button type="button" onClick={onShowAll}>{en ? 'Show' : 'Εμφάνιση'}</button></span>}
    {closedCount > 0 && <span className="control-department-strip-note" title={en ? 'Not shown today' : 'Δεν εμφανίζονται σήμερα'}>{en ? `+${closedCount} Mon–Fri` : `+${closedCount} Δευ–Παρ`}</span>}
  </div>{pick}</div>
}
