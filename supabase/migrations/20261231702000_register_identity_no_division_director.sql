-- Department registers: the Division Director reads the indicators and the values, never the patients' names
-- (owner, 15/12/2026). The names were hidden only on screen; the identity tables let anyone with the department
-- in scope read them, and the Division Director has every department of the division in scope.
create or replace function private.register_can_read_identity(p_register_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.department_registers r where r.id = p_register_id and (
    public.current_user_is_platform_owner()
    or (r.department_id is not null
      and public.current_user_has_department_scope(r.organization_id, r.department_id)
      and not private.current_user_is_division_director(r.organization_id))));
$$;
grant execute on function private.register_can_read_identity(uuid) to authenticated;
