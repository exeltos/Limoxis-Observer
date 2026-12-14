import {describe,expect,it} from 'vitest'
import {ADD_ON_CAPABILITIES,ROLES,roleCapabilities,addonCapabilityMap} from '../src/core/permissions/systemRoleMatrix'
import {CAPABILITIES} from '../src/core/permissions/capabilityCatalogue'
import { readSource } from './helpers/readSource'

const roleMigration=readSource('supabase/migrations/20260902132048_laboratory_role_alignment_and_attachment_scope.sql')
const finalizationMigration=readSource('supabase/migrations/20260902132420_laboratory_capability_scope_and_ast_finalization.sql')

describe('Laboratory authorization alignment',()=>{
  // The laboratory work is the laboratory's; Hospital Admin reads, exports and proposes a positive (owner, 14/12/2026).
  it('lets Hospital Admin read the Laboratory but not do its work',()=>{
    expect(roleCapabilities[ROLES.HOSPITAL_ADMIN]).toContain(CAPABILITIES.VIEW_LAB)
    expect(roleCapabilities[ROLES.HOSPITAL_ADMIN]).toContain(CAPABILITIES.PROPOSE_LAB_POSITIVE)
    for(const capability of [CAPABILITIES.MANAGE_LAB_SAMPLES,CAPABILITIES.REQUEST_LAB_SAMPLES,CAPABILITIES.VALIDATE_LAB_RESULTS,CAPABILITIES.COMMUNICATE_CRITICAL_RESULTS,CAPABILITIES.CLASSIFY_RESISTANCE,CAPABILITIES.REOPEN_LAB_RECORD]){
      expect(roleCapabilities[ROLES.HOSPITAL_ADMIN]).not.toContain(capability)
    }
  })

  it('refuses the same laboratory writes to Hospital Admin in the database',()=>{
    const migration=readSource('supabase/migrations/20261231700100_hospital_admin_lab_read_only.sql')
    for(const table of ['laboratory_samples','antimicrobial_susceptibility_results','amr_classifications','critical_result_communications']){
      expect(migration).toContain(`create policy ${table}_admin_no_insert on public.${table} as restrictive for insert`)
    }
    expect(migration).toContain("if p_table = ''laboratory_samples'' and not public.current_user_is_platform_owner()")
  })

  it('keeps the Laboratory add-on mapped to VIEW_LAB',()=>{
    expect(addonCapabilityMap[ADD_ON_CAPABILITIES.LAB_ACCESS]).toContain(CAPABILITIES.VIEW_LAB)
  })

  it('aligns Platform Owner, Hospital Admin and Doctor Reviewer with Laboratory RLS',()=>{
    expect(roleMigration).toContain("'hospital_admin','infection_control_lead','infection_control_member','laboratory','doctor_reviewer'")
    expect(roleMigration).toContain('current_user_is_platform_owner()')
  })

  it('isolates clinical Laboratory attachments from generic organization-member policies',()=>{
    expect(roleMigration).toContain("entity_type not in ('committee_document','laboratory_sample')")
    expect(roleMigration).toContain('attachments_laboratory_read')
    expect(roleMigration).toContain('attachments_storage_laboratory_read')
  })

  it('requires VIEW_LAB capability for department-scoped access and freezes finalized AST evidence',()=>{
    expect(finalizationMigration).toContain("current_user_has_capability(organization_id,'view_lab')")
    expect(finalizationMigration).toContain('guard_finalized_ast_mutation')
    expect(finalizationMigration).toContain("target_status is distinct from 'draft'")
  })
})
