-- Υβριδικό προσωπικό: Κεντρικά εργαστήρια και Αιμοδοσία (ιδιοκτήτης, φάση 3).
-- Το κεντρικό εργαστήριο και η Αιμοδοσία μοιράζονται προσωπικό. Ο Διαχειριστής νοσοκομείου (ή ο Ιδιοκτήτης
-- πλατφόρμας) σημειώνει έναν χρήστη εργαστηρίου ως «υβριδικό»· με τη σύνδεση ο χρήστης δηλώνει πού εργάζεται
-- σήμερα και κάθε αλλαγή μέσα στη βάρδια γράφεται ως νέα εγγραφή (ιστορικό: ποιος, πού, πότε).
--   1. organizations.blood_bank_department_id: ποιο τμήμα του νοσοκομείου είναι η Αιμοδοσία (ρύθμιση νοσοκομείου).
--   2. organization_members.is_hybrid: ο χρήστης είναι υβριδικός. Μόνο ρόλοι εργαστηρίου (laboratory και ο
--      μελλοντικός laboratory_head, συγκρίνονται ως κείμενο ώστε να μη χρειάζεται η τιμή στο enum).
--      Ο υβριδικός χρήστης γίνεται και μέλος του τμήματος της Αιμοδοσίας (organization_member_scopes), ώστε οι
--      πολιτικές RLS ανά τμήμα (έλεγχοι, καλλιέργειες, έγγραφα του τμήματος) να του επιτρέπουν να δουλέψει εκεί.
--   3. member_workplace_choices: το ιστορικό των επιλογών (εργαζόμενος, χώρος, τμήμα, ώρα, ημέρα Αθήνας).
--      Γράφεται μόνο από τη choose_my_workplace (ώρα και ημέρα από τον server)· δεν αλλάζει ούτε σβήνεται.
--   4. RPC: set_organization_blood_bank_department, set_member_hybrid, hybrid_members, choose_my_workplace,
--      workplace_on_duty. Όλες με search_path = '' και έλεγχο του καλούντος· καταγράφουν στο system_audit_log.
-- Τίποτα δεν διαγράφεται ούτε ανακαλείται από υπάρχοντα αντικείμενα.

-- 1. Το τμήμα της Αιμοδοσίας ----------------------------------------------------------------------------------
alter table public.organizations add column if not exists blood_bank_department_id uuid references public.departments(id) on delete set null;
comment on column public.organizations.blood_bank_department_id is 'Το τμήμα που είναι η Αιμοδοσία (υβριδικό προσωπικό Κεντρικών εργαστηρίων και Αιμοδοσίας).';

-- 2. Υβριδικός χρήστης -----------------------------------------------------------------------------------------
alter table public.organization_members add column if not exists is_hybrid boolean not null default false;
comment on column public.organization_members.is_hybrid is 'Υβριδικός εργαζόμενος: Κεντρικά εργαστήρια και Αιμοδοσία· δηλώνει κάθε ημέρα πού εργάζεται.';

-- 3. Το ιστορικό των χώρων εργασίας ----------------------------------------------------------------------------
create table if not exists public.member_workplace_choices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  workplace text not null check (workplace in ('laboratory', 'blood_bank')),
  department_id uuid references public.departments(id) on delete set null,
  chosen_at timestamptz not null default now(),
  work_date date not null default ((now() at time zone 'Europe/Athens')::date),
  created_at timestamptz not null default now()
);
comment on table public.member_workplace_choices is 'Πού εργάζεται σήμερα ο υβριδικός χρήστης (Κεντρικά εργαστήρια ή Αιμοδοσία)· κάθε αλλαγή είναι νέα εγγραφή.';
create index if not exists member_workplace_choices_org_date_idx on public.member_workplace_choices (organization_id, work_date, chosen_at desc);
create index if not exists member_workplace_choices_user_idx on public.member_workplace_choices (user_id, chosen_at desc);
create index if not exists member_workplace_choices_department_idx on public.member_workplace_choices (department_id);
alter table public.member_workplace_choices enable row level security;

-- Ποιος διαβάζει τις επιλογές του νοσοκομείου: Διαχειριστής, Έλεγχος λοιμώξεων, Ποιότητα, οι ρόλοι του
-- εργαστηρίου και όσοι ανήκουν στο τμήμα της Αιμοδοσίας (π.χ. ο Προϊστάμενός της).
create or replace function private.current_user_reads_workplaces(target_org uuid)
returns boolean
language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1
    from public.organization_members om
    where om.user_id = auth.uid()
      and om.organization_id = target_org
      and om.status = 'active'
      and (
        om.role::text in ('hospital_admin', 'infection_control_lead', 'infection_control_member', 'quality_manager', 'laboratory', 'laboratory_head')
        or exists (
          select 1
          from public.organization_member_scopes s
          join public.organizations o on o.id = om.organization_id
          where s.membership_id = om.id and o.blood_bank_department_id is not null and s.department_id = o.blood_bank_department_id
        )
      )
  );
$function$;
revoke all on function private.current_user_reads_workplaces(uuid) from public, anon;
grant execute on function private.current_user_reads_workplaces(uuid) to authenticated;

-- Ανάγνωση: ο καθένας τις δικές του· οι παραπάνω ρόλοι του νοσοκομείου· ο Ιδιοκτήτης πλατφόρμας.
-- Δεν υπάρχει πολιτική insert / update / delete: γράφει μόνο η choose_my_workplace και καμία εγγραφή δεν αλλάζει.
create policy member_workplace_choices_read on public.member_workplace_choices for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.current_user_is_platform_owner())
    or private.current_user_reads_workplaces(organization_id)
  );

-- Κλείδωμα module (Εργαστήριο), όπως 20261201200000_module_enforcement_db.sql.
create policy member_workplace_choices_module_gate on public.member_workplace_choices as restrictive for all to authenticated
  using ((select not private.current_user_has_locked_modules()) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs('{laboratory}'::text[]))::uuid[])))
  with check ((select not private.current_user_has_locked_modules()) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs('{laboratory}'::text[]))::uuid[])));

-- Κλείδωμα διεύθυνσης/δικτύου, όπως 20261231659500_network_gate_policies.sql.
create policy member_workplace_choices_network_gate on public.member_workplace_choices as restrictive for all to authenticated
  using ((select private.network_access_block()) is null)
  with check ((select private.network_access_block()) is null);

-- Ο υβριδικός χρήστης μένει μέλος της Αιμοδοσίας: όταν το εύρος του ξαναγράφεται (π.χ. αλλαγή ρόλου από το
-- manage-organization-user, που σβήνει και ξαναγράφει τα τμήματα), το τμήμα της Αιμοδοσίας επανέρχεται.
create or replace function private.organization_member_scopes_keep_hybrid()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
begin
  if exists (
    select 1
    from public.organization_members om
    join public.organizations o on o.id = om.organization_id
    where om.id = old.membership_id
      and om.is_hybrid
      and om.role::text in ('laboratory', 'laboratory_head')
      and o.blood_bank_department_id = old.department_id
  ) and exists (select 1 from public.departments d where d.id = old.department_id) then
    insert into public.organization_member_scopes (membership_id, department_id)
    values (old.membership_id, old.department_id)
    on conflict (membership_id, department_id) do nothing;
  end if;
  return null;
end;
$function$;
revoke all on function private.organization_member_scopes_keep_hybrid() from public, anon, authenticated;
create trigger organization_member_scopes_keep_hybrid after delete on public.organization_member_scopes
  for each row execute function private.organization_member_scopes_keep_hybrid();

-- Ρόλος που δεν είναι του εργαστηρίου: ο χρήστης παύει να είναι υβριδικός και φεύγει από την Αιμοδοσία
-- (μετά την αλλαγή: πρώτα σβήνει η σημαία, ώστε η organization_member_scopes_keep_hybrid να μην ξαναβάλει το τμήμα).
create or replace function private.organization_members_hybrid_role_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
begin
  if new.is_hybrid and new.role::text not in ('laboratory', 'laboratory_head') then
    update public.organization_members set is_hybrid = false where id = new.id;
    delete from public.organization_member_scopes s
     using public.organizations o
     where s.membership_id = new.id and o.id = new.organization_id and s.department_id = o.blood_bank_department_id;
  end if;
  return null;
end;
$function$;
revoke all on function private.organization_members_hybrid_role_guard() from public, anon, authenticated;
create trigger organization_members_hybrid_role_guard after update of role on public.organization_members
  for each row execute function private.organization_members_hybrid_role_guard();

-- 4. RPC ---------------------------------------------------------------------------------------------------

-- Ρύθμιση νοσοκομείου «Τμήμα Αιμοδοσίας»: Ιδιοκτήτης πλατφόρμας ή Διαχειριστής νοσοκομείου. Οι υβριδικοί
-- χρήστες μεταφέρονται στο νέο τμήμα (φεύγουν από το παλιό).
create or replace function public.set_organization_blood_bank_department(p_organization_id uuid, p_department_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare
  v_before uuid;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then raise exception 'ORG_ADMIN_REQUIRED'; end if;
  if p_department_id is not null and not exists (
    select 1 from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id and d.is_active
  ) then raise exception 'DEPARTMENT_NOT_FOUND'; end if;

  select o.blood_bank_department_id into v_before from public.organizations o where o.id = p_organization_id for update;
  if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;
  if v_before is not distinct from p_department_id then return p_department_id; end if;

  update public.organizations set blood_bank_department_id = p_department_id where id = p_organization_id;

  if v_before is not null then
    delete from public.organization_member_scopes s
     using public.organization_members om
     where s.membership_id = om.id and om.organization_id = p_organization_id and om.is_hybrid and s.department_id = v_before;
  end if;
  if p_department_id is not null then
    insert into public.organization_member_scopes (membership_id, department_id)
    select om.id, p_department_id
      from public.organization_members om
     where om.organization_id = p_organization_id and om.is_hybrid and om.role::text in ('laboratory', 'laboratory_head')
    on conflict (membership_id, department_id) do nothing;
  end if;

  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'organization', p_organization_id,
          jsonb_build_object('source', 'management_center', 'field', 'blood_bank_department_id', 'before', v_before, 'after', p_department_id));
  return p_department_id;
end;
$function$;
revoke all on function public.set_organization_blood_bank_department(uuid, uuid) from public, anon;
grant execute on function public.set_organization_blood_bank_department(uuid, uuid) to authenticated;

-- Οι υβριδικοί χρήστες του νοσοκομείου (για τη λίστα χρηστών και την καρτέλα του χρήστη).
create or replace function public.hybrid_members(p_organization_id uuid)
returns table (membership_id uuid, user_id uuid)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if auth.uid() is null or not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  return query
    select m.id, m.user_id
      from public.organization_members m
     where m.organization_id = p_organization_id and m.is_hybrid;
end;
$function$;
revoke all on function public.hybrid_members(uuid) from public, anon;
grant execute on function public.hybrid_members(uuid) to authenticated;

-- «Υβριδικός εργαζόμενος: Κεντρικά εργαστήρια και Αιμοδοσία»: Ιδιοκτήτης πλατφόρμας ή Διαχειριστής νοσοκομείου,
-- ποτέ στον εαυτό τους. Χρειάζεται ορισμένη Αιμοδοσία και ρόλο εργαστηρίου· ο χρήστης μπαίνει και στο τμήμα της.
create or replace function public.set_member_hybrid(p_organization_id uuid, p_membership_id uuid, p_enabled boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_member record;
  v_blood_bank uuid;
  v_enabled boolean := coalesce(p_enabled, false);
begin
  if auth.uid() is null or not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  select m.id, m.user_id, m.role::text as role, m.is_hybrid into v_member
    from public.organization_members m
   where m.id = p_membership_id and m.organization_id = p_organization_id
   for update;
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;
  if v_member.user_id = auth.uid() and not public.current_user_is_platform_owner() then raise exception 'SELF_PRIVILEGE_CHANGE'; end if;
  select o.blood_bank_department_id into v_blood_bank from public.organizations o where o.id = p_organization_id;
  if v_enabled and v_blood_bank is null then raise exception 'BLOOD_BANK_NOT_SET'; end if;
  if v_enabled and v_member.role not in ('laboratory', 'laboratory_head') then raise exception 'NOT_LABORATORY_ROLE'; end if;
  if v_member.is_hybrid = v_enabled then
    return jsonb_build_object('ok', true, 'enabled', v_enabled, 'changed', false);
  end if;

  update public.organization_members set is_hybrid = v_enabled where id = p_membership_id;
  if v_blood_bank is not null then
    if v_enabled then
      insert into public.organization_member_scopes (membership_id, department_id)
      values (p_membership_id, v_blood_bank)
      on conflict (membership_id, department_id) do nothing;
    else
      delete from public.organization_member_scopes s where s.membership_id = p_membership_id and s.department_id = v_blood_bank;
    end if;
  end if;

  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'organization_members', p_membership_id,
          jsonb_build_object('field', 'is_hybrid', 'before', v_member.is_hybrid, 'after', v_enabled, 'user_id', v_member.user_id, 'blood_bank_department_id', v_blood_bank));
  return jsonb_build_object('ok', true, 'enabled', v_enabled, 'changed', true);
end;
$function$;
revoke all on function public.set_member_hybrid(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_member_hybrid(uuid, uuid, boolean) to authenticated;

-- «Πού εργάζεστε σήμερα;»: ο υβριδικός χρήστης δηλώνει τον χώρο του. Ώρα και ημέρα (Αθήνα) από τον server·
-- κάθε κλήση είναι νέα εγγραφή του ιστορικού και γράφεται και στη Δραστηριότητα.
create or replace function public.choose_my_workplace(p_organization_id uuid, p_workplace text)
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_member record;
  v_blood_bank uuid;
  v_department uuid;
  v_row public.member_workplace_choices;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if private.network_access_block() is not null then raise exception 'NETWORK_ACCESS_BLOCKED'; end if;
  if p_workplace is null or p_workplace not in ('laboratory', 'blood_bank') then raise exception 'WORKPLACE_NOT_ALLOWED'; end if;
  if 'laboratory' = any(private.org_disabled_modules(p_organization_id)) then raise exception 'MODULE_LOCKED'; end if;
  select m.id, m.role::text as role into v_member
    from public.organization_members m
   where m.organization_id = p_organization_id and m.user_id = auth.uid() and m.status = 'active' and m.is_hybrid;
  if not found or v_member.role not in ('laboratory', 'laboratory_head') then raise exception 'NOT_HYBRID'; end if;
  select o.blood_bank_department_id into v_blood_bank from public.organizations o where o.id = p_organization_id;
  if v_blood_bank is null then raise exception 'BLOOD_BANK_NOT_SET'; end if;

  if p_workplace = 'blood_bank' then
    v_department := v_blood_bank;
  else
    -- Το τμήμα του εργαστηρίου του χρήστη, αν έχει (αλλιώς κενό: το εργαστήριο δουλεύει σε όλο το νοσοκομείο).
    select s.department_id into v_department
      from public.organization_member_scopes s
     where s.membership_id = v_member.id and s.department_id <> v_blood_bank
     order by s.created_at
     limit 1;
  end if;

  insert into public.member_workplace_choices (organization_id, user_id, workplace, department_id)
  values (p_organization_id, auth.uid(), p_workplace, v_department)
  returning * into v_row;

  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'workplace.chosen', 'member_workplace_choices', v_row.id,
          jsonb_build_object('workplace', p_workplace, 'department_id', v_department, 'work_date', v_row.work_date));

  return jsonb_build_object('id', v_row.id, 'user_id', v_row.user_id, 'workplace', v_row.workplace, 'department_id', v_row.department_id,
                            'chosen_at', v_row.chosen_at, 'work_date', v_row.work_date);
end;
$function$;
revoke all on function public.choose_my_workplace(uuid, text) from public, anon;
grant execute on function public.choose_my_workplace(uuid, text) to authenticated;

-- Ποιος είναι σήμερα (ή την ημέρα που ζητείται) σε κάθε χώρο: η τελευταία επιλογή κάθε χρήστη εκείνη την ημέρα,
-- με το όνομά του. Για τους ρόλους που διαβάζουν τις επιλογές (current_user_reads_workplaces) και τον Ιδιοκτήτη.
create or replace function public.workplace_on_duty(p_organization_id uuid, p_work_date date default null)
returns table (user_id uuid, full_name text, workplace text, department_id uuid, chosen_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $function$
declare
  v_date date := coalesce(p_work_date, (now() at time zone 'Europe/Athens')::date);
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.current_user_is_platform_owner() or private.current_user_reads_workplaces(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  if private.network_access_block() is not null then raise exception 'NETWORK_ACCESS_BLOCKED'; end if;
  if 'laboratory' = any(private.org_disabled_modules(p_organization_id)) then return; end if;
  return query
    select distinct on (c.user_id) c.user_id, coalesce(nullif(p.full_name, ''), p.username, '')::text, c.workplace, c.department_id, c.chosen_at
      from public.member_workplace_choices c
      left join public.profiles p on p.id = c.user_id
     where c.organization_id = p_organization_id and c.work_date = v_date
     order by c.user_id, c.chosen_at desc;
end;
$function$;
revoke all on function public.workplace_on_duty(uuid, date) from public, anon;
grant execute on function public.workplace_on_duty(uuid, date) to authenticated;
