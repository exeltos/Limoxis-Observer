-- A staff user (Γενικός Χρήστης) without a custom role sees only the home page, the library and their own
-- incident reports. Department scopes opened ~50 department tables (patients, surveillance, laboratory,
-- meetings, registers) to such a member, so their department scopes no longer count.
create or replace function private.current_user_department_scopes()
 returns text[]
 language sql
 stable security definer
 set search_path to ''
as $function$
  select coalesce(array_agg(om.organization_id::text || ':' || oms.department_id::text), '{}')
  from public.organization_members om join public.organization_member_scopes oms on oms.membership_id = om.id
  where om.user_id = auth.uid() and om.status = 'active'
    and not (om.role = 'staff_user' and om.custom_role_id is null);
$function$;
