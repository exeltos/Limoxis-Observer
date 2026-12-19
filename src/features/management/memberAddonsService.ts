// The extra roles of an organisation's members (owner 01/12/2026): «Σύνδεσμος λοιμώξεων», «Σύνδεσμος ποιότητας»,
// «Παρατηρητής υγιεινής χεριών», «Διαχείριση αποβλήτων», «Αποθήκη υλικού» (17/12/2026), on top of the role. Read and changed through the database
// functions member_addons / set_member_addon (Platform Owner or Hospital Admin); the Demo keeps them in memory.
import { cloudClient } from '../../core/supabase/cloudContext'

export const MEMBER_ADDONS = Object.freeze(['infection_link', 'quality_link', 'hand_hygiene_observer', 'waste_management', 'warehouse'] as const)
export type MemberAddon = typeof MEMBER_ADDONS[number]

const demo = new Map<string, Set<string>>()

export async function loadMemberAddons(organizationId: string | null | undefined, { isDemo = false } = {}): Promise<Map<string, string[]>> {
  if (isDemo || !organizationId) return new Map([...demo].map(([id, set]) => [id, [...set]]))
  const { data, error } = await cloudClient().rpc('member_addons', { p_organization_id: organizationId })
  if (error) throw error
  const map = new Map<string, string[]>()
  for (const row of (data || []) as { membership_id: string, capability: string }[]) {
    if (!(MEMBER_ADDONS as readonly string[]).includes(row.capability)) continue
    map.set(row.membership_id, [...(map.get(row.membership_id) || []), row.capability])
  }
  return map
}

export async function setMemberAddon(organizationId: string | null | undefined, membershipId: string, addon: MemberAddon, enabled: boolean, { isDemo = false } = {}) {
  if (isDemo || !organizationId) {
    const set = demo.get(membershipId) || new Set<string>()
    if (enabled) set.add(addon); else set.delete(addon)
    demo.set(membershipId, set)
    return
  }
  const { error } = await cloudClient().rpc('set_member_addon', { p_organization_id: organizationId, p_membership_id: membershipId, p_addon: addon, p_enabled: enabled })
  if (error) throw error
}
