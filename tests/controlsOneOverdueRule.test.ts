import { describe, expect, it } from 'vitest'
import { currentDue, rollsMissedSlots } from '../src/features/controls/controlDueRules'
import { assignmentNextDue, assignmentStatus, isControlDue, isDueToday } from '../src/features/controls/controlScheduling'
import { filterControlRows } from '../src/features/controls/controlFilters'
import { dbAssignments, dueTodayAssignments, inDepartmentsText, overdueAssignments, overdueFigure, programmeAssignments } from '../src/features/controls/controlOverdue'
import { controlsExport } from '../src/core/export/registryExports'
import { adminHomeTiles } from '../src/features/dashboard/adminHomeModel'
import { periodTiles } from '../src/features/dashboard/homePeriodTiles'
import type { ControlRow } from '../src/features/controls/controlTypes'
import { readSource } from './helpers/readSource'

// Friday 11/12/2026, 10:30 in Athens (UTC+2).
const now = new Date('2026-12-11T08:30:00Z')
const timed = { kind: 'daily', times: ['08:00', '14:00', '20:00'] }
const row = (id: string, frequency: object, assignments: Record<string, object>, extra: object = {}) => ({ item: { id, title: id, category: '', frequency, status: 'active', assignments, ...extra }, departments: Object.keys(assignments) })

describe('a missed timed slot moves the check to its next slot', () => {
  it('only daily checks with set times roll; the rest stay overdue until done', () => {
    expect(rollsMissedSlots(timed)).toBe(true)
    expect(rollsMissedSlots({ kind: 'daily', timesPerDay: 2 })).toBe(false)
    expect(rollsMissedSlots({ kind: 'weekly' })).toBe(false)
    // 08:00 (window 07:00–09:00) was missed: due by 15:00, the end of the 14:00 window.
    expect(currentDue('2026-12-11T07:00:00.000Z', timed, now)).toBe('2026-12-11T13:00:00.000Z')
    // Not yet closed: unchanged.
    expect(currentDue('2026-12-11T13:00:00.000Z', timed, now)).toBe('2026-12-11T13:00:00.000Z')
    // A weekly check past its Sunday stays overdue: it can still be recorded late.
    expect(currentDue('2026-12-06T21:59:59.000Z', { kind: 'weekly' }, now)).toBe('2026-12-06T21:59:59.000Z')
    // Monday–Friday: Friday's last slot closed (21:00) → Monday's first (09:00).
    const weekdays = { ...timed, weekdaysOnly: true }
    expect(currentDue('2026-12-11T19:00:00.000Z', weekdays, new Date('2026-12-11T19:30:00Z'))).toBe('2026-12-14T07:00:00.000Z')
  })

  it('the list shows the next time, not «Εκπρόθεσμος» with a disabled «Έκλεισε»', () => {
    const item = row('A', timed, { ΜΕΘ: { nextDueAt: '2026-12-11T07:00:00.000Z', status: 'scheduled', history: [] } }).item
    expect(assignmentStatus(item as never, 'ΜΕΘ', now)).toBe('scheduled')
    expect(assignmentNextDue(item as never, 'ΜΕΘ', now)).toBe('2026-12-11T13:00:00.000Z')
    // After the last window of the day (21:00) the check is due tomorrow: nothing to record today.
    const late = new Date('2026-12-11T19:30:00Z')
    const evening = row('B', timed, { ΜΕΘ: { nextDueAt: '2026-12-11T19:00:00.000Z', status: 'scheduled', history: [] } }).item
    expect(assignmentStatus(evening as never, 'ΜΕΘ', late)).toBe('scheduled')
    expect(assignmentNextDue(evening as never, 'ΜΕΘ', late)).toBe('2026-12-12T07:00:00.000Z')
    expect(isControlDue(evening as never, 'ΜΕΘ', late)).toBe(false)
    // A weekly one past due stays overdue.
    const weekly = row('C', { kind: 'weekly' }, { ΜΕΘ: { nextDueAt: '2026-12-06T21:59:59.000Z', status: 'scheduled', history: [] } }).item
    expect(assignmentStatus(weekly as never, 'ΜΕΘ', now)).toBe('overdue')
  })

  it('the database rolls the same slots every 10 minutes, without the audit log', () => {
    const sql = readSource('supabase/migrations/20261231671000_controls_one_overdue_rule.sql')
    expect(sql).toContain('create or replace function private.control_roll_missed_slots()')
    expect(sql).toMatch(/control_roll_missed_slots\(\)\s+returns integer\s+language plpgsql\s+security definer\s+set search_path to ''/)
    expect(sql).toContain("not exists (select 1 from cron.job where jobname = 'controls-roll-missed-slots')")
    expect(sql).toContain("perform cron.schedule('controls-roll-missed-slots', '*/10 * * * *', $job$select private.control_roll_missed_slots()$job$)")
    // The same next-slot rule as nextDeadlineAfter: the slot deadlines and the working days of control_next_due.
    expect(sql).toContain('private.control_slot_deadline(p_frequency, v_day, i, p_tz)')
    expect(sql).toContain("coalesce(p_frequency ->> 'kind', '') = 'daily' and private.control_set_times_count(p_frequency) > 0")
    expect(sql).not.toMatch(/\b(drop|delete|alter policy|set_config)\b/i)
    // The only revoke is in «Δικαιώματα εκτέλεσης» and in the owner's file.
    const [, rights] = sql.split('-- Δικαιώματα εκτέλεσης')
    expect(sql.match(/^revoke /gm)).toHaveLength(1)
    expect(rights).toContain('revoke all on function private.control_roll_missed_slots() from public, anon, authenticated;')
    expect(readSource('docs/sql/20261231671000_controls_one_overdue_rule_revoke.sql')).toContain('revoke all on function private.control_roll_missed_slots() from public, anon, authenticated;')
  })
})

describe('one definition of «Εκπρόθεσμοι έλεγχοι»', () => {
  const rows = [
    row('A', { kind: 'weekly' }, { ΜΕΘ: { nextDueAt: '2026-12-06T21:59:59.000Z', status: 'scheduled' }, ΤΕΠ: { nextDueAt: '2026-12-06T21:59:59.000Z', status: 'scheduled' } }),
    row('B', { kind: 'monthly' }, { ΜΕΘ: { nextDueAt: '2026-11-30T21:59:59.000Z', status: 'scheduled' } }),
    // Inactive, a culture sampling check, a missed timed slot (moves on): none is overdue.
    row('C', { kind: 'weekly' }, { ΜΕΘ: { nextDueAt: '2026-12-06T21:59:59.000Z', status: 'scheduled' } }, { status: 'inactive' }),
    row('D', { kind: 'monthly' }, { ΜΕΘ: { nextDueAt: '2026-11-30T21:59:59.000Z', status: 'scheduled' } }, { category: 'Περιβαλλοντικός μικροβιολογικός έλεγχος' }),
    row('E', timed, { ΤΕΠ: { nextDueAt: '2026-12-11T07:00:00.000Z', status: 'scheduled' } }),
  ] as never as ControlRow[]

  it('counts the checks × departments in use, past their deadline now, «N in M departments»', () => {
    const overdue = overdueAssignments(programmeAssignments(rows), now)
    expect(overdue.map((a) => `${a.row.item.id}·${a.department}`)).toEqual(['A·ΜΕΘ', 'A·ΤΕΠ', 'B·ΜΕΘ'])
    expect(overdueFigure(overdue)).toEqual({ count: 3, departments: 2 })
    expect(inDepartmentsText(2)).toBe('σε 2 τμήματα')
    expect(inDepartmentsText(1, 'en')).toBe('in 1 department')
    // The «overdue» filter of the list keeps the same assignments (the page leaves the culture sampling out before it).
    expect(filterControlRows(rows.filter((r) => r.item.id !== 'D'), { status: 'overdue', now }).flatMap((r) => r.departments.map((d) => `${r.item.id}·${d}`))).toEqual(['A·ΜΕΘ', 'A·ΤΕΠ', 'B·ΜΕΘ'])
  })

  it('leaves out, on Saturday and Sunday, the departments whose daily checks are all Monday–Friday', () => {
    const saturday = new Date('2026-12-12T10:00:00Z')
    const weekend = [
      row('W', { kind: 'daily', times: ['09:00'], weekdaysOnly: true }, { Απεικονίσεις: { nextDueAt: '2026-12-14T08:00:00.000Z', status: 'scheduled' } }),
      row('M', { kind: 'monthly' }, { Απεικονίσεις: { nextDueAt: '2026-11-30T21:59:59.000Z', status: 'scheduled' }, ΜΕΘ: { nextDueAt: '2026-11-30T21:59:59.000Z', status: 'scheduled' } }),
    ] as never as ControlRow[]
    expect(overdueAssignments(programmeAssignments(weekend), saturday).map((a) => a.department)).toEqual(['ΜΕΘ'])
    expect(overdueAssignments(programmeAssignments(weekend), now).map((a) => a.department)).toEqual(['Απεικονίσεις', 'ΜΕΘ'])
  })

  it('the home reads the same rule from the database rows', () => {
    const db = dbAssignments([
      { department_id: 'd1', status: 'scheduled', next_due_at: '2026-12-06T21:59:59.000Z', control: { status: 'active', category: '', frequency_config: { kind: 'weekly' } } },
      { department_id: 'd1', status: 'paused', next_due_at: '2026-12-06T21:59:59.000Z', control: { status: 'active', category: '', frequency_config: { kind: 'weekly' } } },
      { department_id: 'd2', status: 'scheduled', next_due_at: '2026-12-11T07:00:00.000Z', frequency_config: timed, control: { status: 'active', category: '', frequency_config: { kind: 'weekly' } } },
    ])
    expect(overdueFigure(overdueAssignments(db, now))).toEqual({ count: 1, departments: 1 })
    expect(adminHomeTiles({ overdueControls: 5, overdueControlDepartments: 3 }, {}).find((tile) => tile.key === 'overdueControls')?.detail).toBe('σε 3 τμήματα')
    // The administrator's period tile: «σήμερα: 3 εκπρόθεσμοι σε 2 τμήματα»; a department's keeps its own figure only.
    const overview = { overdueControls: 3, overdueControlDepartments: 2, lateControls: 0, compare: {} } as never
    expect(periodTiles(overview, { language: 'el', moduleEnabled: () => true, wholeHospital: true }).find((tile) => tile.key === 'controls')?.detail).toBe('σήμερα: 3 εκπρόθεσμοι σε 2 τμήματα')
    expect(periodTiles(overview, { language: 'en', moduleEnabled: () => true, wholeHospital: true }).find((tile) => tile.key === 'controls')?.detail).toBe('today: 3 overdue in 2 departments')
    expect(periodTiles(overview, { language: 'el', moduleEnabled: () => true }).find((tile) => tile.key === 'controls')?.detail).toBe('σήμερα: 3 εκπρόθεσμοι')
  })

  it('every count in the database uses private.control_overdue_assignments', () => {
    const sql = readSource('supabase/migrations/20261231671000_controls_one_overdue_rule.sql')
    expect(sql).toContain("and coalesce(a.status, '') not in ('completed', 'cancelled', 'paused')")
    expect(sql).toContain("and coalesce(d.status, '') not in ('archived', 'inactive')")
    expect(sql).toContain('and not private.control_is_culture(d.category)')
    expect(sql).toContain("having bool_and(coalesce(l.frequency ->> 'weekdaysOnly', '') = 'true')")
    for (const fn of ['public.dashboard_metrics(uuid,uuid[])', 'public.hospital_department_period_matrix(uuid,date,date,date,date)', 'public.department_home_period_overview(uuid,uuid[],date,date,date,date,text)', 'public.analysis_domain_metrics(uuid,date,date,uuid)']) expect(sql).toContain(`pg_get_functiondef('${fn}'::regprocedure)`)
    expect(sql).toContain("'overdueControlDepartments', (select count(distinct o.department_id) from params, private.control_overdue_assignments(")
    // The anchors are the latest definitions' text.
    expect(readSource('supabase/migrations/20261202110000_dashboard_metrics_admin_home.sql')).toContain("'overdueControls', (select count(*) from public.control_assignments x, params where x.organization_id = p_organization_id and x.next_due_at < params.at_now and x.status not in ('completed', 'cancelled') and (not params.scoped or x.department_id = any(p_department_ids))),")
    const late = readSource('supabase/migrations/20261231641000_controls_overdue_and_late_entries.sql')
    expect(late).toContain("and a.status not in ('completed', 'cancelled', 'paused') and a.next_due_at < now()")
    expect(late).toContain("x.next_due_at < now() and x.status not in ('completed', 'cancelled', 'paused') and x.department_id = any (v_departments)")
    expect(late).toContain("where x.organization_id = p_organization_id and x.status = 'scheduled' and x.next_due_at < v_day_end and x.department_id = any (v_departments)) end,")
    expect(readSource('supabase/migrations/20261231659100_executive_incidents_overdue_controls.sql')).toContain("'overdueControls',(select count(distinct a.control_id) from")
  })
})

describe('«Έλεγχοι για σήμερα»: the tile and the list it opens', () => {
  const rows = [
    row('A', timed, { ΜΕΘ: { nextDueAt: '2026-12-11T13:00:00.000Z', status: 'scheduled' } }),
    // Due on Sunday: not today.
    row('B', { kind: 'weekly' }, { ΜΕΘ: { nextDueAt: '2026-12-13T21:59:59.000Z', status: 'scheduled' } }),
    // Overdue: due by today too.
    row('C', { kind: 'monthly' }, { ΜΕΘ: { nextDueAt: '2026-11-30T21:59:59.000Z', status: 'scheduled' } }),
    // Its window closed after the last slot: tomorrow, not today.
    row('D', { kind: 'daily', times: ['08:00'] }, { ΜΕΘ: { nextDueAt: '2026-12-11T07:00:00.000Z', status: 'scheduled' } }),
    row('E', { kind: 'monthly' }, { ΜΕΘ: { nextDueAt: '2026-11-30T21:59:59.000Z', status: 'scheduled' } }, { status: 'inactive' }),
  ] as never as ControlRow[]

  it('due by 23:59 Athens, overdue included: the same count on the tile and in the list', () => {
    const list = filterControlRows(rows, { status: 'today', now }).map((r) => r.item.id)
    expect(list).toEqual(['A', 'C'])
    expect(dueTodayAssignments(programmeAssignments(rows), now)).toHaveLength(list.length)
    expect(isDueToday(rows[1].item, 'ΜΕΘ', new Date('2026-12-13T10:00:00Z'))).toBe(true)
    const sql = readSource('supabase/migrations/20261231671000_controls_one_overdue_rule.sql')
    expect(sql).toContain("< ((((p_now at time zone 'Europe/Athens')::date + 1)::timestamp) at time zone 'Europe/Athens')")
    expect(sql).toContain("'controlsDueToday', (select count(*) from params, private.control_due_today_assignments(")
    expect(readSource('src/features/dashboard/dashboardCloudService.ts')).toContain('dueTodayAssignments(rows,new Date()).length')
  })
})

describe('the Excel export reads the state as the screen does', () => {
  it('a daily check is «due soon» 2 hours before, not a whole day', () => {
    const item = { id: 'A', title: 'A', category: '', frequency: timed, assignments: { ΜΕΘ: { nextDueAt: '2026-12-11T13:00:00.000Z', status: 'scheduled' } } }
    const state = (_assignment: unknown, record: object, department: string) => assignmentStatus(record as never, department, now)
    const data = controlsExport([{ item, departments: ['ΜΕΘ'] }], { stateLabel: state })
    expect(data.rows[0].at(-1)).toBe('scheduled')
    expect(controlsExport([{ item, departments: ['ΜΕΘ'] }], { stateLabel: (_a, record, department) => assignmentStatus(record as never, department, new Date('2026-12-11T11:30:00Z')) }).rows[0].at(-1)).toBe('dueSoon')
    const page = readSource('src/features/controls/ControlsPage.tsx')
    expect(page).not.toContain('dueState(assignment.nextDueAt)')
    expect(page).toContain('const state=assignmentStatus(item as ControlRecord,department,asOf())')
  })
})
