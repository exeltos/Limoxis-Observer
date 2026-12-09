-- Εικόνα νοσοκομείου, ένας ορισμός με τις οθόνες λειτουργίας (ιδιοκτήτης 9/12/2026):
-- 1. «Ανοιχτά συμβάντα»: όπως τα «Συμβάντα σε διερεύνηση» του Κέντρου Ποιότητας, χωρίς τις νέες αναφορές που δεν
--    αξιολογήθηκαν ακόμη (report_kind = 'report'). Νέο κλειδί openSevereNow: τα σοβαρά / κρίσιμα από αυτά τα ανοιχτά
--    (πριν μετρούσε όλα τα σοβαρά της περιόδου, ανοιχτά και κλειστά, και έβγαινε μεγαλύτερο από τα ανοιχτά).
-- 2. «Εκπρόθεσμοι έλεγχοι»: το overdueAssignments ζητούσε status 'active', που δεν υπάρχει στις αναθέσεις
--    (scheduled, due, overdue, paused) και έβγαζε πάντα 0. Τώρα όπως η οθόνη «Έλεγχοι»: αναθέσεις που δεν είναι σε παύση,
--    ενεργού ελέγχου (όχι archived / inactive), χωρίς τις καλλιέργειες, με προθεσμία που πέρασε. Νέο κλειδί
--    overdueControls: οι ίδιοι μετρημένοι μία φορά ανά έλεγχο, όπως ο αριθμός «εκπρόθεσμοι» της οθόνης.
do $patch$
declare
  v_def text := pg_get_functiondef('public.analysis_domain_metrics(uuid,date,date,uuid)'::regprocedure);
  v_old_ctrl text := $q$'overdueAssignments',(select count(*) from public.control_assignments a where not l_ctrl and (p_organization_id is null or a.organization_id=p_organization_id) and (p_department_id is null or a.department_id=p_department_id) and coalesce(a.status,'active')='active' and a.next_due_at<now()),$q$;
  v_new_ctrl text := $q$'overdueAssignments',(select count(*) from public.control_assignments a join public.control_definitions d on d.id=a.control_id where not l_ctrl and (p_organization_id is null or a.organization_id=p_organization_id) and (p_department_id is null or a.department_id=p_department_id) and a.status not in ('completed','cancelled','paused') and d.status not in ('archived','inactive') and not private.control_is_culture(d.category) and a.next_due_at<now()),
      'overdueControls',(select count(distinct a.control_id) from public.control_assignments a join public.control_definitions d on d.id=a.control_id where not l_ctrl and (p_organization_id is null or a.organization_id=p_organization_id) and (p_department_id is null or a.department_id=p_department_id) and a.status not in ('completed','cancelled','paused') and d.status not in ('archived','inactive') and not private.control_is_culture(d.category) and a.next_due_at<now()),$q$;
  v_old_inc text := $q$'openIncidentsNow',(select count(*) from public.quality_incidents x where not l_qual and (p_organization_id is null or x.organization_id=p_organization_id) and (p_department_id is null or x.department_id=p_department_id) and x.voided_at is null and coalesce(x.status,'') not in ('closed','resolved','completed')),$q$;
  v_new_inc text := $q$'openIncidentsNow',(select count(*) from public.quality_incidents x where not l_qual and (p_organization_id is null or x.organization_id=p_organization_id) and (p_department_id is null or x.department_id=p_department_id) and x.voided_at is null and coalesce(x.report_kind,'')<>'report' and coalesce(x.status,'') not in ('closed','resolved','completed')),
      'openSevereNow',(select count(*) from public.quality_incidents x where not l_qual and (p_organization_id is null or x.organization_id=p_organization_id) and (p_department_id is null or x.department_id=p_department_id) and x.voided_at is null and coalesce(x.report_kind,'')<>'report' and coalesce(x.status,'') not in ('closed','resolved','completed') and x.severity in ('critical','high')),$q$;
begin
  if position('openSevereNow' in v_def) > 0 then raise notice 'already patched'; return; end if;
  if position(v_old_ctrl in v_def) = 0 then raise exception 'analysis_domain_metrics: controls anchor not found'; end if;
  if position(v_old_inc in v_def) = 0 then raise exception 'analysis_domain_metrics: incidents anchor not found'; end if;
  v_def := replace(replace(v_def, v_old_ctrl, v_new_ctrl), v_old_inc, v_new_inc);
  execute v_def;
end
$patch$;
