-- Υβριδικό προσωπικό σε οποιοδήποτε δεύτερο τμήμα, και το Εργαστήριο ως είδος τμήματος (ιδιοκτήτης 10/12/2026).
-- Ως τώρα (20261231670000, 20261231670100, 20261231670400) υβριδικό ήταν μόνο το προσωπικό του εργαστηρίου, με
-- δεύτερο χώρο την Αιμοδοσία, και το Τμήμα εργαστηρίου ήταν χωριστή ρύθμιση του νοσοκομείου. Τώρα:
--   1. organization_members.second_department_id: το δεύτερο τμήμα ενός μέλους με ρόλο τμήματος (Προϊστάμενος
--      Τμήματος, Χρήστης Τμήματος, Νοσηλευτής Σύνδεσμος και οι δύο ρόλοι του εργαστηρίου). Το is_hybrid μένει
--      και ακολουθεί (true όταν υπάρχει δεύτερο τμήμα). Ο ίδιος ρόλος και στα δύο τμήματα: το μέλος ανήκει και
--      στο δεύτερο τμήμα (organization_member_scopes), οπότε οι πολιτικές RLS ανά τμήμα ισχύουν και εκεί. Ο
--      Προϊστάμενος εργαστηρίου, τις ημέρες που δηλώνει το δεύτερο τμήμα, δουλεύει ως Προϊστάμενος του τμήματος.
--   2. departments.is_laboratory: είδος τμήματος «Εργαστήριο», όπως η «Μονάδα αιμοκάθαρσης» (is_dialysis). Ένα
--      trigger κρατά το organizations.laboratory_department_id: ένα Εργαστήριο ανά νοσοκομείο· όταν σημειώνεται
--      άλλο τμήμα, το παλιό χάνει τη σήμανση και τα μέλη του εργαστηρίου μεταφέρονται (όπως η
--      set_organization_laboratory_department, που τώρα περνά από την ίδια συνάρτηση).
--   3. member_workplace_choices: ισχύει το department_id (το τμήμα της ημέρας). Η στήλη workplace μένει για τις
--      παλιές εγγραφές και τον έλεγχό της: 'laboratory' = το κύριο τμήμα, 'blood_bank' = το δεύτερο τμήμα.
--   4. RPC: set_member_second_department, second_department_members, my_workplace_state,
--      choose_my_workplace_department, member_workplace_history. Οι παλιές (set_member_hybrid, hybrid_members,
--      choose_my_workplace, set_organization_laboratory_department) μένουν και δουλεύουν μέσω των νέων, ώστε τίποτα
--      να μη σπάσει πριν ανέβει η νέα εφαρμογή. Το private.current_user_acts_as_blood_bank_manager μένει ως
--      περιτύλιγμα της private.current_user_acts_in_second_department (το καλούν οι current_user_has_org_role,
--      has_org_role, current_user_has_capability, current_user_has_governance_capability του 20261231670100).
--   5. Μετάβαση δεδομένων (μόνο insert / update): οι υβριδικοί παίρνουν δεύτερο τμήμα την Αιμοδοσία
--      (organizations.blood_bank_department_id), το σημερινό Τμήμα εργαστηρίου γίνεται είδος «Εργαστήριο» και οι
--      παλιές επιλογές «Κεντρικά εργαστήρια» χωρίς τμήμα παίρνουν το Τμήμα εργαστηρίου.
-- Τίποτα δεν διαγράφεται από τα υπάρχοντα αντικείμενα· οι στήλες blood_bank_department_id και is_hybrid μένουν.
-- Τα revoke είναι στο τέλος (ενότητα 7) και στο docs/sql/second_department_revoke.sql (τα τρέχει ο ιδιοκτήτης).

-- 1. Στήλες --------------------------------------------------------------------------------------------------
alter table public.organization_members add column if not exists second_department_id uuid references public.departments(id) on delete set null;
comment on column public.organization_members.second_department_id is 'Το δεύτερο τμήμα του μέλους (υβριδικό προσωπικό): ίδιος ρόλος και στα δύο τμήματα, δηλώνει κάθε ημέρα πού εργάζεται.';
comment on column public.organization_members.is_hybrid is 'Υβριδικός εργαζόμενος: έχει δεύτερο τμήμα (second_department_id) και δηλώνει κάθε ημέρα πού εργάζεται.';

alter table public.departments add column if not exists is_laboratory boolean not null default false;
comment on column public.departments.is_laboratory is 'Είδος τμήματος «Εργαστήριο»: ένα ανά νοσοκομείο, κρατά το organizations.laboratory_department_id.';

comment on column public.member_workplace_choices.workplace is 'Παλιά τιμή: laboratory = το κύριο τμήμα, blood_bank = το δεύτερο τμήμα. Το τμήμα της ημέρας είναι το department_id.';
comment on table public.member_workplace_choices is 'Σε ποιο από τα δύο τμήματά του εργάζεται σήμερα ο υβριδικός χρήστης (department_id)· κάθε αλλαγή είναι νέα εγγραφή.';

-- 2. Βοηθητικές συναρτήσεις ------------------------------------------------------------------------------------

-- Οι ρόλοι που μπορούν να έχουν δεύτερο τμήμα: οι ρόλοι τμήματος και οι δύο του εργαστηρίου (ως κείμενο).
create or replace function private.second_department_role(p_role text)
returns boolean
language sql immutable set search_path = ''
as $function$
  select coalesce(p_role, '') in ('department_manager', 'department_user', 'link_nurse', 'laboratory', 'laboratory_head');
$function$;

-- Το κύριο τμήμα ενός μέλους: για τους ρόλους του εργαστηρίου το Τμήμα εργαστηρίου, αλλιώς το τμήμα του εύρους
-- που δεν είναι το δεύτερο (τα τμήματα από διεύθυνση τελευταία).
create or replace function private.member_main_department(p_membership_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $function$
  select coalesce(
    (select o.laboratory_department_id
       from public.organization_members m
       join public.organizations o on o.id = m.organization_id
      where m.id = p_membership_id and m.role::text in ('laboratory', 'laboratory_head') and o.laboratory_department_id is not null),
    (select s.department_id
       from public.organization_member_scopes s
       join public.organization_members m on m.id = s.membership_id
      where s.membership_id = p_membership_id and s.department_id is distinct from m.second_department_id
      order by s.granted_by_division, s.created_at
      limit 1)
  );
$function$;

-- Ο έλεγχος της ημέρας: Προϊστάμενος εργαστηρίου με δεύτερο τμήμα, που η πιο πρόσφατη επιλογή του για ΣΗΜΕΡΑ
-- (ημέρα Αθήνας) είναι το δεύτερο τμήμα. Τότε η βάση τον δέχεται ως department_manager (20261231670100).
-- Οι άλλοι ρόλοι έχουν τον ίδιο ρόλο και στα δύο τμήματα, οπότε δεν χρειάζονται έλεγχο ημέρας.
create or replace function private.current_user_acts_in_second_department(target_org uuid)
returns boolean
language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1
    from public.organization_members om
    where om.user_id = auth.uid()
      and om.organization_id = target_org
      and om.status = 'active'
      and om.role::text = 'laboratory_head'
      and om.second_department_id is not null
      and (
        select c.department_id
        from public.member_workplace_choices c
        where c.organization_id = target_org
          and c.user_id = om.user_id
          and c.work_date = (now() at time zone 'Europe/Athens')::date
        order by c.chosen_at desc, c.created_at desc
        limit 1
      ) = om.second_department_id
  );
$function$;
grant execute on function private.current_user_acts_in_second_department(uuid) to authenticated;

-- Το παλιό όνομα μένει: το καλούν οι συναρτήσεις ρόλων και δικαιωμάτων του 20261231670100.
create or replace function private.current_user_acts_as_blood_bank_manager(target_org uuid)
returns boolean
language sql stable security definer set search_path = ''
as $function$
  select private.current_user_acts_in_second_department(target_org);
$function$;

-- Ένα Εργαστήριο ανά νοσοκομείο: ορίζει το organizations.laboratory_department_id, μεταφέρει τα μέλη με ρόλο
-- εργαστηρίου στο νέο τμήμα (φεύγουν από το παλιό) και κρατά τη σήμανση departments.is_laboratory μόνο σε αυτό.
-- Πρώτα ο οργανισμός και μετά οι σημάνσεις: το trigger του βήματος 3 βρίσκει έτσι τον οργανισμό ήδη ενημερωμένο.
create or replace function private.apply_laboratory_department(p_organization_id uuid, p_department_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $function$
declare
  v_before uuid;
begin
  select o.laboratory_department_id into v_before from public.organizations o where o.id = p_organization_id for update;
  if not found then return; end if;

  if v_before is distinct from p_department_id then
    update public.organizations set laboratory_department_id = p_department_id where id = p_organization_id;
    if v_before is not null then
      delete from public.organization_member_scopes s
       using public.organization_members om
       where s.membership_id = om.id and om.organization_id = p_organization_id and om.role::text in ('laboratory', 'laboratory_head')
         and s.department_id = v_before and om.second_department_id is distinct from v_before;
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
  end if;

  update public.departments d
     set is_laboratory = (d.id is not distinct from p_department_id)
   where d.organization_id = p_organization_id
     and d.is_laboratory is distinct from (d.id is not distinct from p_department_id);
end;
$function$;

-- 3. Triggers ------------------------------------------------------------------------------------------------

-- Το είδος «Εργαστήριο» στη βιβλιοθήκη τμημάτων: σημείωση → γίνεται το Τμήμα εργαστηρίου του νοσοκομείου·
-- αφαίρεση από το τρέχον → το νοσοκομείο μένει χωρίς Τμήμα εργαστηρίου.
create or replace function private.departments_laboratory_sync()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
begin
  if new.is_laboratory and (tg_op = 'INSERT' or not old.is_laboratory) then
    perform private.apply_laboratory_department(new.organization_id, new.id);
  elsif tg_op = 'UPDATE' and old.is_laboratory and not new.is_laboratory then
    if exists (select 1 from public.organizations o where o.id = new.organization_id and o.laboratory_department_id = new.id) then
      perform private.apply_laboratory_department(new.organization_id, null);
    end if;
  end if;
  return null;
end;
$function$;

-- Το δεύτερο τμήμα μένει στο εύρος όταν οι edge functions ξαναγράφουν τα τμήματα του μέλους (σβήνουν και
-- ξαναγράφουν): αντικαθιστά τον έλεγχο της Αιμοδοσίας του 20261231670000 (ίδιο trigger, ίδιο όνομα).
create or replace function private.organization_member_scopes_keep_hybrid()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
begin
  if exists (
    select 1
    from public.organization_members om
    where om.id = old.membership_id
      and om.second_department_id = old.department_id
      and private.second_department_role(om.role::text)
  ) and exists (select 1 from public.departments d where d.id = old.department_id) then
    insert into public.organization_member_scopes (membership_id, department_id)
    values (old.membership_id, old.department_id)
    on conflict (membership_id, department_id) do nothing;
  end if;
  return null;
end;
$function$;

-- Ρόλος χωρίς τμήμα (π.χ. Διαχειριστής): το μέλος χάνει το δεύτερο τμήμα και φεύγει από αυτό. Πρώτα σβήνει η
-- σήμανση, ώστε η organization_member_scopes_keep_hybrid να μην ξαναβάλει το τμήμα.
create or replace function private.organization_members_hybrid_role_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
declare
  v_second uuid := new.second_department_id;
begin
  if (new.is_hybrid or v_second is not null) and not private.second_department_role(new.role::text) then
    update public.organization_members set is_hybrid = false, second_department_id = null where id = new.id;
    if v_second is not null then
      delete from public.organization_member_scopes s where s.membership_id = new.id and s.department_id = v_second;
    end if;
  end if;
  return null;
end;
$function$;

-- 4. RPC -----------------------------------------------------------------------------------------------------

-- «Εργάζεται και σε δεύτερο τμήμα»: Ιδιοκτήτης πλατφόρμας ή Διαχειριστής νοσοκομείου, ποτέ στον εαυτό τους.
-- p_department_id null = όχι. Ενεργό τμήμα του νοσοκομείου, όχι το κύριο τμήμα του μέλους, ρόλος τμήματος.
create or replace function public.set_member_second_department(p_organization_id uuid, p_membership_id uuid, p_department_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_member record;
  v_main uuid;
begin
  if auth.uid() is null or not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  select m.id, m.user_id, m.role::text as role, m.second_department_id into v_member
    from public.organization_members m
   where m.id = p_membership_id and m.organization_id = p_organization_id
   for update;
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;
  if v_member.user_id = auth.uid() and not public.current_user_is_platform_owner() then raise exception 'SELF_PRIVILEGE_CHANGE'; end if;
  -- Το κύριο τμήμα πριν από την αλλαγή (χωρίς το σημερινό δεύτερο).
  v_main := private.member_main_department(p_membership_id);
  if p_department_id is not null then
    if not private.second_department_role(v_member.role) then raise exception 'NOT_DEPARTMENT_ROLE'; end if;
    if not exists (select 1 from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id and d.is_active) then
      raise exception 'DEPARTMENT_NOT_FOUND';
    end if;
    if v_main is null and v_member.role not in ('laboratory', 'laboratory_head') then raise exception 'MAIN_DEPARTMENT_REQUIRED'; end if;
    if p_department_id = v_main then raise exception 'SAME_AS_MAIN_DEPARTMENT'; end if;
  end if;
  if v_member.second_department_id is not distinct from p_department_id then
    update public.organization_members set is_hybrid = (p_department_id is not null) where id = p_membership_id and is_hybrid is distinct from (p_department_id is not null);
    return jsonb_build_object('ok', true, 'department_id', p_department_id, 'changed', false);
  end if;

  update public.organization_members
     set second_department_id = p_department_id, is_hybrid = (p_department_id is not null)
   where id = p_membership_id;
  if v_member.second_department_id is not null and v_member.second_department_id is distinct from v_main then
    delete from public.organization_member_scopes s where s.membership_id = p_membership_id and s.department_id = v_member.second_department_id;
  end if;
  if p_department_id is not null then
    insert into public.organization_member_scopes (membership_id, department_id)
    values (p_membership_id, p_department_id)
    on conflict (membership_id, department_id) do nothing;
  end if;

  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'organization_members', p_membership_id,
          jsonb_build_object('field', 'second_department_id', 'before', v_member.second_department_id, 'after', p_department_id, 'user_id', v_member.user_id));
  return jsonb_build_object('ok', true, 'department_id', p_department_id, 'changed', true);
end;
$function$;
grant execute on function public.set_member_second_department(uuid, uuid, uuid) to authenticated;

-- Τα μέλη με δεύτερο τμήμα (λίστα χρηστών, καρτέλα χρήστη): Ιδιοκτήτης πλατφόρμας ή Διαχειριστής νοσοκομείου.
create or replace function public.second_department_members(p_organization_id uuid)
returns table (membership_id uuid, user_id uuid, department_id uuid, department_name text)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if auth.uid() is null or not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  return query
    select m.id, m.user_id, m.second_department_id, d.name
      from public.organization_members m
      left join public.departments d on d.id = m.second_department_id
     where m.organization_id = p_organization_id and m.second_department_id is not null;
end;
$function$;
grant execute on function public.second_department_members(uuid) to authenticated;

-- Η κατάσταση του συνδεδεμένου χρήστη για το «Πού εργάζεστε σήμερα;»: τα δύο τμήματα και η τελευταία επιλογή.
-- Μόνο η δική του συμμετοχή· μέσω RPC, ώστε να μην εξαρτάται από το κλείδωμα του Εργαστηρίου στον πίνακα.
create or replace function public.my_workplace_state(p_organization_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $function$
declare
  v_member record;
  v_main uuid;
  v_latest record;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select m.id, m.role::text as role, m.second_department_id into v_member
    from public.organization_members m
   where m.organization_id = p_organization_id and m.user_id = auth.uid() and m.status = 'active';
  if not found or v_member.second_department_id is null or not private.second_department_role(v_member.role) then
    return jsonb_build_object('hybrid', false);
  end if;
  v_main := private.member_main_department(v_member.id);
  select c.id, c.user_id, c.workplace, c.department_id, d.name as department_name, c.chosen_at, c.work_date into v_latest
    from public.member_workplace_choices c
    left join public.departments d on d.id = c.department_id
   where c.organization_id = p_organization_id and c.user_id = auth.uid()
   order by c.chosen_at desc, c.created_at desc
   limit 1;
  return jsonb_build_object(
    'hybrid', true,
    'main', (select jsonb_build_object('id', d.id, 'name', d.name, 'is_dialysis', d.is_dialysis, 'is_laboratory', d.is_laboratory) from public.departments d where d.id = v_main),
    'second', (select jsonb_build_object('id', d.id, 'name', d.name, 'is_dialysis', d.is_dialysis, 'is_laboratory', d.is_laboratory) from public.departments d where d.id = v_member.second_department_id),
    'latest', case when v_latest.id is null then null else jsonb_build_object('id', v_latest.id, 'user_id', v_latest.user_id, 'workplace', v_latest.workplace,
      'department_id', v_latest.department_id, 'department_name', v_latest.department_name, 'chosen_at', v_latest.chosen_at, 'work_date', v_latest.work_date) end);
end;
$function$;
grant execute on function public.my_workplace_state(uuid) to authenticated;

-- «Πού εργάζεστε σήμερα;»: ο υβριδικός χρήστης δηλώνει ένα από τα δύο τμήματά του (null = το κύριο, όταν ο
-- χρήστης εργαστηρίου δεν έχει τμήμα). Ώρα και ημέρα (Αθήνα) από τον server· κάθε κλήση είναι νέα εγγραφή του
-- ιστορικού και γράφεται και στη Δραστηριότητα.
create or replace function public.choose_my_workplace_department(p_organization_id uuid, p_department_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_member record;
  v_main uuid;
  v_row public.member_workplace_choices;
  v_name text;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if private.network_access_block() is not null then raise exception 'NETWORK_ACCESS_BLOCKED'; end if;
  select m.id, m.role::text as role, m.second_department_id into v_member
    from public.organization_members m
   where m.organization_id = p_organization_id and m.user_id = auth.uid() and m.status = 'active';
  if not found or v_member.second_department_id is null or not private.second_department_role(v_member.role) then raise exception 'NOT_HYBRID'; end if;
  if v_member.role in ('laboratory', 'laboratory_head') and 'laboratory' = any(private.org_disabled_modules(p_organization_id)) then raise exception 'MODULE_LOCKED'; end if;
  v_main := private.member_main_department(v_member.id);
  if p_department_id is distinct from v_member.second_department_id and p_department_id is distinct from v_main then
    raise exception 'WORKPLACE_NOT_ALLOWED';
  end if;

  insert into public.member_workplace_choices (organization_id, user_id, workplace, department_id)
  values (p_organization_id, auth.uid(), case when p_department_id = v_member.second_department_id then 'blood_bank' else 'laboratory' end, p_department_id)
  returning * into v_row;
  select d.name into v_name from public.departments d where d.id = p_department_id;

  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'workplace.chosen', 'member_workplace_choices', v_row.id,
          jsonb_build_object('workplace', v_row.workplace, 'department_id', p_department_id, 'department_name', v_name, 'work_date', v_row.work_date));

  return jsonb_build_object('id', v_row.id, 'user_id', v_row.user_id, 'workplace', v_row.workplace, 'department_id', v_row.department_id,
                            'department_name', v_name, 'chosen_at', v_row.chosen_at, 'work_date', v_row.work_date);
end;
$function$;
grant execute on function public.choose_my_workplace_department(uuid, uuid) to authenticated;

-- Οι χώροι εργασίας ενός χρήστη με το όνομα του τμήματος, νεότεροι πρώτοι (καρτέλα χρήστη «Χώροι εργασίας»):
-- ο ίδιος, ο Διαχειριστής νοσοκομείου ή ο Ιδιοκτήτης πλατφόρμας.
create or replace function public.member_workplace_history(p_organization_id uuid, p_user_id uuid, p_limit integer default 30)
returns table (id uuid, user_id uuid, workplace text, department_id uuid, department_name text, chosen_at timestamptz, work_date date)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (p_user_id = auth.uid() or public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  return query
    select c.id, c.user_id, c.workplace, c.department_id, d.name, c.chosen_at, c.work_date
      from public.member_workplace_choices c
      left join public.departments d on d.id = c.department_id
     where c.organization_id = p_organization_id and c.user_id = p_user_id
     order by c.chosen_at desc, c.created_at desc
     limit least(greatest(coalesce(p_limit, 30), 1), 200);
end;
$function$;
grant execute on function public.member_workplace_history(uuid, uuid, integer) to authenticated;

-- Οι παλιές RPC μέσω των νέων (η εφαρμογή πριν από την ανάρτηση τις καλεί ακόμη) -------------------------------

-- «Εργάζεται και στην Αιμοδοσία» = δεύτερο τμήμα η Αιμοδοσία (organizations.blood_bank_department_id).
create or replace function public.set_member_hybrid(p_organization_id uuid, p_membership_id uuid, p_enabled boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_blood_bank uuid;
  v_role text;
  v_enabled boolean := coalesce(p_enabled, false);
  v_result jsonb;
begin
  if auth.uid() is null or not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  select o.blood_bank_department_id into v_blood_bank from public.organizations o where o.id = p_organization_id;
  if v_enabled and v_blood_bank is null then raise exception 'BLOOD_BANK_NOT_SET'; end if;
  select m.role::text into v_role from public.organization_members m where m.id = p_membership_id and m.organization_id = p_organization_id;
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;
  if v_enabled and v_role not in ('laboratory', 'laboratory_head') then raise exception 'NOT_LABORATORY_ROLE'; end if;
  v_result := public.set_member_second_department(p_organization_id, p_membership_id, case when v_enabled then v_blood_bank else null end);
  return jsonb_build_object('ok', true, 'enabled', v_enabled, 'changed', coalesce((v_result->>'changed')::boolean, false));
end;
$function$;

-- Οι υβριδικοί χρήστες: όσοι έχουν δεύτερο τμήμα (ίδια μορφή με πριν).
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
     where m.organization_id = p_organization_id and (m.is_hybrid or m.second_department_id is not null);
end;
$function$;

-- «Κεντρικά εργαστήρια» = το κύριο τμήμα, «Αιμοδοσία» = το δεύτερο τμήμα.
create or replace function public.choose_my_workplace(p_organization_id uuid, p_workplace text)
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_member record;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_workplace is null or p_workplace not in ('laboratory', 'blood_bank') then raise exception 'WORKPLACE_NOT_ALLOWED'; end if;
  select m.id, m.second_department_id into v_member
    from public.organization_members m
   where m.organization_id = p_organization_id and m.user_id = auth.uid() and m.status = 'active';
  if not found or v_member.second_department_id is null then raise exception 'NOT_HYBRID'; end if;
  return public.choose_my_workplace_department(p_organization_id,
    case when p_workplace = 'blood_bank' then v_member.second_department_id else private.member_main_department(v_member.id) end);
end;
$function$;

-- Το Τμήμα εργαστηρίου από τη ρύθμιση (παλιά οθόνη) περνά από την ίδια συνάρτηση με το είδος «Εργαστήριο».
create or replace function public.set_organization_laboratory_department(p_organization_id uuid, p_department_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $function$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then raise exception 'ORG_ADMIN_REQUIRED'; end if;
  if p_department_id is not null and not exists (
    select 1 from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id and d.is_active
  ) then raise exception 'DEPARTMENT_NOT_FOUND'; end if;
  if not exists (select 1 from public.organizations o where o.id = p_organization_id) then raise exception 'ORGANIZATION_NOT_FOUND'; end if;
  perform private.apply_laboratory_department(p_organization_id, p_department_id);
  return p_department_id;
end;
$function$;

-- 5. Μετάβαση δεδομένων (μόνο insert / update) -----------------------------------------------------------------

-- Οι υβριδικοί του εργαστηρίου: δεύτερο τμήμα η Αιμοδοσία, και μέλη της (υπάρχουν ήδη· on conflict).
update public.organization_members m
   set second_department_id = o.blood_bank_department_id
  from public.organizations o
 where o.id = m.organization_id and m.is_hybrid and m.second_department_id is null and o.blood_bank_department_id is not null;
insert into public.organization_member_scopes (membership_id, department_id)
select m.id, m.second_department_id
  from public.organization_members m
  join public.departments d on d.id = m.second_department_id
 where m.second_department_id is not null
on conflict (membership_id, department_id) do nothing;

-- Το είδος «Εργαστήριο» στο σημερινό Τμήμα εργαστηρίου το ορίζει ο Διαχειριστής από τα Τμήματα: η αλλαγή
-- τμήματος καταγράφεται (audit_management_change) με συνδεδεμένο χρήστη, όχι από το migration.

-- Οι παλιές επιλογές «Κεντρικά εργαστήρια» χωρίς τμήμα: το Τμήμα εργαστηρίου (η «Αιμοδοσία» έχει ήδη τμήμα).
update public.member_workplace_choices c
   set department_id = o.laboratory_department_id
  from public.organizations o
 where o.id = c.organization_id and c.workplace = 'laboratory' and c.department_id is null and o.laboratory_department_id is not null;

-- 6. Το trigger του είδους «Εργαστήριο» (μετά τη μετάβαση) -------------------------------------------------------
create or replace trigger departments_laboratory_sync after insert or update of is_laboratory on public.departments
  for each row execute function private.departments_laboratory_sync();

-- 7. Δικαιώματα εκτέλεσης. Τα revoke τα τρέχει ο ιδιοκτήτης στο SQL Editor (docs/sql/second_department_revoke.sql)·
-- εδώ μένουν για να είναι πλήρες το σχήμα.
revoke all on function public.set_member_second_department(uuid, uuid, uuid) from public, anon;
revoke all on function public.second_department_members(uuid) from public, anon;
revoke all on function public.my_workplace_state(uuid) from public, anon;
revoke all on function public.choose_my_workplace_department(uuid, uuid) from public, anon;
revoke all on function public.member_workplace_history(uuid, uuid, integer) from public, anon;
revoke all on function private.current_user_acts_in_second_department(uuid) from public, anon;
revoke all on function private.second_department_role(text) from public, anon, authenticated;
revoke all on function private.member_main_department(uuid) from public, anon, authenticated;
revoke all on function private.apply_laboratory_department(uuid, uuid) from public, anon, authenticated;
revoke all on function private.departments_laboratory_sync() from public, anon, authenticated;
