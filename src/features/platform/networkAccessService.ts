import { cloudClient } from '../../core/supabase/cloudContext'
import { isOwnerPreview } from '../../core/preview/ownerPreview'
import { isEmptyPreview } from '../../core/preview/emptyPreview'

// Platform Owner › organization › «Πρόσβαση»: the hospital's own address and networks
// (organization_network_policies / organization_allowed_networks / organization_network_exemptions).
export type AllowedNetwork = { network: string, label: string }
export type NetworkAccess = { appOrigin: string, enforceOrigin: boolean, enforceNetworks: boolean, networks: AllowedNetwork[], exemptUserIds: string[] }

export const EMPTY_NETWORK_ACCESS: NetworkAccess = { appOrigin: '', enforceOrigin: false, enforceNetworks: false, networks: [], exemptUserIds: [] }

export function networkAccessFrom(value: unknown): NetworkAccess {
  const row = (value || {}) as { app_origin?: unknown, enforce_origin?: unknown, enforce_networks?: unknown, networks?: unknown, exempt_user_ids?: unknown }
  return {
    appOrigin: String(row.app_origin || ''),
    enforceOrigin: Boolean(row.enforce_origin),
    enforceNetworks: Boolean(row.enforce_networks),
    networks: (Array.isArray(row.networks) ? row.networks : []).map((item: { network?: unknown, label?: unknown }) => ({ network: String(item?.network || ''), label: String(item?.label || '') })),
    exemptUserIds: (Array.isArray(row.exempt_user_ids) ? row.exempt_user_ids : []).map(String),
  }
}

// An IPv4 address, optionally with /bits ("94.64.59.134", "212.205.80.0/24"), or an IPv6 address.
export function isNetwork(value: string) {
  const text = String(value || '').trim()
  const ipv4 = text.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/)
  if (ipv4) return ipv4.slice(1, 5).every(part => Number(part) <= 255) && (ipv4[5] === undefined || Number(ipv4[5]) <= 32)
  return /^[0-9a-f:]+(?:\/\d{1,3})?$/i.test(text) && text.includes(':')
}

export function isAppOrigin(value: string) {
  return /^https:\/\/[a-z0-9.-]+$/.test(String(value || '').trim().toLowerCase().replace(/\/+$/, ''))
}

export async function loadNetworkAccess(organizationId: string): Promise<NetworkAccess> {
  // Help Center preview of the owner's screens: one hospital's address and two networks (nothing in an empty preview).
  if (isOwnerPreview()) return isEmptyPreview() ? EMPTY_NETWORK_ACCESS : { appOrigin: 'https://www.hospital-example.gr', enforceOrigin: true, enforceNetworks: true, networks: [{ network: '94.64.59.134', label: 'Εσωτερικό δίκτυο' }, { network: '212.205.80.0/24', label: 'Wi-Fi' }], exemptUserIds: [] }
  const { data, error } = await cloudClient().rpc('platform_organization_network_access', { p_organization_id: organizationId })
  if (error) throw error
  return networkAccessFrom(data)
}

export async function saveNetworkAccess(organizationId: string, access: NetworkAccess): Promise<NetworkAccess> {
  if (isOwnerPreview()) return access
  const { data, error } = await cloudClient().rpc('platform_save_organization_network_access', {
    p_organization_id: organizationId,
    p_app_origin: access.appOrigin.trim(),
    p_enforce_origin: access.enforceOrigin,
    p_enforce_networks: access.enforceNetworks,
    p_networks: access.networks.filter(row => row.network.trim()).map(row => ({ network: row.network.trim(), label: row.label.trim() })),
  })
  if (error) throw error
  return networkAccessFrom(data)
}

export async function setNetworkExemption(organizationId: string, userId: string, exempt: boolean): Promise<boolean> {
  if (isOwnerPreview()) return exempt
  const { data, error } = await cloudClient().rpc('platform_set_network_exemption', { p_organization_id: organizationId, p_user_id: userId, p_exempt: exempt })
  if (error) throw error
  return Boolean(data)
}
