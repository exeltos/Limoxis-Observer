-- «Τμήμα εργαστηρίου»: ποιο τμήμα του νοσοκομείου είναι το Εργαστήριο (ιδιοκτήτης 10/12/2026).
-- Ο Διαχειριστής δίνει στο προσωπικό του εργαστηρίου «Προϊστάμενος Τμήματος» ή «Χρήστης Τμήματος» με Τμήμα το
-- Τμήμα εργαστηρίου· η εφαρμογή αποθηκεύει τους ρόλους laboratory_head / laboratory (labDepartmentModel).
--   1. organizations.laboratory_department_id: ρύθμιση νοσοκομείου, δίπλα στο blood_bank_department_id (20261231670000).
--   2. Τα μέλη με ρόλο εργαστηρίου ανήκουν στο Τμήμα εργαστηρίου (organization_member_scopes), όπως οι υβριδικοί
--      στην Αιμοδοσία: έτσι ο Προϊστάμενος εργαστηρίου βλέπει το προσωπικό του (employees_select_authorized,
--      20261231670200) και το εργαστήριο εκτελεί τους ελέγχους του τμήματός του. Δύο triggers κρατούν το εύρος:
--      με τον ρόλο (νέο μέλος ή αλλαγή ρόλου) και όταν οι edge functions ξαναγράφουν τα τμήματα του μέλους.
--   3. RPC set_organization_laboratory_department, όπως η set_organization_blood_bank_department: Ιδιοκτήτης
--      πλατφόρμας ή Διαχειριστής νοσοκομείου, search_path = '', καταγραφή στο system_audit_log. Τα μέλη του
--      εργαστηρίου μεταφέρονται στο νέο τμήμα (φεύγουν από το παλιό).
--   4. demo_switch_my_role: ο ρόλος εργαστηρίου του Demo παίρνει το Τμήμα εργαστηρίου (χωρίς διπλή εγγραφή).
-- Τίποτα δεν διαγράφεται ούτε ανακαλείται από υπάρχοντα αντικείμενα· τα revoke είναι στο
-- docs/sql/laboratory_department_revoke.sql (τα τρέχει ο ιδιοκτήτης).

-- 1. Το Τμήμα εργαστηρίου ------------------------------------------------------------------------------------
alter table public.organizations add column if not exists laboratory_department_id uuid references public.departments(id) on delete set null;
comment on column public.organizations.laboratory_department_id is 'Το τμήμα που είναι το Εργαστήριο: οι Προϊστάμενοι και οι Χρήστες του είναι οι ρόλοι laboratory_head και laboratory.';

-- 2. Τα μέλη του εργαστηρίου ανήκουν στο Τμήμα εργαστηρίου -----------------------------------------------------
-- Νέο μέλος ή αλλαγή ρόλου: ρόλος εργαστηρίου → μπαίνει στο τμήμα· άλλος ρόλος → φεύγει από αυτό.
create or replace function private.organization_members_lab_department()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
declare
  v_lab uuid;
begin
  select o.laboratory_department_id into v_lab from public.organizations o where o.id = new.organization_id;
  if v_lab is null then return null; end if;
  if new.role::text in ('laboratory', 'laboratory_head') then
    insert into public.organization_member_scopes (membership_id, department_id)
    select new.id, v_lab where exists (select 1 from public.departments d where d.id = v_lab)
    on conflict (membership_id, department_id) do nothing;
  elsif tg_op = 'UPDATE' then
    if old.role::text in ('laboratory', 'laboratory_head') then
      delete from public.organization_member_scopes s where s.membership_id = new.id and s.department_id = v_lab;
    end if;
  end if;
  return null;
end;
$function$;
create or replace trigger organization_members_lab_department after insert or update of role on public.organization_members
  for each row execute function private.organization_members_lab_department();

-- Το εύρος ξαναγράφεται (manage-organization-user, create-organization-user: σβήνουν και ξαναγράφουν τα τμήματα):
-- το Τμήμα εργαστηρίου επανέρχεται για τα μέλη με ρόλο εργαστηρίου, όπως η Αιμοδοσία για τους υβριδικούς.
create or replace function private.organization_member_scopes_keep_lab()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
begin
  if exists (
    select 1
    from public.organization_members om
    join public.organizations o on o.id = om.organization_id
    where om.id = old.membership_id
      and om.role::text in ('laboratory', 'laboratory_head')
      and o.laboratory_department_id = old.department_id
  ) and exists (select 1 from public.departments d where d.id = old.department_id) then
    insert into public.organization_member_scopes (membership_id, department_id)
    values (old.membership_id, old.department_id)
    on conflict (membership_id, department_id) do nothing;
  end if;
  return null;
end;
$function$;
create or replace trigger organization_member_scopes_keep_lab after delete on public.organization_member_scopes
  for each row execute function private.organization_member_scopes_keep_lab();

-- 3. RPC -----------------------------------------------------------------------------------------------------

-- Ρύθμιση νοσοκομείου «Τμήμα εργαστηρίου»: Ιδιοκτήτης πλατφόρμας ή Διαχειριστής νοσοκομείου. Δεν μπορεί να είναι
-- το τμήμα της Αιμοδοσίας. Τα μέλη με ρόλο εργαστηρίου μεταφέρονται στο νέο τμήμα (φεύγουν από το παλιό).
create or replace function public.set_organization_laboratory_department(p_organization_id uuid, p_department_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare
  v_before uuid;
  v_blood_bank uuid;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then raise exception 'ORG_ADMIN_REQUIRED'; end if;
  if p_department_id is not null and not exists (
    select 1 from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id and d.is_active
  ) then raise exception 'DEPARTMENT_NOT_FOUND'; end if;

  select o.laboratory_department_id, o.blood_bank_department_id into v_before, v_blood_bank from public.organizations o where o.id = p_organization_id for update;
  if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;
  if p_department_id is not null and p_department_id = v_blood_bank then raise exception 'SAME_AS_BLOOD_BANK'; end if;
  if v_before is not distinct from p_department_id then return p_department_id; end if;

  update public.organizations set laboratory_department_id = p_department_id where id = p_organization_id;

  if v_before is not null then
    delete from public.organization_member_scopes s
     using public.organization_members om
     where s.membership_id = om.id and om.organization_id = p_organization_id and om.role::text in ('laboratory', 'laboratory_head') and s.department_id = v_before;
  end if;
  if p_department_id is not null then
    insert into public.organization_member_scopes (membership_id, department_id)
    select om.id, p_department_id
      from public.organization_members om
     where om.organization_id = p_organization_id and om.role::text in ('laboratory', 'laboratory_head')
    on conflict (membership_id, department_id) do nothing;
  end if;

  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'organization', p_organization_id,
          jsonb_build_object('source', 'management_center', 'field', 'laboratory_department_id', 'before', v_before, 'after', p_department_id));
  return p_department_id;
end;
$function$;
grant execute on function public.set_organization_laboratory_department(uuid, uuid) to authenticated;

-- 4. Demo: ο ρόλος εργαστηρίου παίρνει το Τμήμα εργαστηρίου, αν έχει οριστεί (αλλιώς όπως πριν, 20261231659910).
-- Το trigger του βήματος 2 έχει ήδη βάλει το τμήμα: η εγγραφή δεν διπλασιάζεται (on conflict).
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

  if p_role in ('laboratory', 'laboratory_head') then
    v_department := (select d.id from public.organizations o join public.departments d on d.id = o.laboratory_department_id where o.id = p_organization_id);
  end if;
  if v_department is null and p_role in ('department_manager', 'link_nurse', 'department_user', 'laboratory', 'laboratory_head') then
    v_department := coalesce(
      (select d.id from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id),
      (select d.id from public.departments d where d.organization_id = p_organization_id order by (d.code = 'ΜΕΘ') desc, d.name limit 1));
  end if;

  perform set_config('limoxis.demo_role_switch', 'on', true);
  update public.organization_members om set role = p_role::public.app_role, custom_role_id = null where om.id = v_membership;
  perform set_config('limoxis.demo_role_switch', 'off', true);

  delete from public.organization_member_scopes s where s.membership_id = v_membership;
  if v_department is not null then
    insert into public.organization_member_scopes(membership_id, department_id) values (v_membership, v_department)
    on conflict (membership_id, department_id) do nothing;
  end if;

  return jsonb_build_object('role', p_role, 'departmentId', v_department);
end;
$function$;
-- create or replace κρατά τα δικαιώματα εκτέλεσης (μόνο authenticated, 20261013120000).

-- 5. Δικαιώματα εκτέλεσης (όπως στο 20261231670000). Τα revoke τα τρέχει ο ιδιοκτήτης στο SQL Editor
-- (docs/sql/laboratory_department_revoke.sql)· εδώ μένουν για να είναι πλήρες το σχήμα.
revoke all on function public.set_organization_laboratory_department(uuid, uuid) from public, anon;
revoke all on function private.organization_members_lab_department() from public, anon, authenticated;
revoke all on function private.organization_member_scopes_keep_lab() from public, anon, authenticated;
