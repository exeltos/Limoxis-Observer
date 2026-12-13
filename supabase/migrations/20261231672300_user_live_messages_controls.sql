-- Live messages: a department check that becomes overdue (owner, 13/12/2026), to the Department Manager of the department
-- and to the person the check is assigned to. Overdue is the one rule every screen uses (private.control_overdue_assignments).
-- Every 15 minutes; once per check and deadline (the deadline's day is in the kind); only deadlines of the last three days,
-- so the first run does not flood anyone with old checks. Hospitals with Controls locked are skipped.
create or replace function private.user_messages_controls_overdue()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_org uuid; r record; v_user uuid; v_now timestamptz := now();
begin
  for v_org in select o.id from public.organizations o where exists (select 1 from public.control_assignments a where a.organization_id = o.id) loop
    if private.org_modules_locked(v_org, array['controls']) then
      continue;
    end if;
    for r in
      select x.assignment_id, x.control_id, x.department_id, a.assignee_id, a.next_due_at,
        d.code, d.title, dep.name as department
      from private.control_overdue_assignments(v_org, null, v_now) x
      join public.control_assignments a on a.id = x.assignment_id
      join public.control_definitions d on d.id = x.control_id
      left join public.departments dep on dep.id = x.department_id
      where a.next_due_at > v_now - interval '3 days'
    loop
      for v_user in
        select r.assignee_id where r.assignee_id is not null
        union select * from private.user_message_members(v_org, array['department_manager'], r.department_id)
      loop
        perform private.push_user_message(v_org, v_user,
          'control_overdue_' || to_char(r.next_due_at at time zone 'Europe/Athens', 'YYYYMMDD'), 'danger',
          'Εκπρόθεσμος έλεγχος τμήματος', 'Overdue department check',
          concat_ws(' · ', nullif(r.code, ''), nullif(r.title, ''), r.department, 'έως ' || to_char(r.next_due_at at time zone 'Europe/Athens', 'DD/MM HH24:MI')),
          concat_ws(' · ', nullif(r.code, ''), nullif(r.title, ''), r.department, 'by ' || to_char(r.next_due_at at time zone 'Europe/Athens', 'DD/MM HH24:MI')),
          '/controls/' || r.control_id, 'control_assignment', r.assignment_id);
      end loop;
    end loop;
  end loop;
end;
$function$;

select cron.schedule('limoxis-user-messages-controls', '*/15 * * * *', $$select private.user_messages_controls_overdue()$$);
