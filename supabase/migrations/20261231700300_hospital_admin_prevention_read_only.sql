-- Hospital Admin reads Prevention but does not record in it (owner, 14/12/2026): hand hygiene, waste,
-- antiseptic consumption and prevention bundles are recorded by link nurses, department staff and Infection
-- Control. Restrictive policies, so the existing permissive policies are left untouched.

create policy hand_hygiene_sessions_admin_no_insert on public.hand_hygiene_sessions as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy hand_hygiene_sessions_admin_no_update on public.hand_hygiene_sessions as restrictive for update to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]))
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy hand_hygiene_sessions_admin_no_delete on public.hand_hygiene_sessions as restrictive for delete to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

create policy hand_hygiene_observations_admin_no_insert on public.hand_hygiene_observations as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy hand_hygiene_observations_admin_no_update on public.hand_hygiene_observations as restrictive for update to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]))
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy hand_hygiene_observations_admin_no_delete on public.hand_hygiene_observations as restrictive for delete to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

create policy waste_measurements_admin_no_insert on public.waste_measurements as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy waste_measurements_admin_no_update on public.waste_measurements as restrictive for update to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]))
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy waste_measurements_admin_no_delete on public.waste_measurements as restrictive for delete to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

create policy antiseptic_consumption_periods_admin_no_insert on public.antiseptic_consumption_periods as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy antiseptic_consumption_periods_admin_no_update on public.antiseptic_consumption_periods as restrictive for update to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]))
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy antiseptic_consumption_periods_admin_no_delete on public.antiseptic_consumption_periods as restrictive for delete to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

create policy prevention_bundle_assessments_admin_no_insert on public.prevention_bundle_assessments as restrictive for insert to authenticated
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy prevention_bundle_assessments_admin_no_update on public.prevention_bundle_assessments as restrictive for update to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]))
  with check (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));
create policy prevention_bundle_assessments_admin_no_delete on public.prevention_bundle_assessments as restrictive for delete to authenticated
  using (public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array['hospital_admin']::public.app_role[]));

-- The recycle bin: a prevention bundle assessment joins the laboratory sample among the records Hospital Admin
-- does not delete.
do $$
declare
  v_def text := pg_get_functiondef('public.bin_delete(text,uuid,text,text,text)'::regprocedure);
  v_old text := 'if p_table = ''laboratory_samples'' and not public.current_user_is_platform_owner()';
  v_new text := 'if p_table in (''laboratory_samples'', ''prevention_bundle_assessments'') and not public.current_user_is_platform_owner()';
begin
  if position(v_new in v_def) > 0 then
    return;
  end if;
  if position(v_old in v_def) = 0 then
    raise exception 'bin_delete: anchor not found';
  end if;
  execute replace(v_def, v_old, v_new);
end
$$;
