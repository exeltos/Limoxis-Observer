// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { blockedReply, ipInNetwork, networkBlock, type NetworkPolicy } from '../supabase/functions/_shared/networkAccess.ts'
import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { accessBlockFrom, OutsideNetworkNotice, outsideRedirectUrl, readAccessBlock, readOutsideHost, rememberAccessBlock, shouldRedirectOutside } from '../src/core/auth/networkAccess'
import { isAppOrigin, isNetwork, networkAccessFrom } from '../src/features/platform/networkAccessService'
import { readSource } from './helpers/readSource'

const IASO: NetworkPolicy = { organizationId: 'iaso', appOrigin: 'https://isowise-iaso.limoxis.gr', enforceOrigin: true, enforceNetworks: true, networks: ['94.64.59.134/32', '212.205.80.255/32'], exempt: false }

describe('hospital address and network lock · rule', () => {
  it('matches single addresses and ranges', () => {
    expect(ipInNetwork('94.64.59.134', '94.64.59.134/32')).toBe(true)
    expect(ipInNetwork('94.64.59.135', '94.64.59.134/32')).toBe(false)
    expect(ipInNetwork('212.205.80.17', '212.205.80.0/24')).toBe(true)
    expect(ipInNetwork('212.205.81.17', '212.205.80.0/24')).toBe(false)
    expect(ipInNetwork('212.205.80.255', '212.205.80.255')).toBe(true)
    expect(ipInNetwork(null, '94.64.59.134/32')).toBe(false)
    expect(ipInNetwork('2001:db8::1', '2001:db8::1')).toBe(true)
    // IPv6 as the database stores it (cidr, with a prefix) and in its shorthand forms.
    expect(ipInNetwork('2001:db8::1', '2001:db8::1/128')).toBe(true)
    expect(ipInNetwork('2001:0db8:0000:0000:0000:0000:0000:0001', '2001:db8::1/128')).toBe(true)
    expect(ipInNetwork('2001:db8:5::9', '2001:db8::/32')).toBe(true)
    expect(ipInNetwork('2001:db9::1', '2001:db8::/32')).toBe(false)
    expect(ipInNetwork('::ffff:94.64.59.134', '::ffff:94.64.59.0/120')).toBe(true)
    expect(ipInNetwork('94.64.59.134', '2001:db8::/32')).toBe(false)
    expect(ipInNetwork('2001:db8::1', '94.64.59.0/24')).toBe(false)
  })

  it('the service-role user endpoints refuse a caller outside the address or networks', () => {
    for (const file of ['supabase/functions/create-organization-user/index.ts', 'supabase/functions/manage-organization-user/index.ts']) {
      const source = readSource(file)
      expect(source).toContain('await callerNetworkBlock(admin,req,')
      expect(source).toContain('if(block)return reply(blockedReply(block,policies),403)')
    }
  })

  it('refuses the wrong address first, then outside the networks; the owner and exempt users pass', () => {
    const inside = '94.64.59.134', outside = '1.2.3.4', own = 'https://isowise-iaso.limoxis.gr'
    expect(networkBlock({ policies: [IASO], ip: inside, origin: own, isPlatformOwner: false })).toBeNull()
    expect(networkBlock({ policies: [IASO], ip: '212.205.80.255', origin: own + '/', isPlatformOwner: false })).toBeNull()
    expect(networkBlock({ policies: [IASO], ip: inside, origin: 'https://www.limoxis.com', isPlatformOwner: false })).toBe('origin')
    expect(networkBlock({ policies: [IASO], ip: outside, origin: own, isPlatformOwner: false })).toBe('network')
    expect(networkBlock({ policies: [{ ...IASO, exempt: true }], ip: outside, origin: own, isPlatformOwner: false })).toBeNull()
    // «Access from anywhere» lifts both locks: any network and the main address too.
    expect(networkBlock({ policies: [{ ...IASO, exempt: true }], ip: outside, origin: 'https://www.limoxis.com', isPlatformOwner: false })).toBeNull()
    expect(networkBlock({ policies: [{ ...IASO, exempt: true }], ip: inside, origin: 'https://www.limoxis.com', isPlatformOwner: false })).toBeNull()
    expect(networkBlock({ policies: [IASO], ip: outside, origin: 'https://www.limoxis.com', isPlatformOwner: true })).toBeNull()
    expect(networkBlock({ policies: [], ip: outside, origin: 'https://www.limoxis.com', isPlatformOwner: false })).toBeNull()
    expect(blockedReply('origin', [IASO])).toEqual({ error: 'ORIGIN_BLOCKED', app_origin: own })
  })

  it('reads the answer of the sign-in and of the database the same way', () => {
    expect(accessBlockFrom({ error: 'NETWORK_BLOCKED', app_origin: 'https://isowise-iaso.limoxis.gr' })).toEqual({ kind: 'network', appOrigin: 'https://isowise-iaso.limoxis.gr' })
    expect(accessBlockFrom({ block: 'origin', app_origin: 'javascript:alert(1)' })).toEqual({ kind: 'origin', appOrigin: null })
    expect(accessBlockFrom(null)).toBeNull()
    rememberAccessBlock({ kind: 'origin', appOrigin: 'https://isowise-iaso.limoxis.gr' })
    expect(readAccessBlock()).toEqual({ kind: 'origin', appOrigin: 'https://isowise-iaso.limoxis.gr' })
  })

  it('sends the hospital address outside its networks to the main sign-in, only on a clear no', () => {
    expect(shouldRedirectOutside('isowise', false)).toBe(true)
    expect(shouldRedirectOutside('isowise', true)).toBe(false)
    expect(shouldRedirectOutside('isowise', null)).toBe(false)
    expect(shouldRedirectOutside('limoxis', false)).toBe(false)
    expect(outsideRedirectUrl('isowise-iaso.limoxis.gr')).toBe('https://www.limoxis.com/login?outside=isowise-iaso.limoxis.gr')
    expect(readOutsideHost('?outside=isowise-iaso.limoxis.gr')).toBe('isowise-iaso.limoxis.gr')
    expect(readOutsideHost('?outside=%3Cscript%3E')).toBeNull()
    expect(readOutsideHost('')).toBeNull()
  })

  it('tells the visitor on the main address why they are there', () => {
    const { unmount } = render(createElement(OutsideNetworkNotice, { greek: true }))
    expect(screen.getByRole('status').textContent).toContain('Είστε εκτός δικτύου του νοσοκομείου σας.')
    expect(screen.getByRole('status').textContent).toContain('Αν έχετε «Πρόσβαση από παντού», συνδεθείτε εδώ.')
    unmount()
    render(createElement(OutsideNetworkNotice, { greek: false }))
    expect(screen.getByRole('status').textContent).toContain('If you have “Access from anywhere”, sign in here.')
  })

  it('checks what the Platform Owner types', () => {
    expect(isNetwork('94.64.59.134')).toBe(true)
    expect(isNetwork('212.205.80.0/24')).toBe(true)
    expect(isNetwork('300.1.1.1')).toBe(false)
    expect(isNetwork('wifi')).toBe(false)
    expect(isAppOrigin('https://isowise-iaso.limoxis.gr/')).toBe(true)
    expect(isAppOrigin('http://isowise-iaso.limoxis.gr')).toBe(false)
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

  it('exempts «Access from anywhere» from the address too, and answers the address check before sign-in', () => {
    const sql = readSource('supabase/migrations/20261231659600_network_access_exempt_origin.sql')
    expect(sql).toContain('create or replace function private.network_access_block()')
    expect(sql).toContain('if v_policy.enforce_origin and not v_policy.exempt and v_policy.app_origin')
    expect(sql).toContain('if v_policy.enforce_networks and not v_policy.exempt and not exists')
    expect(sql).toMatch(/create or replace function public\.app_address_network_allowed\(\)\s+returns boolean language plpgsql stable security definer set search_path = ''/)
    expect(sql).toContain('private.inet_or_null(v_headers ->> \'x-forwarded-for\')')
    expect(sql).toContain('revoke all on function public.app_address_network_allowed() from public;')
    expect(sql).toContain('grant execute on function public.app_address_network_allowed() to anon, authenticated;')
    const manifest = JSON.parse(readSource('supabase/security-definer-manifest.json'))
    expect(manifest.functions.app_address_network_allowed).toMatchObject({ category: 'public-token', anon: true, authenticated: true })
    const login = readSource('src/features/auth/LoginPage.tsx')
    expect(login).toContain('appAddressNetworkAllowed().then(allowed=>{')
    expect(login).toContain('window.location.replace(outsideRedirectUrl(window.location.hostname))')
    expect(login).toContain('(!isAuthenticated && !addressChecked)')
    expect(login).toContain('{outsideHost&&<OutsideNetworkNotice greek={greek}/>}')
    expect(readSource('src/core/auth/authService.ts')).toContain("client.rpc('app_address_network_allowed')")
  })

  it('refuses the sign-in itself and signs out an open app', () => {
    const login = readSource('supabase/functions/username-login/index.ts')
    expect(login).toContain('networkBlock({policies,ip,origin:req.headers.get(\'origin\'),isPlatformOwner})')
    expect(login).toContain("admin.auth.admin.signOut(data.session.access_token,'local')")
    expect(login).toContain('reply(blockedReply(block,policies),403)')
    expect(readSource('supabase/functions/_shared/cors.ts')).toContain("'https://isowise-iaso.limoxis.gr'")
    const auth = readSource('src/core/auth/AuthContext.tsx')
    expect(auth).toContain('await currentAccessBlock()')
    expect(auth).toContain('if(block)rememberAccessBlock(block)')
    expect(readSource('src/features/auth/LoginPage.tsx')).toContain('<AccessBlockNotice block={accessBlock} greek={greek}/>')
  })
})
