// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { blockedReply, ipInNetwork, networkBlock, type NetworkPolicy } from '../supabase/functions/_shared/networkAccess.ts'
import { accessBlockFrom, readAccessBlock, rememberAccessBlock } from '../src/core/auth/networkAccess'
import { isAppOrigin, isNetwork, networkAccessFrom } from '../src/features/platform/networkAccessService'
import { readSource } from './helpers/readSource'

const IASO: NetworkPolicy = { organizationId: 'iaso', appOrigin: 'https://www.isowiselimoxis-iaso.gr', enforceOrigin: true, enforceNetworks: true, networks: ['94.64.59.134/32', '212.205.80.255/32'], exempt: false }

describe('hospital address and network lock · rule', () => {
  it('matches single addresses and ranges', () => {
    expect(ipInNetwork('94.64.59.134', '94.64.59.134/32')).toBe(true)
    expect(ipInNetwork('94.64.59.135', '94.64.59.134/32')).toBe(false)
    expect(ipInNetwork('212.205.80.17', '212.205.80.0/24')).toBe(true)
    expect(ipInNetwork('212.205.81.17', '212.205.80.0/24')).toBe(false)
    expect(ipInNetwork('212.205.80.255', '212.205.80.255')).toBe(true)
    expect(ipInNetwork(null, '94.64.59.134/32')).toBe(false)
    expect(ipInNetwork('2001:db8::1', '2001:db8::1')).toBe(true)
  })

  it('refuses the wrong address first, then outside the networks; the owner and exempt users pass', () => {
    const inside = '94.64.59.134', outside = '1.2.3.4', own = 'https://www.isowiselimoxis-iaso.gr'
    expect(networkBlock({ policies: [IASO], ip: inside, origin: own, isPlatformOwner: false })).toBeNull()
    expect(networkBlock({ policies: [IASO], ip: '212.205.80.255', origin: own + '/', isPlatformOwner: false })).toBeNull()
    expect(networkBlock({ policies: [IASO], ip: inside, origin: 'https://www.limoxis.com', isPlatformOwner: false })).toBe('origin')
    expect(networkBlock({ policies: [IASO], ip: outside, origin: own, isPlatformOwner: false })).toBe('network')
    expect(networkBlock({ policies: [{ ...IASO, exempt: true }], ip: outside, origin: own, isPlatformOwner: false })).toBeNull()
    expect(networkBlock({ policies: [{ ...IASO, exempt: true }], ip: outside, origin: 'https://www.limoxis.com', isPlatformOwner: false })).toBe('origin')
    expect(networkBlock({ policies: [IASO], ip: outside, origin: 'https://www.limoxis.com', isPlatformOwner: true })).toBeNull()
    expect(networkBlock({ policies: [], ip: outside, origin: 'https://www.limoxis.com', isPlatformOwner: false })).toBeNull()
    expect(blockedReply('origin', [IASO])).toEqual({ error: 'ORIGIN_BLOCKED', app_origin: own })
  })

  it('reads the answer of the sign-in and of the database the same way', () => {
    expect(accessBlockFrom({ error: 'NETWORK_BLOCKED', app_origin: 'https://www.isowiselimoxis-iaso.gr' })).toEqual({ kind: 'network', appOrigin: 'https://www.isowiselimoxis-iaso.gr' })
    expect(accessBlockFrom({ block: 'origin', app_origin: 'javascript:alert(1)' })).toEqual({ kind: 'origin', appOrigin: null })
    expect(accessBlockFrom(null)).toBeNull()
    rememberAccessBlock({ kind: 'origin', appOrigin: 'https://www.isowiselimoxis-iaso.gr' })
    expect(readAccessBlock()).toEqual({ kind: 'origin', appOrigin: 'https://www.isowiselimoxis-iaso.gr' })
  })

  it('checks what the Platform Owner types', () => {
    expect(isNetwork('94.64.59.134')).toBe(true)
    expect(isNetwork('212.205.80.0/24')).toBe(true)
    expect(isNetwork('300.1.1.1')).toBe(false)
    expect(isNetwork('wifi')).toBe(false)
    expect(isAppOrigin('https://www.isowiselimoxis-iaso.gr/')).toBe(true)
    expect(isAppOrigin('http://www.isowiselimoxis-iaso.gr')).toBe(false)
    expect(networkAccessFrom({ app_origin: 'https://a.gr', enforce_networks: true, networks: [{ network: '94.64.59.134', label: 'Wi-Fi' }], exempt_user_ids: ['u1'] })).toEqual({ appOrigin: 'https://a.gr', enforceOrigin: false, enforceNetworks: true, networks: [{ network: '94.64.59.134', label: 'Wi-Fi' }], exemptUserIds: ['u1'] })
  })
})

describe('hospital address and network lock · where it lives', () => {
  it('is enforced in the database on every hospital table and in the shared checks', () => {
    const access = readSource('supabase/migrations/20261231659400_organization_network_access.sql')
    expect(access).toContain('create or replace function private.network_access_block()')
    expect(access).toContain('or private.network_access_block() is not null')
    expect(access).toMatch(/public\.current_user_is_platform_owner\(\) then\s+return null/)
    const gate = readSource('supabase/migrations/20261231659500_network_gate_policies.sql')
    expect(gate).toContain("as restrictive for all to authenticated using ((select private.network_access_block()) is null)")
    expect(gate).toContain('create policy objects_network_gate on storage.objects as restrictive')
    expect(gate).toContain('private.network_access_block() is null and exists')
  })

  it('refuses the sign-in itself and signs out an open app', () => {
    const login = readSource('supabase/functions/username-login/index.ts')
    expect(login).toContain('networkBlock({policies,ip,origin:req.headers.get(\'origin\'),isPlatformOwner})')
    expect(login).toContain("admin.auth.admin.signOut(data.session.access_token,'local')")
    expect(login).toContain('reply(blockedReply(block,policies),403)')
    expect(readSource('supabase/functions/_shared/cors.ts')).toContain("'https://www.isowiselimoxis-iaso.gr'")
    const auth = readSource('src/core/auth/AuthContext.tsx')
    expect(auth).toContain('await currentAccessBlock()')
    expect(auth).toContain('if(block)rememberAccessBlock(block)')
    expect(readSource('src/features/auth/LoginPage.tsx')).toContain('<AccessBlockNotice block={accessBlock} greek={greek}/>')
  })
})
