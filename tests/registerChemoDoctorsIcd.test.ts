import { describe, expect, it } from 'vitest'
import { breakdown, formatValue, periodOf, treatmentByChoice } from '../src/features/registers/registerEngine'
import { icdCategory, icdLabel, icdName } from '../src/features/registers/icd10Neoplasms'
import { readSource } from './helpers/readSource'
import type { EntryValues, Register, RegisterEntry, RegisterIndicator } from '../src/features/registers/registerTypes'

// Chemotherapy (owner, 8/12/2026): one card per doctor on «Δείκτες», and each ICD-10 code read with its name.
const register = {
  kind: 'case',
  fields: [
    { key: 'start_date', type: 'date' },
    { key: 'end_date', type: 'date' },
    { key: 'diagnosis', type: 'text' },
    { key: 'physician', type: 'choice', options: [{ value: 'a', label: 'Ιατρός Α', labelEn: 'Doctor A' }, { value: 'b', label: 'Ιατρός Β', labelEn: 'Doctor B' }, { value: 'c', label: 'Ιατρός Γ', labelEn: 'Doctor C' }] },
  ],
} as unknown as Register
const patient = (entryDate: string, values: EntryValues) => ({ id: Math.random().toString(), entryDate, values }) as RegisterEntry
const entries = [
  patient('2026-10-19', { physician: 'a', diagnosis: 'C50' }),
  patient('2026-10-19', { physician: 'a', diagnosis: 'C18.7', end_date: '2026-12-07' }),
  patient('2026-12-07', { physician: 'a', diagnosis: 'C18' }),
  patient('2026-12-07', { physician: 'b', diagnosis: 'C 50' }),
]
const census = { id: 'active_patients', aggregation: 'count', direction: 'context' } as RegisterIndicator

describe('ICD-10 names of the neoplasms', () => {
  it('reads the category of a code however it was written', () => {
    expect(icdCategory('C 56')).toBe('C56')
    expect(icdCategory('c18.7')).toBe('C18')
    expect(icdCategory('Ca μαστού')).toBeNull()
    expect(icdName('C50')).toBe('Μαστός')
    expect(icdName('C34', 'en')).toBe('Bronchus and lung')
    expect(icdLabel('C18.7')).toBe('C18.7 · Παχύ έντερο')
    expect(icdLabel('κάτι άλλο')).toBe('κάτι άλλο')
  })
  it('shows the diagnosis with its name in the list and the card', () => {
    expect(formatValue({ key: 'diagnosis', type: 'text' } as never, 'C50')).toBe('C50 · Μαστός')
    expect(formatValue({ key: 'notes', type: 'text' } as never, 'C50')).toBe('C50')
  })
  it('splits by category with its name, sub-codes together', () => {
    const rows = breakdown(register, census, entries, periodOf('month', '2026-12-10'), 'diagnosis')
    expect(rows.map(row => [row.option.label, row.count])).toEqual([['C50 · Μαστός', 2], ['C18 · Παχύ έντερο', 1]])
    expect(rows[0].option.labelEn).toBe('C50 · Breast')
  })
})

describe('patients by doctor', () => {
  it('counts per doctor those in treatment on the last day, those who started and those who ended', () => {
    const rows = treatmentByChoice(register, entries, periodOf('month', '2026-12-10'), 'physician')
    expect(rows.map(row => [row.option.value, row.active, row.started, row.ended])).toEqual([['a', 2, 1, 1], ['b', 1, 1, 0]])
  })
  it('is empty for a register that is not of treatments', () => {
    expect(treatmentByChoice({ ...register, fields: register.fields.filter(field => field.key !== 'end_date') } as Register, entries, periodOf('month', '2026-12-10'), 'physician')).toEqual([])
  })
  it('shows the doctor cards in place of the counts by status, and a card opens the split by doctor', () => {
    const source = readSource('src/features/registers/RegisterIndicators.tsx')
    expect(source).toContain("treatmentByChoice(register, entries, period, 'physician')")
    expect(source).toContain("!showDoctors && <KpiFigures")
    expect(source).toContain("setFirstSplit('physician')")
  })
})
