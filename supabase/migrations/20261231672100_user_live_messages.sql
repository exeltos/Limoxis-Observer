-- Live messages (owner, 13/12/2026): what matters to a user is written here as it happens; the app shows it at once
-- as a card (Supabase Realtime) and, for whoever was away, at the next sign-in in order. «Later» keeps it unread in the bell.
-- No patient name or AMKA is ever written: a message names the kind, the code and the department only.

create table if not exists public.user_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  tone text not null default 'info' check (tone in ('info','warning','danger')),
  title_el text not null,
  title_en text not null,
  body_el text,
  body_en text,
  link text,
  entity_type text,
  entity_id uuid,
  created_at timestamptz not null default now(),
  popped_at timestamptz,
  read_at timestamptz
);

create index if not exists user_messages_recipient_idx on public.user_messages (recipient_user_id, organization_id, created_at desc);
create unique index if not exists user_messages_once_idx on public.user_messages (recipient_user_id, kind, entity_id) where entity_id is not null;

alter table public.user_messages enable row level security;
grant select on public.user_messages to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_messages' and policyname='user_messages_read_own') then
    create policy user_messages_read_own on public.user_messages for select to authenticated
      using (recipient_user_id = (select auth.uid()) and public.is_org_member(organization_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_messages' and policyname='user_messages_network_gate') then
    create policy user_messages_network_gate on public.user_messages as restrictive for all to authenticated
      using ((select private.network_access_block()) is null) with check ((select private.network_access_block()) is null);
  end if;
end $$;

-- The one writer: the triggers below (never the client).
create or replace function private.push_user_message(
  p_organization_id uuid, p_recipient uuid, p_kind text, p_tone text,
  p_title_el text, p_title_en text, p_body_el text, p_body_en text,
  p_link text, p_entity_type text, p_entity_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if p_recipient is null or p_organization_id is null then
    return;
  end if;
  -- Only active members of the hospital; never the one who caused the event.
  if not exists (select 1 from public.organization_members m where m.organization_id = p_organization_id and m.user_id = p_recipient and m.status = 'active') then
    return;
  end if;
  if p_recipient = auth.uid() then
    return;
  end if;
  insert into public.user_messages (organization_id, recipient_user_id, kind, tone, title_el, title_en, body_el, body_en, link, entity_type, entity_id)
  values (p_organization_id, p_recipient, p_kind, coalesce(p_tone, 'info'), p_title_el, p_title_en, p_body_el, p_body_en, p_link, p_entity_type, p_entity_id)
  on conflict do nothing;
end;
$function$;

-- The user marks a message: 'popped' (the card was answered) or 'read' (opened, or read in the bell).
-- Security invoker: it runs as the user, under the update policy below (own rows, two columns only).
create or replace function public.user_message_mark(p_ids uuid[], p_state text)
returns void
language plpgsql
security invoker
set search_path to ''
as $function$
begin
  if auth.uid() is null or p_state not in ('popped', 'read', 'unread') then
    raise exception 'PERMISSION_DENIED';
  end if;
  update public.user_messages
     set popped_at = coalesce(popped_at, now()),
         read_at = case when p_state = 'read' then coalesce(read_at, now()) when p_state = 'unread' then null else read_at end
   where id = any(p_ids) and recipient_user_id = auth.uid();
end;
$function$;

grant execute on function public.user_message_mark(uuid[], text) to authenticated;
grant update (popped_at, read_at) on public.user_messages to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_messages' and policyname='user_messages_mark_own') then
    create policy user_messages_mark_own on public.user_messages for update to authenticated
      using (recipient_user_id = (select auth.uid()) and public.is_org_member(organization_id))
      with check (recipient_user_id = (select auth.uid()));
  end if;
end $$;

-- 1. A training assigned to me.
create or replace function private.user_message_training_assigned()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_title text; v_title_en text;
begin
  if new.employee_user_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.employee_user_id is not distinct from new.employee_user_id then
    return new;
  end if;
  select p.title, coalesce(nullif(p.title_en, ''), p.title) into v_title, v_title_en from public.training_programs p where p.id = new.program_id;
  perform private.push_user_message(new.organization_id, new.employee_user_id, 'training_assigned', 'info',
    'Σας ανατέθηκε εκπαίδευση', 'A training was assigned to you',
    coalesce(v_title, '') || case when new.due_date is not null then ' · έως ' || to_char(new.due_date, 'DD/MM/YYYY') else '' end,
    coalesce(v_title_en, '') || case when new.due_date is not null then ' · by ' || to_char(new.due_date, 'DD/MM/YYYY') else '' end,
    '/training', 'training_assignment', new.id);
  return new;
end;
$function$;

create or replace trigger training_assignments_user_message after insert or update of employee_user_id on public.training_assignments
  for each row execute function private.user_message_training_assigned();

-- 2. A new incident report (to Quality) and a serious adverse event (to Quality, the Director and the Admin).
create or replace function private.user_message_incident_reported()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department text; v_serious boolean; r record;
begin
  if coalesce(new.lifecycle_status, 'active') <> 'active' then
    return new;
  end if;
  -- never_event holds the kind of never event (text), empty when it is not one.
  v_serious := coalesce(new.is_sentinel, false) or nullif(new.never_event, '') is not null;
  if tg_op = 'UPDATE' then
    -- Only when it becomes serious after it was reported.
    if not v_serious or coalesce(old.is_sentinel, false) or nullif(old.never_event, '') is not null then
      return new;
    end if;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  for r in
    select distinct m.user_id, m.role from public.organization_members m
     where m.organization_id = new.organization_id and m.status = 'active'
       and (m.role = 'quality_manager' or (v_serious and m.role in ('hospital_director', 'hospital_admin')))
  loop
    if v_serious then
      perform private.push_user_message(new.organization_id, r.user_id, 'incident_serious', 'danger',
        'Σοβαρό ανεπιθύμητο συμβάν', 'Serious adverse event',
        concat_ws(' · ', nullif(new.code, ''), v_department), concat_ws(' · ', nullif(new.code, ''), v_department),
        '/quality/incidents/' || new.id, 'quality_incident', new.id);
    elsif tg_op = 'INSERT' then
      perform private.push_user_message(new.organization_id, r.user_id, 'incident_reported', 'warning',
        'Νέα αναφορά συμβάντος', 'New incident report',
        concat_ws(' · ', nullif(new.code, ''), v_department), concat_ws(' · ', nullif(new.code, ''), v_department),
        '/quality/incidents/' || new.id, 'quality_incident', new.id);
    end if;
  end loop;
  return new;
end;
$function$;

create or replace trigger quality_incidents_user_message after insert or update of is_sentinel, never_event on public.quality_incidents
  for each row execute function private.user_message_incident_reported();

-- 3. A corrective action assigned to me.
create or replace function private.user_message_capa_assigned()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_owner uuid; v_old_owner uuid; v_department text;
begin
  if coalesce(new.lifecycle_status, 'active') <> 'active' then
    return new;
  end if;
  v_owner := coalesce(new.owner_id, (select e.user_id from public.employees e where e.id = new.owner_employee_id));
  if tg_op = 'UPDATE' then
    v_old_owner := coalesce(old.owner_id, (select e.user_id from public.employees e where e.id = old.owner_employee_id));
    if v_old_owner is not distinct from v_owner then
      return new;
    end if;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  perform private.push_user_message(new.organization_id, v_owner, 'capa_assigned', 'warning',
    'Σας ανατέθηκε διορθωτική ενέργεια', 'A corrective action was assigned to you',
    concat_ws(' · ', nullif(new.code, ''), v_department, case when new.due_date is not null then 'έως ' || to_char(new.due_date, 'DD/MM/YYYY') end),
    concat_ws(' · ', nullif(new.code, ''), v_department, case when new.due_date is not null then 'by ' || to_char(new.due_date, 'DD/MM/YYYY') end),
    '/quality/capas/' || new.id, 'quality_capa', new.id);
  return new;
end;
$function$;

create or replace trigger quality_capa_actions_user_message after insert or update of owner_id, owner_employee_id on public.quality_capa_actions
  for each row execute function private.user_message_capa_assigned();

-- Realtime: each user hears only their own rows (the select policy above).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_messages') then
    alter publication supabase_realtime add table public.user_messages;
  end if;
end $$;
