// A hospital may open only from its own address and its own networks (organization_network_policies,
// organization_allowed_networks, organization_network_exemptions). The database enforces it on every table
// (private.network_access_block); username-login refuses the sign-in itself with the same rule, so the user
// gets a clear message instead of an empty app. Pure helpers here, so they can be tested.

export type NetworkPolicy = { organizationId: string, appOrigin: string | null, enforceOrigin: boolean, enforceNetworks: boolean, networks: string[], exempt: boolean }
export type NetworkBlock = 'origin' | 'network' | null

function ipv4ToNumber(value: string): number | null {
  const parts = value.split('.')
  if (parts.length !== 4) return null
  let result = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const n = Number(part)
    if (n > 255) return null
    result = result * 256 + n
  }
  return result
}

// One address against one network ("94.64.59.134", "212.205.80.0/24"); IPv6 only by exact address.
export function ipInNetwork(ip: string | null | undefined, network: string): boolean {
  const address = String(ip || '').trim().toLowerCase()
  if (!address) return false
  const [base, bitsText] = String(network || '').trim().toLowerCase().split('/')
  const ipNumber = ipv4ToNumber(address), baseNumber = ipv4ToNumber(base)
  if (ipNumber === null || baseNumber === null) return !bitsText && address === base
  const bits = bitsText === undefined ? 32 : Number(bitsText)
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false
  if (bits === 0) return true
  const size = 2 ** (32 - bits)
  return Math.floor(ipNumber / size) === Math.floor(baseNumber / size)
}

export function normalizeOrigin(value: string | null | undefined): string | null {
  const origin = String(value || '').trim().toLowerCase().replace(/\/+$/, '')
  return origin || null
}

// The same order as the database: the wrong address first, then the network. The Platform Owner is never blocked;
// a request without Origin (not a browser) is not judged on the address. «Access from anywhere» (exempt)
// lifts both locks: the user signs in from any network and from the main address too.
export function networkBlock({ policies, ip, origin, isPlatformOwner }: { policies: NetworkPolicy[], ip: string | null, origin: string | null, isPlatformOwner: boolean }): NetworkBlock {
  if (isPlatformOwner) return null
  const callerOrigin = normalizeOrigin(origin)
  for (const policy of policies) {
    if (policy.exempt) continue
    const appOrigin = normalizeOrigin(policy.appOrigin)
    if (policy.enforceOrigin && appOrigin && callerOrigin && callerOrigin !== appOrigin) return 'origin'
    if (policy.enforceNetworks && !policy.networks.some(network => ipInNetwork(ip, network))) return 'network'
  }
  return null
}

// What the user is told, and where to go: the hospital's own address when it has one.
export function blockedReply(block: Exclude<NetworkBlock, null>, policies: NetworkPolicy[]) {
  const appOrigin = policies.map(policy => normalizeOrigin(policy.appOrigin)).find(Boolean) || null
  return { error: block === 'origin' ? 'ORIGIN_BLOCKED' : 'NETWORK_BLOCKED', app_origin: appOrigin }
}
