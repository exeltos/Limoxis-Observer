-- Hospital Admin defines, edits and archives checks but does not record or correct their executions (owner,
-- 14/12/2026): an execution is signed by the department staff who did the check at that time.

create or replace function public.current_user_has_capability(target_org uuid, capability_key text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select public.current_user_is_platform_owner()
  or (not private.password_change_pending() and ((
    exists (
      select 1
      from public.organization_members om
      where om.user_id = auth.uid()
        and om.organization_id = target_org
        and om.status = 'active'
        and om.role = 'hospital_admin'
        and capability_key not in ('view_platform','manage_platform','record_dialysis','manage_dialysis','record_hand_hygiene','record_waste','record_antiseptic','record_prevention_bundle','record_pharmacy','manage_pharmacy','execute_control','edit_control_execution')
        and (
          capability_key not in ('view_occupational_health','manage_occupational_health')
          or exists (select 1 from public.organizations o where o.id = target_org and o.is_demo)
        )
    )
    or exists (
      select 1
      from public.organization_members om
      where om.user_id=auth.uid()
        and om.organization_id=target_org
        and om.status='active'
        and (
          exists (
            select 1
            from public.custom_role_capabilities crc
            where crc.custom_role_id=om.custom_role_id
              and crc.capability=capability_key
          )
          or exists (
            select 1
            from public.organization_member_capabilities omc
            where omc.membership_id=om.id
              and (
                (omc.capability='lab_access' and capability_key='view_lab')
                or (omc.capability='quality_access' and capability_key in ('view_quality','view_controls'))
                or (omc.capability='infection_link' and capability_key in ('view_prevention','record_hand_hygiene','record_antiseptic','record_prevention_bundle','record_waste'))
                or (omc.capability='quality_link' and capability_key in ('view_quality','view_indicators','view_controls','execute_control','edit_control_execution'))
                or (omc.capability='hand_hygiene_observer' and capability_key in ('view_prevention','record_hand_hygiene'))
                or (omc.capability='waste_management' and capability_key in ('view_prevention','record_waste'))
              )
          )
          or case capability_key
            when 'view_training' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','hr_office','division_director','quality_manager')
            when 'manage_training' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','quality_manager')
            when 'view_prevention' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse')
            when 'view_lab' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','laboratory','laboratory_head','doctor_reviewer')
            when 'manage_libraries' then om.role in ('hospital_admin','infection_control_lead')
            when 'view_controls' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','quality_manager','division_director')
            when 'manage_controls' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
            when 'view_indicators' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','pharmacy','doctor_reviewer','quality_manager','hospital_director')
            when 'manage_indicators' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
            when 'record_pharmacy' then om.role in ('infection_control_lead','pharmacy')
            when 'record_prevalence_survey' then om.role in ('hospital_admin','infection_control_lead','infection_control_member')
            when 'record_hand_hygiene' then om.role in ('link_nurse')
            when 'record_waste' then om.role in ('link_nurse')
            when 'record_antiseptic' then om.role in ('link_nurse')
            when 'record_prevention_bundle' then om.role in ('link_nurse')
            when 'view_kitchen' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
            when 'record_kitchen' then om.role in ('hospital_admin','quality_manager')
            when 'manage_kitchen' then om.role in ('hospital_admin','quality_manager')
            when 'view_executive_dashboard' then om.role in ('hospital_admin','hospital_director')
            when 'view_interviews' then om.role in ('hospital_admin','hr_office')
            when 'manage_interviews' then om.role in ('hospital_admin','hr_office')
            when 'view_dialysis' then om.role in ('hospital_admin','infection_control_lead','infection_control_member')
            when 'record_dialysis' then om.role in ('infection_control_lead','infection_control_member')
            when 'manage_dialysis' then om.role in ('infection_control_lead')
            when 'report_incident' then true
            else false
          end
        )
    )
    or (capability_key in ('view_training','view_indicators') and private.current_user_acts_as_blood_bank_manager(target_org))
  )
  and not (capability_key = any (private.org_disabled_capabilities(target_org)))));
$function$;

create or replace function public.current_user_has_governance_capability(target_org uuid, requested_capability text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select public.current_user_is_platform_owner() or (
    public.current_user_has_capability(target_org,requested_capability)
    or exists (
      select 1
      from public.organization_members om
      where om.organization_id=target_org
        and om.user_id=auth.uid()
        and om.status='active'
        and case requested_capability
          when 'view_committees' then om.role in ('hospital_admin','infection_control_lead','quality_manager','committee_secretariat')
          when 'manage_committees' then om.role in ('hospital_admin','infection_control_lead')
          when 'create_committee' then om.role in ('hospital_admin','infection_control_lead')
          when 'manage_committee_members' then om.role in ('hospital_admin','infection_control_lead','committee_secretariat')
          when 'create_committee_meeting' then om.role in ('hospital_admin','infection_control_lead','committee_secretariat')
          when 'edit_committee_minutes' then om.role in ('hospital_admin','infection_control_lead','committee_secretariat')
          when 'finalize_committee_minutes' then om.role in ('hospital_admin','infection_control_lead','committee_secretariat')
          when 'manage_committee_decisions' then om.role in ('hospital_admin','infection_control_lead','committee_secretariat')
          when 'manage_committee_documents' then om.role in ('hospital_admin','infection_control_lead','committee_secretariat')
          when 'archive_committee' then om.role in ('hospital_admin','infection_control_lead')
          when 'view_documents' then true
          when 'manage_documents' then om.role in ('hospital_admin','quality_manager')
          when 'submit_document_review' then om.role in ('hospital_admin','quality_manager')
          when 'approve_document' then om.role in ('hospital_admin','quality_manager')
          when 'publish_document' then om.role in ('hospital_admin','quality_manager')
          when 'supersede_document' then om.role in ('hospital_admin','quality_manager')
          when 'archive_document' then om.role in ('hospital_admin','quality_manager')
          when 'delete_document_draft' then om.role in ('hospital_admin','quality_manager')
          when 'execute_control' then om.role in ('infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','quality_manager')
          when 'edit_control_definition' then om.role in ('hospital_admin','infection_control_lead','department_manager','quality_manager')
          when 'edit_control_execution' then om.role in ('infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','quality_manager')
          when 'void_control_execution' then om.role in ('hospital_admin','infection_control_lead','department_manager','quality_manager')
          when 'archive_control_definition' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
          when 'delete_control_draft' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
          else false
        end
    )
    or (requested_capability in ('edit_control_definition','void_control_execution') and private.current_user_acts_as_blood_bank_manager(target_org))
  );
$function$;
