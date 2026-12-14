// The Controls filters, applied once for every tab: each row keeps only the
// departments the filters leave, so the list, its KPIs, the adherence report,
// the calendar and every export count the same assignments. (A control kept
// for one department used to bring all its departments into adherence, the
// calendar and the exports.)
import { assignmentStatus, frequencyLabel, isDueToday } from './controlScheduling'
import { programmeAssignments, weekendClosed } from './controlOverdue'
import { controlCriticality, criticalityLabel } from './controlCriticality'
import { ownerText } from '../employees/peopleOptions'
import type { ControlAssignment, ControlRecord, ControlRow } from './controlTypes'

const ALL = 'all'

// The department, frequency, control type and criticality filters (the scope
// the KPIs count): rows with only their matching departments.
export function scopeControlRows(rows: ControlRow[] = [], { department = ALL, frequency = ALL, category = ALL, criticality = ALL }: { department?: string, frequency?: string, category?: string, criticality?: string } = {}) {
  return rows
    .filter(({ item }) => category === ALL || item.category === category)
    .filter(({ item }) => frequency === ALL || [item.frequency, ...Object.values(item.assignments || {}).map((assignment: ControlAssignment) => assignment?.frequency)].some((f) => f?.kind === frequency))
    .filter(({ item }) => criticality === ALL || controlCriticality(item) === criticality)
    .map((row) => ({ ...row, departments: department === ALL ? row.departments : row.departments.filter((dep) => dep === department) }))
    .filter((row) => row.departments.length > 0)
}

// What the search box reads: the name, code, type, responsible, place and, since the
// list has no filters for them, the frequency and criticality as the user reads them (both languages).
export function controlSearchText(item: ControlRecord) {
  const labels = ['el', 'en'].flatMap((language) => [...new Set([item.frequency, ...Object.values<ControlAssignment>(item.assignments || {}).map((assignment: ControlAssignment) => assignment?.frequency)].filter(Boolean).map((f) => frequencyLabel(f, language))), criticalityLabel(controlCriticality(item), language)])
  return `${item.id} ${item.title} ${item.titleEn || ''} ${item.category} ${ownerText(item)} ${item.location || ''} ${item.equipment || ''} ${labels.join(' ')}`.toLowerCase()
}

// The scope, then the search and the status: a status keeps the departments in it.
export function filterControlRows(rows: ControlRow[] = [], { query = '', status = ALL, now = new Date(), ...scope }: { query?: string, status?: string, now?: Date, department?: string, frequency?: string, category?: string, criticality?: string } = {}) {
  const text = String(query || '').toLowerCase()
  const scoped = scopeControlRows(rows, scope)
  // «Overdue» as every screen counts it (controlOverdue): not the Monday–Friday departments at the weekend.
  const closed = status === 'overdue' ? weekendClosed(programmeAssignments(scoped), now) : null
  return scoped
    .filter(({ item }) => !text || controlSearchText(item).includes(text))
    .map((row) => {
      if (status === ALL) return row
      if (status === 'temporary') return { ...row, departments: row.departments.filter((dep) => Boolean(row.item.assignments?.[dep]?.hasDraft)) }
      // «Due today» (the home's «Έλεγχοι για σήμερα»): due by today 23:59, overdue ones included.
      if (status === 'today') return { ...row, departments: row.departments.filter((dep) => isDueToday(row.item, dep, now)) }
      return { ...row, departments: row.departments.filter((dep) => assignmentStatus(row.item, dep, now) === status && !closed?.has(dep)) }
    })
    .filter((row) => row.departments.length > 0)
}
