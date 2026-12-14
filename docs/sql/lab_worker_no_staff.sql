-- Για τον ιδιοκτήτη (SQL Editor), 10/12/2026. Ίδιο με το supabase/migrations/20261231670200_lab_worker_no_staff.sql.
-- Ο Εργαζόμενος εργαστηρίου (laboratory) δεν διαβάζει το προσωπικό (ιδιοκτήτης, αλλαγή 10).
-- Οι τέσσερις πολιτικές ανάγνωσης προσωπικού (employees, employee_evaluations, employee_certificates,
-- employee_training_summary) έδιναν στον ρόλο «laboratory» τους εργαζόμενους των τμημάτων του. Η
-- current_user_has_org_role (20261231659910) αντιστοιχίζει τον laboratory_head στο «laboratory», οπότε στη λίστα
-- μπαίνει ρητά ο «laboratory_head» αντί για τον «laboratory»: ο Προϊστάμενος εργαστηρίου συνεχίζει να βλέπει μόνο
-- τους εργαζόμενους των τμημάτων του (current_user_has_department_scope)· ο Εργαζόμενος βλέπει μόνο τη δική του
-- εγγραφή (employees.user_id) και τις δικές του αξιολογήσεις. Κανένα άλλο κείμενο των πολιτικών δεν αλλάζει.
-- Οι υπόλοιποι πίνακες προσωπικού (εμβολιασμοί, επισκέψεις ιατρού εργασίας, εκθέσεις, επιτήρηση προσωπικού)
-- δεν αναφέρουν τον «laboratory».
-- Μετά: έλεγχος μόνο ανάγνωσης με το τελευταίο select (κάθε γραμμή: has_laboratory = false, has_laboratory_head = true,
-- και acts_as_anon = false).

-- 1. Εργαζόμενοι (τρέχουσα μορφή: 20260925220000_rls_and_index_performance.sql).
alter policy employees_select_authorized on public.employees using (
  current_user_is_platform_owner() or (user_id = (select auth.uid()))
  or current_user_has_org_role(organization_id, array['hospital_admin','hr_office','occupational_physician','infection_control_lead']::app_role[])
  or current_user_has_capability(organization_id, 'manage_staff_admin')
  or current_user_has_capability(organization_id, 'manage_occupational_health')
  or ((department_id is not null) and current_user_has_org_role(organization_id, array['department_manager','link_nurse','laboratory_head']::app_role[]) and current_user_has_department_scope(organization_id, department_id))
);

-- 2. Αξιολογήσεις (τρέχουσα μορφή: 20260925220000_rls_and_index_performance.sql). Ο εργαζόμενος βλέπει τις δικές του.
alter policy employee_evaluations_select_authorized on public.employee_evaluations using (
  current_user_is_platform_owner()
  or current_user_has_org_role(organization_id, array['hospital_admin','hr_office','occupational_physician','infection_control_lead']::app_role[])
  or current_user_has_capability(organization_id, 'manage_staff_admin')
  or exists (select 1 from public.employees e where e.id = employee_evaluations.employee_id and e.organization_id = employee_evaluations.organization_id and e.user_id = (select auth.uid()))
  or exists (select 1 from public.employees e where e.id = employee_evaluations.employee_id and e.organization_id = employee_evaluations.organization_id and e.department_id is not null
             and current_user_has_org_role(employee_evaluations.organization_id, array['department_manager','link_nurse','laboratory_head']::app_role[])
             and current_user_has_department_scope(employee_evaluations.organization_id, e.department_id))
);

-- 3. Πιστοποιητικά (τρέχουσα μορφή: 20260901153852_v0290_employee_domain_role_scope_hardening.sql).
alter policy employee_certificates_select_authorized on public.employee_certificates using (
  public.current_user_is_platform_owner()
  or public.current_user_has_org_role(
    organization_id,
    array[
      'hospital_admin'::public.app_role,
      'hr_office'::public.app_role,
      'occupational_physician'::public.app_role,
      'infection_control_lead'::public.app_role
    ]
  )
  or public.current_user_has_capability(organization_id, 'manage_staff_admin')
  or exists (
    select 1
    from public.employees e
    where e.id = employee_certificates.employee_id
      and e.organization_id = employee_certificates.organization_id
      and e.department_id is not null
      and public.current_user_has_org_role(
        employee_certificates.organization_id,
        array['department_manager'::public.app_role,'link_nurse'::public.app_role,'laboratory_head'::public.app_role]
      )
      and public.current_user_has_department_scope(employee_certificates.organization_id, e.department_id)
  )
);

-- 4. Σύνοψη εκπαίδευσης (τρέχουσα μορφή: 20260901153852_v0290_employee_domain_role_scope_hardening.sql).
alter policy employee_training_summary_select_authorized on public.employee_training_summary using (
  public.current_user_is_platform_owner()
  or public.current_user_has_org_role(
    organization_id,
    array[
      'hospital_admin'::public.app_role,
      'hr_office'::public.app_role,
      'occupational_physician'::public.app_role,
      'infection_control_lead'::public.app_role
    ]
  )
  or public.current_user_has_capability(organization_id, 'manage_staff_admin')
  or exists (
    select 1
    from public.employees e
    where e.id = employee_training_summary.employee_id
      and e.organization_id = employee_training_summary.organization_id
      and e.department_id is not null
      and public.current_user_has_org_role(
        employee_training_summary.organization_id,
        array['department_manager'::public.app_role,'link_nurse'::public.app_role,'laboratory_head'::public.app_role]
      )
      and public.current_user_has_department_scope(employee_training_summary.organization_id, e.department_id)
  )
);

-- 5. Η νέα συνάρτηση του 20261231670100 (υβριδικός Προϊστάμενος στην Αιμοδοσία): εκτέλεση μόνο από authenticated.
revoke all on function private.current_user_acts_as_blood_bank_manager(uuid) from public, anon;

-- Έλεγχος (μόνο ανάγνωση).
select p.tablename, p.policyname,
       p.qual ~ '''laboratory''::app_role' as has_laboratory,
       p.qual ~ '''laboratory_head''::app_role' as has_laboratory_head,
       has_function_privilege('anon', 'private.current_user_acts_as_blood_bank_manager(uuid)', 'execute') as acts_as_anon
from pg_policies p
where p.schemaname = 'public'
  and (p.tablename, p.policyname) in (('employees', 'employees_select_authorized'),
                                      ('employee_evaluations', 'employee_evaluations_select_authorized'),
                                      ('employee_certificates', 'employee_certificates_select_authorized'),
                                      ('employee_training_summary', 'employee_training_summary_select_authorized'))
order by p.tablename;
