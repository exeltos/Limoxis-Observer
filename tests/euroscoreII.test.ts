// EuroSCORE II (Nashef 2012): ο λογιστικός τύπος, η κάθαρση κρεατινίνης και η κατηγορία νεφρικής λειτουργίας.
import { describe, expect, it } from 'vitest'
import { creatinineClearance, euroscoreII, renalCategory } from '../src/features/registers/euroscoreII'

describe('EuroSCORE II', () => {
  it('gives the baseline risk of a man up to 60, elective isolated CABG and no risk factor', () => {
    // y = −5.324537 + 0.0285181 = −5.296019 → 0.4987%.
    expect(euroscoreII({ age: 55 })).toBe(0.5)
    expect(euroscoreII({ age: 60 })).toBe(euroscoreII({ age: 40 }))
  })
  it('adds each factor on the logistic scale', () => {
    // A woman of 70 (x = 11), clearance 50–85, NYHA III, urgent, two procedures: y = −3.3221906 → 3.48%.
    expect(euroscoreII({ age: 70, female: true, renal: 'moderate', nyha: 3, urgency: 'urgent', weight: 'two' })).toBe(3.48)
    expect(euroscoreII({ age: 0 })).toBeNull()
  })
  it('works out the creatinine clearance and its category', () => {
    expect(Math.round(creatinineClearance(70, 70, 1, 'mgdl', false)!)).toBe(68)
    expect(Math.round(creatinineClearance(70, 70, 88.4, 'umol', true)!)).toBe(58)
    expect(renalCategory(90, false)).toBe('normal')
    expect(renalCategory(68, false)).toBe('moderate')
    expect(renalCategory(40, false)).toBe('severe')
    expect(renalCategory(90, true)).toBe('dialysis')
  })
})
