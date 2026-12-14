-- Για τον ιδιοκτήτη (SQL Editor). Έλεγχοι: ένας ορισμός «Εκπρόθεσμοι» / «Για σήμερα», χαμένη ώρα στην επόμενη, 11/12/2026.
-- Το migration 20261231671000_controls_one_overdue_rule.sql έχει το ίδιο revoke στην ενότητα «Δικαιώματα εκτέλεσης»
-- (ο agent δεν τρέχει revoke). Η private.control_roll_missed_slots (security definer) τρέχει μόνο από το pg_cron.
-- Μετά: έλεγχος μόνο ανάγνωσης με το τελευταίο select (a, b, c πρέπει να είναι false· d 1 εργασία κάθε 10 λεπτά·
-- e true: η dashboard_metrics διαβάζει τον νέο ορισμό· f 0 αναθέσεις ημερήσιων ελέγχων με ώρες με προθεσμία που πέρασε,
-- μετά την πρώτη εκτέλεση της εργασίας).
revoke all on function private.control_roll_missed_slots() from public, anon, authenticated;

select has_function_privilege('anon', 'private.control_roll_missed_slots()', 'execute') a,
       has_function_privilege('public', 'private.control_roll_missed_slots()', 'execute') b,
       has_function_privilege('authenticated', 'private.control_roll_missed_slots()', 'execute') c,
       (select count(*) from cron.job where jobname = 'controls-roll-missed-slots' and schedule = '*/10 * * * *') d,
       position('control_overdue_assignments' in pg_get_functiondef('public.dashboard_metrics(uuid,uuid[])'::regprocedure)) > 0 e,
       (select count(*) from public.control_assignments a join public.control_definitions d on d.id = a.control_id
         where a.next_due_at < now() and a.status <> 'paused' and d.status not in ('archived', 'inactive')
           and private.control_rolls(coalesce(a.frequency_config, d.frequency_config))) f;
