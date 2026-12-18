// The home of the Department User and the Link Nurse (owner, 20/11/2026): four figures (the department's overdue
// controls and cultures, today's tasks, the user's own certificates that expire, the department's patients in isolation
// as a number only), then «Για μένα σήμερα» with «Οι εκπαιδεύσεις μου», the department's next 7 days and the
// announcements. Pure functions over the calendar's events and training records, so the screen and the tests agree.
import type { CalendarEvent, CalendarSources } from '../calendar/calendarEvents'
import { addDay, isOwnCalendarEvent, nextDaysGroups, type CalendarGroup, type CalendarScope } from '../calendar/calendarView'
import { foldSearch } from '../../core/i18n/searchMatch'
import { SAMPLE_LABORATORY_DEPARTMENT } from '../../core/tenant/sampleDepartments'

type Own = Pick<CalendarScope, 'userId' | 'employeeId'>
type Training = NonNullable<CalendarSources['training']>
type Certificate = NonNullable<Training['certificates']>[number]

// «Για σήμερα»: the tasks of «Για μένα σήμερα» that are today's work (controls due today, samples, isolation reassessments).
export const TODAY_TASK_KEYS = ['controlsDueToday', 'pendingSamples', 'isolationReviewsDue']
export function todayTaskCount(todo: { key: string, count: number | null }[]) {
  return todo.filter(item => TODAY_TASK_KEYS.includes(item.key)).reduce((sum, item) => sum + (Number(item.count) || 0), 0)
}

// «Εκπρόθεσμα του τμήματος»: the department's overdue controls and culture samplings (the events already scoped).
export function departmentOverdueCount(events: CalendarEvent[]) {
  return events.filter(event => (event.kind === 'controls' || event.kind === 'cultures') && event.state === 'overdue').length
}

// A training record is the user's when it carries their account (a hospital) or their employee code (the Demo); also the Training page.
export const isOwn = (row: { userId?: string | null, employeeId?: string | null }, own: Own) => Boolean((own.userId && row.userId === own.userId) || (own.employeeId && row.employeeId === own.employeeId))
const ownAssignments = (training: Training | null | undefined, own: Own) => (training?.assignments || []).filter(row => isOwn(row, own))
// A certificate is the user's when it names them, or when it closes one of their assignments.
function ownCertificates(training: Training | null | undefined, own: Own) {
  const mine = new Set(ownAssignments(training, own).map(row => row.id))
  return (training?.certificates || []).filter(row => row.validUntil && (isOwn(row, own) || (row.assignmentId && mine.has(row.assignmentId))))
}

// «Τα πιστοποιητικά μου»: the user's certificates that expire within 90 days, and those already expired.
export function ownCertificatesDue(training: Training | null | undefined, own: Own, today: string, days = 90) {
  const until = addDay(today, days)
  const due = ownCertificates(training, own).filter(row => String(row.validUntil) <= until)
  return { count: due.length, expired: due.filter(row => String(row.validUntil) < today).length }
}

// «Οι εκπαιδεύσεις μου»: one line per programme of the user — overdue, due, a certificate expired or expiring (90 days), or done.
export type OwnTrainingStatus = 'overdue' | 'expired' | 'due' | 'expiring' | 'completed'
export interface OwnTraining { id: string, title: string, status: OwnTrainingStatus, date: string, path: string }
const STATUS_ORDER: OwnTrainingStatus[] = ['overdue', 'expired', 'due', 'expiring', 'completed']
export function ownTrainings(training: Training | null | undefined, own: Own, today: string, limit = 4): OwnTraining[] {
  const programs = new Map((training?.programs || []).map(program => [program.id, program]))
  const certificates = ownCertificates(training, own)
  const until = addDay(today, 90)
  const rows: OwnTraining[] = []
  const certificateLine = (certificate: Certificate) => {
    const day = String(certificate.validUntil)
    return day < today ? { status: 'expired' as const, date: day } : day <= until ? { status: 'expiring' as const, date: day } : null
  }
  for (const assignment of ownAssignments(training, own)) {
    const program = assignment.programId ? programs.get(assignment.programId) : undefined
    if (assignment.status === 'cancelled' || program?.status === 'cancelled') continue
    const certificate = certificates.find(row => row.assignmentId === assignment.id)
    const title = program?.title || certificate?.title || ''
    const path = program ? `/training/${program.id}` : '/my-profile'
    if (!title) continue
    const expiry = certificate ? certificateLine(certificate) : null
    if (expiry) rows.push({ id: assignment.id, title, path, ...expiry })
    else if (assignment.status !== 'completed') rows.push({ id: assignment.id, title, path, status: assignment.dueDate && assignment.dueDate < today ? 'overdue' : 'due', date: assignment.dueDate || '' })
    else rows.push({ id: assignment.id, title, path, status: 'completed', date: assignment.completedDate || '' })
  }
  // A certificate of the user without an assignment of theirs in the list (an older one).
  for (const certificate of certificates) {
    if (rows.some(row => row.id === certificate.assignmentId)) continue
    const expiry = certificateLine(certificate)
    if (expiry) rows.push({ id: certificate.id, title: certificate.title, path: '/my-profile', ...expiry })
  }
  const rank = (row: OwnTraining) => STATUS_ORDER.indexOf(row.status)
  // The work first (by date); the completed ones last, the latest first.
  return rows.sort((a, b) => rank(a) - rank(b) || (a.status === 'completed' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date))).slice(0, limit)
}

// «Επόμενες 7 ημέρες στο τμήμα»: the calendar's coming week (the events already scoped), each line marked when it is the user's own.
export function departmentWeek(events: CalendarEvent[], own: Own, today: string, days = 7): Array<{ group: CalendarGroup, own: boolean }> {
  return nextDaysGroups(events, today, days).map(group => ({ group, own: group.items.some(item => isOwnCalendarEvent(item, own)) }))
}

// «Επόμενες 7 ημέρες» of a department's roles (owner 11/12/2026): the department roles and the laboratory's two roles
// (a hybrid member: both departments) see only what concerns them; the hospital-wide roles keep the whole calendar.
export const HOME_DEPARTMENT_ROLES: readonly string[] = Object.freeze(['department_manager', 'department_user', 'link_nurse', 'laboratory', 'laboratory_head'])
export const personalWeekRole = (role: string | null | undefined) => HOME_DEPARTMENT_ROLES.includes(String(role || ''))
type Committee = NonNullable<CalendarSources['committees']>[number]
const activeMember = (member: NonNullable<Committee['memberRefs']>[number]) => member.active !== false && !member.endedAt
// The user's own items of the week that carry no department: the trainings assigned to them (start and completion
// due, while not completed), the meetings of the committees they sit on and the committee decisions they own.
export function ownWeekItemIds(sources: CalendarSources | null | undefined, own: Own): Set<string> {
  const ids = new Set<string>()
  for (const row of ownAssignments(sources?.training, own)) {
    if (!row.programId || row.status === 'cancelled' || row.status === 'completed') continue
    ids.add(`trn-start:${row.programId}`)
    ids.add(`trn-due:${row.programId}`)
  }
  for (const committee of sources?.committees || []) {
    if ((committee.memberRefs || []).some(member => activeMember(member) && isOwn(member, own))) for (const meeting of committee.meetings || []) ids.add(`mtg:${committee.id}:${meeting.id}`)
    for (const decision of committee.decisions || []) if (own.userId && decision.ownerId === own.userId) ids.add(`dec:${committee.id}:${decision.id}`)
  }
  return ids
}
// One event of the week for a department's role: the user's own certificate, training, meeting or decision, or an item
// (control, culture, department meeting, corrective action, audit, document…) of one of the user's departments. Nothing
// of another department, nothing without a department that is not the user's own.
export function concernsUser(event: CalendarEvent, departments: readonly string[], own: Own, ownIds: Set<string>) {
  const id = String(event.id || '')
  if (id.startsWith('cert:')) return isOwnCalendarEvent(event, own)
  if (/^(trn-(start|due|eff)|mtg|dec):/.test(id)) return ownIds.has(id)
  const department = foldSearch(event.department).trim()
  return Boolean(department) && departments.some(name => foldSearch(name).trim() === department)
}
// The user's departments for the week: a department role's calendar scope (its department, or the previewed one); a
// laboratory role its own department (the sample «Εργαστήριο» in the Demo); a hybrid member both of their departments.
export function homeWeekDepartments({ role, scopeDepartments, membership, workplace, sample }: { role: string | null | undefined, scopeDepartments: readonly string[], membership?: { departmentName?: unknown, departmentNames?: unknown } | null, workplace?: { applies?: boolean, mainName?: string, secondName?: string } | null, sample?: boolean }): string[] {
  const lab = role === 'laboratory' || role === 'laboratory_head'
  const names = [...scopeDepartments]
  if (lab) names.push(...(Array.isArray(membership?.departmentNames) ? membership.departmentNames : []), String(membership?.departmentName || ''), sample ? SAMPLE_LABORATORY_DEPARTMENT : '')
  if (workplace?.applies) names.push(workplace.mainName || '', workplace.secondName || '')
  return [...new Set(names.map(name => foldSearch(name).trim()).filter(Boolean))]
}

// «Υγιεινή χεριών του μήνα» on the Link Nurse's home (owner, 18/12/2026): the WHO compliance of the department's
// hand hygiene sessions of the current month (Athens date). Voided sessions do not count. With no department names
// (a hospital account whose departments are not known yet) the sessions the database returns count, already scoped.
export interface MonthHandHygiene { rate: number | null, compliant: number, observations: number, month: string }
interface HandHygieneLike { date?: string | null, departmentEl?: string | null, observations?: number | null, compliant?: number | null, lifecycleStatus?: string | null }
export function monthHandHygiene(sessions: HandHygieneLike[], departments: readonly (string | null | undefined)[], today: string): MonthHandHygiene {
  const month = String(today).slice(0, 7)
  const names = new Set(departments.filter(Boolean).map(name => foldSearch(String(name))))
  const rows = sessions.filter(row => row.lifecycleStatus !== 'voided' && String(row.date || '').slice(0, 7) === month && (!names.size || names.has(foldSearch(String(row.departmentEl || '')))))
  const observations = rows.reduce((sum, row) => sum + (Number(row.observations) || 0), 0)
  const compliant = rows.reduce((sum, row) => sum + (Number(row.compliant) || 0), 0)
  return { rate: observations ? Math.round((compliant / observations) * 100) : null, compliant, observations, month }
}
