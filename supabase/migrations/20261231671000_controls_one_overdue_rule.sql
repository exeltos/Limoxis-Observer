-- Έλεγχοι (ιδιοκτήτης 11/12/2026, «ναι» και στα τέσσερα):
-- 1. Ένας ορισμός για τους «Εκπρόθεσμους ελέγχους» παντού: αναθέσεις (έλεγχος × τμήμα) που δεν είναι σε παύση, ελέγχου
--    που γίνεται ακόμη (όχι inactive / archived), όχι καλλιέργειες, με προθεσμία που πέρασε. Το Σάββατο και την Κυριακή
--    δεν μετρούν τα τμήματα που όλοι οι ημερήσιοι έλεγχοί τους γίνονται Δευτέρα–Παρασκευή (όπως η οθόνη «Έλεγχοι»).
--    Πριν: η dashboard_metrics μετρούσε και τις αναθέσεις σε παύση, τους ανενεργούς ελέγχους και τις καλλιέργειες, η οθόνη
--    «Έλεγχοι» μετρούσε ελέγχους (όχι αναθέσεις) και η analysis_domain_metrics ελέγχους. Νέο κλειδί
--    overdueControlDepartments: σε πόσα τμήματα («N σε M τμήματα»).
-- 2. «Έλεγχοι για σήμερα»: ίδιες αναθέσεις με προθεσμία έως τις 23:59 σήμερα (ώρα Αθήνας), οι εκπρόθεσμοι μαζί. Και στη
--    dashboard_metrics (κλειδί controlsDueToday) και στη department_home_period_overview· η λίστα «/controls?due=today»
--    διαβάζει τον ίδιο κανόνα (controlScheduling.isDueToday).
-- 3. Χαμένη ώρα: όταν κλείνει το παράθυρο μιας ώρας ημερήσιου ελέγχου (±1 ώρα) χωρίς καταχώριση, η ώρα μετρά ως χαμένη
--    και η ανάθεση περνά στην επόμενη ώρα της (next_due_at), ώστε το τμήμα να μη βλέπει «Εκπρόθεσμος» με «Έκλεισε» ως την
--    επόμενη ημέρα. Ο υπολογισμός γίνεται σε κάθε ανάγνωση (private.control_current_due) και μια εργασία κάθε 10 λεπτά
--    (private.control_roll_missed_slots) γράφει τη νέα προθεσμία. Μόνο οι ημερήσιοι με ώρες· οι εβδομαδιαίοι, μηνιαίοι κ.λπ.
--    μένουν εκπρόθεσμοι ως την καταχώριση (γίνονται και αργότερα).
-- Ο πίνακας control_assignments δεν έχει trigger ιστορικού: η αλλαγή της next_due_at (όπως κάνει ήδη η
-- private.control_refresh_assignment_due) δεν γράφει στο ιστορικό. Ο μόνος trigger (control_assignments_marks_sync)
-- τρέχει μόνο για frequency_config / control_id.
-- Οι αλλαγές στις υπάρχουσες συναρτήσεις γίνονται όπως στο 20261231649600: ο ορισμός που ισχύει διαβάζεται
-- (pg_get_functiondef), αλλάζει μόνο το κομμάτι των εκπρόθεσμων / «για σήμερα» και εφαρμόζεται με create or replace·
-- αν δεν βρεθεί το αναμενόμενο κείμενο, το migration σταματά. Τα revoke είναι στο τέλος («Δικαιώματα εκτέλεσης») και στο
-- docs/sql/20261231671000_controls_one_overdue_rule_revoke.sql.

-- Ημερήσιος έλεγχος με ώρες: η ώρα που χάθηκε περνά στην επόμενη (controlDueRules.rollsMissedSlots).
create or replace function private.control_rolls(p_frequency jsonb) returns boolean language plpgsql immutable set search_path to '' as $f$
begin
  return coalesce(p_frequency ->> 'kind', '') = 'daily' and private.control_set_times_count(p_frequency) > 0;
end $f$;

-- Η πρώτη προθεσμία ώρας ημερήσιου ελέγχου μετά από p_at (controlDueRules.nextDeadlineAfter): οι ημέρες χωρίς ώρες
-- (Σάββατο, Κυριακή για Δευτέρα–Παρασκευή) παραλείπονται.
create or replace function private.control_slot_after(p_frequency jsonb, p_at timestamptz, p_tz text default 'Europe/Athens') returns timestamptz language plpgsql immutable set search_path to '' as $f$
declare
  v_today date := (p_at at time zone p_tz)::date;
  v_day date;
  v_deadline timestamptz;
begin
  for d in -1 .. 3 loop
    v_day := v_today + d;
    if private.control_working_day(p_frequency, v_day) <> v_day then continue; end if;
    for i in 0 .. private.control_required(p_frequency) - 1 loop
      v_deadline := private.control_slot_deadline(p_frequency, v_day, i, p_tz);
      if v_deadline > p_at then return v_deadline; end if;
    end loop;
  end loop;
  return private.control_slot_deadline(p_frequency, private.control_working_day(p_frequency, v_today + 4), 0, p_tz);
end $f$;

-- Η προθεσμία που ισχύει τώρα (controlDueRules.currentDue): η next_due_at, ή, όταν έκλεισε το παράθυρο ώρας ημερήσιου
-- ελέγχου με ώρες, η προθεσμία της επόμενης ώρας.
create or replace function private.control_current_due(p_frequency jsonb, p_next_due timestamptz, p_now timestamptz) returns timestamptz language plpgsql immutable set search_path to '' as $f$
begin
  if p_next_due is null or p_next_due >= p_now or not private.control_rolls(p_frequency) then
    return p_next_due;
  end if;
  return private.control_slot_after(p_frequency, p_now);
end $f$;

-- Οι αναθέσεις που μετρούν (controlOverdue.isLiveAssignment): όχι σε παύση, ελέγχου σε χρήση, όχι καλλιέργειες.
-- Security invoker: καλούμενη από τη dashboard_metrics ισχύει το RLS του χρήστη. p_department_ids null = όλα τα τμήματα.
create or replace function private.control_live_assignments(p_organization_id uuid, p_department_ids uuid[])
returns table (assignment_id uuid, control_id uuid, department_id uuid, next_due_at timestamptz, frequency jsonb)
language sql stable set search_path to '' as $f$
  select a.id, a.control_id, a.department_id, a.next_due_at,
         coalesce(a.frequency_config, d.frequency_config, '{"kind":"daily","times":["09:00"]}'::jsonb)
    from public.control_assignments a
    join public.control_definitions d on d.id = a.control_id
   where (p_organization_id is null or a.organization_id = p_organization_id)
     and (p_department_ids is null or a.department_id = any (p_department_ids))
     and coalesce(a.status, '') not in ('completed', 'cancelled', 'paused')
     and coalesce(d.status, '') not in ('archived', 'inactive')
     and not private.control_is_culture(d.category)
$f$;

-- «Εκπρόθεσμοι έλεγχοι» (controlOverdue.overdueAssignments).
create or replace function private.control_overdue_assignments(p_organization_id uuid, p_department_ids uuid[], p_now timestamptz)
returns table (assignment_id uuid, control_id uuid, department_id uuid)
language sql stable set search_path to '' as $f$
  with live as (
    select * from private.control_live_assignments(p_organization_id, p_department_ids)
  ),
  weekend_closed as (
    select l.department_id
      from live l
     where extract(isodow from (p_now at time zone 'Europe/Athens')) in (6, 7) and l.frequency ->> 'kind' = 'daily'
     group by l.department_id
    having bool_and(coalesce(l.frequency ->> 'weekdaysOnly', '') = 'true')
  )
  select l.assignment_id, l.control_id, l.department_id
    from live l
   where private.control_current_due(l.frequency, l.next_due_at, p_now) < p_now
     and not exists (select 1 from weekend_closed w where w.department_id = l.department_id)
$f$;

-- «Έλεγχοι για σήμερα» (controlOverdue.dueTodayAssignments): προθεσμία έως τις 23:59 σήμερα (Αθήνα), οι εκπρόθεσμοι μαζί.
create or replace function private.control_due_today_assignments(p_organization_id uuid, p_department_ids uuid[], p_now timestamptz)
returns table (assignment_id uuid, control_id uuid, department_id uuid)
language sql stable set search_path to '' as $f$
  select l.assignment_id, l.control_id, l.department_id
    from private.control_live_assignments(p_organization_id, p_department_ids) l
   where private.control_current_due(l.frequency, l.next_due_at, p_now)
         < ((((p_now at time zone 'Europe/Athens')::date + 1)::timestamp) at time zone 'Europe/Athens')
$f$;

-- Η εργασία κάθε 10 λεπτών: οι αναθέσεις ημερήσιων ελέγχων με ώρες που η ώρα τους έκλεισε χωρίς καταχώριση περνούν στην
-- επόμενη ώρα. Ίδιος υπολογισμός με την private.control_next_due (control_slot_deadline, control_working_day). Γράφει μόνο
-- next_due_at, όπως η private.control_refresh_assignment_due· η επόμενη καταχώριση την ξαναϋπολογίζει από το ιστορικό.
create or replace function private.control_roll_missed_slots()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_now timestamptz := now();
  v_count integer;
begin
  with due as (
    select a.id, private.control_current_due(f.frequency, a.next_due_at, v_now) as next_due
      from public.control_assignments a
      join public.control_definitions d on d.id = a.control_id
      cross join lateral (select coalesce(a.frequency_config, d.frequency_config, '{"kind":"daily","times":["09:00"]}'::jsonb) as frequency) f
     where a.next_due_at < v_now
       and coalesce(a.status, '') not in ('completed', 'cancelled', 'paused')
       and coalesce(d.status, '') not in ('archived', 'inactive')
       and private.control_rolls(f.frequency)
  )
  update public.control_assignments a
     set next_due_at = due.next_due
    from due
   where a.id = due.id and due.next_due is not null and a.next_due_at is distinct from due.next_due;
  get diagnostics v_count = row_count;
  return v_count;
end
$function$;

-- Κάθε 10 λεπτά (pg_cron), μόνο αν δεν υπάρχει ήδη η εργασία· η πρώτη εκτέλεση φέρνει στην επόμενη ώρα τους και όσες
-- αναθέσεις περιμένουν από χθες (ως τότε οι οθόνες και οι μετρήσεις τις διαβάζουν ήδη έτσι, control_current_due).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and not exists (select 1 from cron.job where jobname = 'controls-roll-missed-slots') then
    perform cron.schedule('controls-roll-missed-slots', '*/10 * * * *', $job$select private.control_roll_missed_slots()$job$);
  end if;
end $$;

-- Οι συναρτήσεις που μετρούν: ίδιος ορισμός παντού.
do $patch$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  -- dashboard_metrics (Αρχικές, καμπανάκι): εκπρόθεσμοι, σε πόσα τμήματα, για σήμερα.
  v_def := pg_get_functiondef('public.dashboard_metrics(uuid,uuid[])'::regprocedure);
  if position('control_overdue_assignments' in v_def) = 0 then
    v_old := $q$'overdueControls', (select count(*) from public.control_assignments x, params where x.organization_id = p_organization_id and x.next_due_at < params.at_now and x.status not in ('completed', 'cancelled') and (not params.scoped or x.department_id = any(p_department_ids))),$q$;
    v_new := $q$'overdueControls', (select count(*) from params, private.control_overdue_assignments(p_organization_id, case when params.scoped then p_department_ids end, params.at_now) o),
    'overdueControlDepartments', (select count(distinct o.department_id) from params, private.control_overdue_assignments(p_organization_id, case when params.scoped then p_department_ids end, params.at_now) o),
    'controlsDueToday', (select count(*) from params, private.control_due_today_assignments(p_organization_id, case when params.scoped then p_department_ids end, params.at_now) o),$q$;
    if position(v_old in v_def) = 0 then raise exception 'dashboard_metrics: overdue anchor not found'; end if;
    execute replace(v_def, v_old, v_new);
  end if;

  -- hospital_department_period_matrix («Χάρτης τμημάτων»): οι εκπρόθεσμοι κάθε τμήματος.
  v_def := pg_get_functiondef('public.hospital_department_period_matrix(uuid,date,date,date,date)'::regprocedure);
  if position('control_overdue_assignments' in v_def) = 0 then
    v_old := $q$and a.status not in ('completed', 'cancelled', 'paused') and a.next_due_at < now()$q$;
    v_new := $q$and a.status not in ('completed', 'cancelled', 'paused') and a.id in (select o.assignment_id from private.control_overdue_assignments(p_organization_id, v_departments, now()) o)$q$;
    if position(v_old in v_def) = 0 then raise exception 'hospital_department_period_matrix: overdue anchor not found'; end if;
    execute replace(v_def, v_old, v_new);
  end if;

  -- department_home_period_overview («Το τμήμα μου», πλακίδια): εκπρόθεσμοι, σε πόσα τμήματα, για σήμερα.
  v_def := pg_get_functiondef('public.department_home_period_overview(uuid,uuid[],date,date,date,date,text)'::regprocedure);
  if position('control_overdue_assignments' in v_def) = 0 then
    v_old := $q$x.next_due_at < now() and x.status not in ('completed', 'cancelled', 'paused') and x.department_id = any (v_departments)$q$;
    v_new := $q$x.id in (select o.assignment_id from private.control_overdue_assignments(p_organization_id, v_departments, now()) o) and x.status not in ('completed', 'cancelled', 'paused') and x.department_id = any (v_departments)$q$;
    if position(v_old in v_def) = 0 then raise exception 'department_home_period_overview: overdue anchor not found'; end if;
    v_def := replace(v_def, v_old, v_new);
    v_old := $q$where x.organization_id = p_organization_id and x.status = 'scheduled' and x.next_due_at < v_day_end and x.department_id = any (v_departments)) end,$q$;
    v_new := $q$where x.id in (select o.assignment_id from private.control_due_today_assignments(p_organization_id, v_departments, now()) o)) end,
    'overdueControlDepartments', case when 'controls' = any (v_disabled) then null else (select count(distinct o.department_id) from private.control_overdue_assignments(p_organization_id, v_departments, now()) o) end,$q$;
    if position(v_old in v_def) = 0 then raise exception 'department_home_period_overview: due today anchor not found'; end if;
    execute replace(v_def, v_old, v_new);
  end if;

  -- analysis_domain_metrics (Εικόνα νοσοκομείου): εκπρόθεσμες αναθέσεις, ίδιος αριθμός και στο overdueControls, σε πόσα τμήματα.
  v_def := pg_get_functiondef('public.analysis_domain_metrics(uuid,date,date,uuid)'::regprocedure);
  if position('control_overdue_assignments' in v_def) = 0 then
    v_old := $q$a.next_due_at<now()$q$;
    v_new := $q$a.id in (select o.assignment_id from private.control_overdue_assignments(p_organization_id,case when p_department_id is null then null else array[p_department_id] end,now()) o)$q$;
    if position(v_old in v_def) = 0 then raise exception 'analysis_domain_metrics: overdue anchor not found'; end if;
    v_def := replace(v_def, v_old, v_new);
    v_old := $q$'overdueControls',(select count(distinct a.control_id) from$q$;
    v_new := $q$'overdueControls',(select count(*) from$q$;
    if position(v_old in v_def) = 0 then raise exception 'analysis_domain_metrics: overdueControls anchor not found'; end if;
    v_def := replace(v_def, v_old, v_new);
    v_old := $q$'overdueAssignments',(select count(*) from$q$;
    v_new := $q$'overdueControlDepartments',(select count(distinct o.department_id) from private.control_overdue_assignments(p_organization_id,case when p_department_id is null then null else array[p_department_id] end,now()) o where not l_ctrl),
      'overdueAssignments',(select count(*) from$q$;
    if position(v_old in v_def) = 0 then raise exception 'analysis_domain_metrics: overdueAssignments anchor not found'; end if;
    execute replace(v_def, v_old, v_new);
  end if;
end
$patch$;

-- Δικαιώματα εκτέλεσης ------------------------------------------------------------------------------------------
-- Τα τρέχει ο ιδιοκτήτης (ο agent δεν τρέχει revoke): ίδια με το docs/sql/20261231671000_controls_one_overdue_rule_revoke.sql.
-- Η private.control_roll_missed_slots τρέχει μόνο από το pg_cron (postgres)· οι υπόλοιπες νέες συναρτήσεις είναι security
-- invoker και τις καλεί η dashboard_metrics με το RLS του χρήστη, οπότε μένουν εκτελέσιμες από τους συνδεδεμένους.
revoke all on function private.control_roll_missed_slots() from public, anon, authenticated;
