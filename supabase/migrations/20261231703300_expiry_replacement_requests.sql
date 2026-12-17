-- Αιτήματα αντικατάστασης ληγμένων (ιδιοκτήτης, 17/12/2026: «1. κουμπί προς έγκριση 2. popup 3. popup 4. ναι 5. ναι 6. ναι»).
-- 1) Όποιος κάνει τον έλεγχο λήξεων του τμήματος στέλνει «Προς έγκριση» τα ληγμένα, όσα λήγουν και τις ελλείψεις.
-- 2) Η Νοσηλευτική Διεύθυνση (ο Διευθυντής Διεύθυνσης του τμήματος, ή ο Διαχειριστής νοσοκομείου) εγκρίνει, με αλλαγή
--    ποσότητας ή αφαίρεση υλικού, ή απορρίπτει με αιτιολογία.
-- 3) Τα εγκεκριμένα φάρμακα τα βλέπει το Φαρμακείο· τα υλικά (και τα «Λοιπά») όποιος έχει τον επιπλέον ρόλο «Αποθήκη
--    υλικού» (warehouse). «Παραδόθηκε» σημειώνει το υλικό ως αφαιρεθέν/αντικατεστημένο στη λίστα λήξεων του τμήματος.
-- Κάθε βήμα στέλνει ζωντανό μήνυμα (user_messages) σε όσους αφορά. Οι πίνακες γράφονται μόνο από τις τρεις συναρτήσεις.
-- Το revoke (public, anon) το τρέχει ο ιδιοκτήτης: docs/sql/expiry_replacements_revoke.sql.

create table if not exists public.expiry_replacement_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected','completed')),
  note text check (note is null or length(note) <= 500),
  submitted_by uuid references auth.users(id) on delete set null,
  submitted_by_name text,
  submitted_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  decided_by_name text,
  decided_at timestamptz,
  decision_note text check (decision_note is null or length(decision_note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists expiry_replacement_requests_org_idx on public.expiry_replacement_requests (organization_id, status, submitted_at desc);
create index if not exists expiry_replacement_requests_department_idx on public.expiry_replacement_requests (department_id);

create table if not exists public.expiry_replacement_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.expiry_replacement_requests(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  execution_id uuid references public.control_executions(id) on delete set null,
  control_id uuid,
  row_index integer not null check (row_index >= 0),
  category text not null default 'other' check (category in ('medicine','supply','other')),
  item text not null check (length(item) <= 300),
  form text,
  lot text,
  expiry text,
  finding text,
  quantity_requested text check (quantity_requested is null or length(quantity_requested) <= 40),
  quantity_approved text check (quantity_approved is null or length(quantity_approved) <= 40),
  status text not null default 'pending' check (status in ('pending','approved','rejected','delivered')),
  delivered_by uuid references auth.users(id) on delete set null,
  delivered_by_name text,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists expiry_replacement_items_request_idx on public.expiry_replacement_items (request_id);
create index if not exists expiry_replacement_items_org_idx on public.expiry_replacement_items (organization_id, category, status);
create index if not exists expiry_replacement_items_execution_idx on public.expiry_replacement_items (execution_id, row_index);

alter table public.expiry_replacement_requests enable row level security;
alter table public.expiry_replacement_items enable row level security;
grant select on public.expiry_replacement_requests to authenticated;
grant select on public.expiry_replacement_items to authenticated;

-- The «Αποθήκη υλικού» add-on of the signed-in user in this hospital.
create or replace function private.current_user_has_member_addon(p_organization_id uuid, p_addon text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select not private.password_change_pending() and exists (
    select 1 from public.organization_members m
      join public.organization_member_capabilities c on c.membership_id = m.id
     where m.user_id = auth.uid() and m.organization_id = p_organization_id and m.status = 'active'
       and c.capability = p_addon and coalesce(c.effect, 'grant') = 'grant');
$function$;

-- Who sees what (read only; the functions below write).
do $policies$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'expiry_replacement_items' and policyname = 'expiry_replacement_items_read') then
    create policy expiry_replacement_items_read on public.expiry_replacement_items for select to authenticated
      using (
        (select public.current_user_is_platform_owner())
        or public.is_org_admin(organization_id)
        or public.current_user_has_department_scope(organization_id, department_id)
        or (organization_id::text || ':' || department_id::text) = any ((select private.current_user_division_scope_keys())::text[])
        or (status in ('approved','delivered') and category = 'medicine'
            and public.current_user_has_org_role(organization_id, array['pharmacy']::public.app_role[]))
        or (status in ('approved','delivered') and category <> 'medicine'
            and private.current_user_has_member_addon(organization_id, 'warehouse'))
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'expiry_replacement_requests' and policyname = 'expiry_replacement_requests_read') then
    create policy expiry_replacement_requests_read on public.expiry_replacement_requests for select to authenticated
      using (
        (select public.current_user_is_platform_owner())
        or public.is_org_admin(organization_id)
        or public.current_user_has_department_scope(organization_id, department_id)
        or (organization_id::text || ':' || department_id::text) = any ((select private.current_user_division_scope_keys())::text[])
        or exists (select 1 from public.expiry_replacement_items i where i.request_id = expiry_replacement_requests.id)
      );
  end if;
  -- The controls module and the hospital's network lock close them as they close the checks.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'expiry_replacement_requests' and policyname = 'expiry_replacement_requests_module_gate') then
    create policy expiry_replacement_requests_module_gate on public.expiry_replacement_requests as restrictive for all to authenticated
      using ((select (not private.current_user_has_locked_modules())) or not (organization_id = any ((select private.current_user_locked_module_orgs('{controls}'::text[]))::uuid[])));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'expiry_replacement_items' and policyname = 'expiry_replacement_items_module_gate') then
    create policy expiry_replacement_items_module_gate on public.expiry_replacement_items as restrictive for all to authenticated
      using ((select (not private.current_user_has_locked_modules())) or not (organization_id = any ((select private.current_user_locked_module_orgs('{controls}'::text[]))::uuid[])));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'expiry_replacement_requests' and policyname = 'expiry_replacement_requests_network_gate') then
    create policy expiry_replacement_requests_network_gate on public.expiry_replacement_requests as restrictive for all to authenticated
      using ((select private.network_access_block()) is null);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'expiry_replacement_items' and policyname = 'expiry_replacement_items_network_gate') then
    create policy expiry_replacement_items_network_gate on public.expiry_replacement_items as restrictive for all to authenticated
      using ((select private.network_access_block()) is null);
  end if;
end;
$policies$;

-- The checks every step makes: signed in, network, controls module.
create or replace function private.expiry_replacement_guard(p_organization_id uuid)
returns void
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if not public.current_user_is_platform_owner() and private.network_access_block() is not null then
    raise exception 'NETWORK_BLOCKED' using errcode = '42501';
  end if;
  if 'controls' = any (private.org_disabled_modules(p_organization_id)) then
    raise exception 'MODULE_LOCKED' using errcode = '42501';
  end if;
end;
$function$;

-- 1) The department: «Προς έγκριση». p_items: [{executionId, index, quantity}]; the item's details are read from the check.
create or replace function public.submit_expiry_replacement(p_organization_id uuid, p_department_id uuid, p_items jsonb, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_request uuid;
  v_name text := (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = auth.uid());
  v_department text;
  v_entry jsonb;
  v_execution public.control_executions%rowtype;
  v_index integer;
  v_row jsonb;
  v_count integer := 0;
  r record;
begin
  perform private.expiry_replacement_guard(p_organization_id);
  if not (public.is_org_admin(p_organization_id)
      or (public.current_user_has_department_scope(p_organization_id, p_department_id)
          and public.current_user_has_capability(p_organization_id, 'execute_control')
          and not private.current_user_is_division_director(p_organization_id))) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  select d.name into v_department from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id;
  if v_department is null then raise exception 'INVALID_DEPARTMENT'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 200 then
    raise exception 'NO_ITEMS';
  end if;

  insert into public.expiry_replacement_requests (organization_id, department_id, note, submitted_by, submitted_by_name)
  values (p_organization_id, p_department_id, nullif(btrim(coalesce(p_note, '')), ''), auth.uid(), v_name)
  returning id into v_request;

  for v_entry in select * from jsonb_array_elements(p_items) loop
    select * into v_execution from public.control_executions e
     where e.id = (v_entry ->> 'executionId')::uuid and e.organization_id = p_organization_id
       and e.department_id = p_department_id and e.status = 'completed';
    if not found then raise exception 'INVALID_EXECUTION'; end if;
    v_index := (v_entry ->> 'index')::integer;
    v_row := v_execution.response_data -> 'structuredData' -> 'rows' -> v_index;
    if v_row is null or jsonb_typeof(v_row) <> 'object' or nullif(btrim(coalesce(v_row ->> 'item', '')), '') is null then
      raise exception 'INVALID_ITEM';
    end if;
    if nullif(v_row ->> 'removedAt', '') is not null then raise exception 'ITEM_REMOVED'; end if;
    -- An item waits in one request at a time.
    if exists (select 1 from public.expiry_replacement_items i where i.execution_id = v_execution.id and i.row_index = v_index and i.status in ('pending','approved')) then
      raise exception 'ALREADY_REQUESTED';
    end if;
    insert into public.expiry_replacement_items (request_id, organization_id, department_id, execution_id, control_id, row_index, category,
      item, form, lot, expiry, finding, quantity_requested)
    values (v_request, p_organization_id, p_department_id, v_execution.id, v_execution.control_id, v_index,
      case when v_row ->> 'category' in ('medicine','supply') then v_row ->> 'category' else 'other' end,
      left(btrim(v_row ->> 'item'), 300), nullif(v_row ->> 'form', ''), nullif(v_row ->> 'lot', ''), nullif(v_row ->> 'expiry', ''),
      nullif(v_row ->> 'finding', ''),
      left(nullif(btrim(coalesce(v_entry ->> 'quantity', v_row ->> 'quantity', '')), ''), 40));
    v_count := v_count + 1;
  end loop;

  insert into public.system_audit_log(organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'create', 'expiry_replacement_request', v_request,
    jsonb_build_object('department_id', p_department_id, 'items', v_count));

  -- The Nursing Directorate of the department (and, without one, the hospital administrators).
  for r in
    select distinct m.user_id from public.organization_members m
      join public.hr_division_members dm on dm.user_id = m.user_id and dm.organization_id = m.organization_id
      join public.hr_division_departments dd on dd.division_id = dm.division_id and dd.organization_id = dm.organization_id
     where m.organization_id = p_organization_id and m.status = 'active' and m.role = 'division_director' and dd.department_id = p_department_id
    union
    select m.user_id from public.organization_members m
     where m.organization_id = p_organization_id and m.status = 'active' and m.role = 'hospital_admin'
       and not exists (select 1 from public.organization_members m2
         join public.hr_division_members dm on dm.user_id = m2.user_id and dm.organization_id = m2.organization_id
         join public.hr_division_departments dd on dd.division_id = dm.division_id and dd.organization_id = dm.organization_id
        where m2.organization_id = p_organization_id and m2.status = 'active' and m2.role = 'division_director' and dd.department_id = p_department_id)
  loop
    perform private.push_user_message(p_organization_id, r.user_id, 'expiry_replacement_submitted', 'warning',
      'Αίτημα αντικατάστασης ληγμένων', 'Expired items replacement request',
      v_department || ' · ' || v_count || ' ' || case when v_count = 1 then 'υλικό προς έγκριση' else 'υλικά προς έγκριση' end,
      v_department || ' · ' || v_count || ' ' || case when v_count = 1 then 'item to approve' else 'items to approve' end,
      '/replacements?request=' || v_request, 'expiry_replacement_request', v_request);
  end loop;
  return v_request;
end;
$function$;

-- 2) The Nursing Directorate: approve (p_items: [{id, quantity, keep}], keep false = removed) or reject with a reason.
create or replace function public.decide_expiry_replacement(p_request_id uuid, p_approve boolean, p_items jsonb default '[]'::jsonb, p_note text default null)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_request public.expiry_replacement_requests%rowtype;
  v_name text := (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = auth.uid());
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_department text;
  v_entry jsonb;
  v_medicines integer;
  v_supplies integer;
  r record;
begin
  select * into v_request from public.expiry_replacement_requests q where q.id = p_request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002'; end if;
  perform private.expiry_replacement_guard(v_request.organization_id);
  if not (public.is_org_admin(v_request.organization_id)
      or (v_request.organization_id::text || ':' || v_request.department_id::text) = any (private.current_user_division_scope_keys())) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if v_request.status <> 'pending' then raise exception 'ALREADY_DECIDED'; end if;
  select d.name into v_department from public.departments d where d.id = v_request.department_id;

  if coalesce(p_approve, false) then
    for v_entry in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
      update public.expiry_replacement_items i
         set status = case when coalesce((v_entry ->> 'keep')::boolean, true) then 'approved' else 'rejected' end,
             quantity_approved = case when coalesce((v_entry ->> 'keep')::boolean, true)
               then left(coalesce(nullif(btrim(coalesce(v_entry ->> 'quantity', '')), ''), i.quantity_requested), 40) end
       where i.id = (v_entry ->> 'id')::uuid and i.request_id = p_request_id and i.status = 'pending';
    end loop;
    -- Items the answer did not name are approved as asked.
    update public.expiry_replacement_items i set status = 'approved', quantity_approved = i.quantity_requested
     where i.request_id = p_request_id and i.status = 'pending';
    if not exists (select 1 from public.expiry_replacement_items i where i.request_id = p_request_id and i.status = 'approved') then
      raise exception 'NO_ITEMS';
    end if;
    update public.expiry_replacement_requests
       set status = 'approved', decided_by = auth.uid(), decided_by_name = v_name, decided_at = now(), decision_note = v_note
     where id = p_request_id;
  else
    if v_note is null or length(v_note) < 3 then raise exception 'REASON_REQUIRED'; end if;
    update public.expiry_replacement_items set status = 'rejected' where request_id = p_request_id and status = 'pending';
    update public.expiry_replacement_requests
       set status = 'rejected', decided_by = auth.uid(), decided_by_name = v_name, decided_at = now(), decision_note = v_note
     where id = p_request_id;
  end if;

  insert into public.system_audit_log(organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (v_request.organization_id, auth.uid(), case when coalesce(p_approve, false) then 'approve' else 'reject' end,
    'expiry_replacement_request', p_request_id, jsonb_build_object('department_id', v_request.department_id, 'note', v_note));

  -- The department's person who asked.
  perform private.push_user_message(v_request.organization_id, v_request.submitted_by,
    case when coalesce(p_approve, false) then 'expiry_replacement_approved' else 'expiry_replacement_rejected' end,
    case when coalesce(p_approve, false) then 'info' else 'warning' end,
    case when coalesce(p_approve, false) then 'Εγκρίθηκε το αίτημα αντικατάστασης' else 'Απορρίφθηκε το αίτημα αντικατάστασης' end,
    case when coalesce(p_approve, false) then 'Replacement request approved' else 'Replacement request rejected' end,
    concat_ws(' · ', v_department, v_note), concat_ws(' · ', v_department, v_note),
    '/replacements?request=' || p_request_id, 'expiry_replacement_request', p_request_id);

  if coalesce(p_approve, false) then
    select count(*) filter (where category = 'medicine'), count(*) filter (where category <> 'medicine')
      into v_medicines, v_supplies
      from public.expiry_replacement_items where request_id = p_request_id and status = 'approved';
    for r in
      select m.user_id, 'medicine' as kind from public.organization_members m
       where v_medicines > 0 and m.organization_id = v_request.organization_id and m.status = 'active' and m.role = 'pharmacy'
      union
      select m.user_id, 'supply' from public.organization_members m
        join public.organization_member_capabilities c on c.membership_id = m.id
       where v_supplies > 0 and m.organization_id = v_request.organization_id and m.status = 'active'
         and c.capability = 'warehouse' and coalesce(c.effect, 'grant') = 'grant'
    loop
      perform private.push_user_message(v_request.organization_id, r.user_id,
        case when r.kind = 'medicine' then 'expiry_replacement_medicines' else 'expiry_replacement_supplies' end, 'info',
        case when r.kind = 'medicine' then 'Εγκεκριμένα φάρμακα για αντικατάσταση' else 'Εγκεκριμένα υλικά για αντικατάσταση' end,
        case when r.kind = 'medicine' then 'Approved medicines to replace' else 'Approved supplies to replace' end,
        v_department || ' · ' || case when r.kind = 'medicine' then v_medicines else v_supplies end,
        v_department || ' · ' || case when r.kind = 'medicine' then v_medicines else v_supplies end,
        case when r.kind = 'medicine' then '/pharmacy?tab=replacements' else '/replacements' end,
        'expiry_replacement_request', p_request_id);
    end loop;
  end if;
  return case when coalesce(p_approve, false) then 'approved' else 'rejected' end;
end;
$function$;

-- 3) Pharmacy (medicines) or the warehouse (supplies and the rest): «Παραδόθηκε». The item leaves the department's
-- expiry list (removedAt / removedBy on its row, as «Αφαιρέθηκε» does), with a revision of the check.
create or replace function public.deliver_expiry_replacement(p_item_ids uuid[])
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_name text := (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = auth.uid());
  v_item public.expiry_replacement_items%rowtype;
  v_row jsonb;
  v_count integer := 0;
  v_department text;
begin
  if coalesce(cardinality(p_item_ids), 0) = 0 or cardinality(p_item_ids) > 200 then raise exception 'NO_ITEMS'; end if;
  for v_item in select * from public.expiry_replacement_items i where i.id = any (p_item_ids) order by i.request_id for update loop
    perform private.expiry_replacement_guard(v_item.organization_id);
    if not (public.is_org_admin(v_item.organization_id)
        or (v_item.category = 'medicine' and public.current_user_has_org_role(v_item.organization_id, array['pharmacy']::public.app_role[]))
        or (v_item.category <> 'medicine' and private.current_user_has_member_addon(v_item.organization_id, 'warehouse'))) then
      raise exception 'PERMISSION_DENIED' using errcode = '42501';
    end if;
    if v_item.status <> 'approved' then raise exception 'NOT_APPROVED'; end if;
    update public.expiry_replacement_items
       set status = 'delivered', delivered_by = auth.uid(), delivered_by_name = v_name, delivered_at = now()
     where id = v_item.id;
    -- The department's list: only while the row is still the same item and not removed.
    select e.response_data -> 'structuredData' -> 'rows' -> v_item.row_index into v_row
      from public.control_executions e where e.id = v_item.execution_id;
    if v_row is not null and btrim(coalesce(v_row ->> 'item', '')) = v_item.item and nullif(v_row ->> 'removedAt', '') is null then
      update public.control_executions e
         set response_data = jsonb_set(e.response_data, array['structuredData','rows',v_item.row_index::text],
               v_row || jsonb_build_object('removedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                 'removedBy', coalesce(v_name, ''), 'replacementItemId', v_item.id))
             || jsonb_build_object('editReason', 'Αντικατάσταση υλικού: ' || v_item.item, 'editedByName', coalesce(v_name, ''))
       where e.id = v_item.execution_id;
    end if;
    v_count := v_count + 1;
    -- The request is completed once nothing waits.
    if not exists (select 1 from public.expiry_replacement_items i where i.request_id = v_item.request_id and i.status in ('pending','approved')) then
      update public.expiry_replacement_requests set status = 'completed' where id = v_item.request_id and status = 'approved';
      select d.name into v_department from public.departments d where d.id = v_item.department_id;
      perform private.push_user_message(v_item.organization_id, q.submitted_by, 'expiry_replacement_delivered', 'info',
        'Παραδόθηκαν τα υλικά αντικατάστασης', 'Replacement items delivered', v_department, v_department,
        '/replacements?request=' || q.id, 'expiry_replacement_request', q.id)
        from public.expiry_replacement_requests q where q.id = v_item.request_id;
    end if;
    insert into public.system_audit_log(organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
    values (v_item.organization_id, auth.uid(), 'update', 'expiry_replacement_item', v_item.id,
      jsonb_build_object('request_id', v_item.request_id, 'status', 'delivered', 'category', v_item.category));
  end loop;
  if v_count <> cardinality(p_item_ids) then raise exception 'ITEM_NOT_FOUND'; end if;
  return v_count;
end;
$function$;

grant execute on function public.submit_expiry_replacement(uuid, uuid, jsonb, text) to authenticated;
grant execute on function public.decide_expiry_replacement(uuid, boolean, jsonb, text) to authenticated;
grant execute on function public.deliver_expiry_replacement(uuid[]) to authenticated;
-- Read by the policies above, as the signed-in user.
grant execute on function private.current_user_has_member_addon(uuid, text) to authenticated;

-- 4) The add-on «Αποθήκη υλικού» (warehouse): set_member_addon accepts it, and current_user_has_capability gives it
-- the capability the menu reads (supply_replacements).
do $do$
declare
  v_def text;
begin
  select pg_get_functiondef('public.set_member_addon(uuid,uuid,text,boolean)'::regprocedure) into v_def;
  if position('''warehouse''' in v_def) = 0 then
    if position($o$'waste_management')$o$ in v_def) = 0 then raise exception 'set_member_addon: the expected text was not found'; end if;
    execute replace(v_def, $o$'waste_management')$o$, $n$'waste_management', 'warehouse')$n$);
  end if;
  select pg_get_functiondef('public.current_user_has_capability(uuid,text)'::regprocedure) into v_def;
  if position('''warehouse''' in v_def) = 0 then
    if position($o$(omc.capability='waste_management' and capability_key in ('view_prevention','record_waste'))$o$ in v_def) = 0 then
      raise exception 'current_user_has_capability: the expected text was not found';
    end if;
    execute replace(v_def, $o$(omc.capability='waste_management' and capability_key in ('view_prevention','record_waste'))$o$,
      $n$(omc.capability='waste_management' and capability_key in ('view_prevention','record_waste'))
                or (omc.capability='warehouse' and capability_key in ('supply_replacements'))$n$);
  end if;
end
$do$;

-- Δικαιώματα εκτέλεσης ------------------------------------------------------------------------------------------
-- Τα τρέχει ο ιδιοκτήτης (ο agent δεν τρέχει revoke): ίδια με το docs/sql/expiry_replacements_revoke.sql.
revoke all on table public.expiry_replacement_requests from anon;
revoke all on table public.expiry_replacement_items from anon;
revoke all on function public.submit_expiry_replacement(uuid, uuid, jsonb, text) from public, anon;
revoke all on function public.decide_expiry_replacement(uuid, boolean, jsonb, text) from public, anon;
revoke all on function public.deliver_expiry_replacement(uuid[]) from public, anon;
revoke all on function private.current_user_has_member_addon(uuid, text) from public, anon;
revoke all on function private.expiry_replacement_guard(uuid) from public, anon;
