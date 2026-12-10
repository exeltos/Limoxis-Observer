-- Προϊστάμενος εργαστηρίου (20261231659900): ό,τι ισχύει στη βάση για τον ρόλο «laboratory» ισχύει και για τον
-- Προϊστάμενο (ο Προϊστάμενος είναι υπερσύνολο του Εργαζόμενου εργαστηρίου). Η διάκριση του Εργαζόμενου (χωρίς
-- επικύρωση, επανέναρξη, ενημέρωση κρίσιμων, ταξινόμηση αντοχής) είναι στα δικαιώματα της εφαρμογής, όπως και πριν:
-- η βάση δεν ξεχώριζε αυτές τις ενέργειες ούτε για τον «laboratory».
--
-- 1. Οι πολιτικές που ρωτούν «έχει ο χρήστης έναν από αυτούς τους ρόλους;» (current_user_has_org_role, has_org_role,
--    και μέσω αυτών private.fast_orgs_role) δέχονται τον Προϊστάμενο όπου δέχονται τον «laboratory».
--    Έτσι δεν αλλάζει καμία υπάρχουσα πολιτική.
create or replace function public.current_user_has_org_role(target_org uuid, allowed_roles app_role[])
returns boolean language sql stable security definer set search_path = public
as $function$
  select public.current_user_is_platform_owner() or (private.network_access_block() is null and exists (
    select 1 from public.organization_members om
    where om.user_id = auth.uid() and om.organization_id = target_org and om.status = 'active'
      and (om.role = any(allowed_roles) or (om.role = 'laboratory_head' and 'laboratory'::public.app_role = any(allowed_roles)))
  ));
$function$;

create or replace function public.has_org_role(target_org uuid, allowed_roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $function$
  select public.current_user_is_platform_owner() or (not private.password_change_pending() and exists(
    select 1 from public.organization_members
    where organization_id = target_org and user_id = auth.uid() and status = 'active'
      and (role = any(allowed_roles) or (role = 'laboratory_head' and 'laboratory'::public.app_role = any(allowed_roles)))
  ));
$function$;

-- 2. Οι κατάλογοι ρόλων των δικαιωμάτων (view_lab, view_controls, execute_control, edit_control_execution).
--    Η πλήρης τρέχουσα μορφή: 20261231609000 μαζί με όσα πρόσθεσαν το 20261231647400 (επιπλέον ρόλοι χρήστη)
--    και το 20261231648900 (αιμοκάθαρση).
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
        and capability_key not in ('view_platform','manage_platform')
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
            when 'view_training' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','hr_office','division_director','quality_manager')
            when 'manage_training' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','quality_manager')
            when 'view_prevention' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse')
            when 'view_lab' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','laboratory','laboratory_head','doctor_reviewer')
            when 'manage_libraries' then om.role in ('hospital_admin','infection_control_lead')
            when 'view_controls' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','quality_manager','division_director')
            when 'manage_controls' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
            when 'view_indicators' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','pharmacy','doctor_reviewer','quality_manager','hospital_director')
            when 'manage_indicators' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
            when 'record_pharmacy' then om.role in ('hospital_admin','infection_control_lead','pharmacy')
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
            when 'record_dialysis' then om.role in ('hospital_admin','infection_control_lead','infection_control_member')
            when 'manage_dialysis' then om.role in ('hospital_admin','infection_control_lead')
            when 'report_incident' then true
            else false
          end
        )
    )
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
          when 'execute_control' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','quality_manager')
          when 'edit_control_definition' then om.role in ('hospital_admin','infection_control_lead','department_manager','quality_manager')
          when 'edit_control_execution' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','quality_manager')
          when 'void_control_execution' then om.role in ('hospital_admin','infection_control_lead','department_manager','quality_manager')
          when 'archive_control_definition' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
          when 'delete_control_draft' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
          else false
        end
    )
  );
$function$;


-- 3. Demo: ο χρήστης μπορεί να διαλέξει και τον Προϊστάμενο εργαστηρίου.
create or replace function public.demo_switch_my_role(p_organization_id uuid, p_role text, p_department_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_membership uuid := (select om.id from public.organization_members om
    where om.organization_id = p_organization_id and om.user_id = auth.uid() and om.status = 'active' limit 1);
  v_department uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.organizations o where o.id = p_organization_id and o.is_demo) then
    raise exception 'Roles can be switched only in a Demo organization' using errcode = '42501';
  end if;
  if v_membership is null then
    raise exception 'Not a member of this Demo' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('hospital_admin', 'infection_control_lead', 'infection_control_member', 'department_manager', 'link_nurse',
      'department_user', 'laboratory', 'laboratory_head', 'committee_secretariat', 'hr_office', 'pharmacy', 'occupational_physician', 'doctor_reviewer', 'quality_manager') then
    raise exception 'This role cannot be chosen in a Demo' using errcode = '22023';
  end if;

  if p_role in ('department_manager', 'link_nurse', 'department_user', 'laboratory', 'laboratory_head') then
    v_department := coalesce(
      (select d.id from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id),
      (select d.id from public.departments d where d.organization_id = p_organization_id order by (d.code = 'ΜΕΘ') desc, d.name limit 1));
  end if;

  perform set_config('limoxis.demo_role_switch', 'on', true);
  update public.organization_members om set role = p_role::public.app_role, custom_role_id = null where om.id = v_membership;
  perform set_config('limoxis.demo_role_switch', 'off', true);

  delete from public.organization_member_scopes s where s.membership_id = v_membership;
  if v_department is not null then
    insert into public.organization_member_scopes(membership_id, department_id) values (v_membership, v_department);
  end if;

  return jsonb_build_object('role', p_role, 'departmentId', v_department);
end;
$function$;
-- create or replace κρατά τα δικαιώματα εκτέλεσης (μόνο authenticated, 20261013120000).
