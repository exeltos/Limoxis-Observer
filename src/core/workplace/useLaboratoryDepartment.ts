import { useContext, useEffect, useState } from 'react'
import { TenantContext } from '../tenant/TenantContext'
import { loadLaboratoryDepartment } from './workplaceService'
import type { BloodBankDepartment } from './workplaceModel'

// Το Τμήμα εργαστηρίου του νοσοκομείου για τις φόρμες ρόλων (καρτέλα χρήστη, νέος χρήστης, λογαριασμός
// εργαζομένου, μαζική δημιουργία, «Προβολή ως ρόλος»). Χωρίς ορισμένο τμήμα: null. loaded: η ανάγνωση τελείωσε.
export function useLaboratoryDepartment(organizationId?: string | null, { isDemo: demoProp }: { isDemo?: boolean } = {}): { department: BloodBankDepartment | null, loaded: boolean } {
  const tenantContext = useContext(TenantContext)
  const organization = organizationId === undefined ? tenantContext?.tenant?.id || null : organizationId
  const isDemo = demoProp ?? Boolean(tenantContext?.isDemo)
  const [state, setState] = useState<{ key: string, department: BloodBankDepartment | null } | null>(null)
  const key = `${organization || ''}|${isDemo ? 'demo' : 'cloud'}`
  useEffect(() => {
    let alive = true
    loadLaboratoryDepartment(organization, { isDemo }).catch(() => null).then(department => { if (alive) setState({ key, department }) })
    return () => { alive = false }
  }, [organization, isDemo, key])
  return { department: state?.key === key ? state.department : null, loaded: state?.key === key }
}
