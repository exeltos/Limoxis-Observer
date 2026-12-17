import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ClipboardCheck, Package, Pill } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { CanonicalTabs } from '../../design-system/CanonicalTabs'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { CAPABILITIES, ROLES, can } from '../../core/permissions/roles'
import { ReplacementsBoard } from './ReplacementsBoard'

// «Αντικαταστάσεις» (owner, 17/12/2026): the expiry replacement requests of the departments.
// «Αιτήματα»: the Nursing Directorate approves or rejects; a department reads its own (from the expiry list's messages).
// «Υλικά προς παράδοση»: the warehouse add-on delivers the approved supplies. The pharmacy delivers the medicines from
// its own page (Φαρμακείο › Αντικαταστάσεις); the Hospital Admin sees both here.
export function ReplacementsPage() {
  const { language } = useLanguage()
  const en = language === 'en'
  const { role, membership } = useTenant()
  const addOns = useMemo(() => membership?.capabilities ?? [], [membership?.capabilities])
  const custom = useMemo(() => membership?.customCapabilities ?? [], [membership?.customCapabilities])
  const canDecide = can(role, CAPABILITIES.DECIDE_REPLACEMENTS, addOns, custom)
  const canSupply = can(role, CAPABILITIES.SUPPLY_REPLACEMENTS, addOns, custom)
  const leadership = role === ROLES.HOSPITAL_ADMIN || role === ROLES.PLATFORM_OWNER || role === ROLES.DEMO
  const seesRequests = canDecide || can(role, CAPABILITIES.VIEW_CONTROLS, addOns, custom)
  const tabs = [
    seesRequests && { value: 'requests', label: en ? 'Requests' : 'Αιτήματα', icon: ClipboardCheck },
    canSupply && { value: 'supply', label: en ? 'Supplies to deliver' : 'Υλικά προς παράδοση', icon: Package },
    leadership && { value: 'medicine', label: en ? 'Medicines to deliver' : 'Φάρμακα προς παράδοση', icon: Pill },
  ].filter(Boolean) as { value: 'requests' | 'supply' | 'medicine', label: string, icon: typeof Pill }[]
  const [params, setParams] = useSearchParams()
  const asked = params.get('tab')
  const tab = tabs.find(item => item.value === asked)?.value || (params.get('request') && seesRequests ? 'requests' : tabs[0]?.value || 'requests')
  const setTab = (next: string) => setParams(current => { const copy = new URLSearchParams(current); copy.set('tab', next); copy.delete('request'); return copy }, { replace: true })
  return <Page fill title={en ? 'Expired items replacements' : 'Αντικαταστάσεις ληγμένων'}>
    {tabs.length > 1 && <CanonicalTabs items={tabs} value={tab} onChange={setTab} ariaLabel={en ? 'Replacements' : 'Αντικαταστάσεις'} />}
    <section className="surface registry-workspace workspace-column workspace-fill replacements-workspace">
      <ReplacementsBoard key={tab} view={tab} canDecide={canDecide} canDeliver={tab === 'supply' ? canSupply : leadership} />
    </section>
  </Page>
}
