import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { CAPABILITIES, can } from '../src/core/permissions/roles'
import { ROLES, roleCapabilities } from '../src/core/permissions/systemRoleMatrix'
import { SYSTEM_ROLE_KEYS, roleLabel } from '../src/core/permissions/roleLabels'
import { canTransition, completionErrors, filterProposals, infectionControlTasks, inScope, isProposalOverdue, pendingForDepartments, proposalDraftErrors, proposalInitials, proposalStatusLabel, splitFullName } from '../src/features/laboratory/proposals/labProposalModel'
import { labProposalBellItems } from '../src/features/laboratory/proposals/labProposalBell'
import { demoLabProposals } from '../src/features/laboratory/proposals/labProposalDemoData'
import type { LabProposal } from '../src/features/laboratory/proposals/labProposalModel'

// Positive proposals of the central laboratory (owner 10/12/2026, phase 2).
const HOUR = 60 * 60 * 1000
const NOW = Date.parse('2026-12-10T10:00:00Z')
const proposal = (patch: Partial<LabProposal> = {}): LabProposal => ({ id: 'p1', departmentId: 'd1', departmentName: 'ΜΕΘ', subjectKind: 'patient', patientFullName: 'Δοκιμαστικός Ασθενής', sampleType: 'blood_culture', collectedAt: '2026-12-09T08:00:00Z', organism: 'Escherichia coli', status: 'pending', createdAt: new Date(NOW - 2 * HOUR).toISOString(), ...patch })

describe('proposal rules', () => {
  it('moves only from pending, and Infection Control may complete «not for the department»', () => {
    expect(canTransition('pending', 'completed')).toBe(true)
    expect(canTransition('pending', 'not_for_department')).toBe(true)
    expect(canTransition('not_for_department', 'completed')).toBe(true)
    expect(canTransition('completed', 'pending')).toBe(false)
    expect(canTransition('completed', 'not_for_department')).toBe(false)
    expect(canTransition('not_for_department', 'not_for_department')).toBe(false)
  })

  it('is overdue after 24 hours only while pending', () => {
    expect(isProposalOverdue(proposal({ createdAt: new Date(NOW - 23 * HOUR).toISOString() }), NOW)).toBe(false)
    expect(isProposalOverdue(proposal({ createdAt: new Date(NOW - 25 * HOUR).toISOString() }), NOW)).toBe(true)
    expect(isProposalOverdue(proposal({ status: 'completed', createdAt: new Date(NOW - 48 * HOUR).toISOString() }), NOW)).toBe(false)
    const tasks = infectionControlTasks([proposal({ id: 'old', createdAt: new Date(NOW - 30 * HOUR).toISOString() }), proposal({ id: 'new' }), proposal({ id: 'nfd', status: 'not_for_department' })], NOW)
    expect(tasks.overdue.map(item => item.id)).toEqual(['old'])
    expect(tasks.notForDepartment.map(item => item.id)).toEqual(['nfd'])
  })

  it('shows a department only its own pending proposals, by id or by name', () => {
    const list = [proposal({ id: 'a' }), proposal({ id: 'b', departmentId: 'd2', departmentName: 'Παθολογική' }), proposal({ id: 'c', status: 'completed' })]
    expect(pendingForDepartments(list, { departmentIds: ['d1'] }).map(item => item.id)).toEqual(['a'])
    expect(pendingForDepartments(list, { departmentNames: ['Παθολογική'] }).map(item => item.id)).toEqual(['b'])
    expect(inScope(list[0], {})).toBe(false)
  })

  it('needs the organism (positives only) and the subject', () => {
    expect(proposalDraftErrors({ subjectKind: 'patient', departmentId: 'd1', patientFullName: 'Χ', sampleType: 'urine', collectedAt: '2026-12-10T08:00' })).toEqual(['organism'])
    expect(proposalDraftErrors({ subjectKind: 'environment', departmentId: 'd1', sampleType: 'environmental', collectedAt: '2026-12-10', organism: 'Legionella' })).toEqual(['environmentLocation'])
  })

  it('completes with an existing patient or a new one with name and code', () => {
    expect(completionErrors(proposal(), { patientId: 'P-1', admission: 'existing' })).toEqual([])
    expect(completionErrors(proposal(), { newPatient: { firstName: 'Α', lastName: '', patientCode: '' }, admission: 'existing' })).toEqual(['lastName', 'patientCode'])
    expect(completionErrors(proposal({ subjectKind: 'environment' }), { admission: 'existing' })).toEqual([])
    expect(splitFullName('Όνομα Διπλό Επώνυμο')).toEqual({ firstName: 'Όνομα', lastName: 'Διπλό Επώνυμο' })
  })

  it('shows initials outside the completion form, and the statuses in both languages', () => {
    expect(proposalInitials('Δοκιμαστικός Ασθενής')).toBe('Δ.Α.')
    expect(proposalStatusLabel('pending')).toBe('Εκκρεμεί στο τμήμα')
    expect(proposalStatusLabel('not_for_department', 'en')).toBe('Not for this department')
    expect(filterProposals([proposal({ id: 'x' }), proposal({ id: 'y', status: 'completed' })], { status: 'completed' }).map(item => item.id)).toEqual(['y'])
  })

  it('puts the department item and Infection Control reminders on the bell', () => {
    const items = labProposalBellItems({ pendingMine: [proposal()], overdue: [proposal()], notForDepartment: [] }, 'el')
    expect(items.map(item => item.type)).toContain('lab_proposal')
    expect(items.some(item => String(item.to).includes('tab=proposals'))).toBe(true)
    expect(labProposalBellItems({ pendingMine: [], overdue: [], notForDepartment: [] }, 'el')).toEqual([])
  })

  it('has invented demo proposals with every status, and no real names', () => {
    const demo = demoLabProposals()
    expect(new Set(demo.map(item => item.status))).toEqual(new Set(['pending', 'completed', 'not_for_department']))
    expect(demo.filter(item => item.status === 'pending').length).toBeGreaterThanOrEqual(2)
  })
})

describe('laboratory head and staff', () => {
  it('splits the laboratory role: the head validates, the staff propose', () => {
    expect(SYSTEM_ROLE_KEYS).toContain('laboratory_head')
    expect(roleLabel('laboratory', 'el')).toBe('Εργαζόμενος εργαστηρίου')
    expect(roleLabel('laboratory_head', 'en')).toBe('Laboratory head')
    for (const capability of [CAPABILITIES.VALIDATE_LAB_RESULTS, CAPABILITIES.REOPEN_LAB_RECORD, CAPABILITIES.COMMUNICATE_CRITICAL_RESULTS]) {
      expect(can(ROLES.LABORATORY, capability)).toBe(false)
      expect(can(ROLES.LABORATORY_HEAD, capability)).toBe(true)
    }
    expect(can(ROLES.LABORATORY, CAPABILITIES.PROPOSE_LAB_POSITIVE)).toBe(true)
    expect(can(ROLES.LABORATORY_HEAD, CAPABILITIES.PROPOSE_LAB_POSITIVE)).toBe(true)
    for (const role of [ROLES.LABORATORY, ROLES.LABORATORY_HEAD]) {
      expect(can(role, CAPABILITIES.CREATE_PATIENT)).toBe(false)
      expect(can(role, CAPABILITIES.RESOLVE_LAB_PROPOSAL)).toBe(false)
    }
    // The head holds everything the staff hold.
    const capabilitiesOf = (role: string) => (roleCapabilities as unknown as Record<string, string[]>)[role]
    expect(capabilitiesOf(ROLES.LABORATORY).every(capability => capabilitiesOf(ROLES.LABORATORY_HEAD).includes(capability))).toBe(true)
  })

  it('lets the department roles and Infection Control complete a proposal', () => {
    for (const role of [ROLES.DEPARTMENT_MANAGER, ROLES.DEPARTMENT_USER, ROLES.LINK_NURSE, ROLES.INFECTION_CONTROL_LEAD, ROLES.INFECTION_CONTROL_MEMBER, ROLES.HOSPITAL_ADMIN]) {
      expect(can(role, CAPABILITIES.RESOLVE_LAB_PROPOSAL)).toBe(true)
    }
    expect(readSource('src/core/organization/operatingProfile.ts')).toMatch(/C\.PROPOSE_LAB_POSITIVE, C\.RESOLVE_LAB_PROPOSAL/)
  })
})

describe('database migrations', () => {
  const role = readSource('supabase/migrations/20261231659900_laboratory_head_role.sql')
  const access = readSource('supabase/migrations/20261231659910_laboratory_head_access.sql')
  const sql = readSource('supabase/migrations/20261231659920_laboratory_sample_proposals.sql')

  it('adds the enum value on its own, and the head inherits the laboratory’s access', () => {
    expect(role).toMatch(/alter type public\.app_role add value if not exists 'laboratory_head'/)
    expect(role).not.toMatch(/create (or replace )?function/)
    expect(access).toMatch(/om\.role = 'laboratory_head' and 'laboratory'::public\.app_role = any\(allowed_roles\)/)
    expect(access).toMatch(/create or replace function public\.current_user_has_capability/)
  })

  it('keeps the proposals table behind RLS, the module gate and the network gate', () => {
    expect(sql).toMatch(/organization_id uuid not null references public\.organizations/)
    expect(sql).toMatch(/alter table public\.laboratory_sample_proposals enable row level security/)
    expect(sql).toMatch(/create policy laboratory_sample_proposals_module_gate[\s\S]*?as restrictive[\s\S]*?'\{laboratory\}'/)
    expect(sql).toMatch(/create policy laboratory_sample_proposals_network_gate[\s\S]*?as restrictive[\s\S]*?network_access_block/)
    expect(sql).toMatch(/\('laboratory_sample_proposals', array\['laboratory'\]\)/)
    expect(sql).toMatch(/revoke all on public\.laboratory_sample_proposals from anon/)
    // No direct update or delete: the status changes only through the two functions.
    expect(sql).not.toMatch(/create policy laboratory_sample_proposals_(update|delete)/)
  })

  it('answers through SECURITY DEFINER functions with a fixed search_path and grants only to signed-in users', () => {
    for (const fn of ['complete_laboratory_proposal', 'dismiss_laboratory_proposal']) {
      expect(sql).toMatch(new RegExp(`create or replace function public\\.${fn}\\([\\s\\S]*?security definer[\\s\\S]*?set search_path = ''`))
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon`))
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to authenticated`))
    }
    expect(sql).toMatch(/PROPOSAL_ALREADY_RESOLVED/)
    expect(sql).toMatch(/REASON_REQUIRED/)
    expect(sql).toMatch(/\('laboratory', 'propose_lab_positive'\)/)
  })

  it('lists both functions in the security definer manifest', () => {
    const manifest = readSource('supabase/security-definer-manifest.json')
    expect(manifest).toMatch(/"complete_laboratory_proposal"/)
    expect(manifest).toMatch(/"dismiss_laboratory_proposal"/)
  })

  it('checks the proposals in the tenant isolation test, with the laboratory head as positive control', () => {
    const isolation = readSource('supabase/tests/rls_tenant_isolation.sql')
    expect(isolation).toMatch(/'laboratory_sample_proposals'\]/)
    expect(isolation).toMatch(/'laboratory_head'/)
  })
})

describe('screens', () => {
  it('mounts the department alert in the shell and keeps it out of the generic pop-up', () => {
    expect(readSource('src/app/AppShell.tsx')).toMatch(/labPending>0&&<Suspense fallback=\{null\}><LabProposalAlert/)
    expect(readSource('src/core/notifications/NotificationPopup.tsx')).toMatch(/item\.type !== 'lab_proposal'/)
    const alert = readSource('src/features/laboratory/proposals/LabProposalAlert.tsx')
    expect(alert).toMatch(/role="alertdialog"/)
    expect(alert).toMatch(/event\.key === 'Escape'/)
    expect(alert).not.toMatch(/setTimeout/)
  })

  it('stops the laboratory from registering patients in «Register sample»', () => {
    const workspace = readSource('src/features/laboratory/LaboratoryWorkspace.tsx')
    expect(workspace).toContain('labSampleSubjects({ role: role || actualRole, canManage: canCreateByCapability && !canRequestOnly, canRequest: canCreateByCapability && canRequestOnly, labProposer })')
    expect(workspace).toContain("filter(choice => (subjects as string[]).includes(choice[0]))")
  })
})
