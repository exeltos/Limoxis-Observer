-- Εκπαίδευση τμήματος: όλοι οι Προϊστάμενοι τμημάτων (ιδιοκτήτης 11/12/2026, για ΟΛΑ τα τμήματα).
-- Ως τώρα (20261231608000) την εκπαίδευση τμήματος τη δημιουργούσε και τη διόρθωνε μόνο ο department_manager, για
-- ένα τμήμα, και μόνο όσο το πρόγραμμα ήταν ανοιχτό. Τώρα:
--   1. public.current_user_has_capability: αυτούσιο το σώμα του 20261231670100, με τους δύο ρόλους του εργαστηρίου
--      (laboratory, laboratory_head) στη λίστα του view_training, όπως το src/core/permissions/systemRoleMatrix.ts.
--      Η ανάγνωση της εκπαίδευσης μένει ανοιχτή σε όλα τα μέλη (καμία πολιτική ανάγνωσης δεν αλλάζει).
--   2. public.training_program_amendments: οι τροποποιήσεις κλειδωμένου προγράμματος (ολοκληρωμένο ή ακυρωμένο) με
--      την υποχρεωτική «Αιτιολογία τροποποίησης»· ανάγνωση για όσους βλέπουν την εκπαίδευση, καμία πολιτική εγγραφής
--      (γράφεται μόνο από τις συναρτήσεις), κλείνει με την ενότητα Εκπαίδευση (_module_gate). Κάθε τροποποίηση
--      γράφεται και στο system_audit_log.
--   3. Προϊστάμενος τμήματος = department_manager ή laboratory_head (private.training_department_head_role). Ο κοινός
--      έλεγχος (training_department_guard) δέχεται και τους δύο· το τμήμα (training_department_in_scope) είναι
--      οποιοδήποτε τμήμα του εύρους της συμμετοχής, το δεύτερο τμήμα (second_department_id) ή, για τους ρόλους του
--      εργαστηρίου, το Τμήμα εργαστηρίου του νοσοκομείου.
--   4. public.training_department_save_program(p_organization_id, p_program, p_reason): νέα μορφή με αιτιολογία. Ανοιχτό
--      πρόγραμμα: όπως πριν. Κλειδωμένο: μόνο με αιτιολογία (TRAINING_AMENDMENT_REASON_REQUIRED), καταγραφή των αλλαγών
--      (πριν / μετά). Το ακυρωμένο μένει ακυρωμένο. Η παλιά μορφή (δύο ορίσματα) μένει και καλεί τη νέα χωρίς αιτιολογία,
--      ώστε η εφαρμογή του main να δουλεύει μέχρι το merge.
--   5. public.training_department_set_participants(p_organization_id, p_program_key, p_employee_ids, p_reason): όπως πριν·
--      σε κλειδωμένο πρόγραμμα μόνο με αιτιολογία. Όποιος έχει ήδη ξεκινήσει ή ολοκληρώσει δεν αφαιρείται ποτέ:
--      επιστρέφεται ως «kept» (πλήθος και κωδικοί αναθέσεων), ώστε το μήνυμα να λέει τι έγινε. Η παλιά μορφή μένει.
--   6. public.training_department_amend_files(p_organization_id, p_program_key, p_reason, p_files): η αιτιολογία πριν
--      προστεθεί υλικό σε κλειδωμένο πρόγραμμα.
--   7. private.training_department_manages_program (ο έλεγχος του RESTRICTIVE attachments_training_program_insert_scope):
--      Προϊστάμενος (και των δύο ρόλων), τμήμα όπως στο 3· σε κλειδωμένο πρόγραμμα μόνο μέσα σε 30 λεπτά από δική του
--      τροποποίηση υλικού με αιτιολογία (6). Το policy δεν αλλάζει.
-- Μόνο create table / index if not exists, create or replace, create policy (με έλεγχο) και grant. Κανένα drop, delete ή
-- alter policy. Τα revoke είναι στο τέλος (ενότητα 9) και στο docs/sql/training_department_heads_revoke.sql (τα τρέχει ο
-- ιδιοκτήτης).

-- 1. Δικαιώματα: view_training και στους ρόλους του εργαστηρίου -----------------------------------------------------
create or replace function public.current_user_has_capability(target_org uuid, capability_key text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select public.current_user_is_platform_owner()
  or (not private.password_change_pending() and ((
    exists (
      select 1
      from public.organization_members om
      where om.user_id = auth.uid()
        and om.organization_id = target_org
        and om.status = 'active'
        and om.role = 'hospital_admin'
        and capability_key not in ('view_platform','manage_platform')
        and (
          capability_key not in ('view_occupational_health','manage_occupational_health')
          or exists (select 1 from public.organizations o where o.id = target_org and o.is_demo)
        )
    )
    or exists (
      select 1
      from public.organization_members om
      where om.user_id=auth.uid()
        and om.organization_id=target_org
        and om.status='active'
        and (
          exists (
            select 1
            from public.custom_role_capabilities crc
            where crc.custom_role_id=om.custom_role_id
              and crc.capability=capability_key
          )
          or exists (
            select 1
            from public.organization_member_capabilities omc
            where omc.membership_id=om.id
              and (
                (omc.capability='lab_access' and capability_key='view_lab')
                or (omc.capability='quality_access' and capability_key in ('view_quality','view_controls'))
                or (omc.capability='infection_link' and capability_key in ('view_prevention','record_hand_hygiene','record_antiseptic','record_prevention_bundle','record_waste'))
                or (omc.capability='quality_link' and capability_key in ('view_quality','view_indicators','view_controls','execute_control','edit_control_execution'))
                or (omc.capability='hand_hygiene_observer' and capability_key in ('view_prevention','record_hand_hygiene'))
                or (omc.capability='waste_management' and capability_key in ('view_prevention','record_waste'))
              )
          )
          or case capability_key
            when 'view_training' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','hr_office','division_director','quality_manager')
            when 'manage_training' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','quality_manager')
            when 'view_prevention' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse')
            when 'view_lab' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','laboratory','laboratory_head','doctor_reviewer')
            when 'manage_libraries' then om.role in ('hospital_admin','infection_control_lead')
            when 'view_controls' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','department_user','laboratory','laboratory_head','quality_manager','division_director')
            when 'manage_controls' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
            when 'view_indicators' then om.role in ('hospital_admin','infection_control_lead','infection_control_member','link_nurse','department_manager','pharmacy','doctor_reviewer','quality_manager','hospital_director')
            when 'manage_indicators' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
            when 'record_pharmacy' then om.role in ('hospital_admin','infection_control_lead','pharmacy')
            when 'record_prevalence_survey' then om.role in ('hospital_admin','infection_control_lead','infection_control_member')
            when 'record_hand_hygiene' then om.role in ('link_nurse')
            when 'record_waste' then om.role in ('link_nurse')
            when 'record_antiseptic' then om.role in ('link_nurse')
            when 'record_prevention_bundle' then om.role in ('link_nurse')
            when 'view_kitchen' then om.role in ('hospital_admin','infection_control_lead','quality_manager')
            when 'record_kitchen' then om.role in ('hospital_admin','quality_manager')
            when 'manage_kitchen' then om.role in ('hospital_admin','quality_manager')
            when 'view_executive_dashboard' then om.role in ('hospital_admin','hospital_director')
            when 'view_interviews' then om.role in ('hospital_admin','hr_office')
            when 'manage_interviews' then om.role in ('hospital_admin','hr_office')
            when 'view_dialysis' then om.role in ('hospital_admin','infection_control_lead','infection_control_member')
            when 'record_dialysis' then om.role in ('hospital_admin','infection_control_lead','infection_control_member')
            when 'manage_dialysis' then om.role in ('hospital_admin','infection_control_lead')
            when 'report_incident' then true
            else false
          end
        )
    )
    or (capability_key in ('view_training','view_indicators') and private.current_user_acts_as_blood_bank_manager(target_org))
  )
  and not (capability_key = any (private.org_disabled_capabilities(target_org)))));
$function$;


-- 2. Οι τροποποιήσεις κλειδωμένου προγράμματος ------------------------------------------------------------------------
create table if not exists public.training_program_amendments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  program_id uuid not null,
  change_kind text not null check (change_kind in ('edit', 'participants', 'files')),
  reason text not null check (char_length(btrim(reason)) between 3 and 2000),
  changes jsonb not null default '{}'::jsonb,
  changed_by uuid default auth.uid() references auth.users(id) on delete set null,
  changed_by_name text,
  changed_at timestamptz not null default now(),
  foreign key (program_id, organization_id) references public.training_programs(id, organization_id) on delete cascade
);
comment on table public.training_program_amendments is 'Τροποποιήσεις κλειδωμένου (ολοκληρωμένου ή ακυρωμένου) προγράμματος εκπαίδευσης τμήματος, με την υποχρεωτική αιτιολογία· γράφονται μόνο από τις συναρτήσεις training_department_*.';
create index if not exists training_program_amendments_program_idx on public.training_program_amendments (program_id, changed_at desc);
create index if not exists training_program_amendments_org_idx on public.training_program_amendments (organization_id, changed_at desc);
create index if not exists training_program_amendments_changed_by_idx on public.training_program_amendments (changed_by);

alter table public.training_program_amendments enable row level security;

do $policies$
declare
  gate text := '(select not private.current_user_has_locked_modules()) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs(''{training}''::text[]))::uuid[]))';
begin
  -- Ανάγνωση: όσοι βλέπουν ή διαχειρίζονται την εκπαίδευση του νοσοκομείου (όπως η σελίδα του προγράμματος).
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'training_program_amendments' and policyname = 'training_program_amendments_read') then
    create policy training_program_amendments_read on public.training_program_amendments for select to authenticated using (
      (select public.current_user_is_platform_owner())
      or coalesce(organization_id = any ((select private.fast_orgs_capability('view_training'))::uuid[]), false)
      or coalesce(organization_id = any ((select private.fast_orgs_capability('manage_training'))::uuid[]), false));
  end if;
  -- Κλείνει με την ενότητα Εκπαίδευση, όπως οι άλλοι πίνακες της εκπαίδευσης.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'training_program_amendments' and policyname = 'training_program_amendments_module_gate') then
    execute format('create policy training_program_amendments_module_gate on public.training_program_amendments as restrictive for all to authenticated using (%s) with check (%s)', gate, gate);
  end if;
end
$policies$;

grant select on public.training_program_amendments to authenticated;

-- 3. Ποιος είναι Προϊστάμενος τμήματος και ποια τα τμήματά του --------------------------------------------------------
create or replace function private.training_department_head_role(p_role text)
returns boolean
language sql
immutable
set search_path to ''
as $function$
  select coalesce(p_role, '') in ('department_manager', 'laboratory_head')
$function$;

-- Οι κοινοί έλεγχοι του καλούντα (ίδιοι με το 20261231608000, με τους δύο ρόλους Προϊσταμένου).
create or replace function private.training_department_guard(p_organization_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
begin
  if auth.uid() is null then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if p_organization_id is null or private.password_change_pending() then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  select om.id into v_membership from public.organization_members om
   where om.user_id = auth.uid() and om.organization_id = p_organization_id and om.status = 'active'
     and private.training_department_head_role(om.role::text)
   limit 1;
  if v_membership is null then
    raise exception 'TRAINING_DEPARTMENT_MANAGER_REQUIRED' using errcode = '42501';
  end if;
  if 'training' = any (coalesce(private.org_disabled_modules(p_organization_id), '{}'::text[])) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  return v_membership;
end
$function$;

-- Το τμήμα ανήκει στο νοσοκομείο και είναι τμήμα της συμμετοχής: στο εύρος της (organization_member_scopes), το
-- δεύτερο τμήμα της (υβριδικό προσωπικό) ή, για τους ρόλους του εργαστηρίου, το Τμήμα εργαστηρίου.
create or replace function private.training_department_in_scope(p_membership_id uuid, p_organization_id uuid, p_department_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select p_membership_id is not null and p_department_id is not null
    and exists (select 1 from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id)
    and (
      exists (select 1 from public.organization_member_scopes s
               where s.membership_id = p_membership_id and s.department_id = p_department_id)
      or exists (select 1 from public.organization_members om
                  where om.id = p_membership_id and om.organization_id = p_organization_id
                    and om.second_department_id = p_department_id)
      or exists (select 1 from public.organization_members om
                   join public.organizations o on o.id = om.organization_id
                  where om.id = p_membership_id and om.organization_id = p_organization_id
                    and om.role::text in ('laboratory', 'laboratory_head') and o.laboratory_department_id = p_department_id))
$function$;

-- Η αιτιολογία: υποχρεωτική (τουλάχιστον 3 χαρακτήρες), έως 2000.
create or replace function private.training_amendment_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path to ''
as $function$
declare
  v_reason text := left(btrim(coalesce(p_reason, '')), 2000);
begin
  if char_length(v_reason) < 3 then
    raise exception 'TRAINING_AMENDMENT_REASON_REQUIRED' using errcode = '22023';
  end if;
  return v_reason;
end
$function$;

-- Μία τροποποίηση: η εγγραφή στο training_program_amendments και στο system_audit_log.
create or replace function private.training_department_record_amendment(p_organization_id uuid, p_program_id uuid, p_kind text, p_reason text, p_changes jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_reason text := private.training_amendment_reason(p_reason);
  v_name text;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  select nullif(btrim(coalesce(p.full_name, '')), '') into v_name from public.profiles p where p.id = auth.uid();
  insert into public.training_program_amendments (organization_id, program_id, change_kind, reason, changes, changed_by, changed_by_name)
  values (p_organization_id, p_program_id, p_kind, v_reason, coalesce(p_changes, '{}'::jsonb), auth.uid(), v_name)
  returning id into v_id;
  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'training_program', p_program_id::text,
          jsonb_build_object('source', 'training_department_amendment', 'amendment_id', v_id, 'kind', p_kind,
                             'reason', v_reason, 'changes', coalesce(p_changes, '{}'::jsonb)));
  return v_id;
end
$function$;

-- 4. Νέο ή αλλαγή προγράμματος τμήματος, με αιτιολογία για το κλειδωμένο ----------------------------------------------
create or replace function private.training_department_save_program(p_organization_id uuid, p_program jsonb, p_reason text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_key text := nullif(btrim(coalesce(p_program->>'id', '')), '');
  v_department uuid := case when p_program->>'organizerDepartmentId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then (p_program->>'organizerDepartmentId')::uuid end;
  v_department_name text;
  v_existing public.training_programs%rowtype;
  v_title text := left(btrim(coalesce(p_program->>'title', '')), 300);
  v_start date := nullif(left(p_program->>'startDate', 10), '')::date;
  v_due date := nullif(left(p_program->>'dueDate', 10), '')::date;
  v_today date := (now() at time zone 'Europe/Athens')::date;
  v_locked boolean := false;
  v_reason text;
  v_status text;
  v_before jsonb;
  v_after jsonb;
  v_changes jsonb;
  v_id uuid;
begin
  v_membership := private.training_department_guard(p_organization_id);
  if p_program is null or jsonb_typeof(p_program) <> 'object' then
    raise exception 'TRAINING_PROGRAM_INVALID' using errcode = '22023';
  end if;
  -- Χωρίς τμήμα στην κλήση: το μοναδικό τμήμα της συμμετοχής· με περισσότερα (δύο τμήματα), το τμήμα δηλώνεται.
  if v_department is null then
    select min(s.department_id::text)::uuid into v_department from public.organization_member_scopes s
     where s.membership_id = v_membership
    having count(*) = 1;
  end if;
  if not private.training_department_in_scope(v_membership, p_organization_id, v_department) then
    raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
  end if;
  select d.name into v_department_name from public.departments d where d.id = v_department and d.organization_id = p_organization_id;

  if v_title = '' or v_due is null or (v_start is not null and v_due < v_start) then
    raise exception 'TRAINING_PROGRAM_INVALID' using errcode = '22023';
  end if;
  if v_key is null then
    v_key := 'TRN-D-' || replace(gen_random_uuid()::text, '-', '');
  elsif v_key !~ '^[A-Za-z0-9_-]{1,80}$' then
    raise exception 'TRAINING_RECORD_KEY_REQUIRED' using errcode = '22023';
  end if;

  select * into v_existing from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = v_key
   for update;
  if found then
    -- Μόνο πρόγραμμα τμήματος που διοργανώνει ένα από τα τμήματα του Προϊσταμένου.
    if not v_existing.created_by_department_manager
       or not private.training_department_in_scope(v_membership, p_organization_id, v_existing.organizer_department_id) then
      raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
    end if;
    -- Ολοκληρωμένο ή ακυρωμένο: μόνο με αιτιολογία (τροποποίηση).
    v_locked := v_existing.status in ('completed', 'cancelled');
    if v_locked then
      v_reason := private.training_amendment_reason(p_reason);
    end if;
  end if;

  -- Η κατάσταση: νέο πρόγραμμα από την ημερομηνία έναρξης· σε αλλαγή Προγραμματισμένο / Ενεργό / Ολοκληρωμένο. Το
  -- ακυρωμένο μένει ακυρωμένο· ποτέ «Ακυρωμένο» από εδώ (training_department_cancel_program).
  v_status := case when v_existing.id is not null and v_existing.status = 'cancelled' then 'cancelled'
    when v_existing.id is not null and p_program->>'status' in ('planned', 'active', 'completed') then p_program->>'status'
    when v_start is not null and v_start > v_today then 'planned' else 'active' end;

  if v_existing.id is null then
    insert into public.training_programs (organization_id, program_key, title, category, method, owner, trainer, audience, description,
      start_date, due_date, valid_months, requires_assessment, pass_score, status, department_id, delivery_kind, start_time, duration_hours,
      location, organizer_department_id, created_by_department_manager, feedback_template_key, feedback_title_el, feedback_title_en)
    values (p_organization_id, v_key, v_title, nullif(left(btrim(coalesce(p_program->>'category', '')), 60), ''),
      nullif(left(btrim(coalesce(p_program->>'method', '')), 60), ''), v_department_name,
      nullif(left(btrim(coalesce(p_program->>'trainer', '')), 200), ''),
      coalesce(nullif(left(btrim(coalesce(p_program->>'audience', '')), 300), ''), v_department_name),
      nullif(left(btrim(coalesce(p_program->>'description', '')), 5000), ''), v_start, v_due,
      case when btrim(coalesce(p_program->>'validMonths', '')) ~ '^[0-9]{1,3}$' and (p_program->>'validMonths')::integer between 1 and 600
        then (p_program->>'validMonths')::integer end,
      false, null, v_status, v_department, 'intra_department',
      case when btrim(coalesce(p_program->>'startTime', '')) ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' then btrim(p_program->>'startTime')::time end,
      case when btrim(coalesce(p_program->>'durationHours', '')) ~ '^[0-9]{1,4}([.,][0-9]+)?$' and replace(btrim(p_program->>'durationHours'), ',', '.')::numeric > 0
        then replace(btrim(p_program->>'durationHours'), ',', '.')::numeric end,
      nullif(left(btrim(coalesce(p_program->>'location', '')), 200), ''), v_department, true,
      'TRAINER-FEEDBACK-DEFAULT', null, null)
    returning id into v_id;
    -- Η αξιολόγηση του εκπαιδευτή: οι ερωτήσεις του προτύπου του νοσοκομείου, ή του προτύπου της εφαρμογής που στέλνει ο client.
    insert into public.training_program_feedback_questions (organization_id, program_id, question_key, position, label_el, label_en)
    select p_organization_id, v_id, q.question_key, q.position, q.label_el, q.label_en
      from public.training_feedback_template_questions q
      join public.training_feedback_templates t on t.id = q.template_id
     where t.organization_id = p_organization_id and t.template_key = 'TRAINER-FEEDBACK-DEFAULT';
    if not found and jsonb_typeof(p_program->'trainerFeedbackTemplate'->'questions') = 'array' then
      insert into public.training_program_feedback_questions (organization_id, program_id, question_key, position, label_el, label_en)
      select distinct on (k.key) p_organization_id, v_id, k.key, x.ord::integer, left(coalesce(x.value->>'labelEl', ''), 300), nullif(left(coalesce(x.value->>'labelEn', ''), 300), '')
        from jsonb_array_elements(p_program->'trainerFeedbackTemplate'->'questions') with ordinality x(value, ord)
       cross join lateral (select left(coalesce(nullif(x.value->>'id', ''), 'FQ-' || x.ord), 80) key) k
       where x.ord <= 20
       order by k.key, x.ord;
    end if;
  else
    v_before := jsonb_build_object('title', v_existing.title, 'category', v_existing.category, 'method', v_existing.method,
      'trainer', v_existing.trainer, 'audience', v_existing.audience, 'description', v_existing.description,
      'start_date', v_existing.start_date, 'due_date', v_existing.due_date, 'valid_months', v_existing.valid_months,
      'status', v_existing.status, 'start_time', v_existing.start_time, 'duration_hours', v_existing.duration_hours,
      'location', v_existing.location, 'organizer_department_id', v_existing.organizer_department_id);
    update public.training_programs p set
      title = v_title, category = nullif(left(btrim(coalesce(p_program->>'category', '')), 60), ''),
      method = nullif(left(btrim(coalesce(p_program->>'method', '')), 60), ''), owner = v_department_name,
      trainer = nullif(left(btrim(coalesce(p_program->>'trainer', '')), 200), ''),
      audience = coalesce(nullif(left(btrim(coalesce(p_program->>'audience', '')), 300), ''), v_department_name),
      description = nullif(left(btrim(coalesce(p_program->>'description', '')), 5000), ''), start_date = v_start, due_date = v_due,
      valid_months = case when btrim(coalesce(p_program->>'validMonths', '')) ~ '^[0-9]{1,3}$' and (p_program->>'validMonths')::integer between 1 and 600
        then (p_program->>'validMonths')::integer end,
      requires_assessment = false, pass_score = null, status = v_status, department_id = v_department, delivery_kind = 'intra_department',
      start_time = case when btrim(coalesce(p_program->>'startTime', '')) ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' then btrim(p_program->>'startTime')::time end,
      duration_hours = case when btrim(coalesce(p_program->>'durationHours', '')) ~ '^[0-9]{1,4}([.,][0-9]+)?$' and replace(btrim(p_program->>'durationHours'), ',', '.')::numeric > 0
        then replace(btrim(p_program->>'durationHours'), ',', '.')::numeric end,
      location = nullif(left(btrim(coalesce(p_program->>'location', '')), 200), ''),
      organizer_department_id = v_department, created_by_department_manager = true,
      updated_by = auth.uid(), updated_at = now()
     where p.id = v_existing.id
    returning p.id, jsonb_build_object('title', p.title, 'category', p.category, 'method', p.method,
      'trainer', p.trainer, 'audience', p.audience, 'description', p.description,
      'start_date', p.start_date, 'due_date', p.due_date, 'valid_months', p.valid_months,
      'status', p.status, 'start_time', p.start_time, 'duration_hours', p.duration_hours,
      'location', p.location, 'organizer_department_id', p.organizer_department_id) into v_id, v_after;
    -- Οι αναθέσεις που δεν έχουν ξεκινήσει παίρνουν τη νέα προθεσμία.
    update public.training_assignments a set due_date = v_due, updated_by = auth.uid(), updated_at = now()
     where a.program_id = v_id and a.organization_id = p_organization_id and a.status = 'assigned' and a.due_date is distinct from v_due;
    -- Τροποποίηση κλειδωμένου: η αιτιολογία και τα πεδία που άλλαξαν (πριν / μετά).
    if v_locked then
      select coalesce(jsonb_object_agg(b.key, jsonb_build_object('before', b.value, 'after', a.value)), '{}'::jsonb) into v_changes
        from jsonb_each(v_before) b join jsonb_each(v_after) a on a.key = b.key
       where a.value is distinct from b.value;
      perform private.training_department_record_amendment(p_organization_id, v_id, 'edit', v_reason, jsonb_build_object('fields', v_changes));
    end if;
  end if;
  return v_id;
end
$function$;

-- Η παλιά μορφή (εφαρμογή πριν το merge): η νέα χωρίς αιτιολογία.
create or replace function private.training_department_save_program(p_organization_id uuid, p_program jsonb)
returns uuid
language sql
security definer
set search_path to ''
as $function$
  select private.training_department_save_program(p_organization_id, p_program, null::text)
$function$;

create or replace function public.training_department_save_program(p_organization_id uuid, p_program jsonb, p_reason text)
returns uuid
language sql
security invoker
set search_path to ''
as $function$
  select private.training_department_save_program(p_organization_id, p_program, p_reason)
$function$;

grant execute on function public.training_department_save_program(uuid, jsonb, text) to authenticated;
grant execute on function private.training_department_save_program(uuid, jsonb, text) to authenticated;

-- 5. Οι συμμετέχοντες, με αιτιολογία για το κλειδωμένο· όποιος έχει ξεκινήσει μένει -----------------------------------
create or replace function private.training_department_set_participants(p_organization_id uuid, p_program_key text, p_employee_ids uuid[], p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_program public.training_programs%rowtype;
  v_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(coalesce(p_employee_ids, '{}'::uuid[])) x where x is not null), '{}'::uuid[]);
  v_today date := (now() at time zone 'Europe/Athens')::date;
  v_locked boolean;
  v_reason text;
  v_added integer := 0;
  v_restored integer := 0;
  v_cancelled text[] := '{}'::text[];
  v_kept text[] := '{}'::text[];
  v_amendment uuid;
begin
  v_membership := private.training_department_guard(p_organization_id);
  select * into v_program from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = p_program_key
   for update;
  if not found then raise exception 'TRAINING_PROGRAM_NOT_FOUND' using errcode = '22023'; end if;
  if not v_program.created_by_department_manager
     or not private.training_department_in_scope(v_membership, p_organization_id, v_program.organizer_department_id) then
    raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
  end if;
  -- Ολοκληρωμένο ή ακυρωμένο: κάθε αλλαγή συμμετεχόντων μόνο με αιτιολογία.
  v_locked := v_program.status in ('completed', 'cancelled');
  if v_locked then
    v_reason := private.training_amendment_reason(p_reason);
  end if;
  if cardinality(v_ids) > 500 then
    raise exception 'TRAINING_PARTICIPANTS_TOO_MANY' using errcode = '22023';
  end if;
  -- Κάθε νέος εργαζόμενος της λίστας (όποιος δεν συμμετέχει ήδη): του νοσοκομείου, του τμήματος του προγράμματος, ενεργός.
  if exists (select 1 from unnest(v_ids) x(id)
              where not exists (select 1 from public.training_assignments a
                                 where a.program_id = v_program.id and a.employee_id = x.id and a.status <> 'cancelled')
                and not exists (select 1 from public.employees e
                                 where e.id = x.id and e.organization_id = p_organization_id
                                   and e.department_id = v_program.organizer_department_id
                                   and coalesce(e.employment_status, 'active') = 'active')) then
    raise exception 'TRAINING_DEPARTMENT_EMPLOYEE_DENIED' using errcode = '42501';
  end if;

  -- Ξανά στη λίστα: η ακυρωμένη ανάθεση επανέρχεται (μία ανά εργαζόμενο).
  with restored as (
    update public.training_assignments a set status = 'assigned', due_date = v_program.due_date, assigned_date = v_today,
           updated_by = auth.uid(), updated_at = now()
     where a.organization_id = p_organization_id and a.program_id = v_program.id and a.status = 'cancelled'
       and a.employee_id = any (v_ids)
       and not exists (select 1 from public.training_assignments b
                        where b.program_id = a.program_id and b.employee_id = a.employee_id and b.status <> 'cancelled')
       and a.id = (select c.id from public.training_assignments c
                    where c.program_id = a.program_id and c.employee_id = a.employee_id and c.status = 'cancelled'
                    order by c.created_at desc limit 1)
    returning 1)
  select count(*) into v_restored from restored;

  -- Νέες αναθέσεις, με τις στήλες της training_save_assignment για συμμετέχοντα από το προσωπικό.
  with added as (
    insert into public.training_assignments (organization_id, assignment_key, program_id, employee_id, employee_code, employee_name, department_name,
      department_id, employee_user_id, email, account_linked, manual_entry, assigned_date, due_date, status)
    select p_organization_id, 'TRA-D-' || replace(gen_random_uuid()::text, '-', ''), v_program.id, e.id,
      nullif(btrim(coalesce(e.employee_code, '')), ''), nullif(btrim(concat_ws(' ', e.first_name, e.last_name)), ''),
      coalesce((select d.name from public.departments d where d.id = e.department_id), nullif(btrim(coalesce(e.department_name, '')), '')),
      e.department_id, e.user_id, nullif(btrim(coalesce(e.email, '')), ''), e.user_id is not null, false,
      v_today, v_program.due_date, 'assigned'
      from public.employees e
     where e.id = any (v_ids) and e.organization_id = p_organization_id
       and not exists (select 1 from public.training_assignments a
                        where a.organization_id = p_organization_id and a.program_id = v_program.id and a.employee_id = e.id)
    returning 1)
  select count(*) into v_added from added;

  -- Εκτός λίστας και έχει ήδη ξεκινήσει ή ολοκληρώσει: δεν αφαιρείται ποτέ (επιστρέφεται ως «kept»).
  select coalesce(array_agg(a.assignment_key order by a.assignment_key), '{}'::text[]) into v_kept
    from public.training_assignments a
   where a.organization_id = p_organization_id and a.program_id = v_program.id and a.status <> 'cancelled'
     and a.department_id = v_program.organizer_department_id
     and a.employee_id is not null and not (a.employee_id = any (v_ids))
     and not (a.status = 'assigned' and a.feedback_submitted_at is null and a.completion_confirmed_at is null
              and coalesce(a.attendance_response, '') <> 'confirmed');

  -- Εκτός λίστας: όποιος του τμήματος δεν έχει ξεκινήσει ακυρώνεται· τα ξεκινημένα και τα ολοκληρωμένα μένουν.
  with cancelled as (
    update public.training_assignments a set status = 'cancelled', updated_by = auth.uid(), updated_at = now()
     where a.organization_id = p_organization_id and a.program_id = v_program.id and a.status = 'assigned'
       and a.department_id = v_program.organizer_department_id
       and a.employee_id is not null and not (a.employee_id = any (v_ids))
       and a.feedback_submitted_at is null and a.completion_confirmed_at is null
       and coalesce(a.attendance_response, '') <> 'confirmed'
    returning a.assignment_key)
  select coalesce(array_agg(c.assignment_key), '{}'::text[]) into v_cancelled from cancelled c;

  if v_locked and (v_added + v_restored > 0 or cardinality(v_cancelled) > 0) then
    v_amendment := private.training_department_record_amendment(p_organization_id, v_program.id, 'participants', v_reason,
      jsonb_build_object('added', v_added + v_restored, 'cancelled', cardinality(v_cancelled), 'kept', cardinality(v_kept),
                         'cancelled_keys', to_jsonb(v_cancelled)));
  end if;

  return jsonb_build_object('added', v_added + v_restored, 'cancelled', cardinality(v_cancelled),
    'kept', cardinality(v_kept), 'kept_keys', to_jsonb(v_kept), 'amendment_id', v_amendment);
end
$function$;

-- Η παλιά μορφή (εφαρμογή πριν το merge): η νέα χωρίς αιτιολογία.
create or replace function private.training_department_set_participants(p_organization_id uuid, p_program_key text, p_employee_ids uuid[])
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  select private.training_department_set_participants(p_organization_id, p_program_key, p_employee_ids, null::text)
$function$;

create or replace function public.training_department_set_participants(p_organization_id uuid, p_program_key text, p_employee_ids uuid[], p_reason text)
returns jsonb
language sql
security invoker
set search_path to ''
as $function$
  select private.training_department_set_participants(p_organization_id, p_program_key, p_employee_ids, p_reason)
$function$;

grant execute on function public.training_department_set_participants(uuid, text, uuid[], text) to authenticated;
grant execute on function private.training_department_set_participants(uuid, text, uuid[], text) to authenticated;

-- 6. Υλικό σε κλειδωμένο πρόγραμμα: πρώτα η αιτιολογία ----------------------------------------------------------------
create or replace function private.training_department_amend_files(p_organization_id uuid, p_program_key text, p_reason text, p_files jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_program public.training_programs%rowtype;
begin
  v_membership := private.training_department_guard(p_organization_id);
  select * into v_program from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = p_program_key;
  if not found then raise exception 'TRAINING_PROGRAM_NOT_FOUND' using errcode = '22023'; end if;
  if not v_program.created_by_department_manager
     or not private.training_department_in_scope(v_membership, p_organization_id, v_program.organizer_department_id) then
    raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
  end if;
  return private.training_department_record_amendment(p_organization_id, v_program.id, 'files', p_reason,
    jsonb_build_object('files', case when jsonb_typeof(p_files) = 'array'
      then (select coalesce(jsonb_agg(left(x.value #>> '{}', 200)), '[]'::jsonb) from jsonb_array_elements(p_files) with ordinality x(value, ord) where x.ord <= 20)
      else '[]'::jsonb end));
end
$function$;

create or replace function public.training_department_amend_files(p_organization_id uuid, p_program_key text, p_reason text, p_files jsonb)
returns uuid
language sql
security invoker
set search_path to ''
as $function$
  select private.training_department_amend_files(p_organization_id, p_program_key, p_reason, p_files)
$function$;

grant execute on function public.training_department_amend_files(uuid, text, text, jsonb) to authenticated;
grant execute on function private.training_department_amend_files(uuid, text, text, jsonb) to authenticated;

-- 7. Ποιος ανεβάζει υλικό σε πρόγραμμα τμήματος (ο έλεγχος του attachments_training_program_insert_scope) ---------------
-- Προϊστάμενος ενός από τα τμήματά του· σε κλειδωμένο πρόγραμμα μόνο μέσα σε 30 λεπτά από δική του τροποποίηση υλικού
-- με αιτιολογία (training_department_amend_files).
create or replace function private.training_department_manages_program(p_organization_id uuid, p_program_id text)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_program public.training_programs%rowtype;
begin
  if auth.uid() is null or p_organization_id is null or private.password_change_pending() then return false; end if;
  if coalesce(p_program_id, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  if 'training' = any (coalesce(private.org_disabled_modules(p_organization_id), '{}'::text[])) then return false; end if;
  select om.id into v_membership from public.organization_members om
   where om.user_id = auth.uid() and om.organization_id = p_organization_id and om.status = 'active'
     and private.training_department_head_role(om.role::text)
   limit 1;
  select * into v_program from public.training_programs p
   where p.id = p_program_id::uuid and p.organization_id = p_organization_id and p.created_by_department_manager;
  if not found or not private.training_department_in_scope(v_membership, p_organization_id, v_program.organizer_department_id) then
    return false;
  end if;
  if v_program.status in ('completed', 'cancelled') then
    return exists (select 1 from public.training_program_amendments am
                    where am.program_id = v_program.id and am.organization_id = p_organization_id
                      and am.change_kind = 'files' and am.changed_by = auth.uid()
                      and am.changed_at > now() - interval '30 minutes');
  end if;
  return true;
end
$function$;

grant execute on function private.training_department_manages_program(uuid, text) to authenticated;

-- 8. Η ακύρωση (training_department_cancel_program, 20261231608000) δεν αλλάζει: περνά από τον ίδιο έλεγχο (3), οπότε
-- δέχεται και τον Προϊστάμενο εργαστηρίου και τα δύο τμήματα.

-- 9. Δικαιώματα εκτέλεσης. Τα revoke τα τρέχει ο ιδιοκτήτης στο SQL Editor (docs/sql/training_department_heads_revoke.sql)·
-- εδώ μένουν για να είναι πλήρες το σχήμα.
revoke all on table public.training_program_amendments from anon;
revoke insert, update, delete, truncate on table public.training_program_amendments from authenticated;
revoke all on function public.training_department_save_program(uuid, jsonb, text) from public, anon;
revoke all on function public.training_department_set_participants(uuid, text, uuid[], text) from public, anon;
revoke all on function public.training_department_amend_files(uuid, text, text, jsonb) from public, anon;
revoke all on function private.training_department_save_program(uuid, jsonb, text) from public, anon;
revoke all on function private.training_department_set_participants(uuid, text, uuid[], text) from public, anon;
revoke all on function private.training_department_amend_files(uuid, text, text, jsonb) from public, anon;
revoke all on function private.training_department_head_role(text) from public, anon, authenticated;
revoke all on function private.training_amendment_reason(text) from public, anon, authenticated;
revoke all on function private.training_department_record_amendment(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
