import { afterEach, describe, expect, it } from 'vitest'
import { currentBrand, setTenantBrand } from '../src/core/brand/brand'
import { readSource } from './helpers/readSource'

describe('the brand follows the open hospital', () => {
  afterEach(() => { setTenantBrand(null) })
  it('shows ISOWISE inside ΙΑΣΩ from any address and goes back without a hospital', () => {
    expect(currentBrand().id).toBe('limoxis')
    setTenantBrand('isowise')
    expect(currentBrand().name).toBe('ISOWISE Limoxis')
    setTenantBrand(null)
    expect(currentBrand().id).toBe('limoxis')
    setTenantBrand('unknown')
    expect(currentBrand().id).toBe('limoxis')
  })
  it('reads the brand with the hospital and keeps it in the database', () => {
    expect(readSource('src/core/tenant/tenantService.ts')).toContain('branding, product_brand,')
    expect(readSource('src/app/AppShell.tsx')).toContain('setTenantBrand(tenantBrand)')
    const sql = readSource('supabase/migrations/20261231672000_organization_product_brand.sql')
    expect(sql).toContain("when 'isowise-iaso.limoxis.gr' then 'isowise'")
    expect(sql).toContain('create trigger organizations_product_brand_guard')
  })
})
