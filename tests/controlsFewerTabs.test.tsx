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
const card = (department: string, extra = {}) => ({ department, controls: 5, overdue: 0, todayDone: 4, todayDue: 5, todayLater: 0, lastAt: null, rate: 89, onTimeRate: 11, ...extra })

describe('Controls: fewer tabs (owner, 11/12/2026)', () => {
  it('has «Programme» and «Adherence» for everyone, «Execution times» only for the administrators', () => {
    expect(page).toContain("const showTimes=role===ROLES.HOSPITAL_ADMIN||role===ROLES.PLATFORM_OWNER")
    expect(page).toContain("const VIEWS=new Set(['programme','adherence','times'])")
    expect(page).not.toContain("{value:'expiry'")
    expect(page).not.toContain("{value:'departments'")
  })

  it('opens an old tab where it went: «Departments» on the programme, «Expiry» on the expiry check', () => {
    expect(page).toContain("const tabView=(value:unknown)=>VIEWS.has(String(value))?String(value):'programme'")
    expect(page).toContain("useState(()=>tabView(linkParams.get('tab')||savedView.view))")
    expect(page).toContain("navigate(`/controls/${target.item.id}?tab=expiry`,{replace:true})")
    // A link to one department narrows the programme to it.
    expect(page).toContain("if(dep){setDepartment(dep);setView('programme')}")
    // The expiry list is a tab of the expiry check's own page.
    expect(record).toContain("expiryControl&&{id:'expiry'")
  })

  it('shows at most three figures above the list on every tab', () => {
    for (const view of ['programme', 'adherence', 'times']) {
      const { container, unmount } = kpis(view)
      expect(container.querySelectorAll('.registry-total').length).toBeLessThanOrEqual(3)
      unmount()
    }
    const { container } = kpis('programme')
    expect([...container.querySelectorAll('.registry-total')].map(item => item.textContent)).toEqual(['2εκπρόθεσμοι σε 2 τμήματα', '3για σήμερα', '80%εμπρόθεσμη τήρηση'])
  })

  it('on «Today» the headline is the on-time adherence, with «έγιναν X/Y» smaller beside it', () => {
    const { container } = kpis('programme', { today: true })
    expect(container.querySelector('.registry-total.is-warning')?.textContent).toBe('80%εμπρόθεσμη τήρηση · έγιναν 9/10')
    render(<ControlDepartmentCards cards={[card('ΜΕΘ')]} period="day" language="el" />)
    const chip = screen.getByRole('button', { name: /ΜΕΘ/ })
    expect(chip.querySelector('.control-department-chip-rate')?.textContent).toBe('11%')
    expect(chip.querySelector('.control-department-chip-rate')?.className).toContain('low')
    expect(chip.textContent).toContain('έγιναν 4/5')
    expect(chip.textContent).not.toContain('89%')
  })

  it('a department narrows the list and a second click shows them all again', () => {
    const opened: (string | null)[] = []
    render(<ControlDepartmentCards cards={[card('ΜΕΘ', { overdue: 1 }), card('ΤΕΠ')]} selected="ΜΕΘ" language="el" onOpen={dep => opened.push(dep)} />)
    const icu = screen.getByRole('button', { name: /ΜΕΘ/ })
    expect(icu.getAttribute('aria-pressed')).toBe('true')
    expect(icu.querySelector('.control-department-chip-late')?.textContent).toBe('1')
    icu.click()
    screen.getByRole('button', { name: /ΤΕΠ/ }).click()
    expect(opened).toEqual(['all', 'ΤΕΠ'])
  })

  it('a department role sees one set of figures: the totals, no department strip of its own', () => {
    expect(page).toContain('{showCards&&<ControlDepartmentCards cards={cards}')
    expect(page).not.toContain('<ControlDepartmentCards single')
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
