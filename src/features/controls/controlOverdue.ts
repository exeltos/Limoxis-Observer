// One definition of «Εκπρόθεσμοι έλεγχοι» and «Έλεγχοι για σήμερα» on every screen (owner, 11/12/2026): the Controls
// page, the homes, the department map and the executive board count the same assignments (check × department), as
// the database does (private.control_overdue_assignments and private.control_due_today_assignments in
// 20261231671000_controls_one_overdue_rule.sql).
//   in use     the assignment is not paused, its control is not inactive or archived, and it is not a culture
//              sampling check (those have their own tab).
//   overdue    its deadline now (currentDue: a timed daily slot whose window closed moves to the next slot) has
//              passed. On Saturday and Sunday the departments whose daily checks are all Monday–Friday are left out.
//   due today  its deadline now falls before midnight (23:59 Athens), overdue ones included.
// The figure reads «N in M departments» where it covers more than one department.
import { currentDue, isDailyFrequency, isWeekdaysOnly, periodBounds, zonedParts } from './controlDueRules'
import { assignmentFrequency, getAssignment } from './controlScheduling'
import { controlTypeCode } from './controlVocabulary'
import type { ControlFrequency, ControlRow } from './controlTypes'

type Instant = Date | string | number
// One assignment as the rule reads it, from the Controls programme or from the database's rows.
export interface OverdueAssignment { department: string, status?: string | null, nextDueAt?: string | null, frequency?: ControlFrequency | null, controlStatus?: string | null, category?: string | null }
// A control_assignments row with its control (the home's counts without the database's function).
export interface AssignmentDbRow { department_id?: string | null, status?: string | null, next_due_at?: string | null, frequency_config?: ControlFrequency | null, control?: { status?: string | null, category?: string | null, frequency_config?: ControlFrequency | null } | null }

const DEFAULT_FREQUENCY: ControlFrequency = { kind: 'daily', times: ['09:00'] }

export const isLiveAssignment = (row: OverdueAssignment) =>
  !['completed', 'cancelled', 'paused'].includes(String(row.status || '')) && !['archived', 'inactive'].includes(String(row.controlStatus || '')) && controlTypeCode(row.category) !== 'CTRL-ENV'

// Saturday or Sunday (Athens): the departments whose daily checks in use are all Monday–Friday.
export function weekendClosed(rows: OverdueAssignment[], now: Instant = new Date()) {
  const { year, month, day } = zonedParts(now)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  if (weekday !== 0 && weekday !== 6) return new Set<string>()
  const daily = new Map<string, boolean>()
  for (const row of rows.filter(isLiveAssignment)) {
    const frequency = row.frequency || DEFAULT_FREQUENCY
    if (!isDailyFrequency(frequency)) continue
    daily.set(row.department, (daily.get(row.department) ?? true) && isWeekdaysOnly(frequency))
  }
  return new Set([...daily].filter(([, closed]) => closed).map(([department]) => department))
}

const dueNow = (row: OverdueAssignment, now: Instant) => currentDue(row.nextDueAt, row.frequency || DEFAULT_FREQUENCY, now)

export function overdueAssignments<T extends OverdueAssignment>(rows: T[], now: Instant = new Date()): T[] {
  const closed = weekendClosed(rows, now)
  return rows.filter((row) => { const due = dueNow(row, now); return isLiveAssignment(row) && !closed.has(row.department) && due != null && new Date(due) < new Date(now) })
}

export function dueTodayAssignments<T extends OverdueAssignment>(rows: T[], now: Instant = new Date()): T[] {
  const end = periodBounds({ kind: 'daily' }, now).end
  return rows.filter((row) => { const due = dueNow(row, now); return isLiveAssignment(row) && due != null && new Date(due) < end })
}

// The figure: how many assignments, in how many departments.
export const overdueFigure = (rows: OverdueAssignment[]) => ({ count: rows.length, departments: new Set(rows.map((row) => row.department)).size })

// «N σε M τμήματα» / «N in M departments».
export function inDepartmentsText(departments: number, language = 'el') {
  if (language === 'en') return `in ${departments} ${departments === 1 ? 'department' : 'departments'}`
  return `σε ${departments} ${departments === 1 ? 'τμήμα' : 'τμήματα'}`
}

// The assignments of the Controls programme's rows (each row keeps its departments).
export const programmeAssignments = (rows: ControlRow[] = []): (OverdueAssignment & { row: ControlRow })[] =>
  rows.flatMap((row) => row.departments.map((department) => {
    const assignment = getAssignment(row.item, department)
    return { row, department, status: assignment?.status ?? null, nextDueAt: assignment?.nextDueAt ?? null, frequency: assignmentFrequency(row.item, department), controlStatus: row.item.status ?? null, category: row.item.category ?? null }
  }))

// The database's rows (department id as the department).
export const dbAssignments = (rows: AssignmentDbRow[] = []): OverdueAssignment[] =>
  rows.map((row) => ({ department: String(row.department_id || ''), status: row.status ?? null, nextDueAt: row.next_due_at ?? null, frequency: row.frequency_config || row.control?.frequency_config || null, controlStatus: row.control?.status ?? null, category: row.control?.category ?? null }))
