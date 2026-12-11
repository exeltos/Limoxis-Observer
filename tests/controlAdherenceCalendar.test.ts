import { describe, expect, it } from 'vitest'
import { assignmentAdherence, expectedOccurrences, missedDays, periodAdherence, periodRange, programmeAdherence, todayProgress } from '../src/features/controls/controlAdherence'
import { controlRates, departmentCards } from '../src/features/controls/controlDepartmentCards'
import { ADHERENCE_TARGET } from '../src/features/controls/adherenceTarget'
import { TARGETS } from '../src/features/executive/executiveModel'
import type { ControlFrequency, ControlRow } from '../src/features/controls/controlTypes'

// Owner, 11/12/2026: «expected» follows the calendar, missed = expected − done, the headline is the on-time adherence.
const now = new Date('2026-12-11T12:00:00Z') // Friday 14:00 Athens
const expected = (frequency: ControlFrequency, key: string, at = now) => { const range = periodRange(key, at); return expectedOccurrences(frequency, range.from, range.to) }
const daily1 = { kind: 'daily', timesPerDay: 1 }

describe('expected executions by the calendar', () => {
  it('counts every day of a closed period, its last day included', () => {
    expect(expected(daily1, 'day@-1')).toBe(1)
    expect(expected({ kind: 'daily', times: ['08:00', '20:00'] }, 'day@-1')).toBe(2)
    expect(expected(daily1, 'month@-1')).toBe(30)
    expect(expected(daily1, 'month@-2')).toBe(31)
    expect(expected({ ...daily1, weekdaysOnly: true }, 'month@-1')).toBe(21)
    expect(expected(daily1, 'year@-1')).toBe(365)
  })
  it('counts the months, weeks and years that end in the period', () => {
    expect(expected({ kind: 'monthly', interval: 1 }, 'half@-1')).toBe(6)
    expect(expected({ kind: 'monthly', interval: 1 }, 'month@-1', new Date('2027-03-05T12:00:00Z'))).toBe(1) // February 2027
    expect(expected({ kind: 'monthly', interval: 1 }, 'year@-1')).toBe(12)
    expect(expected({ kind: 'monthly', interval: 3 }, 'year@-1')).toBe(4)
    expect(expected({ kind: 'yearly', interval: 1 }, 'year@-1')).toBe(1)
    // November 2026: its Sundays are 1, 8, 15, 22 and 29.
    expect(expected({ kind: 'weekly', interval: 1 }, 'month@-1')).toBe(5)
    expect(expected({ kind: 'weekly', interval: 1 }, 'year@-1')).toBe(52)
    expect(expected({ kind: 'custom', interval: 2 }, 'month@-1')).toBe(15)
  })
  it('counts in the running period only what is already due', () => {
    // 14:00 on 11/12: the month so far is 10 whole days and today's 09:00 (deadline 10:00), not its 20:00.
    expect(expected({ kind: 'daily', times: ['09:00', '20:00'] }, 'month')).toBe(21)
    // A monthly control owes nothing in December until the month ends; a weekly one the week that ended on Sunday 6/12.
    expect(expected({ kind: 'monthly', interval: 1 }, 'month')).toBe(0)
    expect(expected({ kind: 'weekly', interval: 1 }, 'month')).toBe(1)
  })
  it('counts an entry done ahead of its deadline as due, never as an extra', () => {
    const history = [{ at: '2026-12-09T08:00:00Z' }] // this week (Wednesday)
    const week = assignmentAdherence({ frequency: { kind: 'weekly', interval: 1 }, history }, { ...periodRange('month', now), now })
    expect(week).toMatchObject({ expected: 2, performed: 1, missed: 1 })
    // A weekly control done yesterday, seen on yesterday alone: due once, done once, no «+1 extra».
    const yesterday = assignmentAdherence({ frequency: { kind: 'weekly', interval: 1 }, history: [{ at: '2026-12-10T08:00:00Z' }] }, { ...periodRange('day@-1', now), now })
    expect(yesterday).toMatchObject({ expected: 1, performed: 1, counted: 1, missed: 0 })
    // 08:00 and 16:00 today: 08:00 done at 08:00, 16:00 recorded early at 13:30; at 14:00 both are due, none extra.
    const day = assignmentAdherence({ frequency: { kind: 'daily', times: ['08:00', '16:00'] }, history: [{ at: '2026-12-11T06:00:00Z' }, { at: '2026-12-11T11:30:00Z' }] }, { ...periodRange('day', now), now })
    expect(day).toMatchObject({ expected: 2, performed: 2, missed: 0, rate: 100 })
  })
  it('starts from the later of the assignment and the control', () => {
    const range = periodRange('month@-1', now)
    expect(assignmentAdherence({ frequency: daily1, startedAt: '2026-11-20T22:00:00Z' }, { ...range, now })).toMatchObject({ expected: 10, missed: 10 })
  })
})

describe('one rule for missed and the rates', () => {
  const row = (frequency: ControlFrequency, history: { at: string }[], extra: Record<string, unknown> = {}, assignment: Record<string, unknown> = {}): ControlRow => ({ item: { id: 'A', title: 'A', frequency, assignments: { ΜΕΘ: { frequency, history, ...assignment } }, ...extra }, departments: ['ΜΕΘ'] }) as never
  it('misses what was due and not done; the on-time rate is of what was due', () => {
    // November, once a day at 09:00: 28 days done, 25 of them in the window (08:00–10:00 Athens = 06:00–08:00 UTC).
    const history = Array.from({ length: 28 }, (_, i) => ({ at: `2026-11-${String(i + 1).padStart(2, '0')}T${i < 25 ? '06:30' : '12:00'}:00Z` }))
    const { totals, lines } = periodAdherence([row({ kind: 'daily', times: ['09:00'] }, history)], 'month@-1', null, now)
    expect(totals).toMatchObject({ expected: 30, performed: 28, onTime: 25, missed: 2, rate: 93, onTimeRate: 83 })
    expect(totals.missed).toBe(totals.expected - Math.min(totals.performed, totals.expected))
    expect(lines[0].missed).toBe(2)
    // The dates name the same two days, the last day of the month included.
    const days = new Map(history.map((h) => [h.at.slice(0, 10), 1]))
    expect(missedDays({ kind: 'daily', times: ['09:00'] }, days, periodRange('month@-1', now)).map((x) => x.day)).toEqual(['2026-11-29', '2026-11-30'])
  })
  it('leaves inactive controls and paused departments out', () => {
    const history = [{ at: '2026-12-10T06:30:00Z' }]
    expect(periodAdherence([row(daily1, history, { status: 'inactive' })], 'month', null, now).lines).toHaveLength(0)
    expect(periodAdherence([row(daily1, history, { status: 'archived' })], 'month', null, now).lines).toHaveLength(0)
    expect(periodAdherence([row(daily1, history, {}, { status: 'paused' })], 'month', null, now).lines).toHaveLength(0)
    expect(todayProgress(row(daily1, history, { status: 'inactive' }).item, 'ΜΕΘ', now)).toBeNull()
    expect(programmeAdherence([row(daily1, history)], { ...periodRange('month', now), now }).lines).toHaveLength(1)
  })
  it('gives the department card today\'s done of what is due so far, and the rest of the day', () => {
    // 14:00: 08:00 done, 12:00 missed, 18:00 later.
    const item = row({ kind: 'daily', times: ['08:00', '12:00', '18:00'] }, [{ at: '2026-12-11T06:10:00Z' }]).item
    expect(todayProgress(item, 'ΜΕΘ', now)).toMatchObject({ required: 3, done: 1, due: 2, later: 1 })
    const cards = departmentCards([{ item, departments: ['ΜΕΘ'] }] as never, [], now)
    expect(cards[0]).toMatchObject({ todayDone: 1, todayDue: 2, todayLater: 1, todayRate: 50 })
  })
  it('ranks the cards and the list by the on-time adherence', () => {
    const lines = [{ item: { id: 'A' }, department: 'ΜΕΘ', expected: 10, performed: 10, onTime: 7, missed: 0 }, { item: { id: 'B' }, department: 'ΤΕΠ', expected: 10, performed: 9, onTime: 9, missed: 1 }]
    expect(controlRates(lines).get('A')).toEqual({ rate: 100, onTimeRate: 70 })
    const rows = [{ item: { id: 'A', title: 'A', assignments: { ΜΕΘ: {} } }, departments: ['ΜΕΘ'] }, { item: { id: 'B', title: 'B', assignments: { ΤΕΠ: {} } }, departments: ['ΤΕΠ'] }]
    expect(departmentCards(rows as never, lines, now).map((card) => [card.department, card.onTimeRate])).toEqual([['ΜΕΘ', 70], ['ΤΕΠ', 90]])
  })
  it('holds one target of 90% on the Controls page and the executive board', () => {
    expect(ADHERENCE_TARGET).toBe(90)
    expect(TARGETS.controlsCompleted).toBe(ADHERENCE_TARGET)
  })
})
