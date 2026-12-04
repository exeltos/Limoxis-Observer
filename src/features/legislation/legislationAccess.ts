import { useMemo } from 'react'
import { useTenant } from '../../core/tenant/TenantContext'
import { can, CAPABILITIES, ROLES } from '../../core/permissions/roles'
import { isDemoDataEnvironment } from '../../core/data/dataEnvironment'

// Who reads the hospital's legislation register (Quality), who keeps it
// (Quality management) and who keeps the platform's library (the Platform Owner).
// From the Kitchen, the kitchen manager also keeps the food texts.
export function useLegislationAccess() {
  const { role, actualRole, isRolePreview, membership } = useTenant()
  const addOns = membership?.capabilities ?? [], custom = membership?.customCapabilities ?? []
  const isPlatformOwner = !isRolePreview && actualRole === ROLES.PLATFORM_OWNER
  const canManage = isPlatformOwner || can(role, CAPABILITIES.MANAGE_QUALITY, addOns, custom)
  // The kitchen manager keeps the food legislation from the Kitchen, without Quality (the database allows only topic «food»).
  const canManageKitchen = isPlatformOwner || can(role, CAPABILITIES.MANAGE_KITCHEN, addOns, custom)
  const canViewQuality = canManage || can(role, CAPABILITIES.VIEW_QUALITY, addOns, custom)
  const isDemo = isDemoDataEnvironment()
  return useMemo(() => ({ isPlatformOwner, canManage, canManageKitchen, canViewQuality, isDemo }), [isPlatformOwner, canManage, canManageKitchen, canViewQuality, isDemo])
}
