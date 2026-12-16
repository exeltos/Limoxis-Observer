-- Ο Διευθυντής διεύθυνσης (division_director) δημιουργεί και διορθώνει εκπαίδευση τμήματος («Ενδοτμηματική») για τα
-- τμήματα της διεύθυνσής του, όπως ο Προϊστάμενος τμήματος (ιδιοκτήτης, 15/12/2026). Το εύρος μένει ίδιο:
-- private.training_department_in_scope δέχεται μόνο τμήματα της organization_member_scopes της συμμετοχής, που για τον
-- Διευθυντή είναι τα τμήματα της διεύθυνσης (σε συμφωνία με το hr_division_departments).
create or replace function private.training_department_head_role(p_role text)
returns boolean
language sql
immutable
set search_path to ''
as $function$
  select coalesce(p_role, '') in ('department_manager', 'laboratory_head', 'division_director')
$function$;
