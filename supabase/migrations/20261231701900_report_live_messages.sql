-- More live messages (owner, 15/12/2026): new reports reach the people who act on them, and a corrective action
-- tells whoever opened it when it is ready for verification and when it is closed.
-- Only what a signed-in user does sends a card (auth.uid() is set): imports and maintenance send none.
-- A message never names a patient: the kind, the department and the room only.

-- 1. A new infection report (a surveillance case) → the Infection Control team.
create or replace function private.user_message_infection_case()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department text; v_user uuid; v_kind_el text; v_kind_en text;
begin
  if (select auth.uid()) is null or new.voided_at is not null then
    return new;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  v_kind_el := case new.case_kind when 'blood_culture' then 'Θετική αιμοκαλλιέργεια' when 'mdr_on_admission' then 'Πολυανθεκτικό κατά την εισαγωγή'
    when 'neonatal' then 'Νεογνική λοίμωξη' else 'Λοίμωξη' end;
  v_kind_en := case new.case_kind when 'blood_culture' then 'Positive blood culture' when 'mdr_on_admission' then 'Multidrug-resistant on admission'
    when 'neonatal' then 'Neonatal infection' else 'Infection' end;
  for v_user in select * from private.user_message_members(new.organization_id, array['infection_control_lead', 'infection_control_member'], new.department_id) loop
    perform private.push_user_message(new.organization_id, v_user, 'infection_case', 'warning',
      'Νέα αναφορά λοίμωξης', 'New infection report',
      concat_ws(' · ', v_kind_el, v_department, case when nullif(new.room, '') is not null then 'θάλαμος ' || new.room end),
      concat_ws(' · ', v_kind_en, v_department, case when nullif(new.room, '') is not null then 'room ' || new.room end),
      '/surveillance/' || new.id, 'surveillance_case', new.id);
  end loop;
  return new;
end;
$function$;

create or replace trigger surveillance_cases_user_message_new after insert on public.surveillance_cases
  for each row execute function private.user_message_infection_case();

-- 2. A new notifiable disease to declare → the Infection Control team.
create or replace function private.user_message_notifiable()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department text; v_user uuid;
begin
  if (select auth.uid()) is null or coalesce(new.status, 'pending') <> 'pending' then
    return new;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  for v_user in select * from private.user_message_members(new.organization_id, array['infection_control_lead', 'infection_control_member'], new.department_id) loop
    perform private.push_user_message(new.organization_id, v_user, 'notifiable_disease', 'danger',
      'Νέο νόσημα υποχρεωτικής δήλωσης', 'New notifiable disease',
      concat_ws(' · ', nullif(new.disease_label, ''), v_department), concat_ws(' · ', nullif(new.disease_label, ''), v_department),
      '/laboratory?tab=notifiable', 'notifiable_disease_report', new.id);
  end loop;
  return new;
end;
$function$;

create or replace trigger notifiable_disease_reports_user_message after insert on public.notifiable_disease_reports
  for each row execute function private.user_message_notifiable();

-- 3. An employee exposure → the Occupational Physician and now the Infection Control team as well.
create or replace function private.user_message_exposure()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid; v_code text;
begin
  select nullif(e.employee_code, '') into v_code from public.employees e where e.id = new.employee_id;
  for v_user in select * from private.user_message_members(new.organization_id, array['occupational_physician', 'infection_control_lead', 'infection_control_member'], null) loop
    perform private.push_user_message(new.organization_id, v_user, 'occupational_exposure', 'danger',
      'Νέο ατύχημα έκθεσης εργαζομένου', 'New employee exposure incident',
      concat_ws(' · ', v_code, nullif(new.exposure_type, ''), to_char(new.incident_date, 'DD/MM/YYYY')),
      concat_ws(' · ', v_code, nullif(new.exposure_type, ''), to_char(new.incident_date, 'DD/MM/YYYY')),
      '/occupational-health', 'occupational_exposure', new.id);
  end loop;
  return new;
end;
$function$;

-- 4. A corrective action ready for verification or closed → whoever opened it (the first person in its history; when
-- unknown, the Quality Manager). Closed also → whoever reported the incident it came from.
create or replace function private.user_message_capa_status()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_opener uuid; v_reporter uuid; v_department text; v_user uuid; v_body text; v_body_en text;
begin
  if (select auth.uid()) is null or coalesce(new.lifecycle_status, 'active') <> 'active'
    or new.status is not distinct from old.status or new.status not in ('verification', 'closed') then
    return new;
  end if;
  select (h.item ->> 'actorId')::uuid into v_opener
  from jsonb_array_elements(case when jsonb_typeof(new.history) = 'array' then new.history else '[]'::jsonb end) with ordinality as h(item, n)
  where h.item ->> 'actorId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  order by h.n limit 1;
  if new.source_type = 'incident' and new.source_id is not null then
    select i.reported_by into v_reporter from public.quality_incidents i where i.id::text = new.source_id::text and i.organization_id = new.organization_id;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  v_body := concat_ws(' · ', nullif(new.code, ''), nullif(new.title, ''), v_department);
  v_body_en := concat_ws(' · ', nullif(new.code, ''), coalesce(nullif(new.title_en, ''), nullif(new.title, '')), v_department);
  for v_user in
    select v_opener where v_opener is not null
    union select * from private.user_message_members(new.organization_id, array['quality_manager'], null) where v_opener is null
    union select v_reporter where v_reporter is not null and new.status = 'closed'
  loop
    if new.status = 'verification' then
      perform private.push_user_message(new.organization_id, v_user, 'capa_verification', 'warning',
        'Διορθωτική ενέργεια προς επαλήθευση', 'Corrective action ready for verification', v_body, v_body_en,
        '/quality/capas/' || new.id, 'quality_capa', new.id);
    else
      perform private.push_user_message(new.organization_id, v_user, 'capa_closed', 'info',
        'Η διορθωτική ενέργεια ολοκληρώθηκε', 'Corrective action completed', v_body, v_body_en,
        '/quality/capas/' || new.id, 'quality_capa', new.id);
    end if;
  end loop;
  return new;
end;
$function$;

create or replace trigger quality_capa_actions_user_message_status after update of status on public.quality_capa_actions
  for each row execute function private.user_message_capa_status();
