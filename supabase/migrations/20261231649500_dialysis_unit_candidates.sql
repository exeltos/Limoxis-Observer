-- «Προσθήκη από το τμήμα»: οι ασθενείς που έχουν καταγραφή (νοσηλεία) σε τμήμα αιμοκάθαρσης τους τελευταίους
-- 3 μήνες και δεν είναι ακόμα στο πρόγραμμα. Π.χ. στο νοσοκομείο όπου οι επισκέψεις της μονάδας έρχονται από το
-- εργαστηριακό σύστημα ως νοσηλείες. Δίνει μόνο ό,τι χρειάζεται η λίστα επιλογής, σε όποιον καταγράφει αιμοκάθαρση.
create or replace function public.dialysis_unit_candidates(p_organization_id uuid)
returns table (patient_id uuid, patient_code text, first_name text, last_name text, first_seen date, last_seen date, visits integer, open_now boolean)
language sql
stable security definer
set search_path = ''
as $$
  select p.id, p.patient_code, p.first_name, p.last_name,
    min(pa.admission_date), max(coalesce(pa.discharge_date, pa.admission_date)), count(*)::integer,
    bool_or(pa.status = 'active' and pa.discharge_date is null)
  from public.patient_admissions pa
  join public.departments d on d.id = pa.department_id and d.organization_id = pa.organization_id and d.is_dialysis
  join public.patients p on p.id = pa.patient_id and p.organization_id = pa.organization_id
  where pa.organization_id = p_organization_id
    and not exists (select 1 from public.dialysis_patients dp where dp.organization_id = p_organization_id and dp.patient_id = p.id)
    and ((select public.current_user_is_platform_owner())
      or p_organization_id = any ((select private.current_user_dialysis_orgs('record'))::uuid[]))
    and not (p_organization_id = any ((select private.current_user_locked_module_orgs('{dialysis}'::text[]))::uuid[]))
  group by p.id, p.patient_code, p.first_name, p.last_name
  having max(coalesce(pa.discharge_date, pa.admission_date)) >= (now() at time zone 'Europe/Athens')::date - 90
    or bool_or(pa.status = 'active' and pa.discharge_date is null)
  order by p.last_name, p.first_name
$$;

comment on function public.dialysis_unit_candidates(uuid) is 'Ασθενείς με καταγραφή σε τμήμα αιμοκάθαρσης τους τελευταίους 3 μήνες που δεν είναι στο πρόγραμμα, για την «Προσθήκη από το τμήμα».';
revoke all on function public.dialysis_unit_candidates(uuid) from public, anon;
grant execute on function public.dialysis_unit_candidates(uuid) to authenticated;
