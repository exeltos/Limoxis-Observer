-- Οι ανώνυμες αναφορές προσωπικού του FileMaker (πίνακας «People anafores», λίστα
-- «Personal Repost list») έρχονται ως ανώνυμες αναφορές: χωρίς αναφέροντα, ορατές μόνο
-- στον διαχειριστή του νοσοκομείου και στην Ποιότητα (visibility 'quality'), σε αναμονή
-- κατάταξης. Τα πεδία ονόματος του FileMaker (Name, Surname, People ID) δεν αντιγράφονται ποτέ.

create or replace function private.fm_sync_tables()
returns text[] language sql immutable set search_path = '' as $$
  select array['PerformedControls', 'People', 'Departments', 'Controls', 'Training', 'Training Participants', 'Meeting_REVIEWS', 'Μeeting_Decisions',
               'Commitees', 'Commitees_REVIEWS', 'Commitees_Decisions', 'IncidentManagement', 'Death', 'Deviations',
               'Indicators TEP', 'Indicators Α.Τ', 'Indicators Ενδοσκοπικό', 'Indicators eyelab', 'Indicator ΜΕΝΝ',
               'Contacts', 'Contacts Documents', 'Contacts Contact', 'Supplier Evaluation',
               'Orders', 'Order Prodacts', 'Paralaves', 'Paralaves_Products',
               'KitchenPlan', 'Kitchen_DEFROZE', 'Kitchen_Poltopoiisi', 'Kitchen_ThermalProcess', 'Kitchen_UsedMaterial',
               'Lab', 'Limoxis', 'People anafores']
$$;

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
           'reported', s.notes, 'nonClinical', 'nonClinical', true, 'employee', 'anonymous', 'quality', true, null, null, 'active', '[]'::jsonb,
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

create or replace function private.fm_sync_all()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  if not coalesce((select s.enabled from public.fm_stage_settings s where s.id), false) then return null; end if;
  v_result := jsonb_build_object('task', 'daily_sync', 'at', now(), 'people', private.fm_sync_people());
  v_result := v_result || jsonb_build_object('controls', private.fm_sync_controls(), 'training', private.fm_sync_training(),
    'department_meetings', private.fm_sync_department_meetings(), 'committees', private.fm_sync_committees(), 'incidents', private.fm_sync_incidents(), 'deviations', private.fm_sync_deviations(), 'anonymous_reports', private.fm_sync_anonymous_reports(), 'suppliers', private.fm_sync_suppliers(), 'kitchen', private.fm_sync_kitchen(), 'kitchen_products', private.fm_sync_kitchen_products(), 'lab', private.fm_sync_lab(), 'kitchen_production', private.fm_sync_kitchen_production(),
    'indicators', private.fm_sync_indicators());
  update public.fm_stage_settings set last_result = v_result where id;
  return v_result;
end;
$$;
