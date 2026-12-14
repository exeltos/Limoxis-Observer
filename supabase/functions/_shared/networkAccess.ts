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

// An IPv6 address as one number (also "::ffff:1.2.3.4" and the "::" shorthand); null when it is not one.
function ipv6ToBigInt(value: string): bigint | null {
  let text = value.replace(/^\[|\]$/g, '').split('%')[0]
  if (!text.includes(':')) return null
  const v4 = text.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/)
  if (v4) {
    const n = ipv4ToNumber(v4[2])
    if (n === null) return null
    text = `${v4[1]}${Math.floor(n / 65536).toString(16)}:${(n % 65536).toString(16)}`
  }
  const halves = text.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : [], tail = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - head.length - tail.length
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...tail]
  let result = 0n
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null
    result = (result << 16n) + BigInt(parseInt(group, 16))
  }
  return result
}

// One address against one network ("94.64.59.134", "212.205.80.0/24", "2001:db8::/32"), as the database's <<= does.
export function ipInNetwork(ip: string | null | undefined, network: string): boolean {
  const address = String(ip || '').trim().toLowerCase()
  if (!address) return false
  const [base, bitsText] = String(network || '').trim().toLowerCase().split('/')
  const ipNumber = ipv4ToNumber(address), baseNumber = ipv4ToNumber(base)
  if (ipNumber !== null && baseNumber !== null) {
    const bits = bitsText === undefined ? 32 : Number(bitsText)
    if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false
    if (bits === 0) return true
    const size = 2 ** (32 - bits)
    return Math.floor(ipNumber / size) === Math.floor(baseNumber / size)
  }
  const ip6 = ipv6ToBigInt(address), base6 = ipv6ToBigInt(base)
  if (ip6 === null || base6 === null) return false
  const bits = bitsText === undefined ? 128 : Number(bitsText)
  if (!Number.isInteger(bits) || bits < 0 || bits > 128) return false
  const shift = BigInt(128 - bits)
  return (ip6 >> shift) === (base6 >> shift)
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

// The user's hospitals with an address/network lock; any lookup failure → none here (the database still enforces it).
export async function loadNetworkPolicies(admin:any,userId:string):Promise<{policies:NetworkPolicy[],isPlatformOwner:boolean}>{
 try{
  const [{data:profile},{data:members}]=await Promise.all([admin.from('profiles').select('is_platform_owner').eq('id',userId).maybeSingle(),admin.from('organization_members').select('organization_id').eq('user_id',userId).eq('status','active')])
  const orgIds=[...new Set((members||[]).map((row:any)=>String(row.organization_id)))]
  if(profile?.is_platform_owner||!orgIds.length)return {policies:[],isPlatformOwner:Boolean(profile?.is_platform_owner)}
  const {data:rows}=await admin.from('organization_network_policies').select('organization_id,app_origin,enforce_origin,enforce_networks').in('organization_id',orgIds).or('enforce_origin.eq.true,enforce_networks.eq.true')
  if(!rows?.length)return {policies:[],isPlatformOwner:false}
  const locked=rows.map((row:any)=>row.organization_id)
  const [{data:networks},{data:exemptions}]=await Promise.all([admin.from('organization_allowed_networks').select('organization_id,network').in('organization_id',locked),admin.from('organization_network_exemptions').select('organization_id').eq('user_id',userId).in('organization_id',locked)])
  return {isPlatformOwner:false,policies:rows.map((row:any)=>({organizationId:row.organization_id,appOrigin:row.app_origin,enforceOrigin:Boolean(row.enforce_origin),enforceNetworks:Boolean(row.enforce_networks),networks:(networks||[]).filter((n:any)=>n.organization_id===row.organization_id).map((n:any)=>String(n.network)),exempt:(exemptions||[]).some((e:any)=>e.organization_id===row.organization_id)}))}
 }catch(error){console.error('network policy not read',error);return {policies:[],isPlatformOwner:false}}
}

// Service-role endpoints (create-organization-user, manage-organization-user) bypass the database gate, so they ask
// the same question of the caller before acting: the caller's own address and IP, as username-login does.
export async function callerNetworkBlock(admin:any,req:Request,userId:string,ip:string|null):Promise<{block:NetworkBlock,policies:NetworkPolicy[]}>{
 const {policies,isPlatformOwner}=await loadNetworkPolicies(admin,userId)
 return {block:networkBlock({policies,ip,origin:req.headers.get('origin'),isPlatformOwner}),policies}
}
