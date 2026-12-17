// «Αρχική» of the Division Director: the departments of a division in one read (division_overview,
// the only call to the database for this screen). The browser-only sample hospital and the help
// preview show sample figures; the empty preview (?helpEmpty=1) a division without departments.
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../core/supabase/client'
import { isDemoDataEnvironment } from '../../core/data/dataEnvironment'
import { isOwnerPreview } from '../../core/preview/ownerPreview'
import { isEmptyPreview } from '../../core/preview/emptyPreview'
import { hospitalDate, hospitalToday } from '../../core/dates/hospitalDate'
import { DEMO_AUTHORED_ON, demoOffsetDays, shiftDemoDate } from '../../core/data/demoClock'
import { SAMPLE_DEFAULT_DIVISION, SAMPLE_DIALYSIS_UNIT, SAMPLE_DIVISION_DEPARTMENTS } from '../../core/tenant/sampleDepartments'
import { handHygieneRows } from '../prevention/preventionDemoData'
import { qualityIncidents } from '../quality/qualityDemoData'
import { employeeRows, employeeVaccinations } from '../employees/employeeDemoData'
import { loadDivisionCandidates, loadDivisions } from '../interviews/interviewsService'

const isSample = () => isDemoDataEnvironment() || isOwnerPreview()
// division_overview is not in database.types yet: a client without the database types.
const untyped = () => supabase as unknown as SupabaseClient
const must = ({ data, error }: { data: unknown, error: unknown }) => { if (error) throw error; return data }

// The numbers of a department row; the percentages are 0–100 or null (no data: «—»).
export const COUNT_KEYS = ['staff', 'staffOnLeave', 'staffNew30', 'uncoveredNights', 'pendingRequests', 'pendingRequestsOver3Days', 'trainingExpiring30', 'falls30', 'pressureUlcers30', 'incidentsOpen'] as const
export const PERCENT_KEYS = ['trainingPct', 'fluPct', 'handHygienePct'] as const

// A department row of division_overview (the keys above, its id, name and next month's roster state).
export type DivisionDepartment = { id: string, name: string, rosterNextMonth?: string | null } & Partial<Record<typeof COUNT_KEYS[number] | typeof PERCENT_KEYS[number], number | null>>
// A division: its name and the professional categories it covers.
export type Division = { id: string, name: string, categories?: string[] }
export type DivisionTotals = Record<string, number | null>
// The figures the cards show: a division's totals, or one department's own numbers.
export type DivisionFigures = Partial<Record<typeof COUNT_KEYS[number] | typeof PERCENT_KEYS[number] | 'rosterPublished', number | null>>
// The Division Director's screen: the divisions to pick from, the division, its departments and totals.
export interface DivisionOverview { divisions: Array<{ id: string, name: string }>, division: Division | null, nextMonth: string, departments: DivisionDepartment[], totals: DivisionTotals }

// The month after today's (Europe/Athens): the roster the departments prepare now.
export function nextMonthOf(today = hospitalToday()) {
  const [year, month] = today.split('-').map(Number)
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`
}

// The division's totals: counts added up, percentages weighted by each department's staff.
export function totalsOf(departments: DivisionDepartment[] = []): DivisionTotals {
  const totals: DivisionTotals = Object.fromEntries(COUNT_KEYS.map(key => [key, departments.reduce((sum, row) => sum + (Number(row[key]) || 0), 0)]))
  for (const key of PERCENT_KEYS) {
    const known = departments.filter(row => row[key] != null && Number.isFinite(Number(row[key])))
    const weight = known.reduce((sum, row) => sum + (Number(row.staff) || 1), 0)
    totals[key] = known.length ? Math.round(known.reduce((sum, row) => sum + Number(row[key]) * (Number(row.staff) || 1), 0) / weight) : null
  }
  totals.rosterPublished = departments.filter(row => row.rosterNextMonth === 'published').length
  return totals
}

// [name, staff, on leave, new 30d, roster, uncovered nights, requests, waiting > 3 days, training %, expiring 30d, flu %, hand hygiene %, falls, pressure ulcers, open incidents]
type SampleRow = [string, number, number, number, string, number, number, number, number, number, number, number | null, number, number, number]
const SAMPLE_ROWS: Record<string, SampleRow[]> = {
  // The departments of SAMPLE_DEPARTMENTS (the same names as Prevention, Pharmacy and the dialysis unit).
  'demo-div-1': [
    ['ΜΕΘ', 38, 3, 2, 'published', 0, 2, 0, 94, 2, 71, 88, 0, 2, 1],
    ['Παθολογική', 42, 4, 1, 'draft', 3, 5, 2, 86, 4, 58, 79, 3, 1, 2],
    ['Χειρουργική', 36, 2, 1, 'published', 0, 1, 0, 91, 1, 64, 84, 1, 0, 0],
    ['ΤΕΠ', 34, 2, 2, 'draft', 2, 4, 1, 84, 3, 52, 74, 0, 0, 2],
    ['Καρδιολογική', 28, 1, 0, 'draft', 1, 3, 1, 88, 3, 62, 81, 1, 1, 1],
    ['Νεογνολογική / ΜΕΝΝ', 19, 1, 0, 'published', 0, 0, 0, 98, 1, 82, 93, 0, 0, 0],
    ['Ορθοπαιδική', 24, 2, 0, 'missing', 0, 0, 0, 79, 5, 49, 76, 2, 0, 1],
    ['Παιδιατρική', 22, 1, 1, 'published', 0, 2, 0, 96, 0, 77, 91, 0, 0, 0],
    ['Μαιευτική', 21, 1, 0, 'published', 0, 1, 0, 93, 1, 74, 86, 0, 0, 0],
    [SAMPLE_DIALYSIS_UNIT, 17, 0, 1, 'missing', 0, 1, 1, 83, 2, 55, 85, 0, 0, 0],
  ],
  'demo-div-2': [
    ['Κουζίνα', 21, 2, 1, 'published', 0, 1, 0, 90, 1, 44, null, 0, 0, 0],
    ['Αποστείρωση', 9, 0, 0, 'draft', 0, 1, 0, 92, 0, 61, 87, 0, 0, 0],
    ['Τεχνική Υπηρεσία', 14, 1, 0, 'missing', 0, 0, 0, 74, 3, 38, null, 0, 0, 1],
  ],
  // The Medical Service: the doctors of the same clinical departments.
  'demo-div-3': [
    ['ΜΕΘ', 9, 1, 0, 'published', 0, 1, 0, 89, 1, 66, 82, 0, 2, 1],
    ['Παθολογική', 12, 1, 1, 'published', 1, 2, 1, 81, 2, 54, 72, 3, 1, 2],
    ['Χειρουργική', 11, 1, 0, 'draft', 0, 1, 0, 85, 1, 58, 77, 1, 0, 0],
    ['ΤΕΠ', 10, 0, 1, 'draft', 2, 2, 1, 80, 2, 49, 70, 0, 0, 2],
    ['Καρδιολογική', 8, 1, 0, 'published', 0, 1, 0, 87, 1, 61, 79, 1, 1, 1],
    ['Νεογνολογική / ΜΕΝΝ', 6, 0, 0, 'published', 0, 0, 0, 95, 0, 78, 90, 0, 0, 0],
    ['Ορθοπαιδική', 7, 1, 0, 'missing', 0, 1, 0, 76, 2, 45, 71, 2, 0, 1],
    ['Παιδιατρική', 7, 0, 0, 'published', 0, 0, 0, 92, 0, 72, 88, 0, 0, 0],
    ['Μαιευτική', 6, 0, 1, 'published', 0, 1, 0, 90, 1, 69, 84, 0, 0, 0],
    [SAMPLE_DIALYSIS_UNIT, 4, 0, 0, 'missing', 0, 0, 0, 82, 1, 52, 83, 0, 0, 0],
  ],
}
const SAMPLE_DIVISIONS: Array<{ id: string, name: string, categories: string[] }> = [
  { id: 'demo-div-1', name: 'Νοσηλευτική Υπηρεσία', categories: ['nursing'] },
  { id: 'demo-div-2', name: 'Διεύθυνση Λειτουργιών', categories: ['technical', 'support', 'administrative'] },
  { id: 'demo-div-3', name: 'Ιατρική Υπηρεσία', categories: ['medical'] },
]
// Hand hygiene, falls and flu vaccination come from the Demo's own records, as the other screens show them:
// the observations of the last 12 months (Prevention), the falls reported in the last 30 days (Quality) and the
// staff with a flu vaccination in the last 12 months (Occupational health). A department without staff in the
// sample records keeps its written flu figure; one without observations shows «—».
// Counted back from the sample records' own today (the authored day moved by the demo clock, as the records are).
const daysAgo = (days: number) => String(shiftDemoDate(DEMO_AUTHORED_ON, demoOffsetDays() - days))
const isFall = (row: { title?: unknown, fall?: { injurySubcategory?: string } | null }) => row.fall?.injurySubcategory === 'fall' || /^Πτώση/.test(String(row.title || ''))
function recordFigures(name: string, writtenFlu: number): Pick<DivisionDepartment, 'handHygienePct' | 'falls30' | 'fluPct'> {
  const observed = handHygieneRows.filter(row => row.departmentEl === name && row.date >= daysAgo(90))
  const opportunities = observed.reduce((sum, row) => sum + (Number(row.observations) || 0), 0)
  const compliant = observed.reduce((sum, row) => sum + (Number(row.compliant) || 0), 0)
  const falls30 = qualityIncidents.filter(row => row.department === name && String(row.date || '') >= daysAgo(30) && isFall(row as { title?: unknown, fall?: { injurySubcategory?: string } | null })).length
  const staff = employeeRows.filter(row => row.department === name && row.employmentStatus !== 'inactive')
  const yearAgo = daysAgo(365)
  const vaccinated = staff.filter(person => employeeVaccinations.some(row => row.employeeId === person.id && String(row.vaccine).startsWith('Γρίπη') && String(row.date) >= yearAgo)).length
  return { handHygienePct: opportunities ? Math.round(compliant / opportunities * 100) : null, falls30, fluPct: staff.length ? Math.round(vaccinated / staff.length * 100) : writtenFlu }
}
const sampleRow = ([name, staff, staffOnLeave, staffNew30, rosterNextMonth, uncoveredNights, pendingRequests, pendingRequestsOver3Days, trainingPct, trainingExpiring30, fluPct, handHygienePct, falls30, pressureUlcers30, incidentsOpen]: SampleRow): DivisionDepartment =>
  ({ id: name, name, staff, staffOnLeave, staffNew30, rosterNextMonth, uncoveredNights, pendingRequests, pendingRequestsOver3Days, trainingPct, trainingExpiring30, fluPct, handHygienePct, falls30, pressureUlcers30, incidentsOpen, ...recordFigures(name, fluPct) })

// One sample department's figures by name (the Department Manager's home in the Demo reads the same row); none in the empty preview.
export function sampleDepartmentFigures(name: string | null | undefined): DivisionDepartment | null {
  const row = isEmptyPreview() ? null : Object.values(SAMPLE_ROWS).flat().find(item => item[0] === name)
  return row ? sampleRow(row) : null
}

function sampleOverview(divisionId: string | null): DivisionOverview {
  const division = (SAMPLE_DIVISIONS.find(item => item.id === divisionId) || SAMPLE_DIVISIONS.find(item => item.id === SAMPLE_DEFAULT_DIVISION)) as typeof SAMPLE_DIVISIONS[number]
  const empty = isEmptyPreview()
  const departments = empty ? [] : SAMPLE_ROWS[division.id].map(sampleRow)
  return { divisions: SAMPLE_DIVISIONS.map(({ id, name }) => ({ id, name })), division: empty ? { ...division, categories: [] } : division, nextMonth: nextMonthOf(), departments, totals: totalsOf(departments) }
}

// The division's figures: { divisions, division, nextMonth, departments, totals }. Without a division id
// the database answers for the director's first division.
export async function loadDivisionOverview(organizationId: string | null | undefined, divisionId: string | null = null): Promise<DivisionOverview> {
  if (isSample()) return sampleOverview(divisionId)
  if (!organizationId) return { divisions: [], division: null, nextMonth: nextMonthOf(), departments: [], totals: totalsOf([]) }
  const data = (must(await untyped().rpc('division_overview', { p_organization_id: organizationId, p_division_id: divisionId || null })) || {}) as Partial<DivisionOverview>
  const departments = Array.isArray(data.departments) ? data.departments : []
  return { divisions: Array.isArray(data.divisions) ? data.divisions : [], division: data.division || null, nextMonth: data.nextMonth || nextMonthOf(), departments, totals: data.totals || totalsOf(departments) }
}

// The hospital's divisions with the departments each covers, for «Προβολή ως ρόλος»: in a hospital
// the departments' ids (hr_division_departments), in the sample hospital their names.
export async function loadDivisionChoices(organizationId: string | null | undefined): Promise<Array<{ id: string, name: string, departmentIds: string[] }>> {
  const { divisions } = await loadDivisions(organizationId)
  return (divisions || []).map(item => ({ id: item.id, name: item.name, departmentIds: isSample() ? [...(SAMPLE_DIVISION_DEPARTMENTS[item.id] || [])] : item.departments || [] }))
}

// «Επόμενες συνεντεύξεις»: the scheduled interviews of the division's candidates, the nearest first.
// An interview of the list (the candidates come from the Interviews module).
export type DivisionInterview = { id: string, candidateId: string, name: string, position: string, scheduledAt: string }
export async function loadDivisionInterviews(organizationId: string | null | undefined, categories: string[] = []): Promise<DivisionInterview[]> {
  if (isEmptyPreview()) return []
  const candidates = await loadDivisionCandidates(organizationId)
  const today = hospitalToday()
  return (candidates || [])
    .filter(candidate => !categories.length || categories.includes(candidate.professionalCategory as string))
    .flatMap(candidate => (candidate.interviews || []).filter(item => item.status === 'scheduled' && item.scheduledAt && hospitalDate(item.scheduledAt) >= today).map((item): DivisionInterview => ({ id: item.id, candidateId: candidate.id, name: candidate.fullName as string, position: candidate.requestedPosition as string, scheduledAt: item.scheduledAt as string })))
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))
}
