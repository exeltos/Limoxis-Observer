import { describe, expect, it } from 'vitest'
import { buildSectionModel } from '../src/features/analysis/analysisDomains'
import { mergeDomainMetrics } from '../src/features/analysis/analysisDomainMerge'
import { readSource } from './helpers/readSource'

const tx = (el) => el
const read = path => readSource(new URL(`../${path}`, import.meta.url))
const snapshot = {
  microbiology: { totalPositive: 10, totalCritical: 2, resistance: [['MDR', 3], ['XDR', 1]], monthly: [['2026-01', 1], ['2026-03', 2]], byDepartment: [['ΜΕΘ', 4]], departmentCount: 6 },
  domains: {
    surveillance: { total: 6, active: 5, closed: 1, haiConfirmed: 2, haiProbable: 1, byCaseStatus: [['confirmed', 2], ['suspected', 1]], byHaiType: [['bloodstreamInfection', 2]], byDepartment: [['ΜΕΘ', 5]], monthly: [['2026-09', 6]], isolationActive: 1, isolationReviewOverdue: 1, devicesActive: 1 },
    handHygiene: { sessions: 2, observations: 20, compliant: 15, byDepartment: [['ΜΕΘ', 10, 8]], byCategory: [], monthly: [['2026-09', 20, 15]] },
    bundles: { assessments: 2, averageScore: 75, byBundle: [['CLABSI', 2, 75]], byDepartment: [] },
    waste: { records: 1, totalKg: 100, patientDays: 200, byDepartment: [] },
    quality: { incidents: 3, openIncidents: 1, harm: 0, bySeverity: [['high', 1]], byStatus: [], capaOpen: 2, capaOverdue: 1 },
    controls: { executions: 4, completed: 4, withFinding: 1, overdueAssignments: 0, byDepartment: [] },
    antimicrobial: { total: 3, active: 2, pending: 1, byAgent: [['Colistin', 2]], byApproval: [['pending', 1]] },
  },
}

describe('Analysis section model', () => {
  it('computes hand hygiene compliance as a rate, not a record count', () => {
    const model = buildSectionModel('prevention', snapshot, tx)
    // Bundles with no assessment drop out of the figures: hand hygiene comes first.
    expect(model.kpis[0][1]).toBe('75%')
    // One band everywhere (ιδιοκτήτης 16/11/2026): 75% against a target of 90% is more than 10 points below, so red.
    expect(model.kpis[0][3]).toBe('danger')
    expect(buildSectionModel('prevention', snapshot, tx, undefined, { targets: { bundles: 80 } }).kpis[0][3]).toBe('warning')
    // The rate with the opportunities it rests on.
    expect(model.charts.find(chart => chart.title === 'Υγιεινή χεριών ανά τμήμα').rows).toEqual([['ΜΕΘ', 80, '10']])
  })

  it('shows the infection rates per 1,000 patient and device days, with few data under 50 days', () => {
    const rates = { haiRate: 1.25, indicatorMetrics: { clabsi_episodes: 5, cvc_device_days: 35, vap_episodes: 2, ventilator_device_days: 400, cauti_events: 0, urinary_catheter_days: 0 } }
    const rows = buildSectionModel('surveillance', snapshot, tx, undefined, { rates }).kpis.slice(0, 4)
    expect(rows.map(row => row[1])).toEqual([1.25, 142.9, 5, '—'])
    expect(rows[1][2]).toContain('λίγα δεδομένα')
    expect(rows[1][3]).toBe('')
    expect(rows[2][2]).not.toContain('λίγα δεδομένα')
    expect(rows[2][3]).toBe('warning')
    // The demo's metric names give the same rates.
    const demo = buildSectionModel('surveillance', snapshot, tx, undefined, { rates: { indicatorMetrics: { clabsi_events: 1, central_line_days: 100, patient_days: 1000 } } }).kpis.slice(0, 2)
    expect(demo.map(row => row[1])).toEqual([2, 10])
  })

  it('adds the WHO and European indicators from the period metrics: consumption, all-or-none bundles, hand rub, incidence', () => {
    const indicatorMetrics = { patient_days: 2000, antibiotic_ddd_total: 1300, aware_access_ddd_total: 650, bundle_executions: 40, bundle_all_or_none_pass: 30, abhr_litres: 50, cdiff_patients: 2, mrsa_bsi_patients: 0, cre_patients: 1, amr_tested_saureus: 0, amr_tested_klebsiella: 12 }
    const options = { rates: { indicatorMetrics } }
    const abx = buildSectionModel('antimicrobials', snapshot, tx, undefined, options).kpis
    expect(abx.slice(0, 2).map(row => row[1])).toEqual([65, '50%'])
    expect(abx[1][3]).toBe('warning')
    const prevention = buildSectionModel('prevention', snapshot, tx, undefined, options).kpis
    expect(prevention.find(row => row[0] === 'Πλήρης τήρηση δεσμών')[1]).toBe('75%')
    expect(prevention.find(row => row[0] === 'Αλκοολούχο αντισηπτικό')[1]).toBe(25)
    const lab = buildSectionModel('laboratory', snapshot, tx, undefined, options).kpis
    expect(lab.find(row => row[0] === 'Λοιμώξεις C. difficile')[1]).toBe(10)
    // No S. aureus susceptibility test: «0 MRSA» would read as «none», so it is not shown.
    expect(lab.find(row => row[0] === 'Βακτηριαιμίες MRSA')[1]).toBe('—')
    expect(lab.find(row => row[0] === 'Εντεροβακτηριακά ανθεκτικά στις καρβαπενέμες')[1]).toBe(5)
  })

  it('shows confirmed HAI, isolations and translated classification labels', () => {
    const model = buildSectionModel('surveillance', snapshot, tx)
    // No patient or device days: the four rates read «—» (hidden), the counts follow.
    expect(model.kpis.map(row => row[1])).toEqual(['—', '—', '—', '—', 6, 2, 1, 1])
    const overview = buildSectionModel('overview', snapshot, tx)
    expect(overview.charts.find(chart => chart.type === 'donut').rows).toEqual([['Επιβεβαιωμένη', 2], ['Υπό διερεύνηση', 1]])
    // The infection-type bars repeated the totals of the department × type table: left out.
    expect(model.charts.some(chart => chart.title === 'Τύπος λοίμωξης (ΛΣΦΥ)')).toBe(false)
  })

  it('returns null when the section metrics are not available', () => {
    expect(buildSectionModel('surveillance', { microbiology: {} }, tx)).toBeNull()
  })

  it('merges hospitals by summing counts and weighting bundle averages', () => {
    const merged = mergeDomainMetrics([
      { bundles: { assessments: 1, averageScore: 100, byBundle: [['CLABSI', 1, 100]], byDepartment: [] }, surveillance: { total: 2, byDepartment: [['ΜΕΘ', 2]] } },
      { bundles: { assessments: 3, averageScore: 60, byBundle: [['CLABSI', 3, 60]], byDepartment: [] }, surveillance: { total: 1, byDepartment: [['ΜΕΘ', 1]] } },
    ])
    expect(merged.bundles.averageScore).toBe(70)
    expect(merged.surveillance.total).toBe(3)
    expect(merged.surveillance.byDepartment).toEqual([['ΜΕΘ', 3]])
  })

  it('excludes cancelled and voided surveillance in the production metrics', () => {
    const sql = read('supabase/migrations/20260925140000_analysis_domain_metrics.sql')
    expect(sql).toContain("s.voided_at is null and coalesce(s.status,'') <> 'cancelled'")
    expect(sql).toContain("array['hospital_admin','infection_control_lead']")
  })
})

describe('Workforce, training and governance sections', () => {
  const snap = { microbiology: {}, domains: {
    workforce: { activeEmployees: 10, vaccinatedEmployees: 8, byVaccine: [['Influenza', 8]], visits: 3, byVisitType: [['periodic', 3]], followUpsDue: 1, byDepartment: [] },
    training: { assignments: 4, completed: 3, overdue: 1, averageScore: 90, byDepartment: [['ΜΕΘ', 2, 1]] },
    governance: { documents: 5, published: 3, reviewOverdue: 1, byType: [['policy', 2]], byStatus: [], committees: 2, meetings: 4, minutesFinalized: 2, minutesPending: 1 },
  } }
  it('reports vaccination coverage and hides it without health permission', () => {
    expect(buildSectionModel('occupational', snap, tx).kpis[1][1]).toBe('8 (80%)')
    // Today's counts are marked so a comparison of two periods leaves them out; one visit type draws no donut.
    expect(buildSectionModel('occupational', snap, tx).kpis.map(row => row[4] === 'now')).toEqual([true, true, false, true])
    expect(buildSectionModel('occupational', snap, tx).charts.some(chart => chart.type === 'donut')).toBe(false)
    const restricted = { ...snap, domains: { ...snap.domains, workforce: { ...snap.domains.workforce, vaccinatedEmployees: null } } }
    expect(buildSectionModel('occupational', restricted, tx).kpis[1][1]).toBe('—')
  })
  it('reports training completion and pending minutes', () => {
    expect(buildSectionModel('training', snap, tx).kpis[0][1]).toBe('75%')
    expect(buildSectionModel('training', snap, tx).charts[0].rows).toEqual([['ΜΕΘ', 50, '1/2']])
    expect(buildSectionModel('governance', snap, tx).kpis[3][1]).toBe(1)
  })
  it('keeps occupational health aggregated and permission-gated in the database', () => {
    const sql = read('supabase/migrations/20260925160000_analysis_people_metrics.sql')
    expect(sql).toContain("public.current_user_has_capability(p_organization_id,'view_occupational_health')")
    expect(sql).toContain("'vaccinatedEmployees',case when can_health then")
  })
})

describe('Platform Owner inside a hospital and LIRA composer', () => {
  it('shows the full hospital dashboard to the Platform Owner inside a hospital', () => {
    const dashboard = read('src/features/dashboard/DashboardPage.jsx')
    expect(dashboard).toContain('actualRole===ROLES.PLATFORM_OWNER&&tenant')
  })
  it('keeps the LIRA chat input free of the generic textarea expander', () => {
    expect(read('src/features/lira/LiraAssistantLauncher.jsx')).toContain('data-limoxis-no-expand="true"')
  })
})

describe('add-on analysis sections', () => {
  const tx = (el) => el
  it('derives PPS prevalence and trend from the surveys', async () => {
    const { buildPpsMetrics } = await import('../src/features/analysis/analysisAddonMetrics')
    const { buildSectionModel } = await import('../src/features/analysis/analysisDomains')
    const pps = buildPpsMetrics([
      { surveyDate: '2026-03-14', patientsTotal: 100, patientsWithHai: 10, patientsOnAntibiotics: 40 },
      { surveyDate: '2026-06-13', patientsTotal: 100, patientsWithHai: 8, patientsOnAntibiotics: 38 },
    ], {})
    const model = buildSectionModel('pps', { domains: { pps } }, tx, key => key)
    expect(model.kpis[0][1]).toBe('8%')
    expect((model.charts[0] as { points?: unknown }).points).toEqual([['2026-03', 10], ['2026-06', 8]])
  })
  it('summarizes LIRA investigations with average closing time', async () => {
    const { buildLiraMetrics } = await import('../src/features/analysis/analysisAddonMetrics')
    const { buildSectionModel } = await import('../src/features/analysis/analysisDomains')
    const lira = buildLiraMetrics([
      { status: 'closed', organism: 'KPC', created_at: '2026-05-01T00:00:00Z', closed_at: '2026-05-11T00:00:00Z' },
      { status: 'active', organism: 'KPC', created_at: '2026-06-01T00:00:00Z' },
    ], {}, 2)
    const model = buildSectionModel('lira', { domains: { lira } }, tx, key => key)
    expect(model.kpis[0].slice(1, 3)).toEqual([2, '1 ενεργές'])
    expect(model.kpis[1][2]).toContain('10')
    expect(model.kpis[2][1]).toBe(2)
  })
})

describe('Overdue follow-ups', () => {
  it('counts each employee once, by the latest visit', async () => {
    const { overdueFollowUps } = await import('../src/features/analysis/analysisDomains')
    const visits = [{ employeeId: 'a', date: '2026-01-10', followUpDate: '2026-03-01' }, { employeeId: 'a', date: '2026-04-01', followUpDate: '2027-04-01' }, { employeeId: 'b', date: '2026-02-01', followUpDate: '2026-05-01' }, { employeeId: 'b', date: '2026-01-01', followUpDate: '2026-02-01' }]
    expect(overdueFollowUps(visits, '2026-11-02')).toBe(1)
  })
})

describe('Antimicrobials section', () => {
  it('says nothing is recorded instead of empty charts, and adds the pharmacy consumption when there is some', async () => {
    const { buildSectionModel: build } = await import('../src/features/analysis/analysisDomains')
    const say = (el) => el
    const empty = build('antimicrobials', { domains: { antimicrobial: { total: 0 } } }, say)
    expect(empty.charts.map(chart => chart.type)).toEqual(['note'])
    const used = build('antimicrobials', { domains: { antimicrobial: { total: 3, byApproval: [['approved', 2], ['pending', 1]] }, consumption: { ddd: 500, accessDdd: 300, patientDays: 1000 } } }, say)
    expect(used.kpis.find(row => row[0] === 'Κατανάλωση αντιβιοτικών')[1]).toBe(50)
    expect(used.kpis.find(row => row[0] === 'Αντιβιοτικά πρώτης επιλογής')[1]).toBe('60%')
    expect(used.charts.some(chart => chart.title === 'Συχνότερες ουσίες')).toBe(false)
  })
})
