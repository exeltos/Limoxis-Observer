import { supabase, invokeAuthenticatedFunction } from '../supabase/client'
import type { Database } from '../supabase/database.types'
import type { Membership, Tenant } from './tenantTypes'

type Tables = Database['public']['Tables']
type OrganizationType = Database['public']['Enums']['organization_type']
type OrganizationStatus = Database['public']['Enums']['organization_status']

// organizations.country is required by the database; an empty field means Greece.
export const DEFAULT_COUNTRY = 'Ελλάδα'
export const countryOrDefault = (value: unknown): string => String(value || '').trim() || DEFAULT_COUNTRY
import { kitchenDepartmentCapabilities } from '../permissions/kitchenDepartment'
import { dialysisDepartmentCapabilities } from '../permissions/dialysisDepartment'
import { isOwnerPreview,previewDeletionImpact,previewDemoSeedResult,previewDemos,previewMemberships,previewOrganizationMembers,previewPlatformMembers,previewPlatformUsers } from '../preview/ownerPreview'

export async function listMemberships(userId: string | null | undefined): Promise<Membership[]> {
  if (!supabase || !userId) return []
  return loadMemberships('user_id', userId)
}

// The Owner's «Προβολή ως» a specific user: that user's membership as the user's own session builds it (role, departments,
// add-ons, custom role), read under the Owner's access. Null when it is not active.
export async function getPreviewMembership(membershipId: string | null | undefined): Promise<Membership | null> {
  if (!supabase || !membershipId) return null
  return (await loadMemberships('id', membershipId))[0] || null
}

async function loadMemberships(column: 'user_id' | 'id', value: string): Promise<Membership[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('organization_members')
    .select(`
      id, role, status, custom_role_id, screen_guides,
      custom_role:custom_roles(id, name, capabilities:custom_role_capabilities(capability)),
      organization:organizations(id, name, code, type, status, is_demo, roster_department_ids, operating_profile, enabled_addons, enabled_modules, idle_lock_minutes, branding, product_brand, screen_guides_enabled, lira_launcher_enabled, rosters_enabled, patient_stays_enabled),
      scopes:organization_member_scopes(department_id, department:departments(name, is_kitchen, is_dialysis, is_active)),
      add_ons:organization_member_capabilities(capability),
      assignments:work_assignments(id, assignment_type, source_type, source_id, status, due_at, department_id)
    `)
    .eq(column, value)
    .eq('status', 'active')
  if (error) throw error
  const active = (data ?? []).filter((membership) => membership.organization?.status === 'active')
  const menu = await departmentMenuSources(active.flatMap((membership) => (membership.scopes ?? []).map((item) => item.department_id).filter(Boolean)))
  return active
    .map((membership) => ({
    ...membership,
    registerDepartmentIds: menu.registers,
    supplierDepartmentIds: menu.suppliers,
    departmentIds: (membership.scopes ?? []).map((item) => item.department_id).filter(Boolean),
    departmentName: (membership.scopes ?? []).map((item) => item.department?.name).find(Boolean) || '',
    // Every department of the scopes by name: the calendar matches its items by the department's name.
    departmentNames: (membership.scopes ?? []).map((item) => item.department?.name).filter((name): name is string => Boolean(name)),
    // The member's department is a dialysis unit (an active one, as in dialysisDepartmentCapabilities).
    dialysisUnit: (membership.scopes ?? []).some((item) => item.department?.is_dialysis && item.department.is_active !== false),
    capabilities: (membership.add_ons ?? []).map((item) => item.capability).filter(Boolean),
    // The kitchen's (departments.is_kitchen) and the dialysis unit's (departments.is_dialysis) capabilities of their staff, as the database grants them.
    customCapabilities: [...new Set([...(membership.custom_role?.capabilities ?? []).map((item) => item.capability).filter(Boolean), ...kitchenDepartmentCapabilities(membership.role, membership.scopes), ...dialysisDepartmentCapabilities(membership.role, membership.scopes)])],
    assignments: (membership.assignments ?? []).filter((item) => item.status !== 'completed' && item.status !== 'cancelled'),
    }))
}

// The departments of the member's scopes that have an active register / an active supplier (the menu shows «Μητρώα» and
// «Προμηθευτές» only for them). Read under the member's own row-level security (department_registers_read and
// quality_suppliers_department_read let a member read the rows of the departments of their scope). A failed read gives
// undefined: the menu then keeps both entries rather than hiding them.
async function departmentMenuSources(departmentIds: string[]): Promise<{ registers?: string[], suppliers?: string[] }> {
  const ids = [...new Set(departmentIds)]
  if (!supabase || !ids.length) return { registers: [], suppliers: [] }
  const [registers, suppliers] = await Promise.all([
    supabase.from('department_registers').select('department_id').in('department_id', ids).eq('status', 'active'),
    supabase.from('quality_suppliers').select('department_ids').overlaps('department_ids', ids).neq('status', 'inactive'),
  ])
  return {
    registers: registers.error ? undefined : [...new Set((registers.data ?? []).map((row) => row.department_id).filter((id): id is string => Boolean(id)))],
    suppliers: suppliers.error ? undefined : [...new Set((suppliers.data ?? []).flatMap((row) => row.department_ids ?? []).filter((id) => ids.includes(id)))],
  }
}

const OWNER_ORGANIZATION_COLUMNS = 'id, name, code, type, status, region, health_region, city, country, contact_email, contact_phone, bed_capacity, paused_at, is_demo, operating_profile, enabled_addons, enabled_modules, idle_lock_minutes, branding, product_brand, screen_guides_enabled, lira_launcher_enabled, rosters_enabled, roster_department_ids, patient_stays_enabled, deletion_scheduled_at'
const platformOwnerMembership = (organization: Tenant): Membership => ({
  id: `platform-owner:${organization.id}`,
  role: 'platform_owner',
  status: 'active',
  organization,
  departmentIds: [],
  capabilities: [],
  customCapabilities: [],
  assignments: [],
  platformSynthetic: true,
})

export async function listPlatformOwnerOrganizations(): Promise<Membership[]> {
  if (isOwnerPreview()) return previewMemberships() as Membership[]
  if (!supabase) return []
  const { data, error } = await supabase
    .from('organizations')
    .select(OWNER_ORGANIZATION_COLUMNS)
    .eq('is_demo', false)
    .order('name', { ascending: true })
  if (error) throw error
  return (data ?? []).map(platformOwnerMembership)
}

// The Platform Owner enters a Demo organization (theirs or an evaluator's) the
// same way as a hospital: a synthetic membership. Demos stay out of the
// organization list above.
export async function getPlatformOwnerDemoMembership(organizationId: string | null | undefined): Promise<Membership | null> {
  if (!supabase || !organizationId) return null
  const { data, error } = await supabase
    .from('organizations')
    .select(OWNER_ORGANIZATION_COLUMNS)
    .eq('id', organizationId)
    .eq('is_demo', true)
    .maybeSingle()
  if (error) throw error
  return data ? platformOwnerMembership(data) : null
}

// The Platform Owner's own Demo: a real Demo organization with the same data
// pack as the evaluators' Demos (created and filled the first time).
export async function openPlatformOwnerDemo(): Promise<string | null> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('platform_open_owner_demo')
  if (error) throw error
  return data
}

// Inside a Demo organization a member switches their own role for real, so the
// database returns exactly what that role sees (department roles get one department).
export async function switchDemoRole(organizationId: string, role: string, departmentId: string | null = null) {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('demo_switch_my_role', { p_organization_id: organizationId, p_role: role, p_department_id: (departmentId || null) as string | undefined })
  if (error) throw error
  return data
}

// The evaluator brings their own Demo back to the starting data (the database
// refuses any organization that is not a Demo or that the caller is not in).
export async function resetMyDemoData(organizationId: string | null | undefined) {
  if (!organizationId) throw new Error('DEMO_ORGANIZATION_REQUIRED')
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('demo_reset_my_organization', { p_organization_id: organizationId })
  if (error) throw error
  return data
}

// What the signed-in evaluator may know about their own Demos (dates, state, open).
export async function loadCurrentDemoAccess() {
  if (!supabase) return []
  const { data, error } = await supabase.rpc('current_demo_access')
  if (error) throw error
  return Array.isArray(data) ? data : []
}

export interface NewOrganization {
  name: string
  code: string
  type?: OrganizationType
  status?: OrganizationStatus
  region?: string | null
  healthRegion?: string | null
  city?: string | null
  country?: string
  contactEmail?: string | null
  contactPhone?: string | null
  bedCapacity?: string | number | null
}

export async function createPlatformOrganization({ name, code, type = 'hospital', status = 'active', region = null, healthRegion = null, city = null, country = '', contactEmail = null, contactPhone = null, bedCapacity = null }: NewOrganization) {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  const { data, error } = await supabase
    .from('organizations')
    .insert({ name: name.trim(), code: code.trim().toUpperCase(), type, status, region: region || null, health_region: healthRegion || null, city: city || null, country: countryOrDefault(country), contact_email: contactEmail || null, contact_phone: contactPhone || null, bed_capacity: bedCapacity ? Number(bedCapacity) : null, is_demo: false })
    .select('id, name, code, type, status, region, health_region, city, country, contact_email, contact_phone, bed_capacity, paused_at, is_demo, operating_profile, enabled_addons, enabled_modules, idle_lock_minutes, branding')
    .single()
  if (error) throw error
  return data
}

export async function createOrganizationUser({ organizationId, fullName, role, email = null, departmentId }: { organizationId: string; fullName: string; role: string; email?: string | null; departmentId?: string | null }) {
  return invokeAuthenticatedFunction('create-organization-user', { organizationId, fullName: fullName.trim(), role, email, ...(departmentId !== undefined ? { departmentId } : {}) })
}

export async function listPlatformOrganizationMembers() {
  if (isOwnerPreview()) return previewPlatformMembers()
  if (!supabase) return []
  const { data, error } = await supabase
    .from('organization_members')
    .select('id, organization_id, user_id, role, status, organization:organizations(id,name,code,is_demo)')
  if (error) throw error
  return (data ?? []).filter((membership) => !membership.organization?.is_demo)
}

// The latest invitation of each user, per organization: accepted, pending,
// expired or revoked (null when there was none).
type InvitationRow = Pick<Tables['account_invitations']['Row'], 'expires_at' | 'accepted_at' | 'revoked_at'>
export type InvitationState = 'accepted' | 'revoked' | 'expired' | 'pending' | null

export const invitationState = (invite: InvitationRow | null | undefined): InvitationState => !invite ? null : invite.accepted_at ? 'accepted' : invite.revoked_at ? 'revoked' : new Date(invite.expires_at) < new Date() ? 'expired' : 'pending'

// Everyone on the platform, for the Platform Owner's "Users": one row per
// membership (hospital or Demo) with the person, the role, the organization,
// the membership status and the latest invitation; people with no
// organization (the Platform Owner, an account left without one) on their own.
// Μια γραμμή της λίστας «Χρήστες» του Ιδιοκτήτη πλατφόρμας.
export interface PlatformUser {
  id: string
  userId: string
  name: string
  email: string
  username: string
  role: string | null
  status: string
  invitation: InvitationState
  organization: { id: string; name: string; code: string; is_demo: boolean } | null
  demoId: string | null
  kind: 'demo' | 'hospital' | 'platform' | 'none'
  createdAt: string
}

export async function listPlatformUsers(): Promise<PlatformUser[]> {
  if (isOwnerPreview()) return previewPlatformUsers()
  if (!supabase) return []
  const [members, profiles, invitations, demos] = await Promise.all([
    supabase.from('organization_members').select('id,organization_id,user_id,role,status,created_at,organization:organizations(id,name,code,is_demo)'),
    supabase.from('profiles').select('id,full_name,username,contact_email,is_platform_owner,created_at'),
    supabase.from('account_invitations').select('user_id,organization_id,expires_at,accepted_at,revoked_at,created_at,delivery_email').order('created_at', { ascending: false }),
    supabase.from('platform_demo_entitlements').select('id,organization_id').neq('status', 'revoked'),
  ])
  for (const result of [members, profiles]) if (result.error) throw result.error
  const profileById = new Map((profiles.data || []).map(row => [row.id, row]))
  const latestInvite = new Map<string, NonNullable<typeof invitations.data>[number]>()
  for (const invite of invitations.data || []) { const key = `${invite.organization_id}:${invite.user_id}`; if (!latestInvite.has(key)) latestInvite.set(key, invite) }
  const demoByOrg = new Map((demos.data || []).map(row => [row.organization_id, row.id]))
  const withOrganization = new Set<string>()
  const rows: PlatformUser[] = (members.data || []).map(row => {
    withOrganization.add(row.user_id)
    const profile: Partial<NonNullable<typeof profiles.data>[number]> = profileById.get(row.user_id) || {}
    const invite = latestInvite.get(`${row.organization_id}:${row.user_id}`)
    return {
      id: row.id, userId: row.user_id, name: profile.full_name || '—', email: profile.contact_email || invite?.delivery_email || '', username: profile.username || '',
      role: row.role, status: row.status, invitation: invitationState(invite), organization: row.organization || null,
      demoId: demoByOrg.get(row.organization_id) || null, kind: row.organization?.is_demo ? 'demo' : 'hospital', createdAt: row.created_at,
    }
  })
  for (const profile of profiles.data || []) {
    if (withOrganization.has(profile.id)) continue
    rows.push({ id: `profile:${profile.id}`, userId: profile.id, name: profile.full_name || '—', email: profile.contact_email || '', username: profile.username || '',
      role: profile.is_platform_owner ? 'platform_owner' : null, status: 'active', invitation: null, organization: null, demoId: null,
      kind: profile.is_platform_owner ? 'platform' : 'none', createdAt: profile.created_at })
  }
  return rows
}

export async function listPlatformDemos() {
  if (isOwnerPreview()) return previewDemos()
  if (!supabase) return []
  const { data, error } = await supabase
    .from('platform_demo_entitlements')
    .select('id,label,contact_name,contact_email,valid_from,valid_until,status,organization_id,demo_user_id,organization:organizations(id,name,code,is_demo)')
    .neq('status', 'revoked')
    .order('valid_until', { ascending: true })
  if (error) throw error
  return data ?? []
}

// Οι αλλαγές ενός Demo, με τα ονόματα της φόρμας ή της βάσης.
export interface DemoEntitlementPatch {
  label?: string | null
  contactName?: string | null
  contact_name?: string | null
  contactEmail?: string | null
  contact_email?: string | null
  validFrom?: string
  valid_from?: string
  validUntil?: string
  valid_until?: string
  status?: string
}

async function updatePlatformDemoEntitlement(demoId: string | null | undefined, patch: DemoEntitlementPatch) {
  if (!supabase || !demoId) throw new Error('SUPABASE_NOT_CONFIGURED')
  const payload: Tables['platform_demo_entitlements']['Update'] = {}
  if (patch.label !== undefined) payload.label = String(patch.label || '').trim()
  if (patch.contactName !== undefined || patch.contact_name !== undefined) payload.contact_name = patch.contactName ?? patch.contact_name ?? null
  if (patch.contactEmail !== undefined || patch.contact_email !== undefined) payload.contact_email = String(patch.contactEmail ?? patch.contact_email ?? '').trim().toLowerCase() || null
  if (patch.validFrom !== undefined || patch.valid_from !== undefined) payload.valid_from = patch.validFrom ?? patch.valid_from
  if (patch.validUntil !== undefined || patch.valid_until !== undefined) payload.valid_until = patch.validUntil ?? patch.valid_until
  if (patch.status !== undefined) payload.status = patch.status
  payload.updated_at = new Date().toISOString()
  const { data, error } = await supabase.from('platform_demo_entitlements').update(payload).eq('id', demoId).select('id,label,contact_name,contact_email,valid_from,valid_until,status,organization_id,demo_user_id,organization:organizations(id,name,code,is_demo)').single()
  if (error) throw error
  return data
}

export async function setPlatformDemoStatus(demoId: string | null | undefined, status: string) {
  if (!['active', 'paused', 'expired', 'revoked'].includes(status)) throw new Error('INVALID_DEMO_STATUS')
  return updatePlatformDemoEntitlement(demoId, { status })
}

export async function resetPlatformDemoPassword(demo: { organization_id?: string | null; demo_user_id?: string | null } | null | undefined) {
  if (!demo?.organization_id || !demo?.demo_user_id) throw new Error('DEMO_ACCOUNT_NOT_LINKED')
  return manageOrganizationUser({ organizationId: demo.organization_id, userId: demo.demo_user_id, action: 'reset_password' })
}

export async function setPlatformOrganizationStatus(organizationId: string | null | undefined, status: OrganizationStatus) {
  if (!supabase || !organizationId) throw new Error('SUPABASE_NOT_CONFIGURED')
  const patch = { status, paused_at: status === 'suspended' ? new Date().toISOString() : null }
  const { data, error } = await supabase.from('organizations').update(patch).eq('id', organizationId).select().single()
  if (error) throw error
  return data
}

// Τα στοιχεία ενός οργανισμού από τη φόρμα του Ιδιοκτήτη (ονόματα της φόρμας ή της βάσης).
export interface OrganizationPatch {
  name?: string
  code?: string
  type?: OrganizationType
  status?: OrganizationStatus
  region?: string | null
  healthRegion?: string | null
  health_region?: string | null
  city?: string | null
  country?: string | null
  contactEmail?: string | null
  contact_email?: string | null
  contactPhone?: string | null
  contact_phone?: string | null
  bedCapacity?: string | number | null
  bed_capacity?: string | number | null
  operatingProfile?: string
  enabledAddons?: string[]
  enabledModules?: string[] | null
}

export async function updatePlatformOrganization(organizationId: string | null | undefined, patch: OrganizationPatch) {
  if (!supabase || !organizationId) throw new Error('SUPABASE_NOT_CONFIGURED')
  const payload: Tables['organizations']['Update'] = {
    name: patch.name?.trim(), code: patch.code?.trim().toUpperCase(), type: patch.type, status: patch.status,
    region: patch.region || null, health_region: patch.healthRegion || patch.health_region || null, city: patch.city || null,
    country: countryOrDefault(patch.country), contact_email: patch.contactEmail ?? patch.contact_email ?? null,
    contact_phone: patch.contactPhone ?? patch.contact_phone ?? null, bed_capacity: patch.bedCapacity === '' ? null : Number(patch.bedCapacity ?? patch.bed_capacity ?? 0) || null,
    updated_at: new Date().toISOString(),
  }
  if (patch.operatingProfile !== undefined) payload.operating_profile = patch.operatingProfile
  if (patch.enabledAddons !== undefined) payload.enabled_addons = patch.enabledAddons
  if (patch.enabledModules !== undefined) payload.enabled_modules = patch.enabledModules
  const { data, error } = await supabase.from('organizations').update(payload).eq('id', organizationId).eq('is_demo', false).select().single()
  if (error) throw error
  return data
}

export async function listOrganizationMembersDetailed(organizationId: string | null | undefined) {
  if (isOwnerPreview()) return previewOrganizationMembers(organizationId)
  if (!supabase || !organizationId) return []
  const { data: memberRows, error: memberError } = await supabase.from('organization_members')
    .select('id,user_id,role,status,created_at')
    .eq('organization_id', organizationId).order('created_at', { ascending: true })
  if (memberError) throw memberError
  const userIds = [...new Set((memberRows || []).map(row => row.user_id).filter(Boolean))]
  let profiles: Array<Pick<Tables['profiles']['Row'], 'id' | 'full_name' | 'username' | 'contact_email' | 'phone' | 'job_title'>> = []
  let invitations: Array<Pick<Tables['account_invitations']['Row'], 'id' | 'user_id' | 'expires_at' | 'accepted_at' | 'revoked_at' | 'created_at' | 'delivery_email'>> = []
  if (userIds.length) {
    const [{ data: profileRows, error: profileError }, { data: inviteRows, error: inviteError }] = await Promise.all([
      supabase.from('profiles').select('id,full_name,username,contact_email,phone,job_title').in('id', userIds),
      supabase.from('account_invitations').select('id,user_id,expires_at,accepted_at,revoked_at,created_at,delivery_email').eq('organization_id', organizationId).in('user_id', userIds).order('created_at', { ascending: false }),
    ])
    if (profileError) throw profileError
    profiles = profileRows || []
    if (!inviteError) invitations = inviteRows || []
  }
  const profileById = new Map(profiles.map(row => [row.id, row]))
  const latestInviteByUser = new Map<string, (typeof invitations)[number]>()
  for (const invite of invitations) if (!latestInviteByUser.has(invite.user_id)) latestInviteByUser.set(invite.user_id, invite)
  return (memberRows || []).map(row => {
    const profile: Partial<(typeof profiles)[number]> = profileById.get(row.user_id) || {}
    const invite = latestInviteByUser.get(row.user_id)
    const invitationStatus = invitationState(invite)
    return { id: row.id, userId: row.user_id, role: row.role, status: row.status, username: profile.username || '—', name: profile.full_name || '—', email: profile.contact_email || invite?.delivery_email || '', phone: profile.phone || '', jobTitle: profile.job_title || '', invitationStatus, invitationCreatedAt: invite?.created_at || null, invitationExpiresAt: invite?.expires_at || null, createdAt: row.created_at || null }
  })
}

// The departments of each membership (organization_member_scopes), for the Owner's «Προβολή ως» user list, which shows
// only the users of the chosen division or department.
export async function listMembershipDepartments(membershipIds: string[]): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>()
  const ids = [...new Set(membershipIds.filter(Boolean))]
  if (!supabase || !ids.length) return result
  const { data, error } = await supabase.from('organization_member_scopes').select('membership_id,department_id').in('membership_id', ids)
  if (error) throw error
  for (const row of data || []) { if (!row.membership_id || !row.department_id) continue; result.set(row.membership_id, [...(result.get(row.membership_id) || []), row.department_id]) }
  return result
}

export async function manageOrganizationUser(payload: Record<string, unknown>) {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  return invokeAuthenticatedFunction('manage-organization-user', payload)
}

// What deleting these organizations would remove (rows, files, accounts) and
// what blocks it (a real organization that is not suspended, child organizations).
export async function getOrganizationDeletionImpact(organizationIds: ReadonlyArray<string | null | undefined> | null | undefined) {
  const ids = [...new Set((organizationIds || []).filter(Boolean))]
  if (!ids.length) return []
  if (isOwnerPreview()) return previewDeletionImpact(ids)
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('platform_organization_deletion_impact', { p_organization_ids: ids })
  if (error) throw error
  return Array.isArray(data) ? data : []
}

// Clears a Demo organization's data and writes the Demo data pack again
// (Platform Owner; the database refuses any organization that is not a Demo).
export async function resetPlatformDemoData(organizationId: string | null | undefined) {
  if (!organizationId) throw new Error('DEMO_ORGANIZATION_REQUIRED')
  if (isOwnerPreview()) return previewDemoSeedResult()
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('platform_reset_demo_organization', { p_organization_id: organizationId })
  if (error) throw error
  return data
}

// The only delete path: the Edge Function re-checks the owner's password and
// removes data, files and accounts. Several organizations = Demo only.
export async function deletePlatformOrganizations({ organizationIds, password, confirmation }: { organizationIds: string[]; password: string; confirmation: string }) {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  return invokeAuthenticatedFunction('platform-delete-organizations', { organizationIds, password, confirmation })
}

// New Demo from the wizard: organization, data scenario and evaluators in
// one call. Returns the entitlement, the organization, the seed counts and
// each evaluator (username, and a temporary password shown only once).
export async function createPlatformDemoAccess(payload: { contactEmail?: string | null; country?: string | null } & Record<string, unknown>) {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED')
  if (!payload.contactEmail) throw new Error('DEMO_EMAIL_REQUIRED')
  return invokeAuthenticatedFunction('create-demo-access', { ...payload, country: countryOrDefault(payload.country) })
}

// Platform Owner only (RLS): which modules the organization uses. Demos too (owner, 08/12/2026): a Demo can be a
// dialysis centre or a hospital with its dialysis unit unlocked, and «Reset data» then follows its package.
export async function setOrganizationOperatingProfile(organizationId: string | null | undefined, { profile, addons, modules }: { profile: string; addons: string[]; modules: string[] | null }) {
  if (!supabase || !organizationId) throw new Error('SUPABASE_NOT_CONFIGURED')
  const { data, error } = await supabase.from('organizations')
    .update({ operating_profile: profile, enabled_addons: addons, enabled_modules: modules, updated_at: new Date().toISOString() })
    .eq('id', organizationId)
    .select('id, operating_profile, enabled_addons, enabled_modules').single()
  if (error) throw error
  return data
}
