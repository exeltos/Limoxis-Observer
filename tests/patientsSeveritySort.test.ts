import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// The patients list sorts by «Organism / Isolation» and by «Scores» too, the most serious first (owner, 18/12/2026).
describe('patients list severity sorting', () => {
  const source = readSource('src/features/patients/PatientsPage.tsx')
  it('makes both columns sortable', () => {
    expect(source).toContain("{key:'infection',label:t('patientsColumnInfection'),sortable:true}")
    expect(source).toContain("{key:'scores',label:t('patientsColumnScores'),sortable:true}")
  })
  it('ranks isolation, then PDR, XDR, MDR, and the highest deterioration score first', () => {
    expect(source).toContain('const RESISTANCE_RANK: Record<string, number>={PDR:4,XDR:3,MDR:2}')
    expect(source).toContain('infection:p=>infectionRank(')
    expect(source).toContain('scores:p=>scoresShown(p,staysOn)?deteriorationRank(')
    expect(source).toContain("['news2','pews','mews'].includes(r.scale_key)")
  })
})
