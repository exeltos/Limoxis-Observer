-- Hospital Admin reads every department's roster and its requests but does not build, change or publish a roster
-- or decide a request (owner, 15/12/2026): the department manager does, as for the Division Director.

do $mig$
declare
  v_table text;
  v_guard text := '(public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array[''hospital_admin'']::public.app_role[]))';
begin
  foreach v_table in array array['department_rosters', 'roster_requests'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = v_table and policyname = v_table || '_admin_no_insert') then
      execute format('create policy %I on public.%I as restrictive for insert to authenticated with check %s', v_table || '_admin_no_insert', v_table, v_guard);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = v_table and policyname = v_table || '_admin_no_update') then
      execute format('create policy %I on public.%I as restrictive for update to authenticated using %s with check %s', v_table || '_admin_no_update', v_table, v_guard, v_guard);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = v_table and policyname = v_table || '_admin_no_delete') then
      execute format('create policy %I on public.%I as restrictive for delete to authenticated using %s', v_table || '_admin_no_delete', v_table, v_guard);
    end if;
  end loop;
end
$mig$;
