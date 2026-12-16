-- Who registers which sample (owner, 15/12/2026): the departments register patient samples only; employee and
-- environment samples are registered by the laboratory and Infection Control. The laboratory does not register a
-- patient (it proposes a positive, 20261231659920), which the form already keeps.
-- New policies only: a restrictive one for the employee and environment samples, and a permissive one so Infection
-- Control registers them from «Εργαστήριο» (until now only as a request). The existing policies are left untouched.

create policy laboratory_samples_subject_roles on public.laboratory_samples as restrictive for insert to authenticated
  with check (
    public.current_user_is_platform_owner()
    or subject_type is null
    or subject_type not in ('employee', 'employee_batch', 'environment')
    or public.current_user_has_org_role(organization_id, array['laboratory'::public.app_role, 'infection_control_lead'::public.app_role, 'infection_control_member'::public.app_role])
  );

create policy laboratory_samples_insert_infection_control on public.laboratory_samples
  for insert to authenticated
  with check (
    subject_type in ('employee', 'employee_batch', 'environment')
    and status in ('requested', 'collected')
    and received_at is null
    and created_by = (select auth.uid())
    and public.current_user_has_org_role(organization_id, array['infection_control_lead'::public.app_role, 'infection_control_member'::public.app_role])
  );
