-- Συμβάντα: «Δράσεις μετά το συμβάν» του εντύπου ΟΔΙΠΥ (ιδιοκτήτης 02/12/2026, «ναι σε όλα»).
-- 1. public.quality_incident_actions: κάθε δράση μία γραμμή, με τα στοιχεία του συντάκτη αυτόματα (όνομα, ιδιότητα,
--    τμήμα, ημερομηνία και ώρα· «όταν κάποιος γράφει κάτι να κρατά τα στοιχεία του αυτόματα»). Δεν αλλάζει, δεν σβήνεται·
--    μια διόρθωση γράφεται ως νέα δράση. Τη διαβάζει όποιος διαβάζει το συμβάν.
-- 2. public.add_quality_incident_action(συμβάν, κείμενο): γράφουν ο Προϊστάμενος του τμήματος του συμβάντος, ο Διευθυντής
--    της Διεύθυνσής του («ο τομεάρχης να γράφει»), η Ποιότητα και ο Διαχειριστής (όσοι βλέπουν το συμβάν).
-- 3. Ανώνυμες αναφορές: μόνο ο Υπεύθυνος Ποιότητας και ο Διευθυντής της αρμόδιας Διεύθυνσης («ανώνυμες όχι… ούτε στον
--    χρήστη, μόνο στον υπεύθυνο ποιότητας και την αρμόδια διεύθυνση»)· όχι ο Προϊστάμενος, ούτε ο Διαχειριστής. Ο
--    Διευθυντής Διεύθυνσης διαβάζει μόνο τα τμήματα της Διεύθυνσής του (quality_incidents_division_director_read).
-- 4. Ειδοποίηση στο καμπανάκι του Προϊσταμένου για κάθε νέα επώνυμη αναφορά του τμήματός του.
-- Μόνο create (πίνακας, πολιτικές του νέου πίνακα, συναρτήσεις, trigger)· καμία αλλαγή σε υπάρχουσα πολιτική.

create table if not exists public.quality_incident_actions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid not null references public.quality_incidents(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 4000),
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null default '',
  author_role text not null default '',
  author_department text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists quality_incident_actions_incident_idx on public.quality_incident_actions (incident_id, created_at);
comment on table public.quality_incident_actions is 'The ΟΔΙΠΥ «Δράσεις μετά το συμβάν» of an incident: one row per action, its author stamped automatically; written only through add_quality_incident_action, never changed or deleted.';
alter table public.quality_incident_actions enable row level security;
grant select on public.quality_incident_actions to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'quality_incident_actions' and policyname = 'quality_incident_actions_read') then
    -- Όποιος βλέπει το συμβάν (οι πολιτικές του quality_incidents ισχύουν μέσα στο exists).
    create policy quality_incident_actions_read on public.quality_incident_actions for select to authenticated
      using (exists (select 1 from public.quality_incidents i where i.id = incident_id and i.organization_id = quality_incident_actions.organization_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'quality_incident_actions' and policyname = 'quality_incident_actions_module_gate') then
    create policy quality_incident_actions_module_gate on public.quality_incident_actions as restrictive for all to authenticated
      using ((select (not private.current_user_has_locked_modules())) or not (organization_id = any ((select private.current_user_locked_module_orgs('{quality}'::text[]))::uuid[])));
  end if;
end
$$;

-- Ποιος βλέπει μια μη επώνυμη αναφορά (η ίδια υπογραφή, ώστε οι πολιτικές να μη χρειάζονται αλλαγή).
create or replace function private.quality_incident_private_visible(target_org uuid, target_privacy text, target_visibility text, target_visible_to uuid, target_reporter uuid)
returns boolean
language sql
stable
set search_path to 'public'
as $function$
  select target_privacy = 'named'
    or public.current_user_is_platform_owner()
    -- Ανώνυμη: ο Υπεύθυνος Ποιότητας και ο Διευθυντής Διεύθυνσης (μόνο της Διεύθυνσής του, από την πολιτική ανάγνωσής του).
    or (target_privacy = 'anonymous' and public.current_user_has_org_role(target_org, array['quality_manager', 'division_director']::public.app_role[]))
    -- Εμπιστευτική: όπως πριν.
    or (target_privacy <> 'anonymous' and public.current_user_has_org_role(target_org, array['hospital_admin']::public.app_role[]))
    or (target_privacy = 'confidential' and target_reporter = (select auth.uid()))
    or (target_privacy <> 'anonymous' and target_visibility = 'quality' and public.current_user_has_org_role(target_org, array['quality_manager']::public.app_role[]))
    or (target_privacy <> 'anonymous' and target_visibility = 'person' and target_visible_to = (select auth.uid()))
$function$;

create or replace function public.add_quality_incident_action(p_incident_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_incident public.quality_incidents%rowtype;
  v_member public.organization_members%rowtype;
  v_row public.quality_incident_actions%rowtype;
  v_name text; v_department text;
begin
  if auth.uid() is null or private.password_change_pending() then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if p_body is null or length(btrim(p_body)) = 0 then
    raise exception 'ACTION_TEXT_REQUIRED' using errcode = '22023';
  end if;
  select * into v_incident from public.quality_incidents i where i.id = p_incident_id;
  if not found then raise exception 'INCIDENT_NOT_FOUND' using errcode = '22023'; end if;
  if 'quality' = any (coalesce(private.org_disabled_modules(v_incident.organization_id), '{}'::text[])) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  -- Όποιος βλέπει το συμβάν (ανώνυμη: μόνο Ποιότητα και Διεύθυνση) και έχει λόγο σε αυτό.
  if not private.quality_incident_private_visible(v_incident.organization_id, v_incident.privacy, v_incident.visibility, v_incident.visible_to, v_incident.reported_by) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if not (
    public.current_user_is_platform_owner()
    or public.current_user_has_org_role(v_incident.organization_id, array['hospital_admin', 'quality_manager']::public.app_role[])
    or public.current_user_has_capability(v_incident.organization_id, 'manage_quality')
    or (v_incident.department_id is not null
        and public.current_user_has_org_role(v_incident.organization_id, array['department_manager']::public.app_role[])
        and public.current_user_has_department_scope(v_incident.organization_id, v_incident.department_id))
    or (v_incident.department_id is not null
        and (v_incident.organization_id::text || ':' || v_incident.department_id::text) = any (private.current_user_division_scope_keys()))
  ) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;

  -- Τα στοιχεία του συντάκτη: όνομα, ιδιότητα (ρόλος) και τμήμα του λογαριασμού του.
  select * into v_member from public.organization_members m
   where m.user_id = auth.uid() and m.organization_id = v_incident.organization_id and m.status = 'active' limit 1;
  select coalesce(nullif(btrim(p.full_name), ''), p.username, '') into v_name from public.profiles p where p.id = auth.uid();
  select string_agg(d.name, ', ' order by d.name) into v_department
    from public.organization_member_scopes s join public.departments d on d.id = s.department_id
   where s.membership_id = v_member.id;

  insert into public.quality_incident_actions (organization_id, incident_id, body, author_id, author_name, author_role, author_department)
  values (v_incident.organization_id, v_incident.id, left(btrim(p_body), 4000), auth.uid(), coalesce(v_name, ''),
          coalesce(v_member.role::text, case when public.current_user_is_platform_owner() then 'platform_owner' else '' end), coalesce(v_department, ''))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'createdAt', v_row.created_at, 'authorName', v_row.author_name, 'authorRole', v_row.author_role, 'authorDepartment', v_row.author_department);
end;
$function$;
revoke all on function public.add_quality_incident_action(uuid, text) from public, anon;
grant execute on function public.add_quality_incident_action(uuid, text) to authenticated;

-- Νέα επώνυμη αναφορά: ειδοποίηση στους Προϊσταμένους του τμήματος (όχι στον ίδιο τον αναφέροντα).
create or replace function private.quality_incident_notify_department()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_users jsonb;
begin
  if new.privacy is distinct from 'named' or new.department_id is null then return new; end if;
  select jsonb_agg(distinct m.user_id::text) into v_users
    from public.organization_members m join public.organization_member_scopes s on s.membership_id = m.id
   where m.organization_id = new.organization_id and m.status = 'active' and m.role = 'department_manager'
     and s.department_id = new.department_id and m.user_id is distinct from new.reported_by;
  if v_users is null or jsonb_array_length(v_users) = 0 then return new; end if;
  insert into public.management_announcements (organization_id, title, message, priority, audience_type, audience_values,
    requires_ack, starts_at, ends_at, link_path, created_by, updated_by)
  values (new.organization_id, 'Νέα αναφορά συμβάντος στο τμήμα', left(coalesce(nullif(btrim(new.title), ''), 'Αναφορά συμβάντος'), 300),
    'normal', 'user', v_users, false, now(), now() + interval '30 days', '/quality/my-reports?incident=' || new.id::text, new.reported_by, new.reported_by);
  return new;
end;
$function$;
revoke all on function private.quality_incident_notify_department() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'quality_incident_notify_department' and tgrelid = 'public.quality_incidents'::regclass) then
    create trigger quality_incident_notify_department after insert on public.quality_incidents
      for each row execute function private.quality_incident_notify_department();
  end if;
end
$$;
