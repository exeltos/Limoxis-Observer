-- Αιμοκάθαρση (ιδιοκτήτης 07/12/2026, «ναι σε όλα»): νέα ενότητα για κέντρα αιμοκάθαρσης και για μονάδες
-- τεχνητού νεφρού νοσοκομείων.
--
-- 1. Ενότητα «dialysis» και πακέτο «dialysis» (Κέντρο αιμοκάθαρσης). Η ενότητα ΔΕΝ μπαίνει στα πακέτα των
--    νοσοκομείων (βασικό / επιτήρηση / πλήρες): ανοίγει μόνο με το πακέτο του κέντρου ή όταν ο Ιδιοκτήτης την
--    ξεκλειδώσει σε ένα νοσοκομείο (preset_tier 3).
-- 2. departments.is_dialysis: τμήμα αιμοκάθαρσης. Ο Προϊστάμενος Τμήματος παίρνει «Διαχείριση αιμοκάθαρσης», ο
--    Χρήστης Τμήματος «Καταγραφή αιμοκάθαρσης», όπως στην Κουζίνα (private.current_user_dialysis_orgs).
-- 3. Πίνακες: dialysis_patients (ασθενής στο πρόγραμμα: ημέρες, βάρδια, θέση, μηχάνημα), dialysis_accesses
--    (ιστορικό αγγειακής προσπέλασης, μία τρέχουσα), dialysis_sessions (Έγινε / Απουσία ανά ημέρα),
--    dialysis_events (συμβάντα αιμοκάθαρσης κατά CDC/NHSN) και dialysis_census (μηνιαία μέτρηση ανά προσπέλαση).
-- 4. Ένας ασθενής αιμοκάθαρσης δεν ανοίγει νοσηλεία: public.dialysis_register_patient γράφει τον ασθενή
--    (κωδικός ΑΙΜ-0001, …) χωρίς την αρχική νοσηλεία του create_initial_patient_admission.
-- 5. Θετική αιμοκαλλιέργεια ασθενούς του προγράμματος → πρόταση συμβάντος (status 'suggested'), που ο χρήστης
--    επιβεβαιώνει ή απορρίπτει.

-- 1. Κατάλογος ενοτήτων, δικαιώματα ενοτήτων, ποιες ενότητες κλείνουν ανά πακέτο ---------------------------
create or replace function private.module_catalogue()
 returns table(module text, kind text, preset_tier integer)
 language sql
 immutable
 set search_path to ''
as $function$
  values
    ('patients', 'core', 0),
    ('laboratory', 'module', 1),
    ('national', 'module', 1),
    ('surveillance', 'module', 1),
    ('indicators', 'module', 1),
    ('prevention', 'module', 2),
    ('controls', 'module', 2),
    ('quality', 'module', 2),
    ('training', 'module', 2),
    ('governance', 'module', 2),
    ('kitchen', 'module', 2),
    ('suppliers', 'module', 2),
    ('interviews', 'module', 2),
    ('analysis', 'module', 1),
    ('executive', 'module', 2),
    ('dialysis', 'module', 3),
    ('occupational_health', 'addon', null),
    ('pharmacy', 'addon', null),
    ('prevalence_survey', 'addon', null),
    ('lira', 'addon', null)
$function$;

-- Το πακέτο «Κέντρο αιμοκάθαρσης»: ασθενείς, εργαστήριο, αιμοκάθαρση, πρόληψη, έλεγχοι, ποιότητα, εκπαίδευση,
-- επιτροπές & έγγραφα, ανάλυση. Στα πακέτα των νοσοκομείων η αιμοκάθαρση (tier 3) μένει κλειστή.
create or replace function private.org_disabled_modules(target_org uuid)
 returns text[]
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  org record;
begin
  select o.operating_profile, o.enabled_modules, o.enabled_addons into org
  from public.organizations o where o.id = target_org;
  if not found then
    return '{}'::text[];
  end if;
  return coalesce((
    select array_agg(c.module order by c.module)
    from private.module_catalogue() c
    where case
      when c.kind = 'core' then false
      when c.kind = 'addon' then org.enabled_addons is not null and not coalesce(c.module = any (org.enabled_addons), false)
      when org.enabled_modules is not null then not coalesce(c.module = any (org.enabled_modules), false)
      when org.operating_profile = 'laboratory' then c.module <> all (array['patients', 'laboratory', 'national', 'analysis'])
      when org.operating_profile = 'dialysis' then c.module <> all (array['patients', 'laboratory', 'dialysis', 'prevention', 'controls', 'quality', 'training', 'governance', 'analysis'])
      when org.operating_profile = 'basic' then c.preset_tier > 0
      when org.operating_profile = 'surveillance' then c.preset_tier > 1
      else c.preset_tier > 2
    end
  ), '{}'::text[]);
end;
$function$;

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

-- enabled_modules: έλεγχος από τον κατάλογο ενοτήτων, ώστε μια νέα ενότητα να μη θέλει αλλαγή κανόνα.
-- (Ο παλιός κανόνας organizations_enabled_modules_check ξεχνούσε Κουζίνα, Προμηθευτές, Συνεντεύξεις, Ανάλυση και
-- Πίνακα Διοίκησης· τον αφαιρεί ο ιδιοκτήτης στο SQL Editor.)
create or replace function private.organization_modules_guard()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.enabled_modules is not null and exists (
    select 1 from unnest(new.enabled_modules) m
    where m not in (select c.module from private.module_catalogue() c where c.kind in ('core', 'module'))
  ) then
    raise exception 'UNKNOWN_MODULE' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.organization_modules_guard() from public, anon, authenticated;
create or replace trigger trg_organization_modules_guard before insert or update of enabled_modules on public.organizations
  for each row execute function private.organization_modules_guard();

-- 2. Τμήμα αιμοκάθαρσης και δικαιώματα ρόλων ---------------------------------------------------------------
alter table public.departments add column if not exists is_dialysis boolean not null default false;
comment on column public.departments.is_dialysis is 'Τμήμα αιμοκάθαρσης: ο Προϊστάμενος Τμήματος παίρνει «Διαχείριση αιμοκάθαρσης» και ο Χρήστης Τμήματος «Καταγραφή αιμοκάθαρσης».';

-- Ρόλοι νοσοκομείου: Διαχειριστής και Υπεύθυνος Ελέγχου Λοιμώξεων όλα· Μέλος Ομάδας Ελέγχου Λοιμώξεων προβολή και καταγραφή.
do $do$
declare
  v_def text;
  v_old text := $o$when 'report_incident' then true$o$;
  v_new text := $n$when 'view_dialysis' then om.role in ('hospital_admin','infection_control_lead','infection_control_member')
            when 'record_dialysis' then om.role in ('hospital_admin','infection_control_lead','infection_control_member')
            when 'manage_dialysis' then om.role in ('hospital_admin','infection_control_lead')
            when 'report_incident' then true$n$;
begin
  select pg_get_functiondef('public.current_user_has_capability(uuid,text)'::regprocedure) into v_def;
  if position('view_dialysis' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'current_user_has_capability: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;

-- Οργανισμοί όπου ο χρήστης έχει το επίπεδο p_level στην αιμοκάθαρση: από τον ρόλο / τα δικαιώματά του, ή από το
-- εύρος του σε τμήμα αιμοκάθαρσης (department_manager: όλα· department_user: προβολή και καταγραφή).
create or replace function private.current_user_dialysis_orgs(p_level text)
 returns uuid[]
 language sql
 stable security definer
 set search_path to ''
as $function$
  select coalesce(array_agg(distinct om.organization_id), '{}') from public.organization_members om
  where om.user_id = auth.uid() and om.status = 'active'
    and (public.current_user_has_capability(om.organization_id, 'manage_dialysis')
      or (p_level in ('view','record') and public.current_user_has_capability(om.organization_id, 'record_dialysis'))
      or (p_level = 'view' and public.current_user_has_capability(om.organization_id, 'view_dialysis'))
      or (not private.password_change_pending()
          and not ('dialysis' = any (private.org_disabled_modules(om.organization_id)))
          and (om.role = 'department_manager' or (om.role = 'department_user' and p_level in ('view','record')))
          and exists (select 1 from public.organization_member_scopes s
                        join public.departments d on d.id = s.department_id
                       where s.membership_id = om.id and d.organization_id = om.organization_id and d.is_dialysis and d.is_active)));
$function$;
revoke all on function private.current_user_dialysis_orgs(text) from public, anon;
grant execute on function private.current_user_dialysis_orgs(text) to authenticated;

-- 3. Πίνακες ---------------------------------------------------------------------------------------------
create table if not exists public.dialysis_patients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  patient_id uuid not null,
  department_id uuid references public.departments(id) on delete set null,
  started_on date not null,
  schedule text not null default 'mwf' check (schedule in ('mwf','tts','other')),
  schedule_days smallint[] not null default '{1,3,5}' check (schedule_days <@ array[1,2,3,4,5,6,7]::smallint[]),
  shift smallint not null default 1 check (shift between 1 and 4),
  station text,
  machine text,
  dedicated_machine boolean not null default false,
  hbsag_positive boolean not null default false,
  status text not null default 'active' check (status in ('active','ended')),
  ended_on date,
  end_reason text check (end_reason in ('transplant','transfer','death','recovered','modality','other')),
  notes text,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, patient_id),
  foreign key (patient_id, organization_id) references public.patients(id, organization_id) on delete cascade,
  check (status = 'active' or (ended_on is not null and end_reason is not null)),
  check (ended_on is null or ended_on >= started_on)
);
create index if not exists dialysis_patients_org_idx on public.dialysis_patients (organization_id, status, shift);

create table if not exists public.dialysis_accesses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  dialysis_patient_id uuid not null,
  access_type text not null check (access_type in ('avf','avg','tunneled_cvc','nontunneled_cvc','other')),
  site text,
  placed_on date not null,
  ended_on date,
  end_reason text check (end_reason in ('thrombosis','infection','dysfunction','replaced','other')),
  notes text,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (dialysis_patient_id, organization_id) references public.dialysis_patients(id, organization_id) on delete cascade,
  check (ended_on is null or ended_on >= placed_on)
);
create index if not exists dialysis_accesses_patient_idx on public.dialysis_accesses (dialysis_patient_id, placed_on desc);
-- Μία τρέχουσα προσπέλαση ανά ασθενή: από αυτή βγαίνει η μηνιαία μέτρηση.
create unique index if not exists dialysis_accesses_one_current on public.dialysis_accesses (dialysis_patient_id) where ended_on is null;

create table if not exists public.dialysis_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  dialysis_patient_id uuid not null,
  session_date date not null,
  shift smallint check (shift between 1 and 4),
  station text,
  machine text,
  status text not null check (status in ('done','missed')),
  notes text,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dialysis_patient_id, session_date),
  foreign key (dialysis_patient_id, organization_id) references public.dialysis_patients(id, organization_id) on delete cascade
);
create index if not exists dialysis_sessions_org_date_idx on public.dialysis_sessions (organization_id, session_date);

create table if not exists public.dialysis_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  dialysis_patient_id uuid not null,
  event_date date not null,
  kind text not null check (kind in ('positive_blood_culture','iv_antimicrobial','access_signs')),
  access_type text check (access_type in ('avf','avg','tunneled_cvc','nontunneled_cvc','other')),
  microbiology_result_id uuid,
  organism text,
  antimicrobial text,
  bsi_source text check (bsi_source in ('access','other_site','contamination','uncertain')),
  access_signs text[] not null default '{}' check (access_signs <@ array['pus','redness','swelling']),
  status text not null default 'confirmed' check (status in ('suggested','confirmed','dismissed')),
  notes text,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (dialysis_patient_id, organization_id) references public.dialysis_patients(id, organization_id) on delete cascade,
  foreign key (microbiology_result_id, organization_id) references public.microbiology_results(id, organization_id) on delete set null (microbiology_result_id),
  check (kind <> 'access_signs' or cardinality(access_signs) > 0)
);
create index if not exists dialysis_events_org_date_idx on public.dialysis_events (organization_id, event_date desc);
create unique index if not exists dialysis_events_result_once on public.dialysis_events (microbiology_result_id) where microbiology_result_id is not null;

create table if not exists public.dialysis_census (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  census_date date not null,
  avf integer not null default 0 check (avf >= 0),
  avg integer not null default 0 check (avg >= 0),
  tunneled_cvc integer not null default 0 check (tunneled_cvc >= 0),
  nontunneled_cvc integer not null default 0 check (nontunneled_cvc >= 0),
  other integer not null default 0 check (other >= 0),
  notes text,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, month)
);

comment on table public.dialysis_patients is 'Αιμοκάθαρση: ασθενής στο πρόγραμμα (ημέρες, βάρδια, θέση, μηχάνημα). Χωρίς νοσηλεία.';
comment on table public.dialysis_accesses is 'Αιμοκάθαρση: ιστορικό αγγειακής προσπέλασης· μία τρέχουσα (ended_on κενό) ανά ασθενή.';
comment on table public.dialysis_sessions is 'Αιμοκάθαρση: συνεδρία της ημέρας (Έγινε / Απουσία).';
comment on table public.dialysis_events is 'Αιμοκάθαρση: συμβάντα κατά CDC/NHSN (θετική αιμοκαλλιέργεια, έναρξη ενδοφλέβιου αντιμικροβιακού, σημεία λοίμωξης στην προσπέλαση).';
comment on table public.dialysis_census is 'Αιμοκάθαρση: μηνιαία μέτρηση ασθενών ανά τύπο προσπέλασης (2 πρώτες εργάσιμες του μήνα).';

-- Ποιος άλλαξε τελευταίος και πότε.
create or replace function private.dialysis_touch()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function private.dialysis_touch() from public, anon, authenticated;

do $do$
declare
  t text;
begin
  foreach t in array array['dialysis_patients','dialysis_accesses','dialysis_sessions','dialysis_events','dialysis_census'] loop
    execute format('create or replace trigger trg_%1$s_touch before update on public.%1$I for each row execute function private.dialysis_touch()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_read') then
      execute format($p$create policy %1$s_read on public.%1$I for select to authenticated
        using ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_dialysis_orgs('view'))::uuid[]))$p$, t);
      execute format($p$create policy %1$s_insert on public.%1$I for insert to authenticated
        with check ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_dialysis_orgs('record'))::uuid[]))$p$, t);
      execute format($p$create policy %1$s_update on public.%1$I for update to authenticated
        using ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_dialysis_orgs('record'))::uuid[]))
        with check ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_dialysis_orgs('record'))::uuid[]))$p$, t);
      execute format($p$create policy %1$s_delete on public.%1$I for delete to authenticated
        using ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_dialysis_orgs('manage'))::uuid[]))$p$, t);
      -- Κλείδωμα της ενότητας Αιμοκάθαρση (όπως οι άλλες ενότητες, 20261201200000).
      execute format($p$create policy %1$s_module_gate on public.%1$I as restrictive for all to authenticated
        using ((select (not private.current_user_has_locked_modules())) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs('{dialysis}'::text[]))::uuid[])))
        with check ((select (not private.current_user_has_locked_modules())) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs('{dialysis}'::text[]))::uuid[])))$p$, t);
    end if;
  end loop;
end
$do$;

-- Ο κατάλογος των πινάκων με κλείδωμα ενότητας (private.module_gated_tables) τους περιλαμβάνει.
do $do$
declare
  v_def text;
  v_old text := $o$('kitchen_recalls', array['kitchen']),$o$;
  v_new text := $n$('kitchen_recalls', array['kitchen']),
    -- Αιμοκάθαρση
    ('dialysis_patients', array['dialysis']),
    ('dialysis_accesses', array['dialysis']),
    ('dialysis_sessions', array['dialysis']),
    ('dialysis_events', array['dialysis']),
    ('dialysis_census', array['dialysis']),$n$;
begin
  select pg_get_functiondef('private.module_gated_tables()'::regprocedure) into v_def;
  if position('dialysis_patients' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'module_gated_tables: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;

-- 4. Ασθενής αιμοκάθαρσης χωρίς νοσηλεία --------------------------------------------------------------
-- Η αρχική νοσηλεία παραλείπεται όταν ο ασθενής γράφεται από το πρόγραμμα αιμοκάθαρσης (ρύθμιση της συναλλαγής).
create or replace function public.create_initial_patient_admission()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if coalesce(current_setting('limoxis.skip_initial_admission', true), '') = 'on' then
    return new;
  end if;
  insert into public.patient_admissions (
    organization_id, patient_id, department_id, admission_date,
    discharge_date, status, notes, created_by, case_number
  ) values (
    new.organization_id, new.id, new.department_id, new.admission_date,
    new.discharge_date, new.status, new.notes, auth.uid(), nullif(btrim(coalesce(new.hospital_record_number, '')), '')
  );
  return new;
end;
$function$;

-- Νέος ασθενής στο πρόγραμμα: ασθενής (κωδικός ΑΙΜ-0001, …, στο τμήμα αιμοκάθαρσης), πρόγραμμα και τρέχουσα
-- προσπέλαση, σε μία κίνηση. Ή ένας υπάρχων ασθενής (p_patient_id) μπαίνει στο πρόγραμμα.
create or replace function public.dialysis_register_patient(
  p_organization_id uuid,
  p_department_id uuid,
  p_patient_id uuid,
  p_first_name text,
  p_last_name text,
  p_father_name text,
  p_date_of_birth date,
  p_sex text,
  p_record_number text,
  p_started_on date,
  p_schedule text,
  p_schedule_days smallint[],
  p_shift smallint,
  p_station text,
  p_machine text,
  p_dedicated_machine boolean,
  p_hbsag_positive boolean,
  p_access_type text,
  p_access_site text,
  p_access_placed_on date
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_patient uuid := p_patient_id;
  v_code text;
  v_dialysis uuid;
begin
  if auth.uid() is null or not (public.current_user_is_platform_owner()
      or p_organization_id = any (private.current_user_dialysis_orgs('record'))) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if 'dialysis' = any (private.org_disabled_modules(p_organization_id)) then
    raise exception 'MODULE_LOCKED' using errcode = '42501';
  end if;
  if p_department_id is not null and not exists (
    select 1 from public.departments d where d.id = p_department_id and d.organization_id = p_organization_id) then
    raise exception 'DEPARTMENT_NOT_FOUND' using errcode = '23503';
  end if;
  if v_patient is null then
    if nullif(btrim(coalesce(p_first_name, '')), '') is null or nullif(btrim(coalesce(p_last_name, '')), '') is null then
      raise exception 'PATIENT_NAME_REQUIRED' using errcode = '23514';
    end if;
    perform pg_advisory_xact_lock(hashtext('dialysis_code:' || p_organization_id::text));
    v_code := 'ΑΙΜ-' || lpad((coalesce((select max(substring(p.patient_code from '^ΑΙΜ-([0-9]+)$')::integer)
      from public.patients p where p.organization_id = p_organization_id), 0) + 1)::text, 4, '0');
    perform set_config('limoxis.skip_initial_admission', 'on', true);
    insert into public.patients (organization_id, patient_code, first_name, last_name, father_name, date_of_birth, sex,
      hospital_record_number, department_id, status, created_by)
    values (p_organization_id, v_code, btrim(p_first_name), btrim(p_last_name), nullif(btrim(coalesce(p_father_name, '')), ''),
      p_date_of_birth, nullif(p_sex, ''), nullif(btrim(coalesce(p_record_number, '')), ''), p_department_id, 'active', auth.uid())
    returning id into v_patient;
    perform set_config('limoxis.skip_initial_admission', '', true);
  elsif not exists (select 1 from public.patients p where p.id = v_patient and p.organization_id = p_organization_id) then
    raise exception 'PATIENT_NOT_FOUND' using errcode = '23503';
  end if;
  insert into public.dialysis_patients (organization_id, patient_id, department_id, started_on, schedule, schedule_days,
    shift, station, machine, dedicated_machine, hbsag_positive)
  values (p_organization_id, v_patient, p_department_id, coalesce(p_started_on, current_date), coalesce(p_schedule, 'mwf'),
    coalesce(p_schedule_days, case coalesce(p_schedule, 'mwf') when 'tts' then '{2,4,6}'::smallint[] else '{1,3,5}'::smallint[] end),
    coalesce(p_shift, 1), nullif(btrim(coalesce(p_station, '')), ''), nullif(btrim(coalesce(p_machine, '')), ''),
    coalesce(p_dedicated_machine, false), coalesce(p_hbsag_positive, false))
  returning id into v_dialysis;
  if p_access_type is not null then
    insert into public.dialysis_accesses (organization_id, dialysis_patient_id, access_type, site, placed_on)
    values (p_organization_id, v_dialysis, p_access_type, nullif(btrim(coalesce(p_access_site, '')), ''),
      coalesce(p_access_placed_on, p_started_on, current_date));
  end if;
  return v_dialysis;
end;
$function$;
revoke all on function public.dialysis_register_patient(uuid, uuid, uuid, text, text, text, date, text, text, date, text, smallint[], smallint, text, text, boolean, boolean, text, text, date) from public, anon;
grant execute on function public.dialysis_register_patient(uuid, uuid, uuid, text, text, text, date, text, text, date, text, smallint[], smallint, text, text, boolean, boolean, text, text, date) to authenticated;

-- 5. Θετική αιμοκαλλιέργεια ασθενούς του προγράμματος → πρόταση συμβάντος -----------------------------
create or replace function private.dialysis_suggest_event_from_result()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_sample record;
  v_dialysis record;
begin
  if new.result_status <> 'positive' then return new; end if;
  if tg_op = 'UPDATE' and old.result_status = 'positive' then return new; end if;
  select s.patient_id, s.sample_type, s.collected_at into v_sample
    from public.laboratory_samples s where s.id = new.sample_id and s.organization_id = new.organization_id;
  if v_sample.patient_id is null or v_sample.sample_type <> 'bloodCulture' then return new; end if;
  if 'dialysis' = any (private.org_disabled_modules(new.organization_id)) then return new; end if;
  select dp.id into v_dialysis from public.dialysis_patients dp
   where dp.organization_id = new.organization_id and dp.patient_id = v_sample.patient_id and dp.status = 'active';
  if v_dialysis.id is null then return new; end if;
  insert into public.dialysis_events (organization_id, dialysis_patient_id, event_date, kind, access_type,
    microbiology_result_id, organism, status, created_by, updated_by)
  values (new.organization_id, v_dialysis.id,
    coalesce((v_sample.collected_at at time zone 'Europe/Athens')::date, (now() at time zone 'Europe/Athens')::date),
    'positive_blood_culture',
    (select a.access_type from public.dialysis_accesses a where a.dialysis_patient_id = v_dialysis.id and a.ended_on is null limit 1),
    new.id, new.organism, 'suggested', auth.uid(), auth.uid())
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.dialysis_suggest_event_from_result() from public, anon, authenticated;
create or replace trigger trg_microbiology_results_dialysis_event after insert or update of result_status on public.microbiology_results
  for each row execute function private.dialysis_suggest_event_from_result();
