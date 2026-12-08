-- Αρχική (ιδιοκτήτης, 8/12/2026): οι καταγραφές σε τμήμα αιμοκάθαρσης (departments.is_dialysis) δεν είναι νοσηλείες.
-- Σε νοσοκομεία όπου οι επισκέψεις της μονάδας έρχονται ως «νοσηλείες» (π.χ. από το εργαστηριακό σύστημα), δεν
-- μετρούν στους «Νοσηλευόμενους» και στις «Εισαγωγές σήμερα». Οι ασθενείς φαίνονται στην ενότητα Αιμοκάθαρση· τα
-- δείγματά τους μένουν στους αριθμούς του νοσοκομείου.
do $$
declare
  def text;
  not_unit_dept text := ' and not exists (select 1 from public.departments dd where dd.id = x.department_id and dd.is_dialysis)';
begin
  select pg_get_functiondef('public.department_home_period_overview(uuid,uuid[],date,date,date,date,text)'::regprocedure) into def;
  if position('dd.is_dialysis' in def) = 0 then
    if position('x.discharge_date is null and x.department_id = any (v_departments))' in def) = 0
      or position('x.department_id = any (v_departments) and x.admission_date = v_today)' in def) = 0 then
      raise exception 'department_home_period_overview: expected text not found';
    end if;
    def := replace(def, 'x.discharge_date is null and x.department_id = any (v_departments))', 'x.discharge_date is null and x.department_id = any (v_departments)' || not_unit_dept || ')');
    def := replace(def, 'x.department_id = any (v_departments) and x.admission_date = v_today)', 'x.department_id = any (v_departments) and x.admission_date = v_today' || not_unit_dept || ')');
    execute def;
  end if;

  select pg_get_functiondef('public.dashboard_metrics(uuid,uuid[])'::regprocedure) into def;
  if position('dd.is_dialysis' in def) = 0 then
    if position('x.discharge_date is null and (not params.scoped or x.department_id = any(p_department_ids)))' in def) = 0 then
      raise exception 'dashboard_metrics: expected text not found';
    end if;
    def := replace(def, 'x.discharge_date is null and (not params.scoped or x.department_id = any(p_department_ids)))', 'x.discharge_date is null and (not params.scoped or x.department_id = any(p_department_ids))' || not_unit_dept || ')');
    execute def;
  end if;
end $$;
