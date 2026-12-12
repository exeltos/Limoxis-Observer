import { useCallback, useEffect, useMemo, useState } from 'react'
import { hospitalToday } from '../dates/hospitalDate'
import { applyWorkplace, currentWorkplace, EMPTY_WORKPLACE_STATE, isLabRole, isSecondDepartmentRole, needsWorkplaceChoice, workplaceApplies, type WorkplaceSlot, type WorkplaceState } from './workplaceModel'
import { chooseWorkplace, loadWorkplaceState } from './workplaceService'
import type { Membership, Tenant } from '../tenant/tenantTypes'

// Το τμήμα της ημέρας του υβριδικού χρήστη για το TenantContext: φορτώνει την κατάσταση, κρατά την επιλογή της
// ημέρας και δίνει τον ρόλο και τη συμμετοχή με τα οποία δουλεύει σήμερα (applyWorkplace).
export interface HybridWorkplace {
  // Μέλος με ρόλο τμήματος και δεύτερο τμήμα.
  applies: boolean
  // Το τμήμα του σήμερα (null: δεν έχει διαλέξει).
  workplace: WorkplaceSlot | null
  // Η επιλογή λείπει για σήμερα: το παράθυρο «Πού εργάζεστε σήμερα;» δεν κλείνει.
  required: boolean
  // Τα ονόματα των δύο τμημάτων (κύριο χωρίς όνομα: «Εργαστήριο» ή «Κύριο τμήμα», workplaceSlotName).
  mainName: string
  secondName: string
  // Το κύριο τμήμα είναι το Εργαστήριο (ρόλος εργαστηρίου): άλλο εικονίδιο και κείμενο στην επιλογή.
  mainLaboratory: boolean
  // Ο ρόλος του χρήστη (ο Προϊστάμενος εργαστηρίου στο δεύτερο τμήμα είναι Προϊστάμενος τμήματος).
  role: string | null
  // Το παράθυρο ανοιχτό για αλλαγή μέσα στη βάρδια (από το μενού χρήστη).
  changing: boolean
  openChange: () => void
  closeChange: () => void
  choose: (slot: WorkplaceSlot) => Promise<void>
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
  // Στο δείγμα: ο ρόλος εργαστηρίου (Εργαστήριο και Αιμοδοσία). Σε νοσοκομείο: ο πραγματικός ρόλος τμήματος
  // (όχι προεπισκόπηση, όχι ο Ιδιοκτήτης).
  const eligible = sample ? isLabRole(role) : Boolean(isSecondDepartmentRole(role) && !previewing && membership && !membership.platformSynthetic && tenant?.id)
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
  const mainName = state.main?.name || ''
  const secondName = state.second?.name || ''
  const choose = useCallback(async (slot: WorkplaceSlot) => {
    const department = slot === 'second' ? { id: state.second?.id || null, name: secondName, second: true } : { id: state.main?.id || null, name: mainName, second: false }
    const choice = await chooseWorkplace(organizationId, department, { isDemo: sample, name: userName })
    setState(current => ({ ...current, latest: choice }))
    setChanging(false)
  }, [organizationId, sample, userName, state.main, state.second, mainName, secondName])
  const effective = useMemo(() => applyWorkplace(membership, role, workplace, state, { sample }), [membership, role, workplace, state, sample])
  const applies = eligible && workplaceApplies(state, role)
  const value = useMemo<HybridWorkplace>(() => ({
    applies,
    workplace,
    required,
    mainName,
    secondName,
    mainLaboratory: isLabRole(role),
    role,
    changing,
    openChange: () => setChanging(true),
    closeChange: () => setChanging(false),
    choose,
  }), [applies, workplace, required, mainName, secondName, role, changing, choose])
  return { effective, workplace: value }
}
