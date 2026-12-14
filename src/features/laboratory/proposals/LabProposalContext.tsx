import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../../core/auth/AuthContext'
import { useTenant } from '../../../core/tenant/TenantContext'
import { CAPABILITIES, can } from '../../../core/permissions/roles'
import { uxPolicyFor } from '../../../core/permissions/roleUxPolicy'
import { SCOPES } from '../../../core/permissions/accessModel'
import { labProposalRepository } from './labProposalService'
import { infectionControlTasks, pendingForDepartments, inScope } from './labProposalModel'
import type { LabProposal, LabProposalCompletion, LabProposalDraft, ProposalScope } from './labProposalModel'

// The positive proposals of the laboratory, once for the whole app: the laboratory's list, the department's
// alert (it stays until someone of the department answers), the bell and Infection Control's 24-hour reminder.
// There is no realtime channel in the app: the list is read again every minute while the page is in view and
// when the window comes back to the front, so an answer by one user clears the alert for the others.
export const PROPOSAL_REFRESH_MS = 60 * 1000

export interface LabProposalContextValue {
  proposals: LabProposal[]
  // The department's pending proposals (its alert); empty for everyone else.
  pendingMine: LabProposal[]
  // For the roles that see the whole hospital: pending for more than a day, and «not for the department».
  overdue: LabProposal[]
  notForDepartment: LabProposal[]
  loading: boolean
  loaded: boolean
  canPropose: boolean
  canResolve: boolean
  departmentScoped: boolean
  reload: () => Promise<void>
  create: (draft: LabProposalDraft, departmentName?: string) => Promise<LabProposal>
  complete: (proposal: LabProposal, completion: LabProposalCompletion) => Promise<LabProposal>
  dismiss: (proposal: LabProposal, reason: string) => Promise<LabProposal>
}

const LabProposalContext = createContext<LabProposalContextValue | null>(null)
const pageVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden'

export function LabProposalProvider({ children }: { children?: ReactNode }) {
  const { profile } = useAuth()
  const { tenant, isDemo, role, membership, moduleEnabled } = useTenant()
  const addOns = membership?.capabilities ?? [], custom = membership?.customCapabilities ?? []
  const effectiveRole = role === 'platform_owner' && tenant ? 'hospital_admin' : role
  const canPropose = Boolean(tenant) && can(effectiveRole, CAPABILITIES.PROPOSE_LAB_POSITIVE, addOns, custom)
  const canResolve = Boolean(tenant) && can(effectiveRole, CAPABILITIES.RESOLVE_LAB_PROPOSAL, addOns, custom)
  const departmentScoped = uxPolicyFor(effectiveRole).scope === SCOPES.DEPARTMENT
  const active = Boolean(tenant) && moduleEnabled('laboratory') && (canPropose || canResolve)
  const repository = useMemo(() => active ? labProposalRepository({ isDemo: Boolean(isDemo), organizationId: tenant?.id, actorName: profile?.fullName || undefined }) : null, [active, isDemo, tenant?.id, profile?.fullName])
  const scope = useMemo<ProposalScope>(() => ({
    departmentIds: [...(membership?.departmentIds || []), membership?.departmentId],
    departmentNames: [membership?.previewDepartment, ...((membership?.departmentNames as string[] | undefined) || []), membership?.departmentName, ...((membership?.previewDepartments as string[] | null | undefined) || [])],
  }), [membership])
  const [rows, setRows] = useState<LabProposal[]>([])
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const request = useRef(0)
  const reload = useCallback(async () => {
    if (!repository) { setRows([]); setLoaded(true); return }
    const ticket = ++request.current
    setLoading(true)
    try {
      const list = await repository.list()
      if (ticket === request.current) setRows(list)
    } catch {
      // A failed read keeps the last list: the alert must not vanish because of a network hiccup.
    } finally {
      if (ticket === request.current) { setLoading(false); setLoaded(true) }
    }
  }, [repository])
  useEffect(() => { setRows([]); setLoaded(false); void reload() }, [reload])
  useEffect(() => {
    if (!repository) return undefined
    const timer = window.setInterval(() => { if (pageVisible()) void reload() }, PROPOSAL_REFRESH_MS)
    const onFocus = () => { if (pageVisible()) void reload() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus) }
  }, [repository, reload])
  // The database returns only what the user may see; the Demo filters the same way here.
  const proposals = useMemo(() => departmentScoped ? rows.filter(item => inScope(item, scope)) : rows, [rows, departmentScoped, scope])
  const pendingMine = useMemo(() => departmentScoped && canResolve ? pendingForDepartments(proposals, scope) : [], [departmentScoped, canResolve, proposals, scope])
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => { const id = window.setInterval(() => setClock(Date.now()), PROPOSAL_REFRESH_MS); return () => window.clearInterval(id) }, [])
  const tasks = useMemo(() => !departmentScoped && canResolve ? infectionControlTasks(proposals, clock) : { overdue: [], notForDepartment: [] }, [departmentScoped, canResolve, proposals, clock])
  const create = useCallback(async (draft: LabProposalDraft, departmentName?: string) => {
    if (!repository) throw new Error('PERMISSION_DENIED')
    const created = await repository.create(draft, departmentName)
    await reload()
    return created
  }, [repository, reload])
  const complete = useCallback(async (proposal: LabProposal, completion: LabProposalCompletion) => {
    if (!repository) throw new Error('PERMISSION_DENIED')
    try { return await repository.complete(proposal, completion) } finally { await reload() }
  }, [repository, reload])
  const dismiss = useCallback(async (proposal: LabProposal, reason: string) => {
    if (!repository) throw new Error('PERMISSION_DENIED')
    try { return await repository.dismiss(proposal, reason) } finally { await reload() }
  }, [repository, reload])
  const value = useMemo<LabProposalContextValue>(() => ({ proposals, pendingMine, overdue: tasks.overdue, notForDepartment: tasks.notForDepartment, loading, loaded, canPropose, canResolve, departmentScoped, reload, create, complete, dismiss }), [proposals, pendingMine, tasks, loading, loaded, canPropose, canResolve, departmentScoped, reload, create, complete, dismiss])
  return <LabProposalContext.Provider value={value}>{children}</LabProposalContext.Provider>
}

const EMPTY: LabProposalContextValue = Object.freeze({ proposals: [], pendingMine: [], overdue: [], notForDepartment: [], loading: false, loaded: true, canPropose: false, canResolve: false, departmentScoped: false, reload: async () => {}, create: async () => { throw new Error('PERMISSION_DENIED') }, complete: async () => { throw new Error('PERMISSION_DENIED') }, dismiss: async () => { throw new Error('PERMISSION_DENIED') } }) as LabProposalContextValue
// Outside the provider (tests, previews) the proposals are simply empty.
export function useLabProposals(): LabProposalContextValue { return useContext(LabProposalContext) ?? EMPTY }
