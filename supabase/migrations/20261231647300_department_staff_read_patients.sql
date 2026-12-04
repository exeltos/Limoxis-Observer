-- Ασθενείς τμήματος (ιδιοκτήτης 01/12/2026: «ο προϊστάμενος και οι εργαζόμενοι του τμήματος βλέπουν τους ασθενείς του
-- τμήματος μόνο»). Ο Προϊστάμενος τους διαβάζει ήδη (patients_clinical_read, patient_admissions_read)· ο Νοσηλευτής Σύνδεσμος
-- και ο Χρήστης Τμήματος τώρα επίσης, μόνο του δικού τους τμήματος (το τμήμα του λογαριασμού τους). Μόνο ανάγνωση.
-- Νέες πολιτικές, οι υπάρχουσες δεν αλλάζουν.

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'patients' and policyname = 'patients_department_staff_read') then
    create policy patients_department_staff_read on public.patients for select to authenticated
      using (
        department_id is not null
        and coalesce(organization_id = any ((select private.fast_orgs_role(array['link_nurse', 'department_user']::public.app_role[]))::uuid[]), false)
        and coalesce((organization_id::text || ':' || department_id::text) = any ((select private.current_user_department_scopes())::text[]), false)
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'patient_admissions' and policyname = 'patient_admissions_department_staff_read') then
    create policy patient_admissions_department_staff_read on public.patient_admissions for select to authenticated
      using (
        department_id is not null
        and coalesce(organization_id = any ((select private.fast_orgs_role(array['link_nurse', 'department_user']::public.app_role[]))::uuid[]), false)
        and coalesce((organization_id::text || ':' || department_id::text) = any ((select private.current_user_department_scopes())::text[]), false)
      );
  end if;
end
$$;
