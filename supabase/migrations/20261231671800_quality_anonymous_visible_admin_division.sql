-- Οι ανώνυμες αναφορές τις βλέπουν ο Διαχειριστής Νοσοκομείου, ο Υπεύθυνος Ποιότητας και ο
-- Διευθυντής Διεύθυνσης (απόφαση ιδιοκτήτη, 13/12/2026). Μια ανώνυμη αναφορά χωρίς τμήμα
-- (π.χ. από το FileMaker) τη βλέπει ο Διευθυντής Διεύθυνσης με τη δική της πολιτική ανάγνωσης·
-- με τμήμα, μόνο αν το τμήμα είναι στη Διεύθυνσή του (υπάρχουσα πολιτική).
-- Οι ανώνυμες αναφορές του FileMaker έρχονται χωρίς τμήμα, με κατηγορία «other» (όπως κάθε αναφορά προς κατάταξη).

create or replace function private.quality_incident_private_visible(target_org uuid, target_privacy text, target_visibility text, target_visible_to uuid, target_reporter uuid)
returns boolean
language sql
stable
set search_path to 'public'
as $function$
  select target_privacy = 'named'
    or public.current_user_is_platform_owner()
    -- Ανώνυμη: ο Διαχειριστής, ο Υπεύθυνος Ποιότητας και ο Διευθυντής Διεύθυνσης.
    or (target_privacy = 'anonymous' and public.current_user_has_org_role(target_org, array['hospital_admin', 'quality_manager', 'division_director']::public.app_role[]))
    -- Εμπιστευτική: όπως πριν.
    or (target_privacy <> 'anonymous' and public.current_user_has_org_role(target_org, array['hospital_admin']::public.app_role[]))
    or (target_privacy = 'confidential' and target_reporter = (select auth.uid()))
    or (target_privacy <> 'anonymous' and target_visibility = 'quality' and public.current_user_has_org_role(target_org, array['quality_manager']::public.app_role[]))
    or (target_privacy <> 'anonymous' and target_visibility = 'person' and target_visible_to = (select auth.uid()))
$function$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'quality_incidents' and policyname = 'quality_incidents_division_director_anonymous_read') then
    create policy quality_incidents_division_director_anonymous_read on public.quality_incidents
      for select to authenticated
      using (privacy = 'anonymous' and department_id is null
             and public.current_user_has_org_role(organization_id, array['division_director']::public.app_role[]));
  end if;
end $$;

create or replace function private.fm_sync_anonymous_reports()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with src as (
    select r.record_id, nullif(btrim(r.data->>'notes'), '') as notes,
           coalesce(nullif(r.data->>'date', '')::date, (nullif(r.data->>'CreationTimestamp', '')::timestamp)::date) as occurred_on,
           (nullif(r.data->>'CreationTimestamp', '')::timestamp)::time as event_time
    from public.fm_stage_records r
    where r.base_table = 'People anafores'
      and nullif(btrim(r.data->>'notes'), '') is not null
      and not exists (select 1 from public.fm_stage_links l where l.base_table = 'People anafores' and l.record_id = r.record_id)
  ), ins as (
    insert into public.quality_incidents (id, organization_id, code, title, occurred_at, event_time, status, description, category,
      report_kind, awaiting_classification, affects, privacy, visibility, is_anonymous, reported_by, reported_by_label, lifecycle_status, history, created_at)
    select md5('fm-PeopleAnafores-' || s.record_id)::uuid, private.fm_org(),
           'INC-' || to_char(s.occurred_on, 'YYMMDD') || '-A' || lpad(s.record_id, 5, '0'),
           'Ανώνυμη αναφορά προσωπικού', (s.occurred_on::timestamp + interval '12 hours') at time zone 'UTC', s.event_time,
           'reported', s.notes, 'other', 'nonClinical', true, 'employee', 'anonymous', 'quality', true, null, null, 'active', '[]'::jsonb,
           (s.occurred_on::timestamp + interval '12 hours') at time zone 'UTC'
    from src s where s.occurred_on is not null
    on conflict do nothing
    returning id
  ), links as (
    insert into public.fm_stage_links (base_table, record_id, target_table, target_id, how, note, linked_at)
    select 'People anafores', s.record_id, 'quality_incidents', i.id, 'created', 'daily sync (anonymous)', now()
    from src s join ins i on i.id = md5('fm-PeopleAnafores-' || s.record_id)::uuid
    returning 1
  )
  select count(*) into v_count from links;
  return v_count;
end;
$$;
