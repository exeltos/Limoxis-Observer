import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// «Add participants»: no rows that repeat the subtitle and the header count, the list fills the screen (owner, 19/12/2026).
describe('training participants page', () => {
  const source = readSource('src/features/training/TrainingParticipantsDialog.tsx')
  it('has no scope row, summary bar or registry heading', () => {
    expect(source).not.toContain('training-participant-scope')
    expect(source).not.toContain('training-participant-basket-summary')
    expect(source).not.toContain("'Employee registry'")
    expect(source).toContain("{!registryOnly&&<ModuleTabs")
  })
  it('puts «Select available» on the search row and lets the list grow', () => {
    expect(source).toContain('</select>}<div className="training-participant-list-head">')
    expect(readSource('src/styles/features.css')).toContain('.training-manual-table-wrap{max-height:410px}')
    expect(readSource('src/features/training/trainingScreens.css')).toContain('grid-template-rows:48px minmax(0,1fr)!important;')
  })
})

// Every column of the participants list sorts (owner, 19/12/2026).
describe('training participants sorting', () => {
  const source = readSource('src/features/training/TrainingParticipantsDialog.tsx')
  it('sorts the employee by surname and the code with those already in last', () => {
    expect(source).toContain("label:en?'Employee':'Εργαζόμενος',sortValue:(x: TrainingEmployee)=>`${x.lastName||''} ${x.firstName||''}`.trim()}")
    expect(source).toContain("label:en?'Code / status':'Κωδικός / κατάσταση',sortValue:(x: TrainingEmployee)=>assignedSet.has(")
  })
})
