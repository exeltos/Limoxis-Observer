// The Demo hospital's dashboard counts, read from the same sample records the
// other Demo screens show and counted as dashboardCloudService.js counts a real
// hospital, so the tiles and the priority work agree with each other and with
// the screens they open.
import { collectAnalysisDemoSnapshot } from '../analysis/analysisDemoSnapshot'
import { clinicalCases, demoSurveillanceList } from '../surveillance/clinicalDemoData'
import { laboratorySamples } from '../laboratory/laboratoryDemoData'
import { loadControlAssignmentsLocal, loadControlDefinitionsLocal, loadControlExecutionsLocal } from '../controls/controlStore'
import { zonedInstant } from '../controls/controlDueRules'
import { dueTodayAssignments, overdueAssignments, overdueFigure, type OverdueAssignment } from '../controls/controlOverdue'
import { countAdherence } from '../controls/controlAdherence'
import { controlTypeCode } from '../controls/controlVocabulary'
import type { ControlFrequency } from '../controls/controlTypes'
import { loadQualityLocal } from '../quality/qualityStore'
import { loadCommittees } from '../committees/committeeData'
import { loadOccupationalVisits } from '../employees/employeeRecordsService'
import { employeeRows } from '../employees/employeeDemoData'
import { demoPatientDayPeriods } from '../management/managementData'
import { pendingActionsOf } from './dashboardTasks'
import { loadSnapshot } from '../../core/data/repository'
import { demoSelfStatuses } from '../quality/selfAssessment/selfAssessmentDemo'
import { isCommunicated } from '../surveillance/recordAttention'
import { collectDemoDomainMetrics } from '../analysis/analysisDomains'
import { interviewsDemoState } from '../interviews/interviewsDemoData'
import { OPEN_STATUSES as OPEN_CANDIDATE_STATUSES } from '../interviews/interviewsModel'
import { hospitalDate } from '../../core/dates/hospitalDate'
import type { CommunicatedSample } from '../surveillance/surveillanceListTypes'
import { handHygieneRows } from '../prevention/preventionDemoData'
import { loadHandHygieneLocal } from '../prevention/preventionStore'
import { handHygieneCompliance } from '../prevention/whoHandHygieneStats'
import { sampleDepartmentFigures } from '../division/divisionService'
import { needsSurveillanceReview } from '../laboratory/sampleReviewModel'
import { isContaminationNote } from '../surveillance/skinFloraOrganisms'
import type { HospitalMatrix } from './hospitalMatrixModel'
import { labHeadDemoFigures } from './labHeadHomeModel'
import { DEFAULT_HAND_HYGIENE_TARGET, bucketedPositives, departmentHomeWindow, handHygieneMonthCount, isMdrClass, monthlyHandHygieneSeries, normalizeDepartmentHome, organismSummary, type DepartmentHomeOverview, type DepartmentHomeWindow } from './departmentHomeModel'

// What the counts read of the Demo records of the other modules.
type DepartmentRow = { department?: string | { name?: string | null } | null, department_id?: string | null }
type Isolation = { status?: string, nextReview?: string | null }
type StatusRow = { status: string }
type SelfAssessment = StatusRow & { departmentName?: string | null }
type Visit = StatusRow & { followUpDate?: string | null }
type Capa = StatusRow & { dueDate?: string | null }

const CLOSED = ['completed', 'closed', 'cancelled']
const isOpen = (status: string) => !CLOSED.includes(status)
const departmentOf = (row: DepartmentRow) =>
  (typeof row?.department === 'object' ? row.department?.name : row?.department) ||
  row?.department_id ||
  ''

// The Demo's assignments with their control, as the overdue rule reads them; `department` narrows them to one.
function demoControlAssignments(department: string | null): OverdueAssignment[] {
  const definitions = new Map(loadControlDefinitionsLocal().map(row => [row.id, row]))
  return loadControlAssignmentsLocal().filter(row => !department || departmentOf(row) === department).map(row => {
    const control = definitions.get(row.control_id)
    return { department: departmentOf(row), status: row.status, nextDueAt: row.next_due_at, frequency: (row.frequency_config || control?.frequency_config || null) as ControlFrequency | null, controlStatus: control?.status ?? null, category: control?.category ?? null }
  })
}

// `department` (a Demo department name) narrows the department-level counts to it.
export function collectDemoDashboardMetrics({ department = null, now = new Date() }: { department?: string | null, now?: Date } = {}) {
  const today = hospitalDate(now)
  const inDepartment = (row: DepartmentRow) => !department || departmentOf(row) === department
  const snapshot = collectAnalysisDemoSnapshot()
  const s = snapshot.summary
  const m = snapshot.microbiology
  const cases = Object.values(clinicalCases).filter(inDepartment)
  const isolations: Isolation[] = cases.map(item => item.isolation).filter((item): item is Isolation => Boolean(item && !Array.isArray(item)))
  // «Εκπρόθεσμοι έλεγχοι» and «Έλεγχοι για σήμερα»: the one rule of every screen (controlOverdue).
  const controlRows = demoControlAssignments(department)
  const overdueNow = overdueFigure(overdueAssignments(controlRows, now))
  const overdueControls = overdueNow.count
  const controlsDueToday = dueTodayAssignments(controlRows, now).length
  const pendingSamples = laboratorySamples.filter(
    row =>
      inDepartment(row) &&
      row.subjectType !== 'environment' &&
      !['completed', 'validated', 'cancelled', 'rejected'].includes(row.status as string),
  ).length
  const capas = loadQualityLocal('capas')
  const incidents = loadQualityLocal('incidents')
  const meetings = loadCommittees().flatMap(committee => committee.meetings || [])
  const decisions = loadCommittees().flatMap(committee => committee.decisions || [])
  const visits = loadOccupationalVisits()
  const mdro = (m.resistance || [])
    .filter(([key]) => ['MDR', 'XDR', 'PDR'].includes(key))
    .reduce((sum, [, value]) => sum + (Number(value) || 0), 0)
  const metrics: Record<string, number | undefined> = {
    activeUsers: 3,
    activeDepartments: m.departmentCount,
    // null, not []: the self-assessments seed themselves when their list first opens (a cached [] would stop it);
    // until then the count reads the same Demo rounds.
    selfAssessmentsOpen: (loadSnapshot('quality_local_self_assessments', null) || demoSelfStatuses()).filter(
      (item: SelfAssessment) => item.status === 'released' && (!department || item.departmentName === department),
    ).length,
    patientDayPeriods: demoPatientDayPeriods.length,
    inpatients: cases.length,
    activeSurveillance: demoSurveillanceList().filter(
      item => item.status === 'active' && inDepartment(item),
    ).length,
    isolationReviewsDue: isolations.filter(
      item => item.status === 'active' && item.nextReview && item.nextReview <= today,
    ).length,
    // Patients in isolation now (the user's home: a number only, never who).
    activeIsolation: isolations.filter(item => item.status === 'active').length,
    overdueControls,
    overdueControlDepartments: overdueNow.departments,
    controlsDueToday,
    pendingSamples,
    newSamplesToday: s.dashboard?.newSamplesToday ?? 0,
    // The Laboratory head's home: the samples of today and the positives of the last 7 days, from the same records.
    ...(() => { const lab = labHeadDemoFigures(laboratorySamples, today); return { labSamplesToday: lab.samplesToday ?? 0, labPositivesWeek: lab.positivesWeek ?? 0 } })(),
    positiveLab: m.totalPositive,
    criticalUncommunicated: laboratorySamples.filter(
      row => inDepartment(row) && row.critical && row.result === 'positive' && !isCommunicated(row as CommunicatedSample),
    ).length,
    recentMdro: mdro,
    activeEmployees: s.employees,
    newEmployees30d: s.dashboard?.newEmployees30d ?? 0,
    employeesWithoutDepartment: employeeRows.filter(
      row => row.employmentStatus === 'active' && !row.department,
    ).length,
    ohVisitsToday: s.dashboard?.ohVisitsToday ?? 0,
    ohFollowupsDue: visits.filter(
      (visit: Visit) => visit.followUpDate && visit.followUpDate <= today && isOpen(visit.status),
    ).length,
    vaccinationsDue: s.dashboard?.vaccinationsDue ?? 0,
    openIncidents: incidents.filter((row: StatusRow) => isOpen(row.status)).length,
    severeOpenIncidents: s.dashboard?.severeOpenIncidents ?? 0,
    overdueCapa: capas.filter((row: Capa) => isOpen(row.status) && row.dueDate && row.dueDate < today)
      .length,
    upcomingMeetings: meetings.filter(row => (row.date ?? '') >= today && row.status !== 'cancelled')
      .length,
    pendingMinutes: meetings.filter(
      row => row.date && row.date <= today && !row.finalizedAt && row.status !== 'cancelled',
    ).length,
    openDecisions: decisions.filter(row => isOpen(row.status)).length,
    pendingApprovals: s.antimicrobial?.pending,
    antimicrobialTherapies: s.antimicrobial?.total,
    administrations: s.antimicrobial?.administrations,
  }
  // The administrator's home: suppliers, kitchen (last 30 days) and interviews.
  const monthAgo = hospitalDate(new Date(now.getTime() - 30 * 86400000))
  const foodMetrics = collectDemoDomainMetrics({ from: monthAgo, to: today }, false, 0).qualityFood
  const food = foodMetrics || ({} as NonNullable<typeof foodMetrics>)
  const candidates = interviewsDemoState().candidates || []
  const nowIso = now.toISOString()
  Object.assign(metrics, {
    expiredCertificates: food.certificatesExpired ?? 0,
    expiringCertificates: food.certificatesExpiring ?? 0,
    supplierRenewalsToApprove: 0,
    supplierRenewalsToReview: 0,
    kitchenOutOfLimits30d: (food.receiptsOut ?? 0) + (food.thermalOut ?? 0),
    kitchenUnverifiedDays: Math.max(0, (food.productionDays ?? 0) - (food.productionDaysVerified ?? 0)),
    openCandidates: candidates.filter(row => OPEN_CANDIDATE_STATUSES.includes(row.status)).length,
    newCandidates: candidates.filter(row => row.status === 'new').length,
    upcomingInterviews: candidates.flatMap(row => row.interviews || []).filter(row => row.status === 'scheduled' && (row.scheduledAt ?? '') >= nowIso).length,
  })
  metrics.pendingActions = pendingActionsOf(metrics)
  return { metrics, snapshot }
}

// «Το τμήμα μου» of the Department Manager in the Demo: the same sample records as the
// other Demo screens (clinical cases, laboratory samples, hand hygiene sessions,
// controls), counted for the period and its comparison as department_home_period_overview counts a hospital (a contamination
// note is no positive); the roster requests, training, influenza vaccination and falls are the department's row of
// the Division Director's sample figures.
export function collectDemoDepartmentHome({ department, now = new Date(), window = departmentHomeWindow('month', hospitalDate(now)) }: { department: string | null, now?: Date, window?: DepartmentHomeWindow }): DepartmentHomeOverview {
  const today = hospitalDate(now)
  const inDepartment = (row: DepartmentRow) => !department || departmentOf(row) === department
  const { metrics } = collectDemoDashboardMetrics({ department, now })
  const { period, compare, bucket } = window
  const within = (day: string | null | undefined, range: { from: string, to: string }) => Boolean(day) && (day as string) >= range.from && (day as string) <= range.to && (day as string) <= today
  const cases = Object.values(clinicalCases).filter(inDepartment).filter(item => item.lifecycleStatus !== 'voided')
  const positives = laboratorySamples
    .filter(row => inDepartment(row) && (!row.subjectType || row.subjectType === 'patient') && row.result === 'positive' && !isContaminationNote(row.organism as string) && !['rejected', 'cancelled'].includes(row.status as string) && row.collectedAt)
    .map(row => ({ row, day: hospitalDate(row.collectedAt as string), mdr: isMdrClass(row.resistance) }))
  const inPeriod = positives.filter(({ day }) => within(day, period))
  const inCompare = positives.filter(({ day }) => within(day, compare))
  const departmentSessions = loadHandHygieneLocal().filter(row => row.lifecycleStatus !== 'voided' && (!department || row.departmentEl === department))
  const sessions = departmentSessions
    .map(row => ({ day: row.date as string, observations: Number(row.observations) || 0, compliant: Number(row.compliant) || 0 }))
  // The one calculation of Prevention, Indicators and the Executive view (handHygieneCompliance), up to today.
  const handHygiene = (range: { from: string, to: string }) => {
    const { compliance, opportunities } = handHygieneCompliance(departmentSessions, { from: range.from, to: range.to < today ? range.to : today })
    return { handHygienePct: compliance, handHygieneObservations: opportunities }
  }
  // «Καθυστερημένες καταχωρίσεις»: entries done outside their window (controlAdherence, as control_adherence_counts),
  // without paused assignments and cultures; the overdue ones are overdueControls (now).
  const definitions = new Map(loadControlDefinitionsLocal().map(row => [row.id, row]))
  const executions = loadControlExecutionsLocal()
  const assignments = loadControlAssignmentsLocal().filter(inDepartment).filter(row => row.status !== 'paused' && controlTypeCode(definitions.get(row.control_id)?.category) !== 'CTRL-ENV')
  const lateControls = (range: { from: string, to: string }) => {
    const start = zonedInstant(...(range.from.split('-').map(Number) as [number, number, number]))
    const [year, month, day] = range.to.split('-').map(Number)
    const end = new Date(Math.min(zonedInstant(year, month, day + 1).getTime() - 1, now.getTime()))
    let late = 0
    for (const assignment of assignments) {
      const frequency = (assignment.frequency_config || definitions.get(assignment.control_id)?.frequency_config || {}) as ControlFrequency
      const history = executions.filter(row => row.assignment_id === assignment.id).map(row => ({ at: row.performed_at, status: row.status, cancelledAt: row.cancelled_at, isExtra: row.is_extra }))
      const { performed, onTime } = countAdherence(history, frequency, start, end)
      late += performed - onTime
    }
    return late
  }
  const started = (range: { from: string, to: string }) => ({
    newSurveillance: cases.filter(item => within(String(item.startedAt || '').slice(0, 10), range)).length,
    newIsolation: cases.filter(item => item.isolation && !Array.isArray(item.isolation) && within(String((item.isolation as { startedAt?: string }).startedAt || '').slice(0, 10), range)).length,
  })
  const organisms = organismSummary(inPeriod.map(({ row, mdr }) => ({ patient: (row.patientId ?? row.patient ?? null) as string | null, organism: (row.organism ?? null) as string | null, mdr })), inCompare.map(({ row }) => ({ organism: (row.organism ?? null) as string | null })))
  const figures = sampleDepartmentFigures(department)
  const monthCount = handHygieneMonthCount(period)
  return normalizeDepartmentHome({
    positives: inPeriod.length,
    positivesMdr: inPeriod.filter(({ mdr }) => mdr).length,
    positivesAwaiting: inPeriod.filter(({ row }) => needsSurveillanceReview(row)).length,
    patients: organisms.patients,
    organismsCount: organisms.organismsCount,
    organisms: organisms.organisms,
    organismsOtherCount: organisms.organismsOtherCount,
    ...started(period),
    ...handHygiene(period),
    lateControls: lateControls(period),
    compare: {
      positives: inCompare.length,
      positivesMdr: inCompare.filter(({ mdr }) => mdr).length,
      positivesAwaiting: inCompare.filter(({ row }) => needsSurveillanceReview(row)).length,
      patients: new Set(inCompare.map(({ row }) => row.patientId ?? row.patient).filter(Boolean)).size,
      organismsCount: organisms.compareOrganismsCount,
      ...started(compare),
      ...handHygiene(compare),
      lateControls: lateControls(compare),
    },
    positivesSeries: bucketedPositives(inPeriod, period.from, period.to, bucket),
    positivesCompareSeries: bucketedPositives(inCompare, compare.from, compare.to, bucket),
    monthlyHandHygiene: monthlyHandHygieneSeries(sessions.filter(row => row.day <= today), period.to, monthCount),
    monthlyHandHygieneCompare: monthlyHandHygieneSeries(sessions.filter(row => row.day <= today), compare.to, monthCount),
    inpatients: metrics.inpatients,
    beds: null,
    admissionsToday: cases.filter(item => item.admissionDate === today).length,
    reassessmentsDueToday: metrics.isolationReviewsDue,
    handHygieneTarget: DEFAULT_HAND_HYGIENE_TARGET,
    overdueControls: metrics.overdueControls,
    overdueControlDepartments: metrics.overdueControlDepartments,
    controlsDueToday: metrics.controlsDueToday,
    pendingRosterRequests: figures?.pendingRequests ?? 0,
    trainingExpiring30: figures?.trainingExpiring30 ?? 0,
    trainingPct: figures?.trainingPct ?? null,
    fluPct: figures?.fluPct ?? null,
    falls30: figures?.falls30 ?? 0,
    pressureUlcers30: figures?.pressureUlcers30 ?? 0,
  }, window)
}

// «Χάρτης τμημάτων» of the Demo: each Demo department's figures for the period, counted as «Το τμήμα μου» counts them.
export function collectDemoDepartmentMatrix({ now = new Date(), window = departmentHomeWindow('month', hospitalDate(now)) }: { now?: Date, window?: DepartmentHomeWindow } = {}): HospitalMatrix {
  const names = new Set<string>()
  for (const row of laboratorySamples as DepartmentRow[]) { const name = departmentOf(row); if (name) names.add(name) }
  for (const row of Object.values(clinicalCases) as DepartmentRow[]) { const name = departmentOf(row); if (name) names.add(name) }
  for (const row of loadControlAssignmentsLocal() as DepartmentRow[]) { const name = departmentOf(row); if (name) names.add(name) }
  for (const row of handHygieneRows) if (row.departmentEl) names.add(row.departmentEl)
  const departments = [...names].sort((a, b) => a.localeCompare(b, 'el')).map(department => {
    const o = collectDemoDepartmentHome({ department, now, window })
    return {
      departmentId: null, department,
      positives: o.positives, positivesMdr: o.positivesMdr, comparePositives: o.compare.positives,
      episodes: (o.newSurveillance ?? 0) + (o.newIsolation ?? 0), compareEpisodes: (o.compare.newSurveillance ?? 0) + (o.compare.newIsolation ?? 0),
      handHygienePct: o.handHygienePct, handHygieneObservations: o.handHygieneObservations, compareHandHygienePct: o.compare.handHygienePct,
      handHygieneTarget: DEFAULT_HAND_HYGIENE_TARGET,
      lateControls: o.lateControls, compareLateControls: o.compare.lateControls, overdueControls: o.overdueControls,
    }
  })
  return { hospitalTarget: DEFAULT_HAND_HYGIENE_TARGET, departments }
}
