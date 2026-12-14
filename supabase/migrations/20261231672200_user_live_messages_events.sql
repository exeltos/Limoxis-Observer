-- Live messages, the rest of the approved table (owner, 13/12/2026). Each trigger writes through
-- private.push_user_message (active members only, never the one who caused it, once per user, kind and record).
-- No patient name, AMKA or employee name: the kind, a code, the department, a committee or a document title.

-- The active members with one of the roles; the department roles (Department Manager, Link Nurse) only when their
-- scope covers the department.
create or replace function private.user_message_members(p_organization_id uuid, p_roles text[], p_department_id uuid default null)
returns setof uuid
language sql
stable
security definer
set search_path to ''
as $function$
  select distinct m.user_id
  from public.organization_members m
  where m.organization_id = p_organization_id and m.status = 'active' and m.role::text = any(p_roles)
    and (m.role::text not in ('department_manager', 'link_nurse')
      or (p_department_id is not null and exists (select 1 from public.organization_member_scopes s where s.membership_id = m.id and s.department_id = p_department_id)));
$function$;

-- 1. Announcements and documents to read: to their audience (all, a role, a department, named users).
create or replace function private.user_message_announcement()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r record; v_values jsonb := coalesce(new.audience_values, '[]'::jsonb);
begin
  if new.starts_at is not null and new.starts_at > now() + interval '5 minutes' then
    return new;
  end if;
  if new.ends_at is not null and new.ends_at < now() then
    return new;
  end if;
  for r in
    select distinct m.user_id from public.organization_members m
     where m.organization_id = new.organization_id and m.status = 'active'
       and (new.audience_type = 'all'
         or (new.audience_type = 'role' and v_values ? m.role::text)
         or (new.audience_type = 'user' and v_values ? m.user_id::text)
         or (new.audience_type = 'department' and exists (select 1 from public.organization_member_scopes s where s.membership_id = m.id and v_values ? s.department_id::text)))
  loop
    if coalesce(new.requires_ack, false) then
      perform private.push_user_message(new.organization_id, r.user_id, 'document_read', 'warning',
        'Νέο προς ανάγνωση και επιβεβαίωση', 'New item to read and confirm',
        new.title, new.title, coalesce(nullif(new.link_path, ''), '/'), 'management_announcement', new.id);
    else
      perform private.push_user_message(new.organization_id, r.user_id, 'announcement', 'info',
        'Νέα ανακοίνωση', 'New announcement',
        new.title, new.title, coalesce(nullif(new.link_path, ''), '/'), 'management_announcement', new.id);
    end if;
  end loop;
  return new;
end;
$function$;

create or replace trigger management_announcements_user_message after insert on public.management_announcements
  for each row execute function private.user_message_announcement();

-- 2. Committees: an invitation to a committee; minutes to approve; minutes approved or rejected (to who asked).
create or replace function private.user_message_committee_member()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_name text;
begin
  if new.user_id is null or coalesce(new.approval_status, '') <> 'pending' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id and old.approval_status is not distinct from new.approval_status then
    return new;
  end if;
  select coalesce(nullif(c.short_name, ''), c.name) into v_name from public.committees c where c.id = new.committee_id;
  perform private.push_user_message(new.organization_id, new.user_id, 'committee_invitation', 'warning',
    'Πρόσκληση σε επιτροπή', 'Committee invitation', v_name, v_name,
    '/committees/' || new.committee_id, 'committee_member', new.id);
  return new;
end;
$function$;

create or replace trigger committee_members_user_message after insert or update of user_id, approval_status on public.committee_members
  for each row execute function private.user_message_committee_member();

create or replace function private.user_message_minutes_approval()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_name text;
begin
  select coalesce(nullif(c.short_name, ''), c.name) into v_name from public.committees c where c.id = new.committee_id;
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform private.push_user_message(new.organization_id, new.approver_id, 'minutes_approval', 'warning',
      'Πρακτικά προς έγκριση', 'Minutes to approve', v_name, v_name,
      '/meetings/' || new.meeting_id, 'committee_minutes_approval', new.id);
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status and new.status in ('approved', 'rejected') then
    perform private.push_user_message(new.organization_id, new.requested_by,
      case when new.status = 'approved' then 'minutes_approved' else 'minutes_rejected' end,
      case when new.status = 'approved' then 'info' else 'warning' end,
      case when new.status = 'approved' then 'Τα πρακτικά εγκρίθηκαν' else 'Τα πρακτικά απορρίφθηκαν' end,
      case when new.status = 'approved' then 'Minutes approved' else 'Minutes rejected' end,
      v_name, v_name, '/meetings/' || new.meeting_id, 'committee_minutes_approval', new.id);
  end if;
  return new;
end;
$function$;

create or replace trigger committee_minutes_approvals_user_message after insert or update of status on public.committee_minutes_approvals
  for each row execute function private.user_message_minutes_approval();

-- 3. Quality, more: a new report from my department (Department Manager), a corrective action for my department
-- (Department Manager), and my own report changing state (who reported it, unless anonymous).
create or replace function private.user_message_incident_department()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department text; v_user uuid;
begin
  if coalesce(new.lifecycle_status, 'active') <> 'active' then
    return new;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  if tg_op = 'INSERT' then
    if new.department_id is not null then
      for v_user in select * from private.user_message_members(new.organization_id, array['department_manager'], new.department_id) loop
        perform private.push_user_message(new.organization_id, v_user, 'incident_department', 'warning',
          'Νέα αναφορά συμβάντος στο τμήμα σας', 'New incident report in your department',
          concat_ws(' · ', nullif(new.code, ''), v_department), concat_ws(' · ', nullif(new.code, ''), v_department),
          '/quality/incidents/' || new.id, 'quality_incident', new.id);
      end loop;
    end if;
  elsif old.status is distinct from new.status and not coalesce(new.is_anonymous, false) and new.reported_by is not null then
    perform private.push_user_message(new.organization_id, new.reported_by, 'incident_status_' || new.status, 'info',
      case new.status when 'under_review' then 'Η αναφορά σας είναι σε διερεύνηση' when 'closed' then 'Η αναφορά σας έκλεισε' else 'Η αναφορά σας άλλαξε κατάσταση' end,
      case new.status when 'under_review' then 'Your report is under investigation' when 'closed' then 'Your report was closed' else 'Your report changed state' end,
      concat_ws(' · ', nullif(new.code, ''), v_department), concat_ws(' · ', nullif(new.code, ''), v_department),
      '/quality/my-reports', 'quality_incident', new.id);
  end if;
  return new;
end;
$function$;

create or replace trigger quality_incidents_user_message_department after insert or update of status on public.quality_incidents
  for each row execute function private.user_message_incident_department();

create or replace function private.user_message_capa_department()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department text; v_user uuid;
begin
  if coalesce(new.lifecycle_status, 'active') <> 'active' or new.department_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.department_id is not distinct from new.department_id then
    return new;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  for v_user in select * from private.user_message_members(new.organization_id, array['department_manager'], new.department_id) loop
    perform private.push_user_message(new.organization_id, v_user, 'capa_department', 'warning',
      'Νέα διορθωτική ενέργεια για το τμήμα σας', 'New corrective action for your department',
      concat_ws(' · ', nullif(new.code, ''), v_department, case when new.due_date is not null then 'έως ' || to_char(new.due_date, 'DD/MM/YYYY') end),
      concat_ws(' · ', nullif(new.code, ''), v_department, case when new.due_date is not null then 'by ' || to_char(new.due_date, 'DD/MM/YYYY') end),
      '/quality/capas/' || new.id, 'quality_capa', new.id);
  end loop;
  return new;
end;
$function$;

create or replace trigger quality_capa_actions_user_message_department after insert or update of department_id on public.quality_capa_actions
  for each row execute function private.user_message_capa_department();

-- 4. Infection control: a validated multidrug-resistant result and a patient who needs isolation, to the Infection
-- Control team and to the Department Manager and the Link Nurse of the department.
create or replace function private.user_message_mdr_result()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department_id uuid; v_department text; v_user uuid;
begin
  if coalesce(new.resistance_class, '') not in ('MDR', 'XDR') or coalesce(new.validation_status, '') <> 'validated' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.validation_status = 'validated' and coalesce(old.resistance_class, '') in ('MDR', 'XDR') then
    return new;
  end if;
  select s.department_id into v_department_id from public.laboratory_samples s where s.id = new.sample_id;
  select d.name into v_department from public.departments d where d.id = v_department_id;
  for v_user in select * from private.user_message_members(new.organization_id, array['infection_control_lead', 'infection_control_member', 'department_manager', 'link_nurse'], v_department_id) loop
    perform private.push_user_message(new.organization_id, v_user, 'mdr_result', 'danger',
      'Νέο πολυανθεκτικό μικρόβιο', 'New multidrug-resistant organism',
      concat_ws(' · ', nullif(new.organism, ''), new.resistance_class, v_department), concat_ws(' · ', nullif(new.organism, ''), new.resistance_class, v_department),
      '/laboratory/' || new.sample_id, 'microbiology_result', new.id);
  end loop;
  return new;
end;
$function$;

create or replace trigger microbiology_results_user_message after insert or update of validation_status, resistance_class on public.microbiology_results
  for each row execute function private.user_message_mdr_result();

create or replace function private.user_message_isolation()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department text; v_user uuid;
begin
  if not coalesce(new.isolation_required, false) or new.voided_at is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and coalesce(old.isolation_required, false) then
    return new;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  for v_user in select * from private.user_message_members(new.organization_id, array['infection_control_lead', 'infection_control_member', 'department_manager', 'link_nurse'], new.department_id) loop
    perform private.push_user_message(new.organization_id, v_user, 'isolation_required', 'danger',
      'Ασθενής που χρειάζεται απομόνωση', 'Patient who needs isolation',
      concat_ws(' · ', v_department, case when nullif(new.room, '') is not null then 'θάλαμος ' || new.room end),
      concat_ws(' · ', v_department, case when nullif(new.room, '') is not null then 'room ' || new.room end),
      '/surveillance/' || new.id, 'surveillance_case', new.id);
  end loop;
  return new;
end;
$function$;

create or replace trigger surveillance_cases_user_message after insert or update of isolation_required on public.surveillance_cases
  for each row execute function private.user_message_isolation();

-- 5. Laboratory: a positive proposal completed by the department (to who sent it).
create or replace function private.user_message_lab_proposal()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department text;
begin
  if old.status is not distinct from new.status or coalesce(new.status, '') <> 'completed' or new.created_by is null then
    return new;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  perform private.push_user_message(new.organization_id, new.created_by, 'lab_proposal_completed', 'info',
    'Το τμήμα ολοκλήρωσε τη θετική πρόταση', 'The department completed the positive proposal',
    concat_ws(' · ', nullif(new.lab_number, ''), nullif(new.organism, ''), v_department), concat_ws(' · ', nullif(new.lab_number, ''), nullif(new.organism, ''), v_department),
    case when new.laboratory_sample_id is not null then '/laboratory/' || new.laboratory_sample_id else '/laboratory' end, 'laboratory_sample_proposal', new.id);
  return new;
end;
$function$;

create or replace trigger laboratory_sample_proposals_user_message after update of status on public.laboratory_sample_proposals
  for each row execute function private.user_message_lab_proposal();

-- 6. Pharmacy: an antimicrobial waiting for approval.
create or replace function private.user_message_antimicrobial_approval()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid;
begin
  if coalesce(new.approval_status, '') <> 'pending' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.approval_status = 'pending' then
    return new;
  end if;
  for v_user in select * from private.user_message_members(new.organization_id, array['pharmacy'], null) loop
    perform private.push_user_message(new.organization_id, v_user, 'antimicrobial_approval', 'warning',
      'Αντιμικροβιακό προς έγκριση', 'Antimicrobial to approve',
      concat_ws(' · ', nullif(new.antimicrobial, ''), nullif(new.route, '')), concat_ws(' · ', nullif(new.antimicrobial, ''), nullif(new.route, '')),
      '/pharmacy', 'antimicrobial_therapy', new.id);
  end loop;
  return new;
end;
$function$;

create or replace trigger antimicrobial_therapies_user_message after insert or update of approval_status on public.antimicrobial_therapies
  for each row execute function private.user_message_antimicrobial_approval();

-- 7. Occupational health: a new exposure of an employee, to the Occupational Physician.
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
  for v_user in select * from private.user_message_members(new.organization_id, array['occupational_physician'], null) loop
    perform private.push_user_message(new.organization_id, v_user, 'occupational_exposure', 'danger',
      'Νέο ατύχημα έκθεσης εργαζομένου', 'New employee exposure incident',
      concat_ws(' · ', v_code, nullif(new.exposure_type, ''), to_char(new.incident_date, 'DD/MM/YYYY')),
      concat_ws(' · ', v_code, nullif(new.exposure_type, ''), to_char(new.incident_date, 'DD/MM/YYYY')),
      '/occupational-health', 'occupational_exposure', new.id);
  end loop;
  return new;
end;
$function$;

create or replace trigger occupational_exposure_incidents_user_message after insert on public.occupational_exposure_incidents
  for each row execute function private.user_message_exposure();

-- 8. What falls due, once a day: my training and my corrective action that became overdue, the committee decisions
-- that became overdue (to their owner and the Committee Secretariat), and the employee certificates and vaccinations
-- that expire in 30 days (to the HR Office and the Occupational Physician). Only what crossed the line in the last
-- three days, so the first run does not flood anyone with old items.
create or replace function private.user_messages_daily()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r record; v_user uuid; v_today date := (now() at time zone 'Europe/Athens')::date;
begin
  for r in
    select a.id, a.organization_id, a.employee_user_id, a.due_date, coalesce(p.title, '') as title, coalesce(nullif(p.title_en, ''), p.title, '') as title_en
    from public.training_assignments a left join public.training_programs p on p.id = a.program_id
    where a.employee_user_id is not null and a.status <> 'completed' and a.due_date between v_today - 3 and v_today - 1
  loop
    perform private.push_user_message(r.organization_id, r.employee_user_id, 'training_overdue', 'danger',
      'Εκπρόθεσμη εκπαίδευση', 'Overdue training',
      r.title || ' · έως ' || to_char(r.due_date, 'DD/MM/YYYY'), r.title_en || ' · by ' || to_char(r.due_date, 'DD/MM/YYYY'),
      '/training', 'training_assignment', r.id);
  end loop;

  for r in
    select c.id, c.organization_id, c.code, c.due_date, d.name as department,
      coalesce(c.owner_id, (select e.user_id from public.employees e where e.id = c.owner_employee_id)) as owner
    from public.quality_capa_actions c left join public.departments d on d.id = c.department_id
    where coalesce(c.lifecycle_status, 'active') = 'active' and c.status in ('open', 'in_progress') and c.due_date between v_today - 3 and v_today - 1
  loop
    perform private.push_user_message(r.organization_id, r.owner, 'capa_overdue', 'danger',
      'Εκπρόθεσμη διορθωτική ενέργεια', 'Overdue corrective action',
      concat_ws(' · ', nullif(r.code, ''), r.department, 'έως ' || to_char(r.due_date, 'DD/MM/YYYY')),
      concat_ws(' · ', nullif(r.code, ''), r.department, 'by ' || to_char(r.due_date, 'DD/MM/YYYY')),
      '/quality/capas/' || r.id, 'quality_capa', r.id);
  end loop;

  for r in
    select x.id, x.organization_id, x.committee_id, x.due_date, coalesce(nullif(c.short_name, ''), c.name) as committee,
      coalesce(x.owner_id, (select e.user_id from public.employees e where e.id = x.owner_employee_id)) as owner
    from public.committee_decisions x join public.committees c on c.id = x.committee_id
    where coalesce(x.status, '') <> 'completed' and x.due_date between v_today - 3 and v_today - 1
  loop
    for v_user in select r.owner where r.owner is not null union select * from private.user_message_members(r.organization_id, array['committee_secretariat'], null) loop
      perform private.push_user_message(r.organization_id, v_user, 'decision_overdue', 'warning',
        'Εκπρόθεσμη απόφαση επιτροπής', 'Overdue committee decision',
        r.committee || ' · έως ' || to_char(r.due_date, 'DD/MM/YYYY'), r.committee || ' · by ' || to_char(r.due_date, 'DD/MM/YYYY'),
        '/committees/' || r.committee_id, 'committee_decision', r.id);
    end loop;
  end loop;

  for r in
    select c.id, c.organization_id, c.valid_until, coalesce(c.title, '') as title, coalesce(nullif(c.title_en, ''), c.title, '') as title_en, e.id as employee_id, nullif(e.employee_code, '') as code
    from public.employee_certificates c join public.employees e on e.id = c.employee_id
    where c.valid_until between v_today + 28 and v_today + 30
  loop
    for v_user in select * from private.user_message_members(r.organization_id, array['hr_office', 'occupational_physician'], null) loop
      perform private.push_user_message(r.organization_id, v_user, 'certificate_expiring', 'warning',
        'Πιστοποιητικό εργαζομένου λήγει σε 30 ημέρες', 'Employee certificate expires in 30 days',
        concat_ws(' · ', r.code, r.title, to_char(r.valid_until, 'DD/MM/YYYY')), concat_ws(' · ', r.code, r.title_en, to_char(r.valid_until, 'DD/MM/YYYY')),
        '/employees/' || r.employee_id, 'employee_certificate', r.id);
    end loop;
  end loop;

  for r in
    select v.id, v.organization_id, v.valid_until, coalesce(v.vaccine_label_snapshot, '') as label, e.id as employee_id, nullif(e.employee_code, '') as code
    from public.employee_vaccinations v join public.employees e on e.id = v.employee_id
    where v.valid_until between v_today + 28 and v_today + 30
  loop
    for v_user in select * from private.user_message_members(r.organization_id, array['hr_office', 'occupational_physician'], null) loop
      perform private.push_user_message(r.organization_id, v_user, 'vaccination_expiring', 'warning',
        'Εμβόλιο εργαζομένου λήγει σε 30 ημέρες', 'Employee vaccination expires in 30 days',
        concat_ws(' · ', r.code, r.label, to_char(r.valid_until, 'DD/MM/YYYY')), concat_ws(' · ', r.code, r.label, to_char(r.valid_until, 'DD/MM/YYYY')),
        '/occupational-health', 'employee_vaccination', r.id);
    end loop;
  end loop;
end;
$function$;

-- Every day at 07:37 Athens time in winter (05:37 UTC).
select cron.schedule('limoxis-user-messages-daily', '37 5 * * *', $$select private.user_messages_daily()$$);
