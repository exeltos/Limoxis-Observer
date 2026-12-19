import { describe, expect, it, vi } from 'vitest'
import { controlRanking, delta, executiveKpis, filtersToQuery, parseFilters, periodRange, previousRange, redFlags, shiftMonths, trainingNotComparable, visibleFor, withDeltas } from '../src/features/executive/executiveModel'
import type { RedFlag } from '../src/features/executive/executiveModel'
import { readSource } from './helpers/readSource'

vi.mock('../src/core/supabase/client', () => ({ supabase: null }))
vi.mock('../src/features/platform/platformService', () => ({ loadAnalysisSections: () => { throw new Error('not in tests') } }))

const today = new Date(2026, 9, 19)

describe('executive dashboard periods', () => {
  it('computes each preset up to today', () => {
    expect(periodRange({ period: 'month' }, today)).toEqual({ from: '2026-10-01', to: '2026-10-19' })
    expect(periodRange({ period: '3m' }, today)).toEqual({ from: '2026-08-01', to: '2026-10-19' })
    expect(periodRange({ period: '6m' }, today)).toEqual({ from: '2026-05-01', to: '2026-10-19' })
    expect(periodRange({ period: '12m' }, today)).toEqual({ from: '2025-11-01', to: '2026-10-19' })
    expect(periodRange({ period: 'year' }, today)).toEqual({ from: '2026-01-01', to: '2026-10-19' })
    expect(periodRange({ period: 'custom', from: '2026-03-10', to: '2026-02-01' }, today)).toEqual({ from: '2026-02-01', to: '2026-03-10' })
    expect(periodRange({ period: 'nonsense' }, today)).toEqual({ from: '2026-01-01', to: '2026-10-19' })
  })
  it('compares with the same calendar span before, or the same number of days for custom dates', () => {
    expect(previousRange({ from: '2026-10-01', to: '2026-10-19' }, 'month')).toEqual({ from: '2026-09-01', to: '2026-09-19' })
    expect(previousRange({ from: '2026-08-01', to: '2026-10-19' }, '3m')).toEqual({ from: '2026-05-01', to: '2026-07-19' })
    expect(previousRange({ from: '2026-01-01', to: '2026-10-19' }, 'year')).toEqual({ from: '2025-01-01', to: '2025-10-19' })
    expect(previousRange({ from: '2026-03-01', to: '2026-03-10' }, 'custom')).toEqual({ from: '2026-02-19', to: '2026-02-28' })
    expect(shiftMonths('2026-03-31', 1)).toBe('2026-02-28')
  })
  it('keeps the filters in the URL query, defaults left out', () => {
    expect(filtersToQuery({ period: 'year', department: '', compare: true })).toBe('')
    expect(filtersToQuery({ period: '3m', department: '', compare: true })).toBe('?period=3m')
    expect(parseFilters('', { period: 'custom', from: '2026-04-01', to: '2026-06-30' })).toEqual({ period: 'custom', from: '2026-04-01', to: '2026-06-30', department: '', compare: true })
    const query = filtersToQuery({ period: 'custom', from: '2026-01-01', to: '2026-02-01', department: 'd1', compare: false })
    expect(parseFilters(query)).toEqual({ period: 'custom', from: '2026-01-01', to: '2026-02-01', department: 'd1', compare: false })
    expect(parseFilters('?period=year&from=2026-01-01')).toEqual({ period: 'year', from: '', to: '', department: '', compare: true })
  })
})

const snapshot = {
  domains: {
    surveillance: { total: 20, active: 4, haiConfirmed: 2, isolationReviewOverdue: 1 },
    handHygiene: { observations: 100, compliant: 72 },
    bundles: { assessments: 5, averageScore: 93 },
    controls: { executions: 200, completed: 190, overdueAssignments: 0, byDepartment: [['ΜΕΘ', 50, 5], ['ΤΕΠ', 40, 0], ['Παθολογική', 30, 9], ['Μικρό', 2, 2]] },
    quality: { incidents: 6, openIncidents: 3, bySeverity: [['critical', 1], ['low', 5]], capaOpen: 4, capaOverdue: 2 },
    training: { assignments: 50, completed: 40, overdue: 6 },
    workforce: { activeEmployees: 417 },
    governance: { committees: 5, reviewOverdue: 3, minutesPending: 0 },
    qualityFood: { certificatesExpired: 0, certificatesExpiring: 2, thermalOut: 1, thermalMeasured: 40, receiptsOut: 0, receipts: 10 },
  },
  microbiology: { totalPositive: 30, resistance: [['MDR', 4], ['XDR', 1], ['S', 25]] },
  clusters: [{ organism: 'K. pneumoniae' }],
}
const byId = items => Object.fromEntries(items.map(item => [item.id, item]))

describe('executive dashboard measures', () => {
  it('builds values and traffic lights', () => {
    const k = byId(executiveKpis(snapshot, { openDecisions: 69, overdueDecisions: 0 }))
    expect(k.mdro.value).toBe(5)
    expect(k.handHygiene).toMatchObject({ value: 72, tone: 'warning' })
    expect(k.bundles.tone).toBe('good')
    // Without a target the status is «no target»; the alert level stays for «what needs attention».
    expect(k.incidents).toMatchObject({ tone: 'neutral', alert: 'danger', status: 'noTarget' })
    expect(k.capaOverdue).toMatchObject({ value: 2, tone: 'warning' })
    expect(k.training).toMatchObject({ value: 80, tone: 'warning' })
    expect(k.temperature).toMatchObject({ value: 1, tone: 'neutral', alert: 'warning', status: 'noTarget' })
    expect(k.decisions).toMatchObject({ value: 69, status: 'noTarget' })
    expect(k.staff).toBeUndefined()
    expect(executiveKpis({}, null).find(item => item.id === 'handHygiene')).toMatchObject({ value: null, tone: 'neutral', status: 'missing' })
  })
  it('says when HAI are not classified at all instead of a reassuring 0', () => {
    const k = byId(executiveKpis({ domains: { surveillance: { total: 464, haiConfirmed: 0, byCaseStatus: [] } } }))
    expect(k.hai).toMatchObject({ value: null, status: 'missing' })
    expect(k.hai.missing[0]).toBe('Δεν γίνεται ταξινόμηση')
    expect(byId(executiveKpis({ domains: { surveillance: { total: 10, haiConfirmed: 0, byCaseStatus: [['ruled_out', 3]] } } })).hai.value).toBe(0)
  })
  it('computes the change against the previous period, never for the counts of today', () => {
    expect(delta(72, 80, 'up')).toEqual({ diff: -8, change: -10, trend: 'down', good: false, previous: 80 })
    expect(delta(2, 4, 'down')).toMatchObject({ trend: 'down', good: true, change: -50 })
    expect(delta(3, 0, 'down')).toMatchObject({ diff: 3, change: null, good: false })
    expect(delta(5, 5)).toMatchObject({ trend: 'flat', good: null })
    expect(delta(null, 5)).toBeNull()
    const previous = executiveKpis({ ...snapshot, domains: { ...snapshot.domains, handHygiene: { observations: 100, compliant: 80 } } })
    const k = byId(withDeltas(executiveKpis(snapshot), previous))
    expect(k.handHygiene.delta).toMatchObject({ diff: -8, good: false })
    expect(k.capaOverdue.delta).toBeNull()
    expect(byId(withDeltas(executiveKpis(snapshot), null)).hai.delta).toBeNull()
  })
  it('hides the measures of modules that are off', () => {
    const ids = visibleFor(executiveKpis(snapshot), module => module !== 'kitchen' && module !== 'prevention').map(item => item.id)
    expect(ids).not.toContain('temperature')
    expect(ids).not.toContain('handHygiene')
    expect(ids).toContain('certificates')
  })
  it('ranks departments by finding rate, leaving out the ones with few executions', () => {
    const { best, worst } = controlRanking(snapshot.domains.controls.byDepartment)
    expect(best.map(row => row.name)).toEqual(['ΤΕΠ', 'ΜΕΘ', 'Παθολογική'])
    expect(best[1].rate).toBe(10)
    expect(worst).toEqual([])
    const many = controlRanking(Array.from({ length: 12 }, (_, i) => [`T${i}`, 10, i]))
    expect(many.best.map(row => row.name)).toEqual(['T0', 'T1', 'T2', 'T3', 'T4'])
    expect(many.worst.map(row => row.name)).toEqual(['T11', 'T10', 'T9', 'T8', 'T7'])
  })
  it('lists what needs attention, the most serious first, only for modules that are on', () => {
    const flags = redFlags(executiveKpis(snapshot, { openDecisions: 1, overdueDecisions: 0 }), snapshot)
    const ids = flags.map(flag => flag.id)
    expect(ids).toEqual(expect.arrayContaining(['incidents', 'mdro', 'clusters', 'handHygiene', 'capaOverdue', 'isolationReviews', 'documentReviews', 'trainingOverdue']))
    expect(ids).not.toContain('bundles')
    expect(ids).not.toContain('minutesPending')
    expect(flags.findIndex(flag => flag.severity === 'warning')).toBeGreaterThan((flags as RedFlag[] & { findLastIndex(predicate: (flag: RedFlag) => boolean): number }).findLastIndex(flag => flag.severity === 'danger'))
    expect(flags.find(flag => flag.id === 'handHygiene').text).toEqual(['Συμμόρφωση στην υγιεινή χεριών: 72%', 'Hand hygiene compliance: 72%'])
    expect(redFlags(executiveKpis(snapshot), snapshot, module => module !== 'laboratory' && module !== 'surveillance').map(flag => flag.id)).not.toContain('clusters')
  })
})

describe('executive dashboard reads', () => {
  it('keeps one load per organization, period and department for a short while', async () => {
    const { loadExecutiveParts, clearExecutiveCache, CACHE_TTL_MS } = await import('../src/features/executive/executiveService')
    clearExecutiveCache()
    const loader = vi.fn(() => ({ domains: Promise.resolve({}) }))
    const args = { organizationId: 'o', from: '2026-01-01', to: '2026-02-01', departmentId: '' }
    const first = loadExecutiveParts(args, { now: 0, loader })
    expect(loadExecutiveParts(args, { now: 1000, loader })).toBe(first)
    loadExecutiveParts({ ...args, departmentId: 'd' }, { now: 1000, loader })
    loadExecutiveParts(args, { now: CACHE_TTL_MS + 1, loader })
    expect(loader).toHaveBeenCalledTimes(3)
    const failing = vi.fn(() => ({ domains: Promise.reject(new Error('x')) }))
    const broken = loadExecutiveParts({ ...args, organizationId: 'b' }, { now: 0, loader: failing })
    await broken.domains.catch(() => {})
    await Promise.resolve()
    loadExecutiveParts({ ...args, organizationId: 'b' }, { now: 1, loader: failing })
    expect(failing).toHaveBeenCalledTimes(2)
  })
  it('lets the Director into Analysis, and grants the analysis RPCs to the director role', () => {
    const page = readSource('src/features/analysis/AnalysisPage.jsx')
    expect(page).toContain('ROLES.HOSPITAL_DIRECTOR,ROLES.DEMO] as (string|null)[]).includes(role)')
    const sql = readSource('supabase/migrations/20261128400000_executive_director_analysis_access.sql')
    for (const fn of ['analysis_domain_metrics', 'analysis_people_metrics', 'analysis_quality_food_metrics', 'analysis_crosstab_metrics', 'platform_report_summary', 'detect_organism_clusters']) expect(sql).toContain(fn)
    expect(sql).toContain("raise exception '%: role array not found exactly once (%)'")
    expect((sql.match(/'doctor_reviewer','hospital_director'\]::public\.app_role\[\]/g) || []).length).toBe(2)
  })
})

describe('comparison only where it means something (ιδιοκτήτης 16/11/2026)', () => {
  it('does not compare training with a history that has no pending items, and never compares a point-in-time count', () => {
    const now = [{ id: 'training', value: 40, better: 'up' }, { id: 'incidents', value: 7, better: 'down', pointInTime: true }, { id: 'hai', value: 3, better: 'down' }] as never
    const before = [{ id: 'training', value: 100 }, { id: 'incidents', value: 2 }, { id: 'hai', value: 5 }] as never
    const note = trainingNotComparable({ domains: { training: { assignments: 50, completed: 50 } } } as never)
    const [training, incidents, hai] = withDeltas(now, before, note)
    expect(training.delta).toBeNull()
    expect(training.compareNote?.[0]).toBe('το ιστορικό δεν έχει εκκρεμότητες')
    expect(incidents.delta).toBeNull()
    expect(hai.delta).not.toBeNull()
    expect(trainingNotComparable({ domains: { training: { assignments: 50, completed: 30 } } } as never)).toEqual({})
    expect(trainingNotComparable(null)).toEqual({})
  })
})

describe('open incidents are today\'s, whenever they happened (Codex #658)', () => {
  it('uses the current open count and marks it «σήμερα»; without it, keeps the period figure and its comparison', () => {
    const find = (quality: Record<string, number>) => executiveKpis({ domains: { quality } } as never).find((k) => k.id === 'incidents')!
    expect(find({ openIncidents: 0, openIncidentsNow: 4 })).toMatchObject({ value: 4, pointInTime: true })
    expect(find({ openIncidents: 2 })).toMatchObject({ value: 2, pointInTime: false })
  })
})

describe('Σύνοψη: what is today\'s and what compares (ιδιοκτήτης 16/11/2026)', () => {
  it('keeps training with today\'s state and explains the abbreviations', () => {
    const k = executiveKpis({ domains: { training: { assignments: 10, completed: 10, overdue: 0, dueNow: 200, completedDueNow: 150, overdueNow: 50 }, surveillance: { haiConfirmed: 3 } }, microbiology: { totalPositive: 4, mdrPatients: 2 } } as never)
    const byKey = Object.fromEntries(k.map((item) => [item.id, item]))
    // Everything due by today, whenever assigned (Codex #659): not the period's cohort, which can read 100%.
    expect(byKey.training).toMatchObject({ pointInTime: true, value: 75 })
    expect(byKey.training.hint?.[0]).toBe('50 εκπρόθεσμες · 200 με προθεσμία έως σήμερα')
    const local = executiveKpis({ domains: { training: { assignments: 10, completed: 5 } } } as never).find((item) => item.id === 'training')
    expect(local).toMatchObject({ pointInTime: false, value: 50 })
    expect(byKey.hai.note?.[0]).toBe('Λοιμώξεις σχετιζόμενες με τη φροντίδα υγείας, επιβεβαιωμένες')
    expect(byKey.mdro.label[0]).toBe('Ασθενείς με πολυανθεκτικό μικρόβιο')
    expect(byKey.mdro.hint?.[0]).not.toMatch(/MDR/)
  })
})

describe('Β: one definition and the measures the hospital records (ιδιοκτήτης 16/11/2026)', () => {
  it('adds hospital-acquired bacteremias only where the figures carry them, with a comparison', () => {
    const now = executiveKpis({ domains: { surveillance: { total: 40, hospitalBacteremia: 13 } } } as never)
    const before = executiveKpis({ domains: { surveillance: { total: 30, hospitalBacteremia: 8 } } } as never)
    const row = withDeltas(now, before).find((item) => item.id === 'bacteremia')
    expect(row).toMatchObject({ value: 13, label: ['Νοσοκομειακές βακτηριαιμίες', 'Hospital-acquired bacteremias'] })
    expect(row?.delta).toMatchObject({ diff: 5, good: false, previous: 8 })
    expect(executiveKpis({ domains: { surveillance: { total: 40 } } } as never).some((item) => item.id === 'bacteremia')).toBe(false)
  })

  it('a «Status today» card opens its own sub-tab, not the first one of «Organization»', async () => {
    const { INDICATOR_TABS } = await import('../src/features/analysis/analysisPageModel')
    const organisation = (INDICATOR_TABS as unknown as [string, string, string, unknown, string[]][]).find(([id]) => id === 'organisation')?.[4] || []
    for (const item of executiveKpis({} as never).filter((row) => row.pointInTime && row.id !== 'overdueControls')) expect(organisation).toContain(item.tab)
    expect(readSource('src/features/executive/ExecutiveDashboardPage.tsx')).toContain('window.scrollTo?.(0,0);setSubSection(tab);navigate(')
    expect(JSON.stringify(executiveKpis({} as never).find((row) => row.id === 'certificates')?.label)).toContain('προμηθευτών')
  })

  it('the Division Director’s department page opens each screen on that department', () => {
    const home = readSource('src/features/division/DivisionHome.tsx')
    expect(home).toContain('`/employees${named}`')
    expect(home).toContain('`/registers${named}`')
    expect(home).toContain('`/controls${named}`')
    expect(home).toContain("navigate(to, { state: trainingState })")
    expect(home).toContain('in Training you can also create a department training.')
    expect(readSource('src/features/employees/EmployeesPage.tsx')).toContain("const [linkDepartment]=useState(")
    expect(readSource('src/features/registers/RegistersPage.tsx')).toContain('startDepartment={overseer ? startDepartment : null}')
  })

  it('the Director first sees only the documents in force', () => {
    const page = readSource('src/features/documents/DocumentsPage.tsx')
    expect(page).toContain("['hospital_director','division_director'].includes(String(isRolePreview?role:(actualRole||role)))?'inForce':'current'")
    expect(page).toContain("status==='inForce'?['published','approved'].includes(x?.status)")
    expect(page).toContain("subtitle={permissionRole==='division_director'?(en?'The documents of the departments in your division")
    expect(readSource('src/features/documents/DepartmentReadsView.tsx')).toContain("subtitle={division ? (en ? 'Who in the departments of your division")
    expect(readSource('src/features/documents/DocumentAcknowledgementsPage.tsx')).toContain('division={permissionRole === ROLES.DIVISION_DIRECTOR}')
  })

  it('the administrator home opens each list already filtered to what it counted', async () => {
    const { inPeriod, periodFromSearch, periodRangeText } = await import('../src/features/surveillance/surveillanceOptions')
    const period = periodFromSearch('?from=2026-12-01&to=2026-12-31')
    expect(period).toBe('range:2026-12-01:2026-12-31')
    expect(periodRangeText(period)).toBe('01/12/2026 – 31/12/2026')
    expect(inPeriod('2026-12-05T08:00:00Z', period)).toBe(true)
    expect(inPeriod('2026-11-30T21:30:00Z', period)).toBe(false)
    expect(periodFromSearch('?from=x&to=2026-12-31')).toBeNull()
    const { matchesLabScope, LAB_RESULT_SCOPES } = await import('../src/features/laboratory/sampleReviewModel')
    expect(matchesLabScope({ result: 'positive', subjectType: 'environment' } as never, LAB_RESULT_SCOPES.POSITIVE_PATIENTS)).toBe(false)
    expect(matchesLabScope({ result: 'positive', subjectType: 'patient' } as never, LAB_RESULT_SCOPES.POSITIVE_PATIENTS)).toBe(true)
    const tiles = readSource('src/features/dashboard/homePeriodTiles.tsx')
    expect(tiles).toContain('`/laboratory?positive=1&from=${o.from}&to=${o.to}`')
    expect(tiles).toContain('`/surveillance?tab=episodes&from=${o.from}&to=${o.to}`')
    const home = readSource('src/features/dashboard/adminHomeModel.ts')
    expect(home).toContain("'/quality?tab=actions&quick=overdue'")
    expect(home).toContain("'/quality/suppliers/renewals'")
    expect(home).toContain("'/quality?tab=incidents&quick=severe'")
    expect(readSource('src/features/dashboard/hospitalMatrixModel.ts')).toContain("certificates: '/calendar?view=list&scope=expired&filter=expiries'")
    const { isSevereOpen } = await import('../src/features/quality/qualityRegister')
    expect(isSevereOpen({ severity: 'high', stage: 'investigation', status: 'open' } as never)).toBe(true)
    expect(isSevereOpen({ severity: 'high', stage: 'closed', status: 'closed' } as never)).toBe(false)
  })
})
