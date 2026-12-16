-- Hospital Admin reads the Laboratory but does not do its work (owner, 14/12/2026):
-- no registering, editing or deleting a sample, no result, antibiogram, resistance
-- classification or critical-result communication. Proposing a positive
-- (laboratory_sample_proposals) and notifiable-disease reports stay as they are.
-- Restrictive policies, so the existing permissive policies are left untouched.

create policy laboratory_samples_admin_no_insert on public.laboratory_samples as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy laboratory_samples_admin_no_update on public.laboratory_samples as restrictive for update to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]))
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy laboratory_samples_admin_no_delete on public.laboratory_samples as restrictive for delete to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

create policy antimicrobial_susceptibility_results_admin_no_insert on public.antimicrobial_susceptibility_results as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy antimicrobial_susceptibility_results_admin_no_update on public.antimicrobial_susceptibility_results as restrictive for update to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]))
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy antimicrobial_susceptibility_results_admin_no_delete on public.antimicrobial_susceptibility_results as restrictive for delete to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

create policy amr_classifications_admin_no_insert on public.amr_classifications as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy amr_classifications_admin_no_update on public.amr_classifications as restrictive for update to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]))
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy amr_classifications_admin_no_delete on public.amr_classifications as restrictive for delete to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

create policy critical_result_communications_admin_no_insert on public.critical_result_communications as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

-- The recycle bin: Hospital Admin deletes any record except a laboratory sample.
do $$
declare
  v_def text := pg_get_functiondef('public.bin_delete(text,uuid,text,text,text)'::regprocedure);
  v_old text := '  -- Who may: the Platform Owner and the Hospital Admin any record;';
  v_new text := '  -- A laboratory sample is the laboratory''s: Hospital Admin does not delete it (owner, 14/12/2026).
  if p_table = ''laboratory_samples'' and not public.current_user_is_platform_owner()
    and public.current_user_has_org_role(v_org, array[''hospital_admin'']::public.app_role[]) then
    raise exception ''BIN_NOT_ALLOWED'' using errcode = ''42501'';
  end if;

  -- Who may: the Platform Owner and the Hospital Admin any record;';
begin
  if position('laboratory sample is the laboratory' in v_def) > 0 then
    return;
  end if;
  if position(v_old in v_def) = 0 then
    raise exception 'bin_delete: anchor not found';
  end if;
  execute replace(v_def, v_old, v_new);
end
$$;
