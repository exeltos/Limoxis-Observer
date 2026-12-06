// «Κάρτες τσέπης» in the Training (owner, 06/12/2026): the hospital's four clinical cards (EWS, PEWS, MEWS, blood
// gases) with the owner's transcription fixes, the clinical response by score, and the tab for managers and others.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { scoreHasThree } from '../src/features/training/PocketCardResponse'
import { POCKET_CARDS, SCORE_COLUMNS, pocketCard, pocketCardForScale, pocketCell, pocketResponse } from '../src/features/training/pocketCards'

const cell = (key: string, param: string, column: number, age?: string) => pocketCard(key)?.score?.find(row => row.param.el === param && (!age || row.age?.el === age))?.cells[column]

describe('pocket cards', () => {
  it('has the four cards of the Nursing Directorate, each with a version', () => {
    expect(POCKET_CARDS.map(card => card.key)).toEqual(['ews-adult', 'pews', 'mews', 'blood-gases'])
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
})
