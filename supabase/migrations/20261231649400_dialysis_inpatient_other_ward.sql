-- «Νοσηλεύεται»: μετρά μόνο νοσηλεία σε άλλο τμήμα. Σε νοσοκομεία όπου οι επισκέψεις της μονάδας αιμοκάθαρσης
-- καταγράφονται ως νοσηλείες στο ίδιο το τμήμα (π.χ. από το εργαστηριακό σύστημα), αυτές δεν είναι νοσηλεία.
create or replace function public.dialysis_inpatients(p_organization_id uuid)
returns table (dialysis_patient_id uuid, department_name text, admission_date date)
language sql
stable security definer
set search_path = ''
as $$
  select dp.id, d.name, a.admission_date
  from public.dialysis_patients dp
  join lateral (
    select pa.admission_date, pa.department_id
    from public.patient_admissions pa
    left join public.departments ward on ward.id = pa.department_id
    where pa.organization_id = dp.organization_id and pa.patient_id = dp.patient_id
      and pa.status = 'active' and pa.discharge_date is null
      and not coalesce(ward.is_dialysis, false)
    order by pa.admission_date desc
    limit 1
  ) a on true
  left join public.departments d on d.id = a.department_id and d.organization_id = dp.organization_id
  where dp.organization_id = p_organization_id
    and dp.status = 'active'
    and ((select public.current_user_is_platform_owner())
      or p_organization_id = any ((select private.current_user_dialysis_orgs('view'))::uuid[]))
    and not (p_organization_id = any ((select private.current_user_locked_module_orgs('{dialysis}'::text[]))::uuid[]))
$$;

comment on function public.dialysis_inpatients(uuid) is 'Ασθενείς της μονάδας αιμοκάθαρσης που νοσηλεύονται τώρα σε άλλο τμήμα (τμήμα, ημερομηνία εισαγωγής), για την ένδειξη «Νοσηλεύεται».';
