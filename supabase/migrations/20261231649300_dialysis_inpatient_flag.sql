-- Αιμοκάθαρση: ένδειξη «Νοσηλεύεται» για ασθενείς της μονάδας με ανοιχτή νοσηλεία στο ίδιο νοσοκομείο.
-- Ο χρήστης της μονάδας μπορεί να μη βλέπει τις νοσηλείες άλλων τμημάτων (RLS), γι' αυτό η συνάρτηση
-- επιστρέφει μόνο ό,τι χρειάζεται η ένδειξη: ποιος ασθενής της μονάδας, σε ποιο τμήμα και από πότε.
-- Τη βλέπει μόνο όποιος βλέπει την αιμοκάθαρση του οργανισμού και μόνο όταν η ενότητα δεν είναι κλειδωμένη.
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
    where pa.organization_id = dp.organization_id and pa.patient_id = dp.patient_id
      and pa.status = 'active' and pa.discharge_date is null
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

comment on function public.dialysis_inpatients(uuid) is 'Ασθενείς της μονάδας αιμοκάθαρσης που νοσηλεύονται τώρα (τμήμα, ημερομηνία εισαγωγής), για την ένδειξη «Νοσηλεύεται».';
revoke all on function public.dialysis_inpatients(uuid) from public, anon;
grant execute on function public.dialysis_inpatients(uuid) to authenticated;
