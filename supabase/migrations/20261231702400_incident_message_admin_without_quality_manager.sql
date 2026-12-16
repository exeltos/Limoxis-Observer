-- «Νέα αναφορά συμβάντος» (ιδιοκτήτης, 16/12/2026): όταν το νοσοκομείο δεν έχει ενεργό λογαριασμό με ρόλο
-- «Υπεύθυνος Ποιότητας», το μήνυμα πηγαίνει στον Διαχειριστή νοσοκομείου, που κάνει τότε τη δουλειά του. Μόλις οριστεί
-- Υπεύθυνος Ποιότητας, πηγαίνει μόνο σε εκείνον, όπως πριν. Τα σοβαρά συμβάντα πηγαίνουν όπως πριν και στη διοίκηση.
create or replace function private.user_message_incident_reported()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_department text; v_serious boolean; v_has_quality boolean; r record;
begin
  if coalesce(new.lifecycle_status, 'active') <> 'active' then
    return new;
  end if;
  v_serious := coalesce(new.is_sentinel, false) or nullif(new.never_event, '') is not null;
  if tg_op = 'UPDATE' then
    if not v_serious or coalesce(old.is_sentinel, false) or nullif(old.never_event, '') is not null then
      return new;
    end if;
  end if;
  select d.name into v_department from public.departments d where d.id = new.department_id;
  v_has_quality := exists (select 1 from public.organization_members q
    where q.organization_id = new.organization_id and q.status = 'active' and q.role = 'quality_manager');
  for r in
    select distinct m.user_id, m.role from public.organization_members m
     where m.organization_id = new.organization_id and m.status = 'active'
       and (m.role = 'quality_manager'
         or (v_serious and m.role in ('hospital_director', 'hospital_admin'))
         or (not v_has_quality and m.role = 'hospital_admin'))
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
