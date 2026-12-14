-- Hospital Admin defines department registers, indicators and targets and reads their results, but does not
-- add, change or delete a register's cases or daily rows (owner, 14/12/2026): the department records them.
-- Restrictive policies on every register table and its identity table, and on every register created later.

create or replace function private.add_hospital_admin_register_read_only(p_table text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_command text;
  v_policy text;
  v_guard text := '(public.current_user_is_platform_owner() or not public.current_user_has_org_role(organization_id, array[''hospital_admin'']::public.app_role[]))';
begin
  if p_table is null or to_regclass(format('public.%I', p_table)) is null then
    return;
  end if;
  foreach v_command in array array['insert', 'update', 'delete'] loop
    v_policy := left(p_table, 42) || '_admin_no_' || v_command;
    if exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = p_table and p.policyname = v_policy) then
      continue;
    end if;
    if v_command = 'insert' then
      execute format('create policy %I on public.%I as restrictive for insert to authenticated with check %s', v_policy, p_table, v_guard);
    elsif v_command = 'update' then
      execute format('create policy %I on public.%I as restrictive for update to authenticated using %s with check %s', v_policy, p_table, v_guard, v_guard);
    else
      execute format('create policy %I on public.%I as restrictive for delete to authenticated using %s', v_policy, p_table, v_guard);
    end if;
  end loop;
end
$function$;

create or replace function private.register_fast_policies(p_register_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare r record;
begin
  select id, table_name, kind into r from public.department_registers where id = p_register_id;
  if r.table_name is null then return; end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.table_name and policyname = 'register_read') then
    execute format('alter policy register_read on public.%I using ((select private.register_can_read(%L::uuid)))', r.table_name, r.id);
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.table_name || '_identity' and policyname = 'register_identity_department') then
    execute format('alter policy register_identity_department on public.%I using ((select private.register_can_read_identity(%L::uuid)))', r.table_name || '_identity', r.id);
  end if;
  perform private.add_division_director_read_only(r.table_name);
  perform private.add_division_director_read_only(r.table_name || '_identity');
  perform private.add_hospital_admin_register_read_only(r.table_name);
  perform private.add_hospital_admin_register_read_only(r.table_name || '_identity');
end;
$function$;

do $mig$
declare r record;
begin
  for r in select table_name from public.department_registers where table_name is not null loop
    perform private.add_hospital_admin_register_read_only(r.table_name);
    perform private.add_hospital_admin_register_read_only(r.table_name || '_identity');
  end loop;
end
$mig$;
