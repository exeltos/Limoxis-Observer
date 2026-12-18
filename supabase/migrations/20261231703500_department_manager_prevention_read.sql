-- The Department Manager reads the Prevention of their own department (owner, 18/12/2026):
-- hand hygiene, waste, antiseptic consumption and prevention bundles, read only. New permissive
-- SELECT policies beside the existing ones; the restrictive module and network gates still apply.

create or replace function private.current_user_manager_department_scopes()
returns text[]
language sql
stable security definer
set search_path to ''
as $function$
  select coalesce(array_agg(om.organization_id::text || ':' || oms.department_id::text), '{}')
  from public.organization_members om join public.organization_member_scopes oms on oms.membership_id = om.id
  where om.user_id = auth.uid() and om.status = 'active' and om.role = 'department_manager';
$function$;

grant execute on function private.current_user_manager_department_scopes() to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'hand_hygiene_sessions' and policyname = 'hand_hygiene_sessions_department_manager_read') then
    create policy hand_hygiene_sessions_department_manager_read on public.hand_hygiene_sessions for select to authenticated
      using (department_id is not null and (organization_id::text || ':' || department_id::text) = any ((select private.current_user_manager_department_scopes())::text[]));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'hand_hygiene_observations' and policyname = 'hand_hygiene_observations_department_manager_read') then
    create policy hand_hygiene_observations_department_manager_read on public.hand_hygiene_observations for select to authenticated
      using (exists (
        select 1 from public.hand_hygiene_sessions s
         where s.id = hand_hygiene_observations.session_id
           and s.department_id is not null
           and (s.organization_id::text || ':' || s.department_id::text) = any ((select private.current_user_manager_department_scopes())::text[])));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'waste_measurements' and policyname = 'waste_measurements_department_manager_read') then
    create policy waste_measurements_department_manager_read on public.waste_measurements for select to authenticated
      using (department_id is not null and (organization_id::text || ':' || department_id::text) = any ((select private.current_user_manager_department_scopes())::text[]));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'antiseptic_consumption_periods' and policyname = 'antiseptic_consumption_periods_department_manager_read') then
    create policy antiseptic_consumption_periods_department_manager_read on public.antiseptic_consumption_periods for select to authenticated
      using (department_id is not null and (organization_id::text || ':' || department_id::text) = any ((select private.current_user_manager_department_scopes())::text[]));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'prevention_bundle_assessments' and policyname = 'prevention_bundle_assessments_department_manager_read') then
    create policy prevention_bundle_assessments_department_manager_read on public.prevention_bundle_assessments for select to authenticated
      using (department_id is not null and (organization_id::text || ':' || department_id::text) = any ((select private.current_user_manager_department_scopes())::text[]));
  end if;
end $$;
