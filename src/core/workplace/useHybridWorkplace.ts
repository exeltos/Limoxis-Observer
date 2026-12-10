import { useCallback, useEffect, useMemo, useState } from 'react'
import { hospitalToday } from '../dates/hospitalDate'
import { applyWorkplace, currentWorkplace, EMPTY_WORKPLACE_STATE, isLabRole, needsWorkplaceChoice, type Workplace, type WorkplaceState } from './workplaceModel'
import { chooseWorkplace, loadWorkplaceState } from './workplaceService'
import type { Membership, Tenant } from '../tenant/tenantTypes'

// Ο χώρος εργασίας του υβριδικού χρήστη για το TenantContext: φορτώνει την κατάσταση, κρατά την επιλογή της
// ημέρας και δίνει τον ρόλο και τη συμμετοχή με τα οποία δουλεύει σήμερα (applyWorkplace).
export interface HybridWorkplace {
  // Υβριδικός χρήστης εργαστηρίου με ορισμένη Αιμοδοσία.
  applies: boolean
  // Ο χώρος του σήμερα (null: δεν έχει διαλέξει).
  workplace: Workplace | null
  // Η επιλογή λείπει για σήμερα: το παράθυρο «Πού εργάζεστε σήμερα;» δεν κλείνει.
  required: boolean
  bloodBankName: string
  // Το παράθυρο ανοιχτό για αλλαγή μέσα στη βάρδια (από το μενού χρήστη).
  changing: boolean
  openChange: () => void
  closeChange: () => void
  choose: (workplace: Workplace) => Promise<void>
}

interface Options {
  tenant: Tenant | null
  membership: Membership | null
  role: string | null
  userId: string | null | undefined
  userName: string
  // Το νοσοκομείο-δείγμα του browser (fixtures).
  sample: boolean
  // Προεπισκόπηση ρόλου: στο δείγμα ο ρόλος εργαστηρίου δείχνει τη λειτουργία, σε νοσοκομείο ποτέ.
  previewing: boolean
}

export function useHybridWorkplace({ tenant, membership, role, userId, userName, sample, previewing }: Options) {
  const [state, setState] = useState<WorkplaceState>(EMPTY_WORKPLACE_STATE)
  const [changing, setChanging] = useState(false)
  const labRole = isLabRole(role)
  // Σε νοσοκομείο: ο πραγματικός ρόλος εργαστηρίου (όχι προεπισκόπηση, όχι ο Ιδιοκτήτης).
  const eligible = sample ? labRole : Boolean(labRole && !previewing && membership && !membership.platformSynthetic && tenant?.id)
  const organizationId = tenant?.id || null
  useEffect(() => {
    if (!eligible) { setState(EMPTY_WORKPLACE_STATE); return undefined }
    let alive = true
    loadWorkplaceState(organizationId, userId, { isDemo: sample, demoHybrid: sample }).then(next => { if (alive) setState(next) }).catch(() => { if (alive) setState(EMPTY_WORKPLACE_STATE) })
    return () => { alive = false }
  }, [eligible, organizationId, userId, sample])
  const today = hospitalToday()
  const workplace = currentWorkplace(state, role, today)
  const required = needsWorkplaceChoice(state, role, today)
  const choose = useCallback(async (next: Workplace) => {
    const choice = await chooseWorkplace(organizationId, next, { isDemo: sample, name: userName })
    setState(current => ({ ...current, latest: choice }))
    setChanging(false)
  }, [organizationId, sample, userName])
  const effective = useMemo(() => applyWorkplace(membership, role, workplace, state.bloodBank, { sample }), [membership, role, workplace, state.bloodBank, sample])
  const value = useMemo<HybridWorkplace>(() => ({
    applies: Boolean(state.hybrid && state.bloodBank?.id && labRole),
    workplace,
    required,
    bloodBankName: state.bloodBank?.name || '',
    changing,
    openChange: () => setChanging(true),
    closeChange: () => setChanging(false),
    choose,
  }), [state.hybrid, state.bloodBank, labRole, workplace, required, changing, choose])
  return { effective, workplace: value }
}
