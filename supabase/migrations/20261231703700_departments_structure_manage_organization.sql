-- The hospital's departments: one common rule for every role (owner, 19/12/2026). The structure of a department
-- (a new department, its name, code, type, laboratory flag, active or not, deleting it) is changed only by whoever
-- holds manage_organization (the Hospital Admin, or a custom role given it). The other settings keep their own
-- rules: patient days (Bed days), and the kitchen and dialysis unit flags. A new department marked as the dialysis
-- unit stays open to manage_dialysis («New dialysis unit» on the dialysis screen).
-- Server work without a user (sync, service) is not checked.

create or replace function private.departments_structure_guard()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_org uuid := coalesce(new.organization_id, old.organization_id);
begin
  if auth.uid() is null or public.current_user_has_capability(v_org, 'manage_organization') then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    if new.is_dialysis is true and public.current_user_has_capability(v_org, 'manage_dialysis') then
      return new;
    end if;
    raise exception 'Only the hospital administration creates departments' using errcode = '42501';
  elsif tg_op = 'UPDATE' then
    if new.organization_id is distinct from old.organization_id
      or new.name is distinct from old.name
      or new.code is distinct from old.code
      or new.department_type is distinct from old.department_type
      or new.is_active is distinct from old.is_active
      or new.is_laboratory is distinct from old.is_laboratory then
      raise exception 'Only the hospital administration changes a department' using errcode = '42501';
    end if;
    return new;
  end if;
  raise exception 'Only the hospital administration deletes departments' using errcode = '42501';
end
$function$;

do $do$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.departments'::regclass and tgname = 'departments_structure_guard') then
    create trigger departments_structure_guard before insert or update or delete on public.departments
      for each row execute function private.departments_structure_guard();
  end if;
end
$do$;
