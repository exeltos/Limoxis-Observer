import { describe, expect, it } from 'vitest'
import { catheterShare, censusCounts, countedEvents, firstWorkingDays, missingCensusMonths, rateRows, sameEventAs, scheduledOn, type DialysisCensus, type DialysisEvent, type DialysisPatient } from '../src/features/dialysis/dialysisModel'
import { dialysisDemoState } from '../src/features/dialysis/dialysisDemoData'
import { dialysisDepartmentCapabilities } from '../src/core/permissions/dialysisDepartment'
import { CAPABILITIES } from '../src/core/permissions/capabilityCatalogue'
import { ROLES } from '../src/core/permissions/systemRoleMatrix'
import { inpatientLabel } from '../src/features/dialysis/DialysisViews'
import { suggestedDialysisUnit } from '../src/features/dialysis/dialysisService'
import { readSource } from './helpers/readSource'

const event = (id: string, eventDate: string, extra: Partial<DialysisEvent> = {}): DialysisEvent => ({ id, dialysisPatientId: 'p1', eventDate, kind: 'positive_blood_culture', accessType: 'tunneled_cvc', bsiSource: 'access', accessSigns: [], status: 'confirmed', ...extra })
const census = (month: string, counts: Partial<DialysisCensus>): DialysisCensus => ({ id: month, month, censusDate: month, avf: 0, avg: 0, tunneled_cvc: 0, nontunneled_cvc: 0, other: 0, ...counts })

describe('dialysis (NHSN Dialysis Event)', () => {
  it('counts a positive blood culture again only after 21 days', () => {
    const rows = [event('a', '2026-11-01'), event('b', '2026-11-15'), event('c', '2026-11-22')]
    expect(countedEvents(rows).map(row => row.id)).toEqual(['a', 'c'])
    expect(sameEventAs(rows, rows[1])?.id).toBe('a')
    expect(sameEventAs(rows, rows[2])).toBeNull()
  })

  it('keeps patients and kinds apart, counts access signs every time, skips contamination and unconfirmed events', () => {
    const rows = [
      event('a', '2026-11-01'),
      event('b', '2026-11-03', { dialysisPatientId: 'p2' }),
      event('c', '2026-11-04', { kind: 'iv_antimicrobial', bsiSource: null }),
      event('d', '2026-11-05', { kind: 'access_signs', accessSigns: ['pus'] }),
      event('e', '2026-11-06', { kind: 'access_signs', accessSigns: ['redness'] }),
      event('f', '2026-11-30', { bsiSource: 'contamination' }),
      event('g', '2026-11-30', { dialysisPatientId: 'p3', status: 'suggested' }),
    ]
    expect(countedEvents(rows).map(row => row.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('gives rates per 100 patient-months from the monthly census, per access type', () => {
    const state = { census: [census('2026-10-01', { avf: 40, tunneled_cvc: 10 }), census('2026-11-01', { avf: 40, tunneled_cvc: 10 })], events: [event('a', '2026-10-10'), event('b', '2026-11-20', { bsiSource: 'other_site', accessType: 'avf' })] }
    const rows = rateRows(state, '2026-10-01', '2026-11-01')
    const all = rows.find(row => row.accessType === 'all')!
    expect(all.patientMonths).toBe(100)
    expect(all.counts).toEqual({ bsi: 2, accessBsi: 1, localAccess: 0, ivStart: 0 })
    expect(all.rates.bsi).toBe(2)
    expect(rows.find(row => row.accessType === 'tunneled_cvc')!.rates.bsi).toBe(5)
    expect(rows.find(row => row.accessType === 'avg')!.rates.bsi).toBeNull()
    expect(catheterShare({ avf: 40, tunneled_cvc: 10 })).toBe(20)
  })

  it('counts only the events of months that have a census', () => {
    const state = { census: [census('2026-11-01', { avf: 100 })], events: [event('a', '2026-11-10'), event('b', '2026-12-20')] }
    const all = rateRows(state, '2026-10-01', '2026-12-01').find(row => row.accessType === 'all')!
    expect(all.patientMonths).toBe(100)
    expect(all.counts.bsi).toBe(1)
    expect(all.rates.bsi).toBe(1)
    expect(missingCensusMonths(state.census, '2026-10-01', '2026-12-01')).toEqual(['2026-10-01', '2026-12-01'])
    expect(missingCensusMonths(state.census, '2026-12-01', '2027-01-01')).toEqual(['2026-12-01', '2027-01-01'])
  })

  it('keeps unit patients identifiable, recorded session details and the access of the collection day', () => {
    const service = readSource('src/features/dialysis/dialysisService.ts')
    expect(service).toContain("db.rpc('dialysis_patient_identities'")
    expect(service).not.toContain('patient:patients(')
    expect(service).toMatch(/update\(\{ status \}\)[^\n]*session_date', date\)/)
    const sql = readSource('supabase/migrations/20261231649700_dialysis_review_fixes.sql')
    expect(sql).toContain("private.current_user_dialysis_orgs('view')")
    expect(sql).toContain('a.placed_on <= v_date and (a.ended_on is null or a.ended_on > v_date)')
    expect(readSource('docs/sql/dialysis_module_owner.sql')).toContain("'custom', 'dialysis'")
  })

  it('takes the census in the first 2 working days and from the current accesses', () => {
    expect(firstWorkingDays('2026-11-01')).toEqual(['2026-11-02', '2026-11-03'])
    const state = dialysisDemoState('2026-12-07')
    const counts = censusCounts(state, '2026-12-07')
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(state.patients.filter(row => row.status === 'active').length)
    expect(counts.tunneled_cvc + counts.nontunneled_cvc).toBeGreaterThan(0)
  })

  it('places a patient on the days of their schedule', () => {
    const patient = { schedule: 'mwf', scheduleDays: [], startedOn: '2026-01-01', status: 'active' } as unknown as DialysisPatient
    expect(scheduledOn(patient, '2026-12-07')).toBe(true)
    expect(scheduledOn(patient, '2026-12-08')).toBe(false)
  })

  it('gives the dialysis department staff the capabilities the database gives them', () => {
    const scopes = [{ department: { is_dialysis: true, is_active: true } }]
    expect(dialysisDepartmentCapabilities(ROLES.DEPARTMENT_MANAGER, scopes)).toContain(CAPABILITIES.MANAGE_DIALYSIS)
    expect(dialysisDepartmentCapabilities(ROLES.DEPARTMENT_USER, scopes)).toEqual([CAPABILITIES.VIEW_DIALYSIS, CAPABILITIES.RECORD_DIALYSIS])
    expect(dialysisDepartmentCapabilities(ROLES.DEPARTMENT_USER, [{ department: { is_dialysis: true, is_active: false } }])).toEqual([])
    expect(dialysisDepartmentCapabilities(ROLES.LINK_NURSE, scopes)).toEqual([])
  })

  it('marks unit patients who are also admitted, from the database function only', () => {
    const state = dialysisDemoState('2026-12-08')
    const admitted = state.patients.filter(patient => patient.inpatient)
    expect(admitted).toHaveLength(1)
    expect(inpatientLabel(admitted[0], false)).toBe('Νοσηλεύεται · ΜΕΘ')
    expect(inpatientLabel(admitted[0], true)).toBe('Inpatient · ΜΕΘ')
    expect(inpatientLabel({ ...admitted[0], inpatient: { department: null, since: '2026-12-05' } }, false)).toBe('Νοσηλεύεται')
    expect(inpatientLabel({ ...admitted[0], inpatient: null }, false)).toBe('')
    expect(readSource('src/features/dialysis/dialysisService.ts')).toContain("rpc('dialysis_inpatients'")
    const sql = readSource('supabase/migrations/20261231649300_dialysis_inpatient_flag.sql')
    expect(sql).toContain("current_user_dialysis_orgs('view')")
    expect(sql).toContain("current_user_locked_module_orgs('{dialysis}'")
    expect(sql).toContain('revoke all on function public.dialysis_inpatients(uuid) from public, anon;')
    // Επισκέψεις της ίδιας της μονάδας γραμμένες ως νοσηλείες (π.χ. από το εργαστηριακό σύστημα) δεν είναι νοσηλεία.
    expect(readSource('supabase/migrations/20261231649400_dialysis_inpatient_other_ward.sql')).toContain('and not coalesce(ward.is_dialysis, false)')
  })

  it('suggests the hospital department that is the dialysis unit and lets the owner skip it', () => {
    const rows = [{ id: 'a', name: 'Παθολογική', isDialysis: false }, { id: 'b', name: 'Μονάδα Τεχνητού Νεφρού', isDialysis: false }]
    expect(suggestedDialysisUnit(rows)?.id).toBe('b')
    expect(suggestedDialysisUnit([...rows, { id: 'c', name: 'ΜΑΘ', isDialysis: true }])?.id).toBe('c')
    expect(suggestedDialysisUnit([{ id: 'a', name: 'Παθολογική', isDialysis: false }])).toBeNull()
    const choice = readSource('src/features/dialysis/DialysisUnitChoice.tsx')
    expect(choice).toContain('Αργότερα (δεν το ξέρω ακόμα)')
    expect(readSource('src/features/platform/OperatingProfileSection.tsx')).toContain("unit!==LATER")
    expect(readSource('src/features/dialysis/DialysisPage.tsx')).toContain("departments?.length === 0 && !unitLater")
  })

  it('adds the unit patients of the last 3 months with their existing record', () => {
    const sql = readSource('supabase/migrations/20261231649500_dialysis_unit_candidates.sql')
    expect(sql).toContain('d.is_dialysis')
    expect(sql).toContain("- 90")
    expect(sql).toContain("current_user_dialysis_orgs('record')")
    expect(sql).toContain('not exists (select 1 from public.dialysis_patients dp')
    const service = readSource('src/features/dialysis/dialysisService.ts')
    expect(service).toContain('p_patient_id: candidate.patientId')
  })

  it('keeps dialysis-unit records out of the Home inpatients and admissions today', () => {
    const sql = readSource('supabase/migrations/20261231649600_home_excludes_dialysis_unit.sql')
    expect(sql).toContain("dd.is_dialysis")
    expect(sql).toContain("department_home_period_overview(uuid,uuid[],date,date,date,date,text)")
    expect(sql).toContain("dashboard_metrics(uuid,uuid[])")
    expect(sql).toContain("raise exception")
  })
})


describe('role preview of a unit department', () => {
  it('gives a previewed dialysis or kitchen department its unit capabilities', () => {
    const context = readSource('src/core/tenant/TenantContext.tsx')
    expect(context).toContain("is_dialysis: rolePreview.departmentKind === 'dialysis'")
    expect(context).toContain('...dialysisDepartmentCapabilities(rolePreview.role, scopes)')
    const shell = readSource('src/app/AppShell.tsx')
    expect(shell).toContain("item?.is_dialysis?'dialysis':item?.is_kitchen?'kitchen':''")
    expect(readSource('src/features/management/departmentsService.ts')).toContain('is_kitchen,is_dialysis')
  })
})

describe('a dialysis unit department (owner, 08/12/2026)', () => {
  it('counts the day as the «Σήμερα» tab does', async () => {
    const { dayCounts, dayRows } = await import('../src/features/dialysis/dialysisModel')
    const state = dialysisDemoState()
    const date = state.sessions[0]?.sessionDate || '2026-12-01'
    const rows = dayRows(state, date)
    const counts = dayCounts(state, rows)
    expect(counts.sessions).toBe(rows.length)
    expect(counts.missed).toBe(rows.filter(row => row.session?.status === 'missed').length)
    expect(counts.suggested).toBe(state.events.filter(row => row.status === 'suggested').length)
  })

  it('hides the ward «Ασθενείς» from a dialysis unit\'s menu only', async () => {
    const { navigationFor } = await import('../src/app/navigation')
    const custom = dialysisDepartmentCapabilities(ROLES.DEPARTMENT_MANAGER, [{ department: { is_dialysis: true } }])
    const keys = (dialysisUnit: boolean) => navigationFor({ role: ROLES.DEPARTMENT_MANAGER, customCapabilities: custom, dialysisUnit }).map(item => item.key)
    expect(keys(false)).toContain('departmentPatients')
    expect(keys(true)).not.toContain('departmentPatients')
    expect(keys(true)).toContain('dialysis')
    // A Link Nurse of the unit has no dialysis rights: «Ασθενείς» stays.
    expect(navigationFor({ role: ROLES.LINK_NURSE, customCapabilities: dialysisDepartmentCapabilities(ROLES.LINK_NURSE, [{ department: { is_dialysis: true } }]), dialysisUnit: true }).map(item => item.key)).toContain('departmentPatients')
  })

  it('shows today\'s dialysis on the unit\'s home and offers the first patient when the programme is empty', () => {
    expect(readSource('src/features/dashboard/DashboardPage.tsx')).toContain("membership?.dialysisUnit&&moduleEnabled('dialysis')&&canOpen('/dialysis')?<DialysisHomeTiles")
    expect(readSource('src/features/dashboard/DepartmentHome.tsx')).toContain('{dialysisTiles || <PeriodTiles')
    const views = readSource('src/features/dialysis/DialysisViews.tsx')
    expect(views).toContain("secondaryAction={firstPatient && onImport")
    expect(readSource('src/core/tenant/tenantService.ts')).toContain('dialysisUnit: (membership.scopes ?? []).some')
  })
})

describe('Hospital Admin in Dialysis', () => {
  // Dialysis is read only for Hospital Admin (owner, 14/12/2026), in the app and in current_user_has_capability.
  it('sees Dialysis but does not record or manage it, in the app and in the database', async () => {
    const { can } = await import('../src/core/permissions/roles')
    const { readSource } = await import('./helpers/readSource')
    expect(can(ROLES.HOSPITAL_ADMIN, CAPABILITIES.VIEW_DIALYSIS)).toBe(true)
    expect(can(ROLES.HOSPITAL_ADMIN, CAPABILITIES.RECORD_DIALYSIS)).toBe(false)
    expect(can(ROLES.HOSPITAL_ADMIN, CAPABILITIES.MANAGE_DIALYSIS)).toBe(false)
    const migration = readSource('supabase/migrations/20261231700200_hospital_admin_dialysis_read_only.sql')
    expect(migration).toContain("and capability_key not in ('view_platform','manage_platform','record_dialysis','manage_dialysis')")
    expect(migration).toContain("when 'record_dialysis' then om.role in ('infection_control_lead','infection_control_member')")
  })
})
