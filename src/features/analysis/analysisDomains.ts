// Section indicators for the Analysis page. Production reads them from the
// analysis_domain_metrics RPC; demo computes the very same shape from the demo
// fixtures, so every section shows rates and breakdowns instead of raw counts.
import { clinicalCases } from '../surveillance/clinicalDemoData'
import { loadHandHygieneLocal, loadWasteLocal, loadBundlesLocal } from '../prevention/preventionStore'
import { handHygieneCompliance } from '../prevention/whoHandHygieneStats'
import { loadQualityLocal } from '../quality/qualityStore'
import { loadControlExecutionsLocal, loadControlAssignmentsLocal, loadControlDefinitionsLocal } from '../controls/controlStore'
import { loadTrainingState } from '../training/trainingData'
import { loadDocuments } from '../documents/documentStore'
import { loadCommittees } from '../committees/committeeData'
import { employeeRows, employeeVaccinations, employeeExposureIncidents } from '../employees/employeeDemoData'
import { loadOccupationalVisits } from '../employees/employeeRecordsService'
import { loadPrevalenceSurveyLocal } from '../management/prevalenceSurveyStore'
import { buildLiraMetrics, buildPpsMetrics } from './analysisAddonMetrics'
import { liraDemoInvestigations } from '../lira/liraDemoInvestigations'
import { buildQualityFoodMetrics, qualityFoodSection } from './analysisQualityFood'
import { odipyGroupOf } from '../quality/odipyCategories'
import { categoryKind, incidentCategoryLabel } from '../quality/qualityVocabulary'
import { openIncidentRows } from '../quality/qualityRegister'
import { overdueAssignments, overdueFigure } from '../controls/controlOverdue'
import { loadKitchenLocal } from '../kitchen/kitchenService'
import { withStatuses } from '../kitchen/kitchenModel'
import { loadResourcesLocal } from '../quality/resources/resourceService'
import { loadSurveysLocal } from '../quality/surveys/surveyService'
import { loadRiskAssessmentsLocal } from '../quality/risk/riskService'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { isSurveillanceOrganism } from './surveillanceOrganisms'
import type { Translate } from '../../types/featureTypes'
import type { DateRange } from './analysisAddonMetrics'
import type { MetricRow } from './analysisPageModel'
import type { AnalysisEmployeeRow, AnalysisSnapshot, BundleRow, CaseRow, CommitteeRow, ControlAssignmentRow, ControlDefinitionRow, ControlExecutionRow, DeviceRow, DocumentRow, DomainMetrics, ExposureRow, HandHygieneRow, IncidentRow, LiraInvestigationRow, MeetingRow, PrevalenceSurveyRow, TherapyRow, TrainingAssignmentRow, VaccinationRow, VisitRow, WasteRow, WhoObservationRow } from './analysisTypes'

const day = (value: unknown) => String(value || '').slice(0, 10)
const month = (value: unknown) => String(value || '').slice(0, 7)
const inRange = (value: unknown, range: DateRange | null | undefined) => { const d = day(value); if (!d) return true; return (!range?.from || d >= range.from) && (!range?.to || d <= range.to) }
// Hand hygiene: a month resting on fewer opportunities than this is marked «few observations».
const FEW_HH_OPPORTUNITIES = 20
function tally<T>(rows: T[], keyFn: (row: T) => string | null | undefined): [string, number][] { const out = new Map<string, number>(); for (const row of rows) { const key = keyFn(row); if (key == null || key === '') continue; out.set(key, (out.get(key) || 0) + 1) } return [...out.entries()].sort((a, b) => b[1] - a[1]) }
function sums<T>(rows: T[], keyFn: (row: T) => string | null | undefined, valueFns: ((row: T) => unknown)[]): [string, ...number[]][] { const out = new Map<string, number[]>(); for (const row of rows) { const key = keyFn(row); if (!key) continue; const current = out.get(key) || valueFns.map(() => 0); valueFns.forEach((fn, index) => { current[index] += Number(fn(row)) || 0 }); out.set(key, current) } return [...out.entries()].map(([key, values]: MetricRow) => [key, ...values]) }
const CLOSED_QUALITY = new Set(['closed', 'resolved', 'completed', 'verified'])
// CLABSI / CAUTI / VAP: an HAI of the matching type in a patient with the matching device.
const DEVICE_HAI: [string, string[], RegExp][] = [
  ['CLABSI', ['bloodstreamInfection'], /central|cvc|picc|κεντρικ/i],
  ['CAUTI', ['urinaryTractInfection'], /urinary|foley|ουροκαθ/i],
  ['VAP', ['pneumonia', 'ventilatorAssociatedPneumonia'], /endotracheal|ventilat|tracheost|ενδοτραχ|αναπνευστ|τραχειοστ/i],
]
function deviceAssociation(item: CaseRow) {
  const names = (item.devices || []).map((device: DeviceRow) => `${device.nameEn || ''} ${device.name || ''} ${device.type || ''}`).join(' ')
  const match = DEVICE_HAI.find(([, types, pattern]: MetricRow) => types.includes(item.haiClassification?.type) && pattern.test(names))
  return match ? match[0] : null
}

// Employees whose latest visit has a follow-up date already past (a later visit means the follow-up was done).
export function overdueFollowUps(visits: VisitRow[], today: string) {
  const latest = new Map<string, VisitRow>()
  for (const row of visits) { const known = latest.get(row.employeeId || ''); if (!known || String(row.date || '') > String(known.date || '')) latest.set(row.employeeId || '', row) }
  return [...latest.values()].filter(row => row.followUpDate && row.followUpDate < today).length
}

export function collectDemoDomainMetrics(range: DateRange = {}, en = false, clusters: unknown = 0) {
  const today = hospitalToday()
  const cases = (Object.values(clinicalCases) as CaseRow[]).filter(item => item.lifecycleStatus !== 'voided' && item.status !== 'cancelled' && inRange(item.startedAt, range))
  const dept = (item: CaseRow) => (en ? item.departmentEn : item.department) || item.department || '—'
  const hai = cases.filter(item => item.haiClassification)
  const devices: DeviceRow[] = cases.flatMap(item => (item.devices || []).filter((device: DeviceRow) => !device.removedAt && (device.status || 'active') === 'active'))
  const therapies: TherapyRow[] = cases.flatMap(item => item.therapy || [])
  const hh = (loadHandHygieneLocal() as HandHygieneRow[]).filter(row => row.lifecycleStatus !== 'voided' && inRange(row.date, range))
  const hhItems: WhoObservationRow[] = hh.flatMap(row => row.whoObservations || [])
  const hhTotals = handHygieneCompliance(hh)
  const weight = (item: WhoObservationRow) => Math.max(1, Number(item.professionalsCount) || 1)
  const bundles = (loadBundlesLocal() as BundleRow[]).filter(row => row.lifecycleStatus !== 'voided' && inRange(row.date, range))
  const scored = bundles.filter(row => row.score != null)
  const waste = (loadWasteLocal() as WasteRow[]).filter(row => row.lifecycleStatus !== 'voided' && inRange(row.periodEnd || row.date, range))
  const executions = (loadControlExecutionsLocal() as ControlExecutionRow[]).filter(row => !row.cancelled_at && inRange(row.performed_at, range))
  const assignments = loadControlAssignmentsLocal() as ControlAssignmentRow[]
  const incidents = (loadQualityLocal('incidents') as IncidentRow[]).filter(row => row.lifecycleStatus !== 'voided' && inRange(row.date, range))
  const capas = (loadQualityLocal('capas') as IncidentRow[]).filter(row => row.lifecycleStatus !== 'voided')
  const openNow = openIncidentRows(loadQualityLocal('incidents') as never, capas as never)
  // Overdue checks as every screen counts them (controlOverdue): checks × departments, not paused, the control in use,
  // no culture sampling, the deadline now passed (a timed daily slot whose window closed is due at its next slot).
  const controlsById = new Map((loadControlDefinitionsLocal() as ControlDefinitionRow[]).map(row => [row.id, row]))
  const overdueControlAssignments = overdueAssignments(assignments.map(row => { const control = controlsById.get(row.control_id); return { department: String(row.department_id || ''), status: row.status ?? null, nextDueAt: row.next_due_at ?? null, frequency: row.frequency_config || control?.frequency_config || null, controlStatus: control?.status ?? null, category: control?.category ?? null } }))
  const avg = (rows: BundleRow[]) => rows.length ? Math.round(rows.reduce((sum, row) => sum + Number(row.score || 0), 0) / rows.length * 10) / 10 : null
  const byBundle = [...new Set(bundles.map(row => row.bundle))].map(key => { const rows = bundles.filter(row => row.bundle === key); return [key, rows.length, avg(rows.filter(row => row.score != null))] })
  const byBundleDepartment = [...new Set(bundles.map(row => (en ? row.departmentEn : row.departmentEl)))].map(key => { const rows = bundles.filter(row => (en ? row.departmentEn : row.departmentEl) === key); return [key, rows.length, avg(rows.filter(row => row.score != null))] })
  return {
    surveillance: {
      total: cases.length,
      active: cases.filter(item => item.status === 'active').length,
      closed: cases.filter(item => ['completed', 'closed'].includes(item.status||'')).length,
      haiConfirmed: hai.filter(item => item.haiClassification?.status === 'confirmed').length,
      haiProbable: hai.filter(item => ['probable', 'suspected'].includes(item.haiClassification?.status||'')).length,
      byHaiType: tally(hai, item => item.haiClassification?.type || '—'),
      byCaseStatus: tally(hai, item => item.haiClassification?.status || '—'),
      byDepartment: tally(cases, dept),
      monthly: tally(cases, item => month(item.startedAt)).sort((a, b) => a[0].localeCompare(b[0])),
      outcomes: tally(cases.filter(item => item.outcome), item => item.outcome?.status || '—'),
      isolationActive: cases.filter(item => item.status === 'active' && item.isolation?.status === 'active').length,
      isolationReviewOverdue: cases.filter(item => item.status === 'active' && item.isolation?.status === 'active' && item.reviewDue && day(item.reviewDue) < today).length,
      devicesActive: devices.length,
      byDevice: tally(devices, device => (en ? device.nameEn : device.name) || device.name || device.type || '—'),
      // Cross-tabulations as [row, column, count] cells.
      // Confirmed HAI only, as «Επιβεβαιωμένες ΛΣΦΥ» and every other HAI count (ECDC/ΕΟΔΥ; ιδιοκτήτης 16/11/2026).
      haiByDepartment: hai.filter(item => item.haiClassification?.status === 'confirmed').map(item => [dept(item), item.haiClassification?.type || '—', 1]),
      organismByHaiType: hai.filter(item => item.organism && item.haiClassification?.status === 'confirmed').map(item => [item.organism, item.haiClassification?.type || '—', 1]),
      deviceAssociated: hai.map(item => [dept(item), deviceAssociation(item)]).filter(([, kind]: MetricRow) => kind).map(([key, kind]: MetricRow) => [key, kind, 1]),
    },
    handHygiene: {
      // The one calculation of Home, Prevention and Indicators (handHygieneCompliance).
      sessions: hhTotals.sessions,
      observations: hhTotals.opportunities,
      compliant: hhTotals.compliant,
      byDepartment: sums(hh, row => (en ? row.departmentEn : row.departmentEl), [row => row.observations, row => row.compliant]),
      byCategory: sums(hhItems, item => item.professionalCategory || '—', [weight, item => (['HR', 'HW'].includes(item.action||'') ? weight(item) : 0)]),
      monthly: sums(hh, row => month(row.date), [row => row.observations, row => row.compliant]).sort((a, b) => a[0].localeCompare(b[0])),
    },
    bundles: { assessments: bundles.length, averageScore: avg(scored), byBundle, byDepartment: byBundleDepartment },
    waste: {
      records: waste.length,
      totalKg: Math.round(waste.reduce((sum, row) => sum + (Number(row.weight) || 0), 0) * 10) / 10,
      patientDays: waste.reduce((sum, row) => sum + (Number(row.patientDays) || 0), 0),
      byDepartment: sums(waste, row => (en ? row.departmentEn : row.departmentEl), [row => row.weight]).map(([key, kg]: MetricRow) => [key, Math.round(kg * 10) / 10]),
    },
    controls: {
      executions: executions.length,
      completed: executions.filter(row => row.status === 'completed').length,
      withFinding: executions.filter(row => row.has_finding).length,
      overdueAssignments: overdueControlAssignments.length,
      // One definition (owner, 11/12/2026): the checks × departments overdue, «in M departments».
      overdueControls: overdueControlAssignments.length,
      overdueControlDepartments: overdueFigure(overdueControlAssignments).departments,
      byDepartment: sums(executions, row => row.department_id || '—', [() => 1, row => (row.has_finding ? 1 : 0)]),
      monthly: tally(executions, row => month(row.performed_at)).sort((a, b) => a[0].localeCompare(b[0])),
      findingsByControl: (() => { const titles = new Map((loadControlDefinitionsLocal() as ControlDefinitionRow[]).map(row => [row.id, (en ? row.titleEn || row.title_en : null) || row.title])); return executions.filter(row => row.has_finding).map(row => [titles.get(row.control_id || row.control_definition_id) || '—', row.department_id || '—', 1]) })(),
    },
    quality: {
      incidents: incidents.length,
      openIncidents: incidents.filter(row => !CLOSED_QUALITY.has(row.status||'')).length,
      // Open now as the Quality Center's «Συμβάντα σε διερεύνηση» (not the new reports still to be classified), and the severe of those.
      openIncidentsNow: openNow.length,
      openSevereNow: openNow.filter(row => ['critical', 'high'].includes(String(row.severity))).length,
      harm: incidents.filter(row => row.harmOccurred || row.harm_occurred).length,
      bySeverity: tally(incidents, row => row.severity || '—'),
      byStatus: tally(incidents, row => row.status || '—'),
      capaOpen: capas.filter(row => !CLOSED_QUALITY.has(row.status||'')).length,
      capaOverdue: capas.filter(row => !CLOSED_QUALITY.has(row.status||'') && row.dueDate && row.dueDate < today).length,
      monthly: tally(incidents, row => month(row.date)).sort((a, b) => a[0].localeCompare(b[0])),
      severityByDepartment: incidents.map(row => [(en ? row.departmentEn : row.department) || row.department || (en ? 'No department' : 'Χωρίς τμήμα'), row.severity || '—', 1]),
      byCategory: tally(incidents, row => row.category || '—'),
      categoryByDepartment: incidents.map(row => [(en ? row.departmentEn : row.department) || row.department || (en ? 'No department' : 'Χωρίς τμήμα'), row.category || '—', 1]),
    },
    workforce: (() => {
      const active = (employeeRows as unknown as AnalysisEmployeeRow[]).filter(row => (row.employmentStatus || 'active') === 'active')
      const ids = new Set(active.map(row => row.id))
      const valid = (employeeVaccinations as unknown as VaccinationRow[]).filter(row => ids.has(row.employeeId) && (!row.validUntil || row.validUntil >= today))
      const visits = (loadOccupationalVisits() as VisitRow[]).filter(row => ids.has(row.employeeId) && inRange(row.date, range))
      const byVaccine = new Map<string, Set<string>>(); for (const row of valid) { const set = byVaccine.get(row.vaccine||'') || new Set(); set.add(row.employeeId||''); byVaccine.set(row.vaccine||'', set) }
      return {
        activeEmployees: active.length,
        vaccinatedEmployees: new Set(valid.map(row => row.employeeId)).size,
        byVaccine: [...byVaccine.entries()].map(([key, set]: MetricRow) => [key, set.size]).sort((a, b) => b[1] - a[1]),
        visits: visits.length,
        byVisitType: tally(visits, row => row.type || '—'),
        followUpsDue: overdueFollowUps((loadOccupationalVisits() as VisitRow[]).filter(row => ids.has(row.employeeId) && row.status !== 'cancelled'), today),
        byDepartment: tally(active, row => (en ? row.departmentEn : row.department) || '—'),
        exposuresByType: tally((employeeExposureIncidents as unknown as ExposureRow[]).filter(row => inRange(row.incidentDate, range)), row => row.exposureType || '—'),
      }
    })(),
    training: (() => {
      const all: TrainingAssignmentRow[] = loadTrainingState().assignments || []
      const rows = all.filter((row: TrainingAssignmentRow) => inRange(row.assignedDate, range))
      const status = (row: TrainingAssignmentRow) => row.computedStatus || row.status
      const scored = rows.filter(row => row.score != null && row.score !== '')
      // Due by today, whenever assigned (as analysis_people_metrics): the «Κατάσταση σήμερα» card of the hospital overview.
      const dueNow = all.filter(row => status(row) !== 'cancelled' && row.dueDate && row.dueDate <= today)
      return {
        dueNow: dueNow.length,
        completedDueNow: dueNow.filter(row => status(row) === 'completed').length,
        overdueNow: dueNow.filter(row => status(row) !== 'completed' && (row.dueDate||'') < today).length,
        assignments: rows.length,
        completed: rows.filter(row => status(row) === 'completed').length,
        overdue: rows.filter(row => !['completed', 'cancelled'].includes(status(row)||'') && row.dueDate && row.dueDate < today).length,
        averageScore: scored.length ? Math.round(scored.reduce((sum, row) => sum + Number(row.score), 0) / scored.length * 10) / 10 : null,
        byDepartment: sums(rows, row => row.department || '—', [() => 1, row => (status(row) === 'completed' ? 1 : 0)]),
      }
    })(),
    governance: (() => {
      const docs = (loadDocuments() as DocumentRow[]).filter(row => !['archived', 'superseded'].includes(row.status||''))
      const committees = loadCommittees() as unknown as CommitteeRow[]
      const meetings: MeetingRow[] = committees.flatMap(row => row.meetings || []).filter((row: MeetingRow) => inRange(row.date, range) && row.status !== 'cancelled')
      return {
        documents: docs.length,
        published: docs.filter(row => ['published', 'approved'].includes(row.status||'')).length,
        reviewOverdue: docs.filter(row => ['published', 'approved'].includes(row.status||'') && row.reviewDate && row.reviewDate < today).length,
        byType: tally(docs, row => row.type || '—'),
        byStatus: tally(docs, row => row.status || '—'),
        committees: committees.filter(row => (row.status || 'active') === 'active').length,
        meetings: meetings.length,
        minutesFinalized: meetings.filter(row => row.status === 'finalized').length,
        minutesPending: meetings.filter(row => row.status !== 'finalized' && row.date && row.date < today).length,
      }
    })(),
    pps: buildPpsMetrics(loadPrevalenceSurveyLocal() as PrevalenceSurveyRow[], range),
    qualityFood: collectDemoQualityFood(range, today),
    lira: buildLiraMetrics(liraDemoInvestigations as unknown as LiraInvestigationRow[], range, clusters),
    antimicrobial: {
      total: therapies.length,
      active: therapies.filter(row => (row.status || 'active') === 'active' && !row.endedAt).length,
      pending: therapies.filter(row => row.approvalStatus === 'pending' || row.approved === false).length,
      byAgent: tally(therapies, row => row.antimicrobial || '—').slice(0, 10),
      byApproval: tally(therapies, row => row.approvalStatus || (row.approved === true ? 'approved' : row.approved === false ? 'pending' : 'not_required')),
      byAgentDepartment: cases.flatMap(item => (item.therapy || []).map((row: TherapyRow) => [row.antimicrobial || '—', dept(item), 1])),
      byAgentOrganism: cases.filter(item => item.organism).flatMap(item => (item.therapy || []).map((row: TherapyRow) => [row.antimicrobial || '—', item.organism, 1])),
    },
  }
}

// The demo stores of audits, suppliers, kitchen, surveys and risks, as this browser keeps them.
// With a department (the demo's id is its name), as the database snapshot: the audits and patient answers of that
// department; the kitchen, suppliers and risks belong to the hospital and are not counted for a department.
export function collectDemoQualityFood(range: DateRange = {}, today = hospitalToday(), department: string | null = null) {
  const surveyState = loadSurveysLocal()
  const own = (row: { department?: unknown, departmentId?: unknown, departmentEn?: unknown }) => !department || [row.departmentId, row.department, row.departmentEn].some(value => value && value === department)
  return buildQualityFoodMetrics({
    audits: loadQualityLocal('audits').filter(own),
    findings: loadQualityLocal('findings').filter(own),
    suppliers: department ? [] : loadResourcesLocal().suppliers || [],
    kitchen: department ? {} : withStatuses(loadKitchenLocal()),
    surveys: surveyState.surveys || [],
    responses: (surveyState.responses || []).filter(own),
    assessments: department ? [] : loadRiskAssessmentsLocal(),
  }, range, today)
}

export { mergeDomainMetrics } from './analysisDomainMerge'

const LABELS: Record<string, string[]> = {
  confirmed: ['Επιβεβαιωμένη', 'Confirmed'], probable: ['Πιθανή', 'Probable'], suspected: ['Υπό διερεύνηση', 'Suspected'], notHai: ['Όχι ΛΣΦΥ', 'Not HAI'], excluded: ['Αποκλείστηκε', 'Excluded'],
  high: ['Υψηλή', 'High'], medium: ['Μέτρια', 'Medium'], low: ['Χαμηλή', 'Low'], critical: ['Κρίσιμη', 'Critical'],
  reported: ['Αναφέρθηκε', 'Reported'], underReview: ['Υπό διερεύνηση', 'Under review'], under_review: ['Υπό διερεύνηση', 'Under review'], inProgress: ['Σε εξέλιξη', 'In progress'], open: ['Ανοιχτό', 'Open'], closed: ['Κλειστό', 'Closed'], resolved: ['Επιλύθηκε', 'Resolved'],
  pending: ['Σε αναμονή', 'Pending'], approved: ['Εγκρίθηκε', 'Approved'], rejected: ['Απορρίφθηκε', 'Rejected'], not_required: ['Δεν απαιτείται έγκριση', 'No approval needed'],
  transferred: ['Μεταφορά', 'Transferred'], deceased: ['Θάνατος', 'Deceased'], discharged: ['Έξοδος', 'Discharged'], recovered: ['Ίαση', 'Recovered'],
  bloodstreamInfection: ['Λοίμωξη αιματικής ροής', 'Bloodstream infection'], urinaryTractInfection: ['Λοίμωξη ουροποιητικού', 'Urinary tract infection'], pneumonia: ['Πνευμονία', 'Pneumonia'], surgicalSiteInfection: ['Λοίμωξη χειρουργικού πεδίου', 'Surgical site infection'],
  periodic: ['Περιοδική', 'Periodic'], followUp: ['Επανέλεγχος', 'Follow-up'], preEmployment: ['Προπρόσληψης', 'Pre-employment'], exposure: ['Μετά από έκθεση', 'Post-exposure'],
  policy: ['Πολιτική', 'Policy'], instruction: ['Οδηγία', 'Instruction'], procedure: ['Διαδικασία', 'Procedure'], protocol: ['Πρωτόκολλο', 'Protocol'], form: ['Έντυπο', 'Form'], licence: ['Άδεια / Πιστοποιητικό', 'Licence / certificate'],
  active: ['Ενεργή', 'Active'],
  needlestick: ['Τρύπημα από βελόνα', 'Needlestick'], mucocutaneous: ['Έκθεση βλεννογόνου', 'Mucocutaneous'], non_intact_skin: ['Μη ακέραιο δέρμα', 'Non-intact skin'], sharps_object: ['Αιχμηρό αντικείμενο', 'Sharps object'], other: ['Άλλο', 'Other'],
  ventilatorAssociatedPneumonia: ['Πνευμονία σχετιζόμενη με αναπνευστήρα (VAP)', 'Ventilator-associated pneumonia (VAP)'], vaccinationReview: ['Έλεγχος εμβολιασμών', 'Vaccination review'],
  published: ['Δημοσιευμένο', 'Published'], draft: ['Πρόχειρο', 'Draft'], review: ['Υπό αναθεώρηση', 'In review'],
  // HAI types as the cloud stores them (hai_classifications.hai_type).
  CLABSI: ['CLABSI', 'CLABSI'], CAUTI: ['CAUTI', 'CAUTI'], SSI: ['SSI', 'SSI'], VAP: ['VAP', 'VAP'], VAE: ['VAE', 'VAE'],
}
// The same codes name the prevention bundles in «Συμμόρφωση ανά δέσμη».
const BUNDLE_LABELS: Record<string, string[]> = { CLABSI: ['Δέσμη κεντρικού φλεβικού καθετήρα', 'Central line bundle'], VAE: ['Δέσμη μηχανικού αερισμού', 'Ventilator bundle'], VAP: ['Δέσμη πρόληψης πνευμονίας αναπνευστήρα', 'Ventilator pneumonia bundle'], CAUTI: ['Δέσμη ουροκαθετήρα', 'Urinary catheter bundle'], SSI: ['Δέσμη χειρουργικού πεδίου', 'Surgical site bundle'], PIV: ['Δέσμη περιφερικού φλεβικού καθετήρα', 'Peripheral IV bundle'], HD: ['Δέσμη αιμοκάθαρσης', 'Haemodialysis bundle'] }
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : null)
const fmtPct = (value: number | null) => (value == null ? '—' : `${String(value).replace('.', ',')}%`)

// One department, one row (owner, 9/12/2026): the Demo's records name a department in Greek and in English, the
// laboratory only by the Greek name, so the scoreboard groups by the Greek name and translates only when it shows it.
function departmentNames() {
  const names = new Map<string, [string, string]>()
  const add = (el?: string | null, enName?: string | null) => { if (!el || !enName) return; const pair: [string, string] = [el, enName]; if (!names.has(el)) names.set(el, pair); if (!names.has(enName)) names.set(enName, pair) }
  for (const item of Object.values(clinicalCases) as CaseRow[]) add(item.department, item.departmentEn)
  try { for (const row of [...(loadHandHygieneLocal() as HandHygieneRow[]), ...(loadBundlesLocal() as BundleRow[])]) add(row.departmentEl, row.departmentEn) } catch { /* no local records (outside the browser): the surveillance names are enough */ }
  return names
}
// One row per department with its surveillance, HAI, cultures, resistant
// isolates and compliance (hand hygiene, bundles) for the overview.
function departmentScoreboard(snapshot: AnalysisSnapshot | null | undefined, en = false) {
  const d = snapshot?.domains || {}, s = d.surveillance || {}, hh = d.handHygiene || {}, b = d.bundles || {}
  const micro = snapshot?.microbiology || {}
  const rows = new Map<string, DomainMetrics>(), names = departmentNames()
  const at = (shown: string) => { const pair = names.get(shown), name = pair ? pair[0] : shown; if (!rows.has(name)) rows.set(name, { name: pair ? pair[en ? 1 : 0] : shown }); return rows.get(name)! }
  for (const [name, n] of s.byDepartment || []) at(name).episodes = n
  for (const [name, , n] of s.haiByDepartment || []) at(name).hai = (at(name).hai || 0) + n
  for (const [name, n] of micro.byDepartment || []) at(typeof name === 'object' ? name?.name : name).positives = n
  for (const [, resistance, name, , n] of micro.nationalRows || []) if (['MDR', 'XDR', 'PDR'].includes(resistance)) at(name).mdro = (at(name).mdro || 0) + (Number(n) || 0)
  for (const [name, total, part] of hh.byDepartment || []) if (total) at(name).hand = pct(part, total)
  for (const [name, , score] of b.byDepartment || []) if (score != null) at(name).bundles = score
  return [...rows.values()].filter(row => row.name && row.name !== '—').sort((a, b) => (b.episodes || 0) + (b.positives || 0) - ((a.episodes || 0) + (a.positives || 0)))
}

// What each Analysis section shows: KPI tiles and charts built from the metrics.
// The targets and the indicator values of the hospital overview (ιδιοκτήτης 16/11/2026): one target and one figure for
// hand hygiene, bundles and training on every tab, as in «Σύνοψη». Without them, the platform's defaults.
// An investigation is feminine in Greek: «Κλειστή», «Ενεργή», «Πρόχειρη» (not the document words «Κλειστό», «Πρόχειρο»).
const INVESTIGATION_STATUS: Record<string, [string, string]> = { draft: ['Πρόχειρη', 'Draft'], active: ['Ενεργή', 'Active'], open: ['Ενεργή', 'Active'], closed: ['Κλειστή', 'Closed'], completed: ['Ολοκληρωμένη', 'Completed'], cancelled: ['Ακυρωμένη', 'Cancelled'] }
// The outcome reads at a glance (owner, 15/12/2026): a death red, a recovery green, a discharge or transfer neutral.
const OUTCOME_COLORS: Record<string, string> = { deceased: '#e34948', death: '#e34948', died: '#e34948', resolved: '#1baf7a', recovered: '#1baf7a', cured: '#1baf7a', discharged: '#2a78d6', transferred: '#8a96a3' }
export interface SectionOptions { targets?: Readonly<Record<string, number>>, rates?: Record<string, unknown> }
const DEFAULT_TARGETS: Readonly<Record<string, number>> = { handHygiene: 80, bundles: 90, training: 90 }
// Green from the target, amber up to 10 points below, red further down: the same band everywhere.
export const targetTone = (value: number | null | undefined, target: number) => (value == null ? 'neutral' : value >= target ? 'good' : value >= target - 10 ? 'warning' : 'danger')
export function buildSectionModel(tab: string, snapshot: AnalysisSnapshot | null | undefined, tx: Translate, t?: (key: string) => string, options: SectionOptions = {}) {
  const target = { ...DEFAULT_TARGETS, ...(options.targets || {}) }
  const override = (key: string) => { const value = options.rates?.[key]; return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value) }
  const en = tx('el', 'en') === 'en'
  const label = (key: string) => { const pair = LABELS[key]; if (pair) return en ? pair[1] : pair[0]; const translated = typeof t === 'function' ? t(key) : key; return translated || key }
  const named = (rows: MetricRow[] | undefined) => (rows || []).map(([key, ...values]: MetricRow) => [label(key), ...values])
  const d = snapshot?.domains || {}, s = d.surveillance || {}, hh = d.handHygiene || {}, b = d.bundles || {}, w = d.waste || {}, c = d.controls || {}, q = d.quality || {}, a = d.antimicrobial || {}
  const micro = snapshot?.microbiology || {}
  const hhRate = override('handHygiene') ?? pct(hh.compliant, hh.observations), bundleScore = override('bundles') ?? b.averageScore
  // The rate with how many it rests on («· 52»), or how many out of how many («· 12/263»).
  const rateRowsWithTotal = (rows: MetricRow[] | undefined) => (rows || []).map(([key, total, part]: MetricRow) => [label(key), pct(part, total) ?? 0, String(total ?? 0)]).filter(([, value]: MetricRow) => value != null)
  const mdro = (micro.resistance || []).filter(([key]: MetricRow) => ['MDR', 'XDR', 'PDR'].includes(key)).reduce((sum: number, [, value]: MetricRow) => sum + (Number(value) || 0), 0)
  if (!snapshot?.domains) return null
  // Several hospitals (the platform's "all hospitals"): compared by hospital, not by department.
  const byHospital = (snapshot.hospitals || []).length > 1
  switch (tab) {
    case 'overview': return {
      kpis: [
        [tx('Ενεργές επιτηρήσεις', 'Active surveillance'), s.active ?? 0, tx(`${s.total ?? 0} στην περίοδο`, `${s.total ?? 0} in period`), '', 'now'],
        [tx('Επιβεβαιωμένες ΛΣΦΥ', 'Confirmed HAI'), s.haiConfirmed ?? 0, tx(`${s.haiProbable ?? 0} πιθανές / υπό διερεύνηση`, `${s.haiProbable ?? 0} probable / suspected`), (s.haiConfirmed ? 'warning' : '')],
        [tx('Θετικές καλλιέργειες', 'Positive cultures'), micro.totalPositive ?? 0, tx(`${mdro} MDR/XDR/PDR`, `${mdro} MDR/XDR/PDR`), (mdro ? 'danger' : '')],
        [tx('Υγιεινή χεριών', 'Hand hygiene'), fmtPct(hhRate), tx(`${hh.observations ?? 0} ευκαιρίες · στόχος ≥ ${target.handHygiene}%`, `${hh.observations ?? 0} opportunities · target ≥ ${target.handHygiene}%`), targetTone(hhRate, target.handHygiene)],
        [tx('Δέσμες μέτρων', 'Bundles'), fmtPct(bundleScore), tx(`${b.assessments ?? 0} αξιολογήσεις · στόχος ≥ ${target.bundles}%`, `${b.assessments ?? 0} assessments · target ≥ ${target.bundles}%`), targetTone(bundleScore, target.bundles)],
        [tx('Εκπρόθεσμες διορθωτικές ενέργειες', 'Overdue corrective actions'), q.capaOverdue ?? 0, tx(`${q.capaOpen ?? 0} ανοιχτά`, `${q.capaOpen ?? 0} open`), q.capaOverdue ? 'danger' : '', 'now'],
      ],
      charts: [
        { type: 'scoreboard', wide: true, ...(byHospital ? { title: tx('Σύγκριση νοσοκομείων', 'Hospitals side by side'), subtitle: tx('Οι βασικοί δείκτες κάθε νοσοκομείου για την περίοδο· η απόχρωση δείχνει το υψηλότερο σε κάθε στήλη.', 'Each hospital\'s headline figures for the period; shading marks the highest in each column.'), rowLabel: tx('Νοσοκομείο', 'Hospital'), rows: (snapshot.hospitals || []).map((row: DomainMetrics) => ({ ...row, key: row.organizationId })).sort((a: DomainMetrics, b: DomainMetrics) => b.episodes + b.positives - (a.episodes + a.positives)) } : { title: tx('Σύγκριση τμημάτων', 'Departments side by side'), subtitle: tx('Οι βασικοί δείκτες κάθε τμήματος για την περίοδο· η απόχρωση δείχνει το υψηλότερο σε κάθε στήλη.', 'Each department\'s headline figures for the period; shading marks the highest in each column.'), rows: departmentScoreboard(snapshot, en) }), columns: [
          { key: 'episodes', label: tx('Επιτηρήσεις', 'Surveillance') },
          { key: 'hai', label: tx('ΛΣΦΥ', 'HAI'), tone: 'warn' },
          { key: 'positives', label: tx('Θετικές καλλιέργειες', 'Positive cultures') },
          { key: 'mdro', label: 'MDR/XDR/PDR', tone: 'danger' },
          { key: 'hand', label: tx('Υγιεινή χεριών', 'Hand hygiene'), shade: false, format: (value: number | null) => fmtPct(value) },
          { key: 'bundles', label: tx('Δέσμες μέτρων', 'Bundles'), shade: false, format: (value: number | null) => fmtPct(value) },
        ] },
        { type: 'donut', title: tx('Ταξινόμηση ΛΣΦΥ', 'HAI classification'), subtitle: tx('Τελευταία ταξινόμηση κάθε επεισοδίου.', 'Latest classification per episode.'), rows: named(s.byCaseStatus), center: tx('επεισόδια', 'episodes') },
        { type: 'bars', title: tx('Τι χρειάζεται ενέργεια', 'What needs action'), subtitle: tx('Εκκρεμότητες όλων των ενοτήτων αυτή τη στιγμή.', 'Open items across all areas right now.'), rows: [
          [tx('Εκπρόθεσμες επανεκτιμήσεις απομόνωσης', 'Overdue isolation reviews'), s.isolationReviewOverdue ?? 0],
          [tx('Εκπρόθεσμοι έλεγχοι', 'Overdue checks'), c.overdueControls ?? c.overdueAssignments ?? 0],
          [tx('Εκπρόθεσμες διορθωτικές ενέργειες', 'Overdue corrective actions'), q.capaOverdue ?? 0],
          [tx('Ανοιχτά συμβάντα', 'Open incidents'), q.openIncidents ?? 0],
          [tx('Αγωγές σε αναμονή έγκρισης', 'Therapies awaiting approval'), a.pending ?? 0],
        ].filter(([, n]: MetricRow) => n > 0) },
      ],
    }
    case 'surveillance': {
      // No HAI classified (or no device recorded) in the period: one line instead of empty charts.
      const classified = (s.byCaseStatus || []).reduce((sum: number, [, n]: MetricRow) => sum + (Number(n) || 0), 0)
      // The four infection rates (owner, 15/12/2026): HAI per 1,000 patient days (the summary's figure) and the device
      // infections per 1,000 device days of the ICU/NICU registers. Under 50 device days a rate swings with one case: said so.
      // Every confirmed HAI has a row (owner, 15/12/2026): the surveillance organisms by name, the others together, and those
      // without an organism, so the table adds up to the same totals as the department table.
      const organismCells = (cells: MetricRow[], byDepartment: MetricRow[] | undefined) => {
        const out: MetricRow[] = [], shown: Record<string, number> = {}, total: Record<string, number> = {}
        const other = tx('Άλλος μικροοργανισμός', 'Other organism'), none = tx('Χωρίς μικροοργανισμό', 'No organism')
        for (const [organism, type, n] of cells) { const column = label(type); shown[column] = (shown[column] || 0) + (Number(n) || 0); out.push([isSurveillanceOrganism(organism) ? organism : other, column, Number(n) || 0]) }
        for (const [, type, n] of byDepartment || []) { const column = label(type); total[column] = (total[column] || 0) + (Number(n) || 0) }
        for (const [column, n] of Object.entries(total)) { const missing = n - (shown[column] || 0); if (missing > 0) out.push([none, column, missing]) }
        return out
      }
      const m = (options.rates?.indicatorMetrics || {}) as Record<string, unknown>
      const num = (...keys: string[]) => { for (const key of keys) { const value = Number(m[key]); if (m[key] != null && Number.isFinite(value)) return value } return null }
      const fmt = (value: number) => new Intl.NumberFormat(en ? 'en-GB' : 'el-GR', { maximumFractionDigits: 1 }).format(value)
      const deviceRate = (label: [string, string], events: number | null, days: number | null, unit: [string, string]): MetricRow => {
        if (!days) return [tx(...label), '—', tx(`χωρίς ${unit[0]} στην περίοδο`, `no ${unit[1]} in the period`)]
        const value = Math.round((events || 0) / days * 1000 * 10) / 10, few = days < 50
        return [tx(...label), value, tx(`${events || 0} λοιμώξεις σε ${fmt(days)} ${unit[0]}${few ? ' · λίγα δεδομένα' : ''}`, `${events || 0} infections in ${fmt(days)} ${unit[1]}${few ? ' · few data' : ''}`), few ? '' : value > 0 ? 'warning' : 'good']
      }
      const haiRate = override('haiRate'), patientDays = num('patient_days')
      // Handed in by «Εικόνα νοσοκομείου» (even empty): the summary's figure, never a second one.
      const haiValue = options.rates && 'haiRate' in options.rates ? haiRate : haiRate ?? (classified && patientDays ? Math.round((s.haiConfirmed ?? 0) / patientDays * 1000 * 100) / 100 : null)
      const rateRows: MetricRow[] = [
        [tx('ΛΣΦΥ ανά 1.000 κλινοημέρες', 'HAI per 1,000 patient days'), classified && haiValue != null ? haiValue : '—', !classified ? tx('δεν γίνεται ταξινόμηση', 'not classified') : haiValue == null ? tx('λείπουν οι κλινοημέρες της περιόδου', 'the patient days of the period are missing') : tx('επιβεβαιωμένες ΛΣΦΥ', 'confirmed HAI'), haiValue ? 'warning' : ''],
        deviceRate(['Βακτηριαιμίες κεντρικού καθετήρα ανά 1.000 ημέρες', 'Central line bloodstream infections per 1,000 days'], num('clabsi_episodes', 'clabsi_events'), num('cvc_device_days', 'central_line_days'), ['ημέρες κεντρικού καθετήρα', 'central line days']),
        deviceRate(['Πνευμονίες αναπνευστήρα ανά 1.000 ημέρες', 'Ventilator pneumonias per 1,000 days'], num('vap_episodes', 'vap_events'), num('ventilator_device_days', 'ventilator_days'), ['ημέρες μηχανικού αερισμού', 'ventilator days']),
        deviceRate(['Ουρολοιμώξεις καθετήρα ανά 1.000 ημέρες', 'Catheter urinary infections per 1,000 days'], num('cauti_events'), num('urinary_catheter_days'), ['ημέρες ουροκαθετήρα', 'urinary catheter days']),
      ]
      return {
      kpis: [
        ...rateRows,
        [tx('Επεισόδια επιτήρησης', 'Surveillance episodes'), s.total ?? 0, tx(`${s.active ?? 0} ενεργά · ${s.closed ?? 0} ολοκληρωμένα`, `${s.active ?? 0} active · ${s.closed ?? 0} completed`)],
        [tx('Επιβεβαιωμένες ΛΣΦΥ', 'Confirmed HAI'), classified ? (s.haiConfirmed ?? 0) : '—', classified ? tx(`${s.haiProbable ?? 0} πιθανές / υπό διερεύνηση`, `${s.haiProbable ?? 0} probable / suspected`) : tx('δεν γίνεται ταξινόμηση', 'not classified'), s.haiConfirmed ? 'warning' : ''],
        [tx('Ενεργές απομονώσεις', 'Active isolations'), s.isolationActive ?? 0, s.isolationReviewOverdue ? tx(`${s.isolationReviewOverdue} με εκπρόθεσμη επανεκτίμηση`, `${s.isolationReviewOverdue} with overdue review`) : tx('Χωρίς εκπρόθεσμες επανεκτιμήσεις', 'No overdue reviews'), s.isolationReviewOverdue ? 'danger' : '', 'now'],
        [tx('Ενεργές επεμβατικές συσκευές', 'Active invasive devices'), s.devicesActive ?? 0, tx('σε ενεργές επιτηρήσεις', 'in surveillance episodes'), '', 'now'],
      ],
      charts: [
        { type: 'trend', title: tx('Νέα επεισόδια ανά μήνα', 'New episodes by month'), subtitle: tx('Έναρξη επιτήρησης ανά μήνα.', 'Surveillance starts per month.'), points: s.monthly || [] },
        { type: 'donut', title: tx('Έκβαση', 'Outcome'), subtitle: tx('Επεισόδια με καταγεγραμμένη έκβαση.', 'Episodes with a recorded outcome.'), rows: named(s.outcomes), colors: Object.fromEntries((s.outcomes || []).map(([key]: MetricRow) => [label(key), OUTCOME_COLORS[key]]).filter(([, color]: MetricRow) => color)), center: tx('εκβάσεις', 'outcomes') },
        ...(classified ? [] : [{ type: 'note', text: tx('Δεν γίνεται ταξινόμηση ΛΣΦΥ: τα γραφήματα των λοιμώξεων εμφανίζονται όταν ταξινομηθούν επεισόδια.', 'No HAI is classified: the infection charts appear once episodes are classified.') }]),
        classified && { type: 'matrix', wide: true, title: tx('ΛΣΦΥ ανά τμήμα και τύπο λοίμωξης', 'HAI by department and infection type'), subtitle: tx('Πού εμφανίζεται κάθε τύπος λοίμωξης.', 'Where each infection type occurs.'), rowLabel: tx('Τμήμα', 'Department'), cells: s.haiByDepartment?.map(([row, column, n]: MetricRow) => [row, label(column), n]) },
        classified && { type: 'matrix', wide: true, title: tx('Μικροοργανισμοί ανά τύπο ΛΣΦΥ', 'Organisms by HAI type'), subtitle: tx('Ο υπεύθυνος μικροοργανισμός κάθε λοίμωξης.', 'The causative organism of each infection.'), rowLabel: tx('Μικροοργανισμός', 'Organism'), cells: s.organismByHaiType ? organismCells(s.organismByHaiType, s.haiByDepartment) : undefined },
      ].filter(Boolean),
    } }
    case 'laboratory': {
      // C. difficile, MRSA bloodstream infections and CRE per 10,000 patient days (owner, 15/12/2026), as distinct patients.
      // MRSA and CRE need susceptibility tests (or the laboratory's flag): without any, «0» would read as «none», so hidden.
      const lm = (options.rates?.indicatorMetrics || {}) as Record<string, unknown>, labDays = Number(lm.patient_days) || 0
      const incidence = (labelPair: [string, string], key: string, tested: boolean): MetricRow => {
        const n = Number(lm[key]) || 0
        if (lm[key] == null || !labDays || (!n && !tested)) return [tx(...labelPair), '—', '']
        const value = Math.round(n / labDays * 10000 * 10) / 10
        return [tx(...labelPair), value, tx(`${n} ${n === 1 ? 'ασθενής' : 'ασθενείς'} · ανά 10.000 κλινοημέρες`, `${n} ${n === 1 ? 'patient' : 'patients'} · per 10,000 patient days`), n ? 'warning' : 'good']
      }
      const incidenceRows: MetricRow[] = [
        incidence(['Λοιμώξεις C. difficile', 'C. difficile infections'], 'cdiff_patients', true),
        incidence(['Βακτηριαιμίες MRSA', 'MRSA bloodstream infections'], 'mrsa_bsi_patients', Number(lm.amr_tested_saureus) > 0),
        incidence(['Εντεροβακτηριακά ανθεκτικά στις καρβαπενέμες', 'Carbapenem-resistant Enterobacterales'], 'cre_patients', Number(lm.amr_tested_klebsiella) > 0),
      ]
      return {
      kpis: [
        [tx('Θετικές καλλιέργειες', 'Positive cultures'), micro.totalPositive ?? 0, tx('επικυρωμένα αποτελέσματα', 'validated results')],
        micro.mdrPatients != null
          ? [tx('Ασθενείς με πολυανθεκτικό στέλεχος', 'Patients with a multidrug-resistant isolate'), micro.mdrPatients, tx(`${mdro} αποτελέσματα MDR / XDR / PDR`, `${mdro} MDR / XDR / PDR results`), micro.mdrPatients ? 'danger' : '']
          : [tx('MDR / XDR / PDR', 'MDR / XDR / PDR'), mdro, tx(`${fmtPct(pct(mdro, micro.totalPositive) ?? 0)} των θετικών`, `${pct(mdro, micro.totalPositive) ?? 0}% of positives`), mdro ? 'danger' : ''],
        [tx('Κρίσιμα αποτελέσματα', 'Critical results'), micro.totalCritical ?? 0, tx('απαιτούν άμεση επικοινωνία', 'require immediate communication'), micro.totalCritical ? 'warning' : ''],
        [tx('Τμήματα με εύρημα', 'Departments with findings'), (micro.byDepartment || []).length, tx(`από ${micro.departmentCount ?? '—'} τμήματα`, `of ${micro.departmentCount ?? '—'} departments`)],
        ...incidenceRows,
      ],
      charts: null,
    } }
    case 'antimicrobials': {
      // The pharmacy's consumption (dispensing): DDD per 100 patient days and the Access share, when it is recorded.
      const use = d.consumption || {}
      // Without that, the indicator metrics of the period (the same figures as «Δείκτες & στόχοι»).
      const im = (options.rates?.indicatorMetrics || {}) as Record<string, unknown>
      const fromPharmacy = Number(use.ddd) > 0
      const ddd = fromPharmacy ? Number(use.ddd) : Number(im.antibiotic_ddd_total) > 0 ? Number(im.antibiotic_ddd_total) : null
      const useDays = fromPharmacy ? Number(use.patientDays) : Number(im.patient_days)
      const accessDdd = fromPharmacy ? use.accessDdd : im.aware_access_ddd_total
      const dddRate = ddd != null && useDays > 0 ? Math.round((ddd / useDays) * 1000) / 10 : null
      const access = ddd != null && accessDdd != null ? Math.round((Number(accessDdd) / ddd) * 1000) / 10 : null
      const recorded = (a.total ?? 0) > 0 || ddd != null
      return {
      kpis: [
        // The two WHO stewardship indicators first (owner, 15/12/2026): consumption and the share of the first-choice group.
        [tx('Κατανάλωση αντιβιοτικών', 'Antibiotic consumption'), dddRate ?? '—', tx('ημερήσιες δόσεις (DDD) ανά 100 κλινοημέρες', 'defined daily doses (DDD) per 100 patient days')],
        [tx('Αντιβιοτικά πρώτης επιλογής', 'First-choice antibiotics'), access == null ? '—' : en ? `${access}%` : fmtPct(access), tx('ομάδα Access του ΠΟΥ · στόχος ≥ 60% των δόσεων', 'WHO Access group · target ≥ 60% of doses'), access == null ? '' : access >= 60 ? 'good' : 'warning'],
        [tx('Αντιμικροβιακές αγωγές', 'Antimicrobial therapies'), a.total ?? 0, tx(`${a.active ?? 0} ενεργές`, `${a.active ?? 0} active`)],
        [tx('Σε αναμονή έγκρισης', 'Pending approval'), a.pending ?? 0, tx('αντιβιοτικά περιορισμένης χρήσης', 'restricted antibiotics'), a.pending ? 'warning' : ''],
        [tx('Διαφορετικές ουσίες', 'Distinct agents'), (a.byAgent || []).length, tx('στην περίοδο', 'in the period')],
      ],
      charts: [
        ...(recorded ? [] : [{ type: 'note', text: tx('Δεν καταγράφονται αντιμικροβιακές αγωγές ούτε διάθεση φαρμακείου: η καρτέλα γεμίζει όταν καταχωριστούν.', 'No antimicrobial therapies or pharmacy dispensing are recorded: the tab fills once they are.') }]),
        { type: 'donut', title: tx('Κατάσταση έγκρισης', 'Approval status'), subtitle: tx('Έγκριση ανά αγωγή.', 'Approval per therapy.'), rows: named(a.byApproval), center: tx('αγωγές', 'therapies') },
        { type: 'matrix', wide: true, title: tx('Ουσίες ανά τμήμα', 'Agents by department'), subtitle: tx('Πού χορηγείται κάθε αντιμικροβιακό.', 'Where each antimicrobial is given.'), rowLabel: tx('Ουσία', 'Agent'), cells: a.byAgentDepartment },
        { type: 'matrix', wide: true, organisms: 'columns', title: tx('Ουσίες ανά μικροοργανισμό', 'Agents by organism'), subtitle: tx('Ποια αγωγή δόθηκε για κάθε μικροοργανισμό του επεισοδίου.', 'Which therapy was given for each episode\'s organism.'), rowLabel: tx('Ουσία', 'Agent'), cells: a.byAgentOrganism },
      ].filter(chart => recorded || chart.type === 'note'),
    } }
    case 'prevention': {
      // Nothing recorded (no bundle assessed, no waste weighed): one line, and no «0 kg» / «—» figure.
      const hasBundles = (b.assessments ?? 0) > 0, hasWaste = Number(w.totalKg) > 0
      const hasHandHygiene = (hh.observations ?? 0) > 0, nothingRecorded = !hasHandHygiene && !hasBundles && !hasWaste
      // All or none (owner, 15/12/2026): the share of bundle checks with every element met, and the alcohol hand rub used
      // per 1,000 patient days (WHO: at least 20 litres), from the indicator metrics of the period.
      const pm = (options.rates?.indicatorMetrics || {}) as Record<string, unknown>
      const bundleRuns = Number(pm.bundle_executions) || 0, allOrNone = bundleRuns ? pct(Number(pm.bundle_all_or_none_pass) || 0, bundleRuns) : null
      const rubDays = Number(pm.patient_days) || 0, rub = rubDays && Number(pm.abhr_litres) > 0 ? Math.round(Number(pm.abhr_litres) / rubDays * 1000 * 10) / 10 : null
      return {
      kpis: [
        ...(allOrNone != null ? [[tx('Πλήρης τήρηση δεσμών', 'Full bundle compliance'), en ? `${allOrNone}%` : fmtPct(allOrNone), tx(`όλα ή τίποτα · ${pm.bundle_all_or_none_pass ?? 0} από ${bundleRuns} εφαρμογές`, `all or none · ${pm.bundle_all_or_none_pass ?? 0} of ${bundleRuns} checks`), targetTone(allOrNone, target.bundles)]] : []),
        ...(rub != null ? [[tx('Αλκοολούχο αντισηπτικό', 'Alcohol hand rub'), rub, tx('λίτρα ανά 1.000 κλινοημέρες · ΠΟΥ ≥ 20', 'litres per 1,000 patient days · WHO ≥ 20'), rub >= 20 ? 'good' : 'warning']] : []),
        ...(hasBundles ? [[tx('Συμμόρφωση δεσμών μέτρων', 'Bundle compliance'), fmtPct(bundleScore), tx(`στόχος ≥ ${target.bundles}% · ${b.assessments ?? 0} αξιολογήσεις`, `target ≥ ${target.bundles}% · ${b.assessments ?? 0} assessments`), targetTone(bundleScore, target.bundles)]] : []),
        ...(hasHandHygiene ? [[tx('Συμμόρφωση υγιεινής χεριών', 'Hand hygiene compliance'), fmtPct(hhRate), tx(`στόχος ≥ ${target.handHygiene}% · ${hh.sessions ?? 0} συνεδρίες`, `target ≥ ${target.handHygiene}% · ${hh.sessions ?? 0} sessions`), targetTone(hhRate, target.handHygiene)]] : []),
        ...(hasHandHygiene ? [[tx('Ευκαιρίες υγιεινής χεριών', 'Hand hygiene opportunities'), hh.observations ?? 0, tx(`${hh.compliant ?? 0} με σωστή υγιεινή`, `${hh.compliant ?? 0} compliant`)]] : []),
        ...(hasWaste ? [[tx('Ιατρικά απόβλητα', 'Healthcare waste'), `${Number(w.totalKg ?? 0).toLocaleString(en ? 'en-US' : 'el-GR', { maximumFractionDigits: 1 })} kg`, w.patientDays ? tx(`${(w.totalKg / w.patientDays * 1000).toFixed(1).replace('.', ',')} kg / 1.000 κλινοημέρες`, `${(w.totalKg / w.patientDays * 1000).toFixed(1)} kg / 1,000 patient-days`) : tx(`${w.records ?? 0} καταγραφές`, `${w.records ?? 0} records`)]] : []),
      ],
      charts: [
        { type: 'trend', wide: true, sparse: true, emptyText: nothingRecorded ? tx('δεν υπάρχουν καταγραφές υγιεινής χεριών, δεσμών μέτρων και ιατρικών αποβλήτων στην περίοδο.', 'there are no hand-hygiene, care-bundle or healthcare-waste records in the period.') : undefined, title: tx('Υγιεινή χεριών ανά μήνα (%)', 'Hand hygiene by month (%)'), subtitle: tx('Ποσοστό ευκαιριών με σωστή υγιεινή χεριών.', 'Share of opportunities with correct hand hygiene.'), points: (hh.monthly || []).map(([key, total, part]: MetricRow) => [key, pct(part, total) ?? 0]), few: (hh.monthly || []).filter(([, total]: MetricRow) => Number(total) < FEW_HH_OPPORTUNITIES).map(([key]: MetricRow) => key) },
        { type: 'rate', title: tx('Υγιεινή χεριών ανά τμήμα', 'Hand hygiene by department'), subtitle: tx('Ποσοστό συμμόρφωσης · δίπλα οι ευκαιρίες.', 'Compliance rate · beside it the opportunities.'), rows: rateRowsWithTotal(hh.byDepartment) },
        { type: 'rate', title: tx('Υγιεινή χεριών ανά επαγγελματική κατηγορία', 'Hand hygiene by professional category'), subtitle: tx('Ποσοστό συμμόρφωσης · δίπλα οι ευκαιρίες.', 'Compliance rate · beside it the opportunities.'), rows: rateRowsWithTotal(hh.byCategory) },
        hasBundles && { type: 'rate', title: tx('Συμμόρφωση ανά δέσμη', 'Compliance by bundle'), subtitle: tx('Μέσο ποσοστό στοιχείων της δέσμης που τηρήθηκαν.', 'Average share of the bundle elements met.'), rows: (b.byBundle || []).filter(([, , score]: MetricRow) => score != null).map(([key, , score]: MetricRow) => [BUNDLE_LABELS[key] ? BUNDLE_LABELS[key][en ? 1 : 0] : label(key), score]) },
        hasBundles && { type: 'rate', title: tx('Συμμόρφωση δεσμών ανά τμήμα', 'Bundle compliance by department'), subtitle: tx('Μέσο ποσοστό ανά τμήμα.', 'Average per department.'), rows: (b.byDepartment || []).filter(([, , score]: MetricRow) => score != null).map(([key, , score]: MetricRow) => [key, score]) },
        ...(hasBundles || nothingRecorded ? [] : [{ type: 'note', text: tx('Δεν καταγράφονται αξιολογήσεις δεσμών μέτρων στην περίοδο.', 'No care-bundle assessments are recorded in the period.') }]),
        ...(hasWaste || nothingRecorded ? [] : [{ type: 'note', text: tx('Δεν καταγράφονται μετρήσεις ιατρικών αποβλήτων στην περίοδο.', 'No healthcare-waste measurements are recorded in the period.') }]),
      ].filter(Boolean),
    } }
    case 'controls': return {
      kpis: [
        ...((c.executions ?? 0) || (c.overdueAssignments ?? 0) ? [
          [tx('Εκτελέσεις ελέγχων', 'Check executions'), c.executions ?? 0, tx(`${fmtPct(pct(c.completed, c.executions) ?? 0)} ολοκληρωμένες`, `${pct(c.completed, c.executions) ?? 0}% completed`)],
          [tx('Με εύρημα', 'With findings'), c.withFinding ?? 0, tx(`${fmtPct(pct(c.withFinding, c.executions) ?? 0)} των εκτελέσεων`, `${pct(c.withFinding, c.executions) ?? 0}% of executions`), c.withFinding ? 'warning' : ''],
          [tx('Εκπρόθεσμοι έλεγχοι', 'Overdue checks'), c.overdueControls ?? c.overdueAssignments ?? 0, tx('έλεγχοι με παρελθούσα προθεσμία', 'checks past due'), (c.overdueControls ?? c.overdueAssignments) ? 'danger' : '', 'now'],
        ] : []),
      ],
      charts: [
        { type: 'matrix', wide: true, emptyText: tx('δεν έχουν καταγραφεί εκτελέσεις ελέγχων στην περίοδο.', 'no check executions have been recorded in the period.'), title: tx('Ευρήματα ανά έλεγχο και τμήμα', 'Findings by check and department'), subtitle: tx('Σε ποιον έλεγχο και ποιο τμήμα εντοπίζονται ευρήματα.', 'Which check and which department the findings come from.'), rowLabel: tx('Έλεγχος', 'Check'), cells: c.findingsByControl },
        { type: 'bars', title: tx('Εκτελέσεις ανά τμήμα', 'Executions by department'), subtitle: tx('Ολοκληρωμένοι έλεγχοι στην περίοδο.', 'Checks performed in the period.'), rows: (c.byDepartment || []).map(([key, n]: MetricRow) => [key, n]) },
        { type: 'rate', relative: true, title: tx('Ποσοστό ευρημάτων ανά τμήμα', 'Finding rate by department'), subtitle: tx('Εκτελέσεις με εύρημα προς το σύνολο των εκτελέσεων.', 'Executions with a finding over all executions.'), rows: (c.byDepartment || []).map(([key, total, findings]: MetricRow) => [key, pct(findings, total) ?? 0, `${findings ?? 0}/${total ?? 0}`]) },
      ],
    }
    case 'quality': return {
      kpis: [
        ...((q.incidents ?? 0) || (q.capaOpen ?? 0) || (q.capaOverdue ?? 0) ? [
          [tx('Συμβάντα', 'Incidents'), q.incidents ?? 0, tx(`${q.openIncidents ?? 0} ανοιχτά`, `${q.openIncidents ?? 0} open`)],
          [tx('Με βλάβη', 'With harm'), q.harm ?? 0, tx('συμβάντα με βλάβη ασθενούς', 'incidents with patient harm'), q.harm ? 'danger' : ''],
          [tx('Ανοιχτές διορθωτικές ενέργειες', 'Open corrective actions'), q.capaOpen ?? 0, tx('διορθωτικές / προληπτικές ενέργειες', 'corrective / preventive actions'), '', 'now'],
          [tx('Εκπρόθεσμες διορθωτικές ενέργειες', 'Overdue corrective actions'), q.capaOverdue ?? 0, tx('πέρασε η προθεσμία', 'past due date'), q.capaOverdue ? 'danger' : '', 'now'],
        ] : []),
      ],
      charts: [
        { type: 'trend', wide: true, emptyText: tx('δεν έχουν καταγραφεί συμβάντα στην περίοδο.', 'no incidents have been recorded in the period.'), title: tx('Συμβάντα ανά μήνα', 'Incidents by month'), subtitle: tx('Αναφορές συμβάντων ανά μήνα.', 'Incident reports per month.'), points: q.monthly },
        // The categories of the incidents (owner, 8/11/2026): which, and where by group of the ΟΔΙΠΥ form.
        { type: 'bars', title: tx('Κατηγορίες συμβάντων', 'Incident categories'), subtitle: tx('Τι είδους συμβάντα αναφέρθηκαν.', 'What kind of incidents were reported.'), rows: incidentCategoryRows(q.byCategory, en) },
        { type: 'matrix', wide: true, title: tx('Κατηγορίες ανά τμήμα', 'Categories by department'), subtitle: tx('Ομάδες κατηγοριών του εντύπου ΟΔΙΠΥ σε κάθε τμήμα.', 'Groups of the ODIPY form in each department.'), rowLabel: tx('Τμήμα', 'Department'), cells: q.categoryByDepartment?.map(([row, column, n]: MetricRow) => [row, incidentGroupLabel(column, en), n]) },
        { type: 'matrix', wide: true, title: tx('Σοβαρότητα ανά τμήμα', 'Severity by department'), subtitle: tx('Πού συμβαίνουν τα σοβαρότερα συμβάντα.', 'Where the most severe incidents happen.'), rowLabel: tx('Τμήμα', 'Department'), columnOrder: ['low', 'medium', 'high', 'critical'].map(label), cells: q.severityByDepartment?.map(([row, column, n]: MetricRow) => [row, label(column), n]) },
        // No severity donut: it repeated the «Total» row of the table above.
        { type: 'bars', title: tx('Κατάσταση συμβάντων', 'Incident status'), subtitle: tx('Πού βρίσκεται η διερεύνηση.', 'Where investigation stands.'), rows: named(q.byStatus) },
      ],
    }
    case 'occupational': { const wf = d.workforce || {}; const coverage = pct(wf.vaccinatedEmployees, wf.activeEmployees); const om = (options.rates?.indicatorMetrics || {}) as Record<string, unknown>; const fluStaff = Number(om.active_staff) || 0, fluVaccinated = Number(om.active_staff_with_vaccination) || 0, fluCoverage = pct(fluVaccinated, fluStaff); return {
      kpis: [
        // 'now': a count of today (not of the period), left out when two periods are compared.
        [tx('Ενεργοί εργαζόμενοι', 'Active employees'), wf.activeEmployees ?? 0, tx(`${(wf.byDepartment || []).length} τμήματα`, `${(wf.byDepartment || []).length} departments`), '', 'now'],
        // The legal indicator (ΥΑ 388/2014) is the seasonal influenza vaccination of the staff, from the indicator metrics.
        ...(fluStaff ? [[tx('Εμβολιασμός γρίπης', 'Influenza vaccination'), en ? `${fluCoverage}%` : fmtPct(fluCoverage), tx(`${fluVaccinated} από ${fluStaff} εργαζόμενους · εποχική γρίπη`, `${fluVaccinated} of ${fluStaff} employees · seasonal influenza`), targetTone(fluCoverage, 75)]] : [[tx('Με ισχύον εμβόλιο', 'With a valid vaccine'), wf.vaccinatedEmployees == null ? '—' : `${wf.vaccinatedEmployees} (${fmtPct(coverage)})`, wf.vaccinatedEmployees == null ? tx('Απαιτείται δικαίωμα Ιατρού Εργασίας', 'Occupational health permission required') : tx('εργαζόμενοι με οποιοδήποτε ισχύον εμβόλιο', 'employees with any valid vaccine'), '', 'now']]),
        [tx('Επισκέψεις Ιατρού Εργασίας', 'Occupational health visits'), wf.visits ?? '—', tx('στην περίοδο', 'in the period')],
        [tx('Εκπρόθεσμοι επανέλεγχοι', 'Overdue follow-ups'), wf.followUpsDue ?? '—', tx('εργαζόμενοι με περασμένο επανέλεγχο στην τελευταία τους επίσκεψη', 'employees past the follow-up of their latest visit'), wf.followUpsDue ? 'warning' : '', 'now'],
      ],
      charts: [
        { type: 'bars', title: tx('Κάλυψη ανά εμβόλιο', 'Coverage by vaccine'), subtitle: tx('Εργαζόμενοι με ισχύον εμβόλιο.', 'Employees with a valid vaccine.'), rows: wf.byVaccine || [] },
        // One visit type only says what the visit count says already: no chart.
        ...((wf.byVisitType || []).length > 1 ? [{ type: 'donut', title: tx('Τύπος επίσκεψης', 'Visit type'), subtitle: tx('Επισκέψεις της περιόδου.', 'Visits in the period.'), rows: named(wf.byVisitType || []), center: tx('επισκέψεις', 'visits') }] : []),
        { type: 'bars', title: tx('Εκθέσεις εργαζομένων ανά τύπο', 'Staff exposures by type'), subtitle: tx('Τρυπήματα, βλεννογόνοι και άλλες εκθέσεις της περιόδου.', 'Needlesticks, mucosal and other exposures in the period.'), rows: named(wf.exposuresByType) },
      ],
    } }
    case 'training': { const tr = d.training || {}; const rate = pct(tr.completed, tr.assignments); return {
      kpis: [
        ...((tr.assignments ?? 0) > 0 ? [
          [tx('Ολοκλήρωση εκπαιδεύσεων', 'Training completion'), fmtPct(rate), tx(`${tr.completed ?? 0} από ${tr.assignments ?? 0} αναθέσεις · στόχος ≥ ${target.training}%`, `${tr.completed ?? 0} of ${tr.assignments ?? 0} assignments · target ≥ ${target.training}%`), targetTone(rate, target.training)],
          [tx('Εκπρόθεσμες', 'Overdue'), tr.overdue ?? 0, tx('πέρασε η προθεσμία ολοκλήρωσης', 'past the completion due date'), tr.overdue ? 'danger' : '', 'now'],
          [tx('Μέση βαθμολογία', 'Average score'), tr.averageScore == null ? '—' : fmtPct(tr.averageScore), tx('στις αξιολογήσεις', 'in assessments')],
        ] : []),
      ],
      charts: [
        // One card: the share completed and «how many of how many» (the assignments), as in hand hygiene.
        { type: 'rate', wide: true, emptyText: tx('δεν υπάρχουν αναθέσεις εκπαίδευσης στην περίοδο.', 'there are no training assignments in the period.'), title: tx('Ολοκλήρωση ανά τμήμα', 'Completion by department'), subtitle: tx('Ολοκληρωμένες αναθέσεις προς τις αναθέσεις της περιόδου.', 'Completed assignments over the assignments of the period.'), rows: (tr.byDepartment || []).map(([key, total, done]: MetricRow) => [label(key), pct(done, total) ?? 0, `${done ?? 0}/${total ?? 0}`]) },
      ],
    } }
    case 'governance': { const g = d.governance || {}; return {
      kpis: [
        ...((g.documents ?? 0) || (g.meetings ?? 0) || (g.minutesPending ?? 0) ? [
          [tx('Ελεγχόμενα έγγραφα', 'Controlled documents'), g.documents ?? 0, tx(`${g.published ?? 0} σε ισχύ`, `${g.published ?? 0} in force`)],
          [tx('Προς αναθεώρηση', 'Review overdue'), g.reviewOverdue ?? 0, tx('πέρασε η ημερομηνία επανεξέτασης', 'past the review date'), g.reviewOverdue ? 'warning' : '', 'now'],
          [tx('Συνεδριάσεις επιτροπών', 'Committee meetings'), g.meetings ?? 0, tx(`${g.committees ?? '—'} ενεργές επιτροπές`, `${g.committees ?? '—'} active committees`)],
          [tx('Εκκρεμή πρακτικά', 'Pending minutes'), g.minutesPending ?? 0, tx(`${g.minutesFinalized ?? 0} οριστικοποιημένα`, `${g.minutesFinalized ?? 0} finalized`), g.minutesPending ? 'warning' : ''],
        ] : []),
      ],
      charts: [
        { type: 'donut', emptyText: tx('δεν υπάρχουν ελεγχόμενα έγγραφα ούτε συνεδριάσεις επιτροπών στην περίοδο.', 'there are no controlled documents or committee meetings in the period.'), title: tx('Έγγραφα ανά τύπο', 'Documents by type'), subtitle: tx('Ελεγχόμενα έγγραφα σε χρήση.', 'Controlled documents in use.'), rows: named(g.byType), center: tx('έγγραφα', 'documents') },
        { type: 'bars', emptyText: tx('δεν υπάρχουν ελεγχόμενα έγγραφα ούτε συνεδριάσεις επιτροπών στην περίοδο.', 'there are no controlled documents or committee meetings in the period.'), title: tx('Κατάσταση εγγράφων', 'Document status'), subtitle: tx('Κύκλος ζωής ελεγχόμενων εγγράφων.', 'Controlled document lifecycle.'), rows: named(g.byStatus) },
      ],
    } }
    case 'pps': { const p = d.pps || {}; const months = p.byMonth || []; const last = months[months.length - 1], prev = months[months.length - 2]
      const rate = (row: MetricRow | undefined, index: number) => (row ? pct(row[index], row[1]) : null)
      const surveyMonth = (key: unknown) => { const [y, m] = String(key).split('-'); const names = tx('Ιαν Φεβ Μαρ Απρ Μάι Ιουν Ιουλ Αυγ Σεπ Οκτ Νοε Δεκ', 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec').split(' '); return m ? `${names[Number(m) - 1] || m} ${y}` : String(key) }
      const delta = (now: number | null, before: number | null) => (now == null || before == null ? tx('Χωρίς προηγούμενη μέτρηση', 'No earlier survey') : tx(`${before > now ? '↓' : before < now ? '↑' : '='} από ${fmtPct(before)} στην προηγούμενη`, `${before > now ? '↓' : before < now ? '↑' : '='} from ${fmtPct(before)} in the previous`))
      const haiNow = rate(last, 2), haiBefore = rate(prev, 2), abxNow = rate(last, 3), abxBefore = rate(prev, 3)
      return {
      kpis: [
        [tx('Επιπολασμός ΛΣΦΥ', 'HAI prevalence'), fmtPct(haiNow), delta(haiNow, haiBefore), haiNow != null && haiBefore != null && haiNow > haiBefore ? 'warning' : ''],
        [tx('Χρήση αντιβιοτικών', 'Antibiotic use'), fmtPct(abxNow), delta(abxNow, abxBefore), abxNow != null && abxBefore != null && abxNow > abxBefore ? 'warning' : ''],
        ...((p.surveys ?? 0) || (p.withHai ?? 0) ? [
          [tx('Μελέτες στην περίοδο', 'Surveys in the period'), p.surveys ?? 0, tx(`${p.patients ?? 0} ασθενείς συνολικά`, `${p.patients ?? 0} patients in total`)],
          [tx('Ασθενείς με ΛΣΦΥ', 'Patients with HAI'), p.withHai ?? 0, tx(`${fmtPct(pct(p.withHai, p.patients))} του συνόλου`, `${fmtPct(pct(p.withHai, p.patients))} of the total`)],
        ] : []),
      ],
      charts: [
        { type: 'trend', wide: true, sparse: true, emptyText: tx('δεν έχει καταγραφεί ακόμη μέτρηση επιπολασμού στην περίοδο.', 'no prevalence survey has been recorded in the period yet.'), title: tx('Επιπολασμός ΛΣΦΥ ανά μέτρηση (%)', 'HAI prevalence by survey (%)'), subtitle: tx('Ασθενείς με ΛΣΦΥ προς ασθενείς της μέτρησης.', 'Patients with HAI over patients surveyed.'), points: months.map(([key, total, hai]: MetricRow) => [key, pct(hai, total) ?? 0]) },
        // The antibiotic use of each survey reads in the table below and its figure above: one chart, not two (owner, 15/12/2026).
        // One row per survey, in time order: the month, the patients and the two rates (not bars of «2026-07» sorted by size).
        { type: 'scoreboard', wide: true, title: tx('Οι μετρήσεις', 'The surveys'), subtitle: tx('Μία γραμμή ανά μέτρηση επιπολασμού.', 'One row per prevalence survey.'), rowLabel: tx('Μέτρηση', 'Survey'),
          columns: [{ key: 'patients', label: tx('Ασθενείς', 'Patients'), shade: false }, { key: 'hai', label: tx('ΛΣΦΥ', 'HAI'), format: fmtPct }, { key: 'abx', label: tx('Αντιβιοτικά', 'Antibiotics'), format: fmtPct }],
          rows: months.map((row: MetricRow, index: number) => ({ key: row[0], name: surveyMonth(row[0]), patients: row[1] ?? 0, hai: rate(row, 2), abx: rate(row, 3), index })) },
      ],
    } }
    case 'lira': { const l = d.lira || {}; const averageDays = l.closedWithDates ? Math.round(l.closedDaysTotal / l.closedWithDates * 10) / 10 : null; return {
      kpis: [
        [tx('Διερευνήσεις εξάρσεων', 'Outbreak investigations'), l.investigations ?? 0, tx(`${l.active ?? 0} ενεργές`, `${l.active ?? 0} active`), l.active ? 'warning' : ''],
        [tx('Ολοκληρωμένες', 'Closed'), l.closed ?? 0, averageDays == null ? tx('Χωρίς χρόνο ολοκλήρωσης', 'No closing time yet') : tx(`μέσος χρόνος ${String(averageDays).replace('.', ',')} ημέρες`, `average ${averageDays} days to close`)],
        [tx('Ενεργές συρροές', 'Active clusters'), l.clusters ?? 0, tx('ανιχνευμένες από την επιτήρηση', 'detected by surveillance'), l.clusters ? 'danger' : '', 'now'],
      ],
      charts: [
        { type: 'trend', wide: true, title: tx('Νέες διερευνήσεις ανά μήνα', 'New investigations by month'), subtitle: tx('Έναρξη διερεύνησης ανά μήνα.', 'Investigations opened per month.'), points: l.monthly || [] },
        { type: 'bars', title: tx('Ανά μικροοργανισμό', 'By organism'), subtitle: tx('Μικροοργανισμός κάθε διερεύνησης.', 'Organism of each investigation.'), rows: l.byOrganism || [] },
        { type: 'donut', title: tx('Κατάσταση', 'Status'), subtitle: tx('Πρόχειρες, ενεργές, κλειστές.', 'Draft, active, closed.'), rows: (l.byStatus || []).map(([key, n]: MetricRow) => [INVESTIGATION_STATUS[key] ? INVESTIGATION_STATUS[key][en ? 1 : 0] : label(key), n]), center: tx('διερευνήσεις', 'investigations') },
      ],
    } }
    case 'qualityfood': return qualityFoodSection(d.qualityFood || {}, tx)
    default: return null
  }
}

// Incident categories (the record's key) named, and grouped by the group of the ΟΔΙΠΥ form; a category of the hospital's
// own list is a complaint or «Άλλες».
export function incidentGroupLabel(key: string | null | undefined, en = false) {
  if (!key || key === '—') return en ? 'No category' : 'Χωρίς κατηγορία'
  const group = odipyGroupOf(key)
  if (group) return en ? group.en : group.el
  return categoryKind(key) === 'complaint' ? (en ? 'Complaints' : 'Παράπονα') : (en ? 'Other' : 'Άλλες')
}
export function incidentCategoryRows(rows: MetricRow[] = [], en = false) {
  const out = new Map<string, number>()
  for (const [key, n] of rows || []) {
    const name = !key || key === '—' ? (en ? 'No category' : 'Χωρίς κατηγορία') : incidentCategoryLabel(key, [], en ? 'en' : 'el').replace(/^[^·]*·\s*/, '') || key
    out.set(name, (out.get(name) || 0) + (Number(n) || 0))
  }
  return [...out].sort((a, b) => b[1] - a[1])
}
