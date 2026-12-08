import { describe, expect, it } from 'vitest'
import { computeIndicator, computeValues, periodOf } from '../src/features/registers/registerEngine'
import type { Register, RegisterIndicator } from '../src/features/registers/registerTypes'

// Chemotherapy (ΙΑΣΩ, owner 8/12/2026): no patient has the start of treatment. The age is counted up to the day recorded,
// «Νέοι ασθενείς» counts each patient in the month recorded, and «Λήξεις» counts only those with an end date.
const register = {
  kind: 'case',
  fields: [
    { key: 'birth_date', type: 'date' },
    { key: 'age', type: 'computed', computed: 'ageYears', from: 'birth_date', to: 'start_date' },
    { key: 'start_date', type: 'date' },
    { key: 'end_date', type: 'date' },
  ],
} as unknown as Register
const patient = (entryDate: string, values: Record<string, unknown> = {}) => ({ id: Math.random().toString(), entryDate, values: { birth_date: '1960-01-01', ...values } })
const entries = [patient('2026-10-19'), patient('2026-10-19', { end_date: '2026-12-07' }), patient('2026-12-07'), patient('2026-12-07', { start_date: '2026-11-20' })]
const newPatients = { id: 'new_patients', aggregation: 'count', dateField: 'start_date', direction: 'context' } as RegisterIndicator
const ended = { id: 'ended', aggregation: 'count', dateField: 'end_date', direction: 'context' } as RegisterIndicator
const meanAge = { id: 'mean_age', aggregation: 'mean', field: 'age', direction: 'context' } as RegisterIndicator

describe('treatment register without the start of treatment', () => {
  it('counts the age up to the day recorded, and up to the start once it is filled', () => {
    expect(computeValues(register.fields, { birth_date: '1960-01-01' }, '2026-12-07').age).toBe(66)
    expect(computeValues(register.fields, { birth_date: '1960-01-01', start_date: '2025-06-01' }, '2026-12-07').age).toBe(65)
    expect(computeValues(register.fields, { birth_date: '1960-01-01' }).age).toBeNull()
  })
  it('counts new patients on the start, else on the day recorded', () => {
    expect(computeIndicator(register, newPatients, entries, periodOf('month', '2026-10-10'))).toMatchObject({ value: 2 })
    expect(computeIndicator(register, newPatients, entries, periodOf('month', '2026-12-10'))).toMatchObject({ value: 1 })
    expect(computeIndicator(register, newPatients, entries, periodOf('month', '2026-11-10'))).toMatchObject({ value: 1 })
  })
  it('counts as ended only those with an end date, and a month with none is a real 0', () => {
    expect(computeIndicator(register, ended, entries, periodOf('month', '2026-12-10'))).toMatchObject({ value: 1 })
    const october = computeIndicator(register, ended, entries, periodOf('month', '2026-10-10'))
    expect(october.value).toBe(0)
    expect(october.notRecorded).toBeUndefined()
  })
  it('gives a mean age', () => {
    expect(computeIndicator(register, meanAge, entries, periodOf('year', '2026-06-15')).value).not.toBeNull()
  })
})
