import { describe, expect, it } from 'vitest'
import { executiveKpis } from '../src/features/executive/executiveModel'
import { openIncidentRows } from '../src/features/quality/qualityRegister'
import { buildCalendarEvents } from '../src/features/calendar/calendarEvents'
import { groupCalendarEvents } from '../src/features/calendar/calendarView'
import { readSource } from './helpers/readSource'

// The same figure reads the same on every screen (ιδιοκτήτης 9/12/2026): the hospital overview, the Quality Center,
// «Έλεγχοι» and the Calendar.
const find = (domains: Record<string, unknown>, id: string) => executiveKpis({ domains } as never).find((k) => k.id === id)!

describe('open incidents: the Quality Center\'s «Συμβάντα σε διερεύνηση»', () => {
  it('leaves out the new reports not classified yet, and the closed and voided ones', () => {
    const rows = openIncidentRows([
      { id: 'A', title: 'A', date: '2026-11-01', status: 'reported', reportKind: 'report', severity: 'high' },
      { id: 'B', title: 'B', date: '2026-11-02', status: 'underReview', reportKind: 'clinical', severity: 'critical' },
      { id: 'C', title: 'C', date: '2026-11-03', status: 'closed', reportKind: 'clinical', severity: 'high' },
      { id: 'D', title: 'D', date: '2026-11-04', status: 'reported', reportKind: 'complaint', severity: 'low', lifecycleStatus: 'voided' },
      { id: 'E', title: 'E', date: '2026-11-05', status: 'reported', reportKind: 'nonClinical', severity: 'medium' },
    ] as never)
    expect(rows.map((row) => row.id).sort()).toEqual(['B', 'E'])
  })

  it('counts the severe / critical among the open ones, never more than them', () => {
    const kpi = find({ quality: { openIncidentsNow: 9, openSevereNow: 4, incidents: 90, bySeverity: [['high', 16], ['medium', 50]] } }, 'incidents')
    expect(kpi.value).toBe(9)
    expect(kpi.hint?.[0]).toBe('4 σοβαρά / κρίσιμα · 90 στην περίοδο')
    expect(kpi.hint?.[1]).toBe('4 severe / critical · 90 in period')
    // An older snapshot without the open figure keeps the period's.
    expect(find({ quality: { openIncidents: 2, bySeverity: [['high', 1]] } }, 'incidents').hint?.[0]).toBe('1 σοβαρά / κρίσιμα · 0 στην περίοδο')
  })
})

describe('overdue checks: the «Έλεγχοι» definition', () => {
  it('shows the checks × departments overdue (one definition, 11/12/2026), «in M departments»', () => {
    const kpi = find({ controls: { overdueAssignments: 3, overdueControls: 3, overdueControlDepartments: 2, executions: 10, completed: 10 } }, 'overdueControls')
    expect(kpi.value).toBe(3)
    expect(kpi.hint?.[0]).toBe('σε 2 τμήματα · 100% ολοκληρωμένες · 10 εκτελέσεις')
    expect(kpi.hint?.[1]).toBe('in 2 departments · 100% completed · 10 executions')
    expect(find({ controls: { overdueControls: 2 } }, 'overdueControls').value).toBe(2)
    expect(find({ controls: { overdueAssignments: 0, overdueControlDepartments: 0 } }, 'overdueControls').hint?.[0]).toBe('0 εκτελέσεις')
  })

  it('the demo figures count assignments not paused, of checks in use, without the cultures', () => {
    const domains = readSource('src/features/analysis/analysisDomains.ts')
    expect(domains).not.toContain("(row.status || 'active') === 'active' && row.next_due_at")
    expect(domains).toContain('const overdueControlAssignments = overdueAssignments(')
    const migration = readSource('supabase/migrations/20261231659100_executive_incidents_overdue_controls.sql')
    expect(migration).toContain("coalesce(x.report_kind,'')<>'report'")
    const rule = readSource('supabase/migrations/20261231671000_controls_one_overdue_rule.sql')
    expect(rule).toContain("$q$'overdueControls',(select count(*) from$q$")
  })

  it('the calendar marks a check overdue once its time has passed, as «Έλεγχοι», and skips inactive checks', () => {
    const controls = [
      { id: 'CTRL-1', title: 'Fridge', frequency: { kind: 'daily' }, assignments: { ΜΕΘ: { dbId: 'a1', nextDueAt: '2026-12-09T08:00:00.000Z', status: 'scheduled' }, ΤΕΠ: { dbId: 'a2', nextDueAt: '2026-12-09T06:00:00.000Z', status: 'scheduled' } } },
      { id: 'CTRL-2', title: 'Old', status: 'inactive', frequency: { kind: 'daily' }, assignments: { ΜΕΘ: { dbId: 'a3', nextDueAt: '2026-11-01T08:00:00.000Z', status: 'scheduled' } } },
    ]
    const events = buildCalendarEvents({ controls } as never, { from: '2026-11-30', to: '2027-01-10', today: '2026-12-09', now: new Date('2026-12-09T09:00:00.000Z') })
    expect(events.map((e) => [e.title, e.department, e.state])).toEqual([['Fridge', 'ΤΕΠ', 'overdue'], ['Fridge', 'ΜΕΘ', 'overdue']])
    // One row in «Εκκρεμότητες» for the check, whatever the departments late with it.
    expect(groupCalendarEvents(events.filter((e) => e.state === 'overdue'))).toHaveLength(1)
    const later = buildCalendarEvents({ controls } as never, { from: '2026-11-30', to: '2027-01-10', today: '2026-12-09', now: new Date('2026-12-09T05:00:00.000Z') })
    expect(later.map((e) => e.state)).toEqual(['due', 'due'])
  })

  it('the «Εκκρεμότητες» figures count the rows of the list, not every person or department in them', () => {
    const page = readSource('src/features/calendar/CalendarPage.tsx')
    expect(page).toContain('const overdueCount=groupCalendarEvents(overdue).length,expiredCount=groupCalendarEvents(expired).length,upcomingCount=groupCalendarEvents(upcomingList).length')
    expect(page).toContain("overdueLabel(overdueCount,en)")
    expect(page).not.toContain('(${overdue.length})')
  })
})

describe('Quality overview and audit programme labels', () => {
  it('names the figure for what it counts and opens: the new reports to assess', () => {
    const page = readSource('src/features/quality/QualityPage.tsx')
    expect(page).toContain("label:L('Νέες αναφορές προς αξιολόγηση','New reports to assess'),tone:'warning',go:()=>goReports('toAssess')")
  })

  it('shows audits done beyond the plan as «7 (πρόγραμμα 2)» and names the departments without an audit', () => {
    const parts = readSource('src/features/quality/QualityAuditParts.tsx')
    expect(parts).toContain("inYear > 2 ? (en ? `${inYear} (plan 2)` : `${inYear} (πρόγραμμα 2)`) : `${inYear}/2`")
    expect(parts).toContain("title={uncoveredNames.length ? uncoveredNames.join(', ') : undefined}")
    expect(parts).toContain("uncoveredNames.slice(0, 3).join(', ')")
  })
})
