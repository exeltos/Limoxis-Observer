// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ControlsKpis } from '../src/features/controls/ControlsKpis'
import { ControlDepartmentCards } from '../src/features/controls/ControlDepartmentCards'
import { nextRecordWindow, frequencyLabel } from '../src/features/controls/controlScheduling'
import { heldHint, heldText, nextWindowText } from '../src/features/controls/controlWindowText'
import { readSource } from './helpers/readSource'
import type { AdherenceTotals } from '../src/features/controls/controlAdherence'

const page = readSource('src/features/controls/ControlsPage.tsx')
const record = readSource('src/features/controls/ControlRecordPage.tsx')
const editor = readSource('src/features/controls/ControlEditor.tsx')
const css = readSource('src/features/controls/controlRecord.css')

const totals = { expected: 10, performed: 9, onTime: 8, missed: 1, rate: 90, onTimeRate: 80 } as unknown as AdherenceTotals
const kpis = (view: string, extra = {}) => render(<ControlsKpis view={view} language="el" loading={false} overdue={2} overdueDepartments={2} dueToday={3} adherence={totals} timeFit={{ changes: 2, lines: 4, rateNow: 80, rateProposed: 98 }} status="all" onStatus={() => {}} {...extra} />)
afterEach(cleanup)
const card = (department: string, extra = {}) => ({ department, controls: 5, overdue: 0, todayDone: 4, todayDue: 5, todayLater: 0, lastAt: null, rate: 89, onTimeRate: 11, expected: 9, counted: 8, ...extra })

describe('Controls: fewer tabs (owner, 11/12/2026)', () => {
  it('has «Departments», «Programme» and «Adherence» for everyone, «Execution times» only for the administrators', () => {
    expect(page).toContain("const showTimes=role===ROLES.HOSPITAL_ADMIN||role===ROLES.PLATFORM_OWNER")
    expect(page).toContain("const VIEWS=new Set(['departments','programme','adherence','times'])")
    expect(page).not.toContain("{value:'expiry'")
    // The department cards are the first tab and the landing view again (owner, 11/12/2026).
    expect(page).toContain("<CanonicalTabs items={[...(showCards?[{value:'departments',label:tx.departments,icon:LayoutGrid}]:[]),{value:'programme'")
    expect(page).toContain("view:'departments',period:DEFAULT_PERIOD})")
  })

  it('opens an old tab where it went: «Departments» on the cards, «Expiry» on the expiry check', () => {
    expect(page).toContain("const tabView=(value:unknown)=>VIEWS.has(String(value))?String(value):'departments'")
    expect(page).toContain("useState(()=>tabView(linkParams.get('tab')||savedView.view))")
    expect(page).toContain("navigate(`/controls/${target.item.id}?tab=expiry`,{replace:true})")
    // A link to one department narrows the programme to it.
    expect(page).toContain("if(dep){setDepartment(dep);setView('programme')}")
    // The expiry list is a tab of the expiry check's own page.
    expect(record).toContain("expiryControl&&{id:'expiry'")
  })

  it('shows at most three figures above the list on every tab', () => {
    for (const view of ['departments', 'programme', 'adherence', 'times']) {
      const { container, unmount } = kpis(view)
      expect(container.querySelectorAll('.registry-total').length).toBeLessThanOrEqual(3)
      unmount()
    }
    const { container } = kpis('programme')
    expect([...container.querySelectorAll('.registry-total')].map(item => item.textContent)).toEqual(['2εκπρόθεσμοι σε 2 τμήματα', '3για σήμερα', '90%τήρηση'])
  })

  it('the headline is the adherence (done of what was due), the on-time one smaller (owner, 11/12/2026)', () => {
    const { container } = kpis('programme', { today: true })
    expect(container.querySelector('.registry-total.is-good')?.textContent).toBe('90%τήρηση · εμπρόθεσμα 80%')
    render(<ControlDepartmentCards cards={[card('ΜΕΘ', { todayLater: 1 })]} period="day" language="el" />)
    const icu = screen.getByRole('button', { name: /ΜΕΘ/ })
    // A card in three lines (owner, 11/12/2026): the adherence, coloured by the target, with «έγιναν X/Y»; then
    // checks · overdue · today, the ones still to come today in the tooltip; no on-time line, no last entry.
    expect(icu.querySelector('.control-department-card-percent')?.textContent).toBe('89%')
    expect(icu.querySelector('.control-department-card-percent')?.className).toContain('fair')
    expect(icu.textContent).toContain('έγιναν 8/9')
    expect(icu.querySelector('.control-department-card-numbers')?.textContent).toBe('5 έλεγχοι0 εκπρόθεσμοι4/5 σήμερα')
    expect(icu.querySelector('.control-department-card-numbers [title]')?.getAttribute('title')).toBe('+1 αργότερα σήμερα')
    expect(icu.querySelector('.control-department-card-rate')?.getAttribute('title')).toBe('Τήρηση · Σήμερα · εμπρόθεσμα 11%')
    expect(icu.textContent).not.toContain('Τελευταία καταγραφή')
  })

  it('a card opens «Programme» narrowed to its department, the first card the whole list', () => {
    const opened: (string | null)[] = []
    render(<ControlDepartmentCards cards={[card('ΜΕΘ', { overdue: 1 }), card('ΤΕΠ')]} overdue={1} total={10} totals={{ rate: 96, onTimeRate: 92, expected: 25, counted: 24 }} language="el" onOpen={dep => opened.push(dep)} />)
    const icu = screen.getByRole('button', { name: /ΜΕΘ/ })
    expect(icu.className).toContain('has-late')
    expect(icu.querySelector('.control-department-card-numbers .is-late b')?.textContent).toBe('1')
    const all = screen.getByRole('button', { name: /Όλοι οι έλεγχοι/ })
    expect(all.querySelector('.control-department-card-percent')?.className).toContain('good')
    expect(all.textContent).toContain('έγιναν 24/25')
    icu.click()
    all.click()
    expect(opened).toEqual(['ΜΕΘ', 'all'])
    expect(page).toContain("function openDepartment(dep:string|null){setDepartment(dep||'all');setStatus('all');setPage(1);setView('programme')}")
  })

  it('a department role sees one set of figures: the totals, no cards of its own', () => {
    // One department: no «Departments» tab, no card above its list (the totals beside the search say the same).
    expect(page).toContain('const showCards=new Set(accessibleControls.flatMap(x=>x.departments)).size>1')
    expect(page).toContain("const activeView=(view==='departments'&&!showCards)||(view==='times'&&!showTimes)?'programme':tabView(view)")
    expect(page).not.toContain('<ControlDepartmentCards single')
    // «Programme» has no department strip: a department is a filter («Φίλτρα», ?department=) shown as a chip.
    expect(page).not.toContain('control-department-strip')
    expect(page).toContain("activeFilters={department!=='all'&&showCards?")
  })

  it('«Execution times»: no period picker, and the totals follow the «Only proposals» choice', () => {
    expect(page).toContain("const fixedPeriod=<span className=\"controls-period-fixed\">{language==='en'?'Last 30 days':'Τελευταίες 30 ημέρες'}</span>")
    expect(page).toContain('timeFitSummary(timeOnlyChanges?timeFitReport.lines.filter(line=>line.changed):timeFitReport.lines)')
    expect(page).toContain('onlyChanges={timeOnlyChanges} onOnlyChanges={setTimeOnlyChanges}')
  })
})

describe('Controls: the «Closed» screen is not a dead end', () => {
  const item = { frequency: { kind: 'daily', timesPerDay: 1, times: ['09:00'] }, assignments: { 'ΜΕΘ': { nextDueAt: '2026-12-11T08:00:00.000Z' } } } as never
  const now = new Date('2026-12-11T12:00:00Z')

  it('names the next window, rolled past the closed one', () => {
    const next = nextRecordWindow(item, 'ΜΕΘ', now)
    expect(next?.opens.toISOString()).toBe('2026-12-12T06:00:00.000Z')
    expect(next?.closes.toISOString()).toBe('2026-12-12T08:00:00.000Z')
    expect(nextWindowText(next, now, 'el')).toBe('Επόμενη: αύριο 08:00–10:00')
    expect(nextWindowText(next, now, 'en')).toBe('Next: tomorrow 08:00–10:00')
    expect(nextRecordWindow({ frequency: { kind: 'weekly', interval: 1 }, assignments: { 'ΜΕΘ': { nextDueAt: '2026-12-13T21:59:59.000Z' } } } as never, 'ΜΕΘ', now)).toBeNull()
  })

  it('sends the department to the infection control team, not to the administrator', () => {
    const closed = { gated: true, state: 'closed' }
    expect(heldText(closed, 'el')).toBe('Έκλεισε')
    expect(heldHint(closed, 'el', nextRecordWindow(item, 'ΜΕΘ', now), now)).toBe('Η ώρα του ελέγχου πέρασε. Επόμενη: αύριο 08:00–10:00. Για καταχώριση εκτός ώρας, επικοινωνήστε με την ομάδα Ελέγχου Λοιμώξεων.')
    expect(heldHint(closed, 'en')).toContain('contact the infection control team')
    expect(record).not.toContain('Επικοινωνήστε με τον Διαχειριστή')
    expect(page).not.toContain('Επικοινωνήστε με τον Διαχειριστή')
  })

  it('shows the check, its next window and a way back', () => {
    expect(record).toContain('<div className="inline-empty control-held-screen">')
    expect(record).toContain('{next&&<span className="control-held-next">{nextWindowText(next,new Date(),language)}</span>}')
    expect(record).toContain("<Button variant=\"secondary\" onClick={()=>navigate(returnTo||recordUrl,{replace:true})}><ArrowLeft size={15}/> {en?'Back':'Επιστροφή'}</Button>")
  })
})

describe('Controls: small layout fixes', () => {
  it('keeps the departments period clear of the record «⋯»', () => {
    expect(css).toContain('.control-record-shell>.entity-record-body:has(>.entity-record-general-actions) .control-record-departments>.lo-section-header{padding-right:44px}')
  })

  it('gives an overdue department row its status badge', () => {
    expect(record).not.toContain("!(state==='overdue'&&heldBack(dep)&&windowOf(dep).state==='closed')")
  })

  it('compacts the checklist of an entry and covers the card padding under the sticky save bars', () => {
    expect(readSource('src/features/controls/ControlExecutionForm.tsx')).toContain('onRowsChange={next=>setRows(()=>next as StructuredRow[])} compact/>')
    expect(readSource('src/design-system/ChecklistAnswers.css')).toContain('.lo-checklist.is-compact{--lo-checklist-answer-height:36px')
    expect(readSource('src/features/controls/controlExecution.css')).toContain('.control-execution-page-tools::after {')
    expect(readSource('src/features/controls/controlEditor.css')).toContain('.control-editor-footer::after {')
  })

  it('says «Καθημερινά» / «Daily» in the editor, as in the list', () => {
    expect(editor).toContain("daily:en?'Daily':'Καθημερινά'")
    expect(editor).not.toContain('Ημερήσια')
    expect(frequencyLabel({ kind: 'daily', timesPerDay: 1 } as never, 'el')).toBe('Καθημερινά')
    expect(frequencyLabel({ kind: 'daily', timesPerDay: 1 } as never, 'en')).toBe('Daily')
  })
})
