-- Προτάσεις θετικών του κεντρικού εργαστηρίου (ιδιοκτήτης 10/12/2026, φάση 2).
-- Το εργαστήριο δεν καταχωρεί πια ασθενή: στέλνει «Πρόταση θετικού» στο τμήμα (μόνο θετικά, με μικροοργανισμό).
-- Το τμήμα την ολοκληρώνει (υπάρχων ή νέος ασθενής, νοσηλεία) και τότε γίνεται κανονικό δείγμα εργαστηρίου με
-- θετικό αποτέλεσμα· ή απαντά «Δεν αφορά το τμήμα» με αιτιολογία και η πρόταση πηγαίνει στον Έλεγχο Λοιμώξεων.
--
-- 1. Πίνακας public.laboratory_sample_proposals (organization_id, RLS, κλείδωμα ενότητας «laboratory»,
--    κλείδωμα δικτύου).
-- 2. public.complete_laboratory_proposal: ασθενής (υπάρχων ή νέος), νοσηλεία, δείγμα και αποτέλεσμα σε μία κίνηση.
-- 3. public.dismiss_laboratory_proposal: «Δεν αφορά το τμήμα» με αιτιολογία.
-- 4. Τα νέα δικαιώματα (propose_lab_positive, resolve_lab_proposal) ανήκουν στην ενότητα Εργαστήριο.
--
-- Ποιος βλέπει τι:
--   Εργαστήριο (Εργαζόμενος / Προϊστάμενος) και Διαχειριστής: καταχωρούν προτάσεις και βλέπουν όλες του νοσοκομείου.
--   Έλεγχος Λοιμώξεων (Υπεύθυνος, Μέλος) και Διαχειριστής: βλέπουν όλες και τις ολοκληρώνουν, και όσες «δεν αφορούν».
--   Τμήμα (Προϊστάμενος, Χρήστης, Νοσηλευτής σύνδεσμος): βλέπουν και ολοκληρώνουν μόνο του δικού τους τμήματος.
--   Διευθυντής Διεύθυνσης: δεν τις βλέπει (στοιχεία ασθενή· 20261231702100_lab_proposals_no_division_director.sql).
--   Καμία διαγραφή και καμία απευθείας αλλαγή: η κατάσταση αλλάζει μόνο από τις δύο συναρτήσεις.

-- 1. Πίνακας ------------------------------------------------------------------------------------------------
create table if not exists public.laboratory_sample_proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid not null references public.departments(id),
  subject_kind text not null default 'patient' check (subject_kind in ('patient', 'environment')),
  patient_full_name text,
  patient_identifier text,
  patient_birth_date date,
  lab_number text,
  environment_location text,
  sample_type text not null,
  specimen_type_id uuid references public.master_library_items(id) on delete set null,
  source_site text,
  collected_at timestamptz not null,
  organism text not null,
  resistance text,
  notes text,
  status text not null default 'pending' check (status in ('pending', 'completed', 'not_for_department')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_by_name text,
  resolved_at timestamptz,
  resolution_note text,
  laboratory_sample_id uuid references public.laboratory_samples(id) on delete set null,
  patient_id uuid references public.patients(id) on delete set null,
  reminder_sent_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint laboratory_sample_proposals_subject_check check (
    (subject_kind = 'patient' and nullif(btrim(coalesce(patient_full_name, '')), '') is not null)
    or (subject_kind = 'environment' and nullif(btrim(coalesce(environment_location, '')), '') is not null)),
  constraint laboratory_sample_proposals_organism_check check (nullif(btrim(organism), '') is not null),
  constraint laboratory_sample_proposals_resolution_check check ((status = 'pending') = (resolved_at is null)),
  constraint laboratory_sample_proposals_reason_check check (status <> 'not_for_department' or nullif(btrim(coalesce(resolution_note, '')), '') is not null)
);
comment on table public.laboratory_sample_proposals is 'Πρόταση θετικού του κεντρικού εργαστηρίου προς ένα τμήμα. pending: εκκρεμεί στο τμήμα· completed: έγινε δείγμα (laboratory_sample_id) του ασθενή (patient_id)· not_for_department: το τμήμα απάντησε ότι δεν το αφορά (resolution_note) και τη βλέπει ο Έλεγχος Λοιμώξεων.';
comment on column public.laboratory_sample_proposals.patient_full_name is 'Το ονοματεπώνυμο όπως το γράφει το εργαστήριο· ο ασθενής ορίζεται από το τμήμα στην ολοκλήρωση.';
comment on column public.laboratory_sample_proposals.patient_identifier is 'ΑΜΚΑ ή άλλος αριθμός ταυτοποίησης (προαιρετικό).';
comment on column public.laboratory_sample_proposals.lab_number is 'Αριθμός του δείγματος στο εργαστήριο / LIS (προαιρετικό).';
comment on column public.laboratory_sample_proposals.resistance is 'MDR / XDR / PDR ή φαινότυπος (ESBL, MRSA, VRE, CPE) όπως τον δίνει το εργαστήριο.';
comment on column public.laboratory_sample_proposals.reminder_sent_at is 'Για μελλοντική υπενθύμιση με e-mail· η υπενθύμιση 24 ωρών προς τον Έλεγχο Λοιμώξεων υπολογίζεται στην εφαρμογή.';

create index if not exists laboratory_sample_proposals_org_status_department_idx
  on public.laboratory_sample_proposals (organization_id, status, department_id);
create index if not exists laboratory_sample_proposals_department_idx on public.laboratory_sample_proposals (department_id);
create index if not exists laboratory_sample_proposals_sample_idx on public.laboratory_sample_proposals (laboratory_sample_id) where laboratory_sample_id is not null;
create index if not exists laboratory_sample_proposals_patient_idx on public.laboratory_sample_proposals (patient_id) where patient_id is not null;
create index if not exists laboratory_sample_proposals_specimen_idx on public.laboratory_sample_proposals (specimen_type_id) where specimen_type_id is not null;

-- Μια νέα πρόταση ξεκινά πάντα «σε εκκρεμότητα», από τον χρήστη που τη στέλνει, σε τμήμα του ίδιου νοσοκομείου.
create or replace function private.laboratory_sample_proposals_guard()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not exists (select 1 from public.departments d where d.id = new.department_id and d.organization_id = new.organization_id) then
    raise exception 'DEPARTMENT_NOT_FOUND' using errcode = '23503';
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.resolved_by := null;
    new.resolved_by_name := null;
    new.resolved_at := null;
    new.resolution_note := null;
    new.laboratory_sample_id := null;
    new.patient_id := null;
    new.reminder_sent_at := null;
    new.created_at := now();
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    new.created_by_name := (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = new.created_by);
  end if;
  new.updated_at := now();
  return new;
end;
$function$;
revoke all on function private.laboratory_sample_proposals_guard() from public, anon, authenticated;
create or replace trigger trg_laboratory_sample_proposals_guard before insert or update on public.laboratory_sample_proposals
  for each row execute function private.laboratory_sample_proposals_guard();

alter table public.laboratory_sample_proposals enable row level security;
revoke all on public.laboratory_sample_proposals from anon;
grant select, insert on public.laboratory_sample_proposals to authenticated;

create policy laboratory_sample_proposals_read on public.laboratory_sample_proposals for select to authenticated
  using (
    (select public.current_user_is_platform_owner())
    or coalesce(organization_id = any ((select private.fast_orgs_role(array['hospital_admin', 'infection_control_lead', 'infection_control_member', 'laboratory']::public.app_role[]))::uuid[]), false)
    or (coalesce(organization_id = any ((select private.fast_orgs_role(array['department_manager', 'department_user', 'link_nurse', 'division_director']::public.app_role[]))::uuid[]), false)
        and coalesce((organization_id::text || ':' || department_id::text) = any ((select private.current_user_department_scopes())::text[]), false))
  );

create policy laboratory_sample_proposals_insert on public.laboratory_sample_proposals for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and status = 'pending'
    and (
      (select public.current_user_is_platform_owner())
      or coalesce(organization_id = any ((select private.fast_orgs_role(array['hospital_admin', 'laboratory']::public.app_role[]))::uuid[]), false)
    )
  );

-- Κλείδωμα της ενότητας Εργαστήριο (όπως τα laboratory_samples, 20261201200000).
create policy laboratory_sample_proposals_module_gate on public.laboratory_sample_proposals as restrictive for all to authenticated
  using ((select (not private.current_user_has_locked_modules())) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs('{laboratory}'::text[]))::uuid[])))
  with check ((select (not private.current_user_has_locked_modules())) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs('{laboratory}'::text[]))::uuid[])));

-- Κλείδωμα διεύθυνσης/δικτύου (όπως κάθε πίνακας νοσοκομείου, 20261231659500).
create policy laboratory_sample_proposals_network_gate on public.laboratory_sample_proposals as restrictive for all to authenticated
  using ((select private.network_access_block()) is null)
  with check ((select private.network_access_block()) is null);

-- Ο κατάλογος των πινάκων με κλείδωμα ενότητας (private.module_gated_tables) τον περιλαμβάνει.
do $do$
declare
  v_def text;
  v_old text := $o$('dialysis_census', array['dialysis']),$o$;
  v_new text := $n$('dialysis_census', array['dialysis']),
    -- Προτάσεις θετικών του εργαστηρίου
    ('laboratory_sample_proposals', array['laboratory']),$n$;
begin
  select pg_get_functiondef('private.module_gated_tables()'::regprocedure) into v_def;
  if position('laboratory_sample_proposals' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'module_gated_tables: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;

-- 2. Ολοκλήρωση από το τμήμα --------------------------------------------------------------------------------
-- p_patient_id: υπάρχων ασθενής· αλλιώς p_new_patient {first_name, last_name, patient_code, father_name,
-- date_of_birth, sex, hospital_record_number} (η αρχική νοσηλεία γίνεται από το trigger των ασθενών).
-- p_admission: 'existing' (ο ασθενής νοσηλεύεται ήδη) ή 'new' (νέα νοσηλεία στο τμήμα, p_admission_date).
-- Το τμήμα κρατά το τμήμα της πρότασης· ο Έλεγχος Λοιμώξεων μπορεί να ορίσει άλλο (p_department_id), π.χ. για
-- μια πρόταση που «δεν αφορούσε» το πρώτο τμήμα.
-- Το αποτέλεσμα γράφεται ως επικυρωμένο από το εργαστήριο που το έστειλε (validated_by = ο αποστολέας της
-- πρότασης): είναι αποτέλεσμα που έχει ήδη βγάλει το κεντρικό εργαστήριο.
create or replace function public.complete_laboratory_proposal(
  p_proposal_id uuid,
  p_patient_id uuid default null,
  p_new_patient jsonb default null,
  p_department_id uuid default null,
  p_admission text default 'existing',
  p_admission_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_proposal public.laboratory_sample_proposals%rowtype;
  v_org_wide boolean;
  v_department uuid;
  v_patient uuid := p_patient_id;
  v_sample uuid;
  v_day date;
  v_resistance text;
  v_class text;
  v_name text := (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = auth.uid());
begin
  if auth.uid() is null then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  select * into v_proposal from public.laboratory_sample_proposals lp where lp.id = p_proposal_id for update;
  if not found then
    raise exception 'PROPOSAL_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not public.current_user_is_platform_owner() and private.network_access_block() is not null then
    raise exception 'NETWORK_BLOCKED' using errcode = '42501';
  end if;
  if 'laboratory' = any (private.org_disabled_modules(v_proposal.organization_id)) then
    raise exception 'MODULE_LOCKED' using errcode = '42501';
  end if;
  v_org_wide := public.current_user_is_platform_owner()
    or public.current_user_has_org_role(v_proposal.organization_id, array['hospital_admin', 'infection_control_lead', 'infection_control_member']::public.app_role[]);
  if not v_org_wide and not (
      v_proposal.status = 'pending'
      and public.current_user_has_org_role(v_proposal.organization_id, array['department_manager', 'department_user', 'link_nurse']::public.app_role[])
      and public.current_user_has_department_scope(v_proposal.organization_id, v_proposal.department_id)) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if v_proposal.status = 'completed' then
    raise exception 'PROPOSAL_ALREADY_RESOLVED' using errcode = '55000';
  end if;

  v_department := case when v_org_wide then coalesce(p_department_id, v_proposal.department_id) else v_proposal.department_id end;
  if not exists (select 1 from public.departments d where d.id = v_department and d.organization_id = v_proposal.organization_id) then
    raise exception 'DEPARTMENT_NOT_FOUND' using errcode = '23503';
  end if;
  v_day := (v_proposal.collected_at at time zone 'Europe/Athens')::date;

  if v_proposal.subject_kind = 'patient' then
    if v_patient is not null then
      -- Υπάρχων ασθενής: του νοσοκομείου, και για ρόλο τμήματος ασθενής του τμήματός του (τωρινό ή νοσηλεία εκεί).
      if not exists (
        select 1 from public.patients p
         where p.id = v_patient and p.organization_id = v_proposal.organization_id
           and (v_org_wide
             or (p.department_id is not null and public.current_user_has_department_scope(p.organization_id, p.department_id))
             or exists (select 1 from public.patient_admissions a
                         where a.patient_id = p.id and a.organization_id = p.organization_id and a.department_id is not null
                           and public.current_user_has_department_scope(a.organization_id, a.department_id)))) then
        raise exception 'PATIENT_NOT_FOUND' using errcode = '23503';
      end if;
      if coalesce(p_admission, 'existing') = 'new' then
        insert into public.patient_admissions (organization_id, patient_id, department_id, admission_date, status, notes, created_by)
        values (v_proposal.organization_id, v_patient, v_department, coalesce(p_admission_date, v_day), 'active',
          'Από πρόταση θετικού του εργαστηρίου', auth.uid());
      end if;
    else
      if nullif(btrim(coalesce(p_new_patient ->> 'first_name', '')), '') is null
         or nullif(btrim(coalesce(p_new_patient ->> 'last_name', '')), '') is null then
        raise exception 'PATIENT_NAME_REQUIRED' using errcode = '23514';
      end if;
      if nullif(btrim(coalesce(p_new_patient ->> 'patient_code', '')), '') is null then
        raise exception 'PATIENT_CODE_REQUIRED' using errcode = '23514';
      end if;
      insert into public.patients (organization_id, patient_code, first_name, last_name, father_name, date_of_birth, sex,
        hospital_record_number, department_id, admission_date, status, created_by)
      values (v_proposal.organization_id, btrim(p_new_patient ->> 'patient_code'), btrim(p_new_patient ->> 'first_name'),
        btrim(p_new_patient ->> 'last_name'), nullif(btrim(coalesce(p_new_patient ->> 'father_name', '')), ''),
        coalesce(nullif(p_new_patient ->> 'date_of_birth', '')::date, v_proposal.patient_birth_date),
        nullif(p_new_patient ->> 'sex', ''), nullif(btrim(coalesce(p_new_patient ->> 'hospital_record_number', '')), ''),
        v_department, coalesce(p_admission_date, v_day), 'active', auth.uid())
      returning id into v_patient;
    end if;
  else
    v_patient := null;
  end if;

  insert into public.laboratory_samples (organization_id, patient_id, department_id, subject_type, subject_name, subject_code,
    sample_code, sample_type, specimen_type_id, source_site, location, collected_at, requested_at, requested_by, received_at,
    status, priority, clinical_context, created_by, updated_by)
  values (v_proposal.organization_id, v_patient, v_department, v_proposal.subject_kind,
    case when v_proposal.subject_kind = 'environment' then v_proposal.environment_location end,
    null,
    'LAB-' || to_char(v_day, 'YYMMDD') || '-P' || upper(left(replace(v_proposal.id::text, '-', ''), 6)),
    v_proposal.sample_type, v_proposal.specimen_type_id, v_proposal.source_site,
    case when v_proposal.subject_kind = 'environment' then v_proposal.environment_location end,
    v_proposal.collected_at, v_proposal.created_at, v_proposal.created_by, v_proposal.created_at,
    'completed', 'routine',
    jsonb_strip_nulls(jsonb_build_object('source', 'laboratory_proposal', 'proposalId', v_proposal.id, 'labNumber', v_proposal.lab_number)),
    auth.uid(), auth.uid())
  returning id into v_sample;

  v_resistance := nullif(btrim(coalesce(v_proposal.resistance, '')), '');
  v_class := case when upper(v_resistance) in ('MDR', 'XDR', 'PDR') then upper(v_resistance) end;
  insert into public.microbiology_results (organization_id, sample_id, result_status, organism, resistance_class,
    susceptibility_summary, is_critical, resulted_at, validation_status, validated_at, validated_by, created_by, updated_by)
  values (v_proposal.organization_id, v_sample, 'positive', btrim(v_proposal.organism), v_class,
    case when v_class is null then v_resistance end, false, v_proposal.created_at, 'validated', v_proposal.created_at,
    coalesce(v_proposal.created_by, auth.uid()), coalesce(v_proposal.created_by, auth.uid()), auth.uid());

  update public.laboratory_sample_proposals lp
     set status = 'completed', resolved_by = auth.uid(), resolved_by_name = v_name, resolved_at = now(),
         department_id = v_department, laboratory_sample_id = v_sample, patient_id = v_patient
   where lp.id = v_proposal.id;

  return jsonb_build_object('proposalId', v_proposal.id, 'sampleId', v_sample, 'patientId', v_patient, 'departmentId', v_department);
end;
$function$;
revoke all on function public.complete_laboratory_proposal(uuid, uuid, jsonb, uuid, text, date) from public, anon;
grant execute on function public.complete_laboratory_proposal(uuid, uuid, jsonb, uuid, text, date) to authenticated;

-- 3. «Δεν αφορά το τμήμα» -----------------------------------------------------------------------------------
create or replace function public.dismiss_laboratory_proposal(p_proposal_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_proposal public.laboratory_sample_proposals%rowtype;
begin
  if auth.uid() is null then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  select * into v_proposal from public.laboratory_sample_proposals lp where lp.id = p_proposal_id for update;
  if not found then
    raise exception 'PROPOSAL_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not public.current_user_is_platform_owner() and private.network_access_block() is not null then
    raise exception 'NETWORK_BLOCKED' using errcode = '42501';
  end if;
  if 'laboratory' = any (private.org_disabled_modules(v_proposal.organization_id)) then
    raise exception 'MODULE_LOCKED' using errcode = '42501';
  end if;
  if not (public.current_user_is_platform_owner()
      or public.current_user_has_org_role(v_proposal.organization_id, array['hospital_admin', 'infection_control_lead', 'infection_control_member']::public.app_role[])
      or (public.current_user_has_org_role(v_proposal.organization_id, array['department_manager', 'department_user', 'link_nurse']::public.app_role[])
          and public.current_user_has_department_scope(v_proposal.organization_id, v_proposal.department_id))) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if v_proposal.status <> 'pending' then
    raise exception 'PROPOSAL_ALREADY_RESOLVED' using errcode = '55000';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED' using errcode = '23514';
  end if;
  update public.laboratory_sample_proposals lp
     set status = 'not_for_department', resolved_by = auth.uid(),
         resolved_by_name = (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = auth.uid()),
         resolved_at = now(), resolution_note = btrim(p_reason)
   where lp.id = v_proposal.id;
  return jsonb_build_object('proposalId', v_proposal.id, 'status', 'not_for_department');
end;
$function$;
revoke all on function public.dismiss_laboratory_proposal(uuid, text) from public, anon;
grant execute on function public.dismiss_laboratory_proposal(uuid, text) to authenticated;

-- 4. Τα νέα δικαιώματα ανήκουν στην ενότητα Εργαστήριο (όπως στο src/core/organization/operatingProfile.ts) -----
create or replace function private.module_capabilities()
returns table(module text, capability text)
language sql immutable set search_path = ''
as $function$
  values
    ('laboratory', 'view_lab'),
    ('laboratory', 'manage_lab_samples'),
    ('laboratory', 'request_lab_samples'),
    ('laboratory', 'validate_lab_results'),
    ('laboratory', 'reopen_lab_record'),
    ('laboratory', 'propose_lab_positive'),
    ('laboratory', 'resolve_lab_proposal'),
    ('surveillance', 'view_surveillance'),
    ('surveillance', 'create_surveillance'),
    ('surveillance', 'edit_surveillance'),
    ('surveillance', 'delete_surveillance'),
    ('surveillance', 'close_surveillance'),
    ('surveillance', 'reopen_surveillance'),
    ('surveillance', 'reassess_surveillance'),
    ('surveillance', 'record_surveillance_outcome'),
    ('surveillance', 'manage_isolation'),
    ('surveillance', 'manage_antimicrobial_therapy'),
    ('surveillance', 'record_clinical_assessment'),
    ('surveillance', 'review_clinical'),
    ('indicators', 'view_indicators'),
    ('indicators', 'manage_indicators'),
    ('indicators', 'manage_bed_days'),
    ('prevention', 'view_prevention'),
    ('prevention', 'record_hand_hygiene'),
    ('prevention', 'record_waste'),
    ('prevention', 'record_antiseptic'),
    ('prevention', 'record_prevention_bundle'),
    ('controls', 'view_controls'),
    ('controls', 'manage_controls'),
    ('controls', 'execute_control'),
    ('controls', 'edit_control_definition'),
    ('controls', 'edit_control_execution'),
    ('controls', 'void_control_execution'),
    ('controls', 'archive_control_definition'),
    ('controls', 'delete_control_draft'),
    ('quality', 'view_quality'),
    ('quality', 'manage_quality'),
    ('quality', 'report_incident'),
    ('training', 'view_training'),
    ('training', 'manage_training'),
    ('kitchen', 'view_kitchen'),
    ('kitchen', 'record_kitchen'),
    ('kitchen', 'manage_kitchen'),
    ('dialysis', 'view_dialysis'),
    ('dialysis', 'record_dialysis'),
    ('dialysis', 'manage_dialysis'),
    ('interviews', 'view_interviews'),
    ('interviews', 'manage_interviews'),
    ('analysis', 'view_analysis'),
    ('executive', 'view_executive_dashboard'),
    ('governance', 'view_committees'),
    ('governance', 'manage_committees'),
    ('governance', 'create_committee'),
    ('governance', 'manage_committee_members'),
    ('governance', 'create_committee_meeting'),
    ('governance', 'edit_committee_minutes'),
    ('governance', 'finalize_committee_minutes'),
    ('governance', 'manage_committee_decisions'),
    ('governance', 'manage_committee_documents'),
    ('governance', 'archive_committee'),
    ('governance', 'view_documents'),
    ('governance', 'manage_documents'),
    ('governance', 'submit_document_review'),
    ('governance', 'approve_document'),
    ('governance', 'publish_document'),
    ('governance', 'supersede_document'),
    ('governance', 'archive_document'),
    ('governance', 'delete_document_draft'),
    ('occupational_health', 'view_occupational_health'),
    ('occupational_health', 'manage_occupational_health'),
    ('pharmacy', 'view_pharmacy'),
    ('pharmacy', 'manage_pharmacy'),
    ('pharmacy', 'record_pharmacy'),
    ('prevalence_survey', 'record_prevalence_survey'),
    ('lira', 'view_lira')
$function$;
