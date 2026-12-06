// «Κάρτες τσέπης» in the Training (owner, 06/12/2026): the hospital's four clinical cards (EWS, PEWS, MEWS, blood
// gases) with the owner's transcription fixes, the clinical response by score, and the tab for managers and others.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { scoreHasThree } from '../src/features/training/PocketCardResponse'
import { pocketCardPrintHtml } from '../src/features/training/pocketCardPrint'
import { POCKET_CARDS, POCKET_GROUPS, departmentPocketCardKeys, SCORE_COLUMNS, pocketCard, pocketCardForScale, pocketCell, pocketResponse } from '../src/features/training/pocketCards'

const cell = (key: string, param: string, column: number, age?: string) => pocketCard(key)?.score?.find(row => row.param.el === param && (!age || row.age?.el === age))?.cells[column]

describe('pocket cards', () => {
  it('has the cards of the Nursing Directorate in four groups, each with a version', () => {
    expect(POCKET_CARDS.map(card => card.key)).toEqual(['ews-adult', 'pews', 'mews', 'blood-gases', 'bls-adult', 'als-adult', 'defibrillation', 'paediatric-ls', 'nls', 'anaphylaxis', 'sepsis', 'isbar', 'hand-hygiene', 'isolation', 'ppe'])
    expect(POCKET_GROUPS.map(group => group.value)).toEqual(['scores', 'resus', 'emergency', 'ipc'])
    for (const group of POCKET_GROUPS) expect(POCKET_CARDS.filter(card => card.group === group.value).length).toBeLessThanOrEqual(5)
    for (const card of POCKET_CARDS) {
      expect(card.issuer.el).toBe('Νοσηλευτική Διεύθυνση')
      expect(card.version).toBeTruthy()
      for (const row of card.score || []) expect(row.cells).toHaveLength(SCORE_COLUMNS.length)
    }
    expect(pocketCardForScale('news2')?.key).toBe('ews-adult')
    expect(pocketCardForScale('pews')?.key).toBe('pews')
    expect(pocketCardForScale('mews')?.key).toBe('mews')
  })

  it('keeps the owner’s corrections of the printed cards', () => {
    expect(cell('pews', 'Κορεσμός οξυγόνου', 3)).toBe('≥94')
    expect(cell('pews', 'Θερμοκρασία', 4)).toBe('≥38,1')
    expect(cell('mews', 'Επίπεδο συνείδησης (ΕΛΠΑ)', 3)).toBe('Ε')
    expect(pocketCard('mews')?.response?.[1].band.el).toBe('Σύνολο 1–2')
    expect(JSON.stringify(pocketCard('blood-gases'))).not.toContain('<62')
  })

  it('reads the cells in English', () => {
    expect(pocketCell('ΝΑΙ', true)).toBe('YES')
    expect(pocketCell('Λ, Π, Α', true)).toBe('V, P, U')
    expect(pocketCell('≥38,1', true)).toBe('≥38.1')
    expect(pocketCell('≥38,1', false)).toBe('≥38,1')
    expect(pocketCell('Οξέωση|Acidosis', true)).toBe('Acidosis')
  })

  it('gives the clinical response of the total, or of a 3 in one parameter when higher', () => {
    const ews = pocketCard('ews-adult')
    expect(pocketResponse(ews, 0)?.tone).toBe(0)
    expect(pocketResponse(ews, 3)?.tone).toBe(1)
    expect(pocketResponse(ews, 3, true)?.anyThree).toBe(true)
    expect(pocketResponse(ews, 8, true)?.tone).toBe(3)
    expect(pocketResponse(pocketCard('pews'), 5)?.tone).toBe(3)
    expect(pocketResponse(undefined, 2)).toBeNull()
  })

  it('is a tab for those who manage training and a choice for everyone else', () => {
    const page = readSource('src/features/training/TrainingProductionPage.tsx')
    expect(page).toContain("value:'cards'")
    expect(page).toContain("trainingView==='cards'?<TrainingPocketCards")
    const mine = readSource('src/features/training/TrainingMyView.tsx')
    expect(mine).toContain("{value:'cards',label:tr('Κάρτες τσέπης','Pocket cards')}")
    expect(mine).toContain("shownView==='cards'")
  })

  it('shows the card’s response under a recorded score, in the form and in the report', () => {
    expect(scoreHasThree({ respiratory: 3, pulse: 1 })).toBe(true)
    expect(scoreHasThree({ respiratory: 2, supplementalOxygen: 2 })).toBe(false)
    expect(scoreHasThree(null)).toBe(false)
    expect(readSource('src/features/clinical-scales/PatientClinicalScalesPanel.tsx')).toContain('<PocketCardResponse scale={selected.scale_key} score={liveResult.score} parts={liveResult.parts} en={en}/>')
    expect(readSource('src/features/clinical-scales/ClinicalScaleViews.tsx')).toContain('<PocketCardResponse scale={scaleKey} score={report.score}')
  })

  it('writes the new cards from the guidelines, with their source, as drafts for approval', () => {
    for (const key of ['bls-adult', 'als-adult', 'defibrillation', 'paediatric-ls', 'nls', 'anaphylaxis', 'sepsis', 'isbar', 'hand-hygiene', 'isolation', 'ppe']) {
      const card = pocketCard(key)
      expect(card?.draft, key).toBe(true)
      expect(card?.source?.el, key).toBeTruthy()
    }
    const text = (key: string) => JSON.stringify(pocketCard(key))
    // ERC / Resuscitation Council UK 2025
    expect(text('bls-adult')).toContain('Τουλάχιστον 5 cm, όχι πάνω από 6 cm')
    expect(text('als-adult')).toContain('300 mg μετά την 3η απινίδωση· 150 mg μετά την 5η')
    expect(text('defibrillation')).toContain('η 1η τουλάχιστον 150 J')
    expect(text('paediatric-ls')).toContain('10 mcg/kg (μέγ. 1 mg)')
    expect(text('paediatric-ls')).toContain('5 mg/kg (μέγ. 300 mg)')
    expect(text('nls')).toContain('20 mcg/kg (0,2 ml/kg του 1:10.000), κάθε 4 λεπτά')
    // Resuscitation Council UK anaphylaxis 2021
    expect(text('anaphylaxis')).toContain('500 mcg (0,5 ml)')
    expect(text('anaphylaxis')).toContain('150 mcg (0,15 ml)')
  })

  it('chooses the card from one list under its group; shows the draft and the source', () => {
    const view = readSource('src/features/training/TrainingPocketCards.tsx')
    expect(view).toContain("section: pocketText(group.label, en)")
    expect(view).toContain("<SearchableSelect label={en ? 'Card' : 'Κάρτα'}")
    expect(view).not.toContain('SegmentedControl')
    expect(readSource('src/design-system/SearchableSelect.tsx')).toContain('option.section !== list[index - 1]?.section ? { ...option, group: option.section }')
    expect(view).toContain("{en ? 'Draft for approval' : 'Σχέδιο προς έγκριση'}")
    expect(view).toContain("{en ? 'Source: ' : 'Πηγή: '}")
  })

  it('gives each department its cards on its home, by the department’s name', () => {
    expect(departmentPocketCardKeys(['Παιδιατρική Κλινική'])).toEqual(['pews', 'paediatric-ls'])
    expect(departmentPocketCardKeys(['ΜΕΘ Παίδων'])).toEqual(['pews', 'paediatric-ls'])
    expect(departmentPocketCardKeys(['Ορθοπαιδική Κλινική'])).toEqual(['ews-adult', 'bls-adult'])
    expect(departmentPocketCardKeys(['Μαιευτική'])).toEqual(['mews', 'nls'])
    expect(departmentPocketCardKeys(['Αίθουσα Τοκετών'])).toEqual(['mews', 'nls'])
    expect(departmentPocketCardKeys(['ΜΕΝΝ'])).toEqual(['nls'])
    expect(departmentPocketCardKeys(['ΜΕΘ', 'Παιδιατρική'])).toEqual(['ews-adult', 'pews', 'bls-adult', 'paediatric-ls'])
    expect(departmentPocketCardKeys([null, ''])).toEqual([])
    const home = readSource('src/features/dashboard/DashboardPage.tsx')
    expect(home).toContain("(departmentHome||userHome)&&moduleEnabled('training')&&<DepartmentPocketCards")
    expect(readSource('src/features/training/DepartmentPocketCards.tsx')).toContain("onOpen('/training', { state: { trainingView: 'cards', pocketCard: key } })")
    expect(readSource('src/features/training/TrainingMyView.tsx')).toContain("location.state?.trainingView==='cards'?'cards':initialView")
    expect(readSource('src/features/training/TrainingProductionPage.tsx')).toContain("location.state?.trainingView==='cards'?'cards':'programs'")
  })

  it('has a test under each card, scored in the database without sending the right answer', () => {
    const sql = readSource('supabase/migrations/20261231648500_pocket_card_quizzes.sql')
    // 15 cards × 4 questions × 4 options, the right one first in the catalogue
    for (const card of POCKET_CARDS) for (let i = 1; i <= 4; i++) expect(sql, `${card.key}-${i}`).toContain(`('${card.key}-${i}', '${card.key}', ${i},`)
    expect(sql.match(/', true\),?\n/g)).toHaveLength(60)
    // the catalogue is private; the start sends id and text of each option, in random order, never `correct`
    expect(sql).toContain('alter table private.pocket_card_quiz_options enable row level security;')
    const start = sql.slice(sql.indexOf('create or replace function private.pocket_card_quiz_start'), sql.indexOf('create or replace function private.pocket_card_quiz_submit'))
    expect(start).toContain("jsonb_build_object('id', o.id, 'text', o.text_el, 'textEn', o.text_en) order by random()")
    expect(start).not.toMatch(/o\.correct/)
    // a pass at 3/4, a completed assignment with its score, a 12-month certificate
    expect(sql).toContain('12, true, 75, \'active\'')
    expect(sql).toContain('v_certificate := private.training_issue_certificate(v_id, v_now);')
    const view = readSource('src/features/training/TrainingPocketCards.tsx')
    expect(view).toContain("{en ? 'Test' : 'Τεστ'}")
    expect(view).toContain('<PocketCardQuiz card={card} organizationId={organizationId} en={en}')
    const quiz = readSource('src/features/training/PocketCardQuiz.tsx')
    expect(quiz).toContain("{en ? 'Draft for approval' : 'Σχέδιο προς έγκριση'}")
    expect(quiz).toContain("{en ? 'New attempt' : 'Νέα προσπάθεια'}")
  })

  it('prints each card on A6, front and back, with issuer, version and draft mark', () => {
    for (const card of POCKET_CARDS) for (const en of [false, true]) {
      const html = pocketCardPrintHtml(card, en)
      expect(html, card.key).toContain('@page{size:148mm 105mm;margin:0}')
      expect(html.match(/<section class="side/g), card.key).toHaveLength(2)
      expect(html, card.key).toContain(en ? card.issuer.en : card.issuer.el)
      if (card.draft) expect(html, card.key).toContain(en ? 'Draft for approval' : 'Σχέδιο προς έγκριση')
    }
    // In the top bar, in place of «Δημιουργία»: the export (print or PDF in A6) and the test (owner, 06/12/2026).
    const view = readSource('src/features/training/TrainingPocketCards.tsx')
    expect(view).toContain("{ id: 'pocket-print', kind: 'print', label: en ? 'Print A6' : 'Εκτύπωση A6', onClick: () => printPocketCard(card, en) }")
    expect(view).toContain("{ id: 'pocket-pdf', kind: 'pdf', label: 'PDF A6', onClick: () => printPocketCard(card, en, { pdf: true }) }")
    expect(view).not.toContain('pocket-card-actions')
    const page = readSource('src/features/training/TrainingProductionPage.tsx')
    expect(page).toContain("{canManage&&trainingView==='cards'&&pocketActions}<RecordActions actions={canManage&&trainingView!=='cards'?[UI_ACTIONS.CREATE]:[]}")
    expect(readSource('src/features/training/TrainingMyView.tsx')).toContain("{shownView==='cards'&&pocketActions}{canCreate&&shownView!=='cards'&&")
  })

  it('gives the platform owner a practice test: scored, nothing recorded, no certificate', () => {
    const sql = readSource('supabase/migrations/20261231648700_pocket_quiz_practice.sql')
    expect(sql).toContain('select coalesce((select p.is_platform_owner from public.profiles p where p.id = auth.uid()), false)')
    expect(sql).toContain("and not private.pocket_card_quiz_practice(p_organization_id) then\n    raise exception 'PERMISSION_DENIED'")
    const practice = sql.slice(sql.indexOf('  if v_practice then\n    return'), sql.indexOf('  select * into v_employee'))
    expect(practice).toContain("'practice', true")
    expect(practice).not.toMatch(/insert into|training_issue_certificate/)
    expect(readSource('src/features/training/PocketCardQuiz.tsx')).toContain('Τεστ δοκιμής: δεν είστε εργαζόμενος του νοσοκομείου')
  })
})
