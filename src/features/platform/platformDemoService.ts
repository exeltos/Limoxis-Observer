import { countryOrDefault } from '../../core/tenant/tenantService'
import { invokeAuthenticatedFunction, supabase } from '../../core/supabase/client'
import type { Database } from '../../core/supabase/database.types'
import type { DemoCreatedEvaluator, DemoEvaluatorInput, DemoRecordDraft } from './platformDemoTypes'

type OrganizationType = Database['public']['Enums']['organization_type']

const demoSelect = 'id,label,contact_name,contact_email,valid_from,valid_until,status,organization_id,demo_user_id,organization:organizations(id,name,code,type,status,region,health_region,city,country,contact_email,contact_phone,bed_capacity,is_demo,operating_profile,enabled_addons,enabled_modules)'

export async function loadPlatformDemoRecord(demoId: string) {
  if (!supabase || !demoId) throw new Error('SUPABASE_NOT_CONFIGURED')
  const { data, error } = await supabase
    .from('platform_demo_entitlements')
    .select(demoSelect)
    .eq('id', demoId)
    .single()
  if (error) throw error
  return data
}

// The database requires the end of a Demo to be after its start
// (platform_demo_entitlements_check); checked here first so nothing is half-saved.
export function demoDatesValid(validFrom: unknown, validUntil: unknown) {
  if (!validFrom || !validUntil) return false
  return String(validUntil).slice(0, 10) > String(validFrom).slice(0, 10)
}

export async function savePlatformDemoRecord(demo: { id?: string | null; organization_id?: string | null }, patch: DemoRecordDraft) {
  if (!supabase || !demo?.id || !demo?.organization_id) throw new Error('SUPABASE_NOT_CONFIGURED')
  if (!demoDatesValid(patch.validFrom, patch.validUntil)) throw new Error('DEMO_DATES_INVALID')

  const organizationPayload = {
    name: String(patch.label || '').trim(),
    type: (patch.type || 'hospital') as OrganizationType,
    region: patch.region || null,
    health_region: patch.healthRegion || null,
    city: patch.city || null,
    country: countryOrDefault(patch.country),
    contact_email: String(patch.contactEmail || '').trim().toLowerCase() || null,
    contact_phone: patch.contactPhone || null,
    bed_capacity: patch.bedCapacity === '' || patch.bedCapacity == null ? null : Number(patch.bedCapacity) || null,
    updated_at: new Date().toISOString(),
  }
  const { error: organizationError } = await supabase
    .from('organizations')
    .update(organizationPayload)
    .eq('id', demo.organization_id)
    .eq('is_demo', true)
  if (organizationError) throw organizationError

  const entitlementPayload = {
    label: String(patch.label || '').trim(),
    contact_name: patch.contactName || null,
    contact_email: String(patch.contactEmail || '').trim().toLowerCase() || null,
    valid_from: patch.validFrom,
    valid_until: patch.validUntil,
    updated_at: new Date().toISOString(),
  }
  const { data, error } = await supabase
    .from('platform_demo_entitlements')
    .update(entitlementPayload)
    .eq('id', demo.id)
    .select(demoSelect)
    .single()
  if (error) throw error
  return data
}

// A fresh link for a Demo user to set a password and sign in (to pass on by hand).
export async function getPlatformDemoAccessLink({ entitlementId, userId }: { entitlementId?: string | null; userId?: string | null }): Promise<string> {
  if (!supabase || !entitlementId || !userId) throw new Error('SUPABASE_NOT_CONFIGURED')
  const result = await invokeAuthenticatedFunction('create-demo-access', { action: 'access_link', entitlementId, userId })
  return result?.link || ''
}

// One more evaluator in an existing Demo (same rules as the wizard).
export async function addPlatformDemoEvaluator({ entitlementId, evaluator }: { entitlementId?: string | null; evaluator: DemoEvaluatorInput }): Promise<{ evaluator?: DemoCreatedEvaluator } | null> {
  if (!supabase || !entitlementId) throw new Error('SUPABASE_NOT_CONFIGURED')
  return invokeAuthenticatedFunction('create-demo-access', { action: 'add_evaluator', entitlementId, evaluator })
}
