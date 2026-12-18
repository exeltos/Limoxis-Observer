-- Department meetings: the Department User reads them and writes none (owner, 18/12/2026).
-- The meetings, their participants, topics, decisions and trainings keep their permissive
-- policies; a restrictive policy per write command closes them to a member whose role is
-- department_user, unless that member was also given manage_quality.

create or replace function private.current_user_is_meetings_reader(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select p_organization_id is not null
    and exists (
      select 1
        from public.organization_members om
       where om.user_id = auth.uid()
         and om.organization_id = p_organization_id
         and om.status = 'active'
         and om.role = 'department_user'
    )
    and not coalesce(public.current_user_has_capability(p_organization_id, 'manage_quality'), false);
$function$;
revoke all on function private.current_user_is_meetings_reader(uuid) from public, anon;
grant execute on function private.current_user_is_meetings_reader(uuid) to authenticated;

do $do$
declare
  v_table text;
  v_command text;
  v_policy text;
begin
  foreach v_table in array array['quality_department_meetings','quality_department_meeting_participants','quality_department_meeting_topics','quality_department_meeting_decisions','quality_department_meeting_trainings'] loop
    if to_regclass(format('public.%I', v_table)) is null then
      continue;
    end if;
    foreach v_command in array array['insert','update','delete'] loop
      v_policy := left(v_table, 40) || '_du_read_only_' || v_command;
      if exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = v_table and p.policyname = v_policy) then
        continue;
      end if;
      if v_command = 'insert' then
        execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (not private.current_user_is_meetings_reader(organization_id))', v_policy, v_table);
      elsif v_command = 'update' then
        execute format('create policy %I on public.%I as restrictive for update to authenticated using (not private.current_user_is_meetings_reader(organization_id)) with check (not private.current_user_is_meetings_reader(organization_id))', v_policy, v_table);
      else
        execute format('create policy %I on public.%I as restrictive for delete to authenticated using (not private.current_user_is_meetings_reader(organization_id))', v_policy, v_table);
      end if;
    end loop;
  end loop;
end
$do$;
