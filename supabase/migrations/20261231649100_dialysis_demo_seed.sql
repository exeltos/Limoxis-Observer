-- Κέντρο αιμοκάθαρσης ως τύπος οργανισμού και τα δεδομένα του Demo (ιδιοκτήτης, 07–08/12/2026).
-- 1) Ένας οργανισμός με τύπο «Κέντρο αιμοκάθαρσης» παίρνει στη δημιουργία το πακέτο «Κέντρο αιμοκάθαρσης».
-- 2) Το γέμισμα του Demo ακολουθεί το πακέτο: το κέντρο παίρνει ασθενείς αιμοκάθαρσης (χωρίς νοσηλείες, ΜΕΘ, κουζίνα)
--    και τα κοινά (εκπαίδευση, έλεγχοι, ποιότητα, έγγραφα, επιτροπές)· ένα νοσοκομείο με ξεκλείδωτη αιμοκάθαρση
--    παίρνει επιπλέον μια Μονάδα Τεχνητού Νεφρού.

create or replace function private.organization_type_profile()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if new.type::text = 'dialysis_centre' then
    new.operating_profile := 'dialysis';
    new.enabled_modules := null;
  end if;
  return new;
end;
$function$;
create or replace trigger trg_organization_type_profile before insert on public.organizations
  for each row execute function private.organization_type_profile();

-- Ασθενείς αιμοκάθαρσης ενός Demo σε ένα τμήμα: πρόγραμμα, προσπελάσεις, συνεδρίες 14 ημερών, συμβάντα και
-- μηνιαία μέτρηση 3 μηνών. Ντετερμινιστικό: ίδια δεδομένα σε κάθε επαναφορά (σχετικά με τη σημερινή ημέρα).
create or replace function private.demo_seed_dialysis(p_organization_id uuid, p_actor uuid, p_department_id uuid, p_isolation_id uuid, p_count integer)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_org uuid := p_organization_id;
  d0 date := (now() at time zone 'Europe/Athens')::date;
  fm text[] := array['Γιώργος','Νίκος','Δημήτρης','Κώστας','Γιάννης','Παναγιώτης','Βασίλης','Χρήστος','Αντώνης','Σπύρος','Μιχάλης','Θανάσης'];
  ff text[] := array['Μαρία','Ελένη','Κατερίνα','Βασιλική','Σοφία','Αγγελική','Δήμητρα','Ευαγγελία','Ιωάννα','Χριστίνα','Γεωργία','Αναστασία'];
  lm text[] := array['Παπαδόπουλος','Γεωργίου','Νικολάου','Οικονόμου','Αντωνίου','Δημητρίου','Ιωάννου','Κωνσταντίνου','Παπαδάκης','Βασιλείου','Μαυρίδης','Σταθόπουλος'];
  lf text[] := array['Παπαδοπούλου','Γεωργίου','Νικολάου','Οικονόμου','Αντωνίου','Δημητρίου','Ιωάννου','Κωνσταντίνου','Παπαδάκη','Βασιλείου','Μαυρίδου','Σταθοπούλου'];
  bugs text[] := array['Staphylococcus aureus','Staphylococcus epidermidis','Klebsiella pneumoniae','Escherichia coli','Enterococcus faecalis','Pseudomonas aeruginosa'];
  v_start integer;
  g integer;
  v_patient uuid;
  v_dp uuid;
  v_type text;
  v_month date;
  v_census date;
begin
  v_start := coalesce((select max(substring(p.patient_code from '^ΑΙΜ-([0-9]+)$')::integer) from public.patients p where p.organization_id = v_org), 0);
  perform set_config('limoxis.skip_initial_admission', 'on', true);
  for g in 1..p_count loop
    insert into public.patients(organization_id, patient_code, first_name, last_name, father_name, sex, date_of_birth,
      hospital_record_number, department_id, status, created_by)
    values (v_org, 'ΑΙΜ-' || lpad((v_start + g)::text, 4, '0'),
      case when g % 2 = 0 then ff[1 + (g * 5 + g / 6) % 12] else fm[1 + (g * 5 + g / 6) % 12] end,
      case when g % 2 = 0 then lf[1 + (g * 7 + g / 3) % 12] else lm[1 + (g * 7 + g / 3) % 12] end,
      fm[1 + (g * 11 + g / 4) % 12],
      case when g % 2 = 0 then 'female' else 'male' end,
      d0 - ((45 + (g * 37) % 40) * 365 + g * 11),
      'ΑΜ-' || (310000 + g * 173),
      case when g % 24 = 4 and p_isolation_id is not null then p_isolation_id else p_department_id end,
      'active', p_actor)
    returning id into v_patient;

    -- Δύο τελευταίοι: έξοδος από το πρόγραμμα (μεταμόσχευση, θάνατος).
    insert into public.dialysis_patients(organization_id, patient_id, department_id, started_on, schedule, schedule_days, shift,
      station, machine, dedicated_machine, hbsag_positive, status, ended_on, end_reason, created_by, updated_by)
    values (v_org, v_patient,
      case when g % 24 = 4 and p_isolation_id is not null then p_isolation_id else p_department_id end,
      d0 - (40 + (g * 97) % 1700),
      case when g % 2 = 1 then 'mwf' else 'tts' end,
      case when g % 2 = 1 then '{1,3,5}'::smallint[] else '{2,4,6}'::smallint[] end,
      (1 + ((g - 1) / 2) % 3)::smallint,
      (1 + (g - 1) / 6)::text,
      'Μ-' || lpad((1 + (g - 1) % 12)::text, 2, '0'),
      g % 24 = 4, g % 24 = 4,
      case when g > p_count - 2 then 'ended' else 'active' end,
      case when g > p_count - 2 then d0 - (5 + g % 20) end,
      case when g = p_count - 1 then 'transplant' when g = p_count then 'death' end,
      p_actor, p_actor)
    returning id into v_dp;

    -- Προσπέλαση: κυρίως φίστουλα· κάθε 8ος καθετήρας με σήραγγα, κάθε 16ος χωρίς σήραγγα, κάθε 7ος μόσχευμα.
    v_type := case when g % 16 = 5 then 'nontunneled_cvc' when g % 8 = 3 then 'tunneled_cvc' when g % 7 = 6 then 'avg' else 'avf' end;
    if g % 12 = 2 then
      -- Φίστουλα που θρομβώθηκε και καθετήρας μετά.
      insert into public.dialysis_accesses(organization_id, dialysis_patient_id, access_type, site, placed_on, ended_on, end_reason, created_by, updated_by)
      values (v_org, v_dp, 'avf', 'Αριστερό αντιβράχιο', d0 - 700, d0 - 50, 'thrombosis', p_actor, p_actor);
      v_type := 'tunneled_cvc';
      insert into public.dialysis_accesses(organization_id, dialysis_patient_id, access_type, site, placed_on, created_by, updated_by)
      values (v_org, v_dp, v_type, 'Δεξιά έσω σφαγίτιδα', d0 - 49, p_actor, p_actor);
    else
      insert into public.dialysis_accesses(organization_id, dialysis_patient_id, access_type, site, placed_on, created_by, updated_by)
      values (v_org, v_dp, v_type,
        case v_type when 'avf' then 'Αριστερό αντιβράχιο' when 'avg' then 'Αριστερός βραχίονας' when 'nontunneled_cvc' then 'Δεξιά μηριαία' else 'Δεξιά έσω σφαγίτιδα' end,
        d0 - (30 + (g * 61) % 900), p_actor, p_actor);
    end if;

    -- Συνεδρίες των τελευταίων 14 ημερών (σήμερα μόνο η 1η βάρδια)· μία απουσία που και πού.
    insert into public.dialysis_sessions(organization_id, dialysis_patient_id, session_date, shift, station, machine, status, created_by, updated_by)
    select v_org, v_dp, day, (1 + ((g - 1) / 2) % 3)::smallint, (1 + (g - 1) / 6)::text, 'Μ-' || lpad((1 + (g - 1) % 12)::text, 2, '0'),
      case when (g * 7 + (d0 - day)) % 29 = 0 then 'missed' else 'done' end, p_actor, p_actor
    from generate_series(d0 - 14, d0, interval '1 day') s(ts), lateral (select s.ts::date as day) x
    where g <= p_count - 2
      and extract(isodow from day)::integer = any (case when g % 2 = 1 then array[1,3,5] else array[2,4,6] end)
      and (day < d0 or (1 + ((g - 1) / 2) % 3) = 1);

    -- Συμβάντα στους καθετήρες και σε λίγες φίστουλες.
    if v_type in ('tunneled_cvc', 'nontunneled_cvc') then
      insert into public.dialysis_events(organization_id, dialysis_patient_id, event_date, kind, access_type, organism, bsi_source, status, created_by, updated_by)
      values (v_org, v_dp, d0 - (8 + (g * 13) % 70), 'positive_blood_culture', v_type, bugs[1 + g % 6],
        case when g % 5 = 0 then 'other_site' else 'access' end, 'confirmed', p_actor, p_actor);
      insert into public.dialysis_events(organization_id, dialysis_patient_id, event_date, kind, access_type, antimicrobial, status, created_by, updated_by)
      values (v_org, v_dp, d0 - (7 + (g * 13) % 70), 'iv_antimicrobial', v_type, 'Βανκομυκίνη', 'confirmed', p_actor, p_actor);
    end if;
    if g % 9 = 1 then
      insert into public.dialysis_events(organization_id, dialysis_patient_id, event_date, kind, access_type, access_signs, status, created_by, updated_by)
      values (v_org, v_dp, d0 - (10 + g % 60), 'access_signs', v_type, case when g % 2 = 0 then '{redness,swelling}'::text[] else '{redness}'::text[] end, 'confirmed', p_actor, p_actor);
    end if;
    -- Μία πρόσφατη θετική αιμοκαλλιέργεια από το εργαστήριο, για επιβεβαίωση.
    if g = 11 then
      insert into public.dialysis_events(organization_id, dialysis_patient_id, event_date, kind, access_type, organism, status, notes, created_by, updated_by)
      values (v_org, v_dp, d0 - 1, 'positive_blood_culture', v_type, 'Klebsiella pneumoniae', 'suggested', 'Από το Εργαστήριο', p_actor, p_actor);
    end if;
  end loop;
  perform set_config('limoxis.skip_initial_admission', '', true);

  -- Μηνιαία μέτρηση των 3 τελευταίων μηνών, τη 2η εργάσιμη του μήνα, από τις προσπελάσεις εκείνης της ημέρας.
  for g in 0..2 loop
    v_month := (date_trunc('month', d0) - make_interval(months => g))::date;
    select min(day) into v_census from (
      select x.day from generate_series(v_month, v_month + 6, interval '1 day') s(ts), lateral (select s.ts::date as day) x
      where extract(isodow from x.day) <= 5 order by x.day offset 1 limit 1) w;
    continue when v_census > d0;
    insert into public.dialysis_census(organization_id, month, census_date, avf, avg, tunneled_cvc, nontunneled_cvc, other, created_by, updated_by)
    select v_org, v_month, v_census,
      count(*) filter (where a.access_type = 'avf'), count(*) filter (where a.access_type = 'avg'),
      count(*) filter (where a.access_type = 'tunneled_cvc'), count(*) filter (where a.access_type = 'nontunneled_cvc'),
      count(*) filter (where a.access_type = 'other'), p_actor, p_actor
    from public.dialysis_patients dp
    join public.dialysis_accesses a on a.dialysis_patient_id = dp.id and a.placed_on <= v_census and (a.ended_on is null or a.ended_on > v_census)
    where dp.organization_id = v_org and dp.started_on <= v_census and (dp.ended_on is null or dp.ended_on > v_census)
    on conflict (organization_id, month) do nothing;
  end loop;
end;
$function$;

-- Το Demo ενός κέντρου αιμοκάθαρσης: δύο τμήματα (η μονάδα και η αίθουσα απομόνωσης HBsAg), 48 ασθενείς σε
-- 3 βάρδιες και τα κοινά της πλατφόρμας.
create or replace function private.demo_seed_dialysis_centre(p_organization_id uuid, p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_org uuid := p_organization_id;
  v_unit uuid;
  v_isolation uuid;
begin
  insert into public.departments(organization_id, code, name, department_type, is_active, is_dialysis)
  values (v_org, 'ΑΙΜ', 'Μονάδα Αιμοκάθαρσης', 'general', true, true),
         (v_org, 'ΑΠΟΜ', 'Αίθουσα απομόνωσης (HBsAg)', 'general', true, true)
  on conflict (organization_id, name) do nothing;
  select d.id into v_unit from public.departments d where d.organization_id = v_org and d.code = 'ΑΙΜ';
  select d.id into v_isolation from public.departments d where d.organization_id = v_org and d.code = 'ΑΠΟΜ';
  perform private.demo_seed_dialysis(v_org, p_actor, v_unit, v_isolation, 48);
  perform private.demo_seed_hand_hygiene_employees(v_org, p_actor);
  perform private.demo_seed_documents(v_org, p_actor);
  perform private.demo_seed_committees(v_org, p_actor);
  perform private.demo_seed_controls(v_org, p_actor);
  perform private.demo_seed_training(v_org, p_actor);
  perform private.demo_seed_prevention(v_org, p_actor);
  perform private.demo_seed_people_training(v_org, p_actor);
  perform private.demo_seed_people_employees(v_org, p_actor);
  perform private.demo_seed_governance(v_org, p_actor);
  perform private.demo_seed_quality(v_org, p_actor);
  perform private.demo_seed_quality_governance(v_org, p_actor);
  return jsonb_build_object(
    'ok', true,
    'kind', 'dialysis',
    'departments', (select count(*) from public.departments x where x.organization_id = v_org),
    'patients', (select count(*) from public.patients x where x.organization_id = v_org),
    'dialysisPatients', (select count(*) from public.dialysis_patients x where x.organization_id = v_org),
    'dialysisSessions', (select count(*) from public.dialysis_sessions x where x.organization_id = v_org),
    'dialysisEvents', (select count(*) from public.dialysis_events x where x.organization_id = v_org),
    'surveillanceCases', 0,
    'employees', (select count(*) from public.employees x where x.organization_id = v_org),
    'documents', (select count(*) from public.controlled_documents x where x.organization_id = v_org),
    'controls', (select count(*) from public.control_definitions x where x.organization_id = v_org),
    'trainingPrograms', (select count(*) from public.training_programs x where x.organization_id = v_org)
  );
end;
$function$;

-- Ένα νοσοκομείο με ξεκλείδωτη αιμοκάθαρση: η Μονάδα Τεχνητού Νεφρού με 24 ασθενείς.
create or replace function private.demo_seed_dialysis_unit(p_organization_id uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_unit uuid;
begin
  if 'dialysis' = any (private.org_disabled_modules(p_organization_id)) then return; end if;
  insert into public.departments(organization_id, code, name, department_type, is_active, is_dialysis)
  values (p_organization_id, 'ΜΤΝ', 'Μονάδα Τεχνητού Νεφρού', 'general', true, true)
  on conflict (organization_id, name) do nothing;
  select d.id into v_unit from public.departments d where d.organization_id = p_organization_id and d.code = 'ΜΤΝ';
  perform private.demo_seed_dialysis(p_organization_id, p_actor, v_unit, null, 24);
end;
$function$;

-- Το γέμισμα του Demo ακολουθεί το πακέτο του οργανισμού.
create or replace function private.demo_seed_data(p_organization_id uuid, p_actor uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_org uuid := p_organization_id;
begin
  if p_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.organizations o where o.id = v_org and o.is_demo) then
    raise exception 'Only Demo organizations can be filled with Demo data' using errcode = '42501';
  end if;
  perform set_config('limoxis.test_reset', 'on', true);
  -- Κέντρο αιμοκάθαρσης: χωρίς νοσηλείες, ΜΕΘ και κουζίνα (20261231649100).
  if (select o.operating_profile from public.organizations o where o.id = v_org) = 'dialysis' then
    return private.demo_seed_dialysis_centre(v_org, p_actor);
  end if;
  perform private.demo_seed_departments_patients(v_org, p_actor);
  perform private.demo_seed_surveillance(v_org, p_actor);
  perform private.demo_seed_laboratory(v_org, p_actor);
  perform private.demo_seed_microbiology(v_org, p_actor);
  perform private.demo_seed_susceptibility(v_org, p_actor);
  perform private.demo_seed_hand_hygiene_employees(v_org, p_actor);
  perform private.demo_seed_patient_days(v_org, p_actor);
  perform private.demo_seed_incidents(v_org, p_actor);
  perform private.demo_seed_capa(v_org, p_actor);
  perform private.demo_seed_documents(v_org, p_actor);
  perform private.demo_seed_committees(v_org, p_actor);
  perform private.demo_seed_controls(v_org, p_actor);
  perform private.demo_seed_training(v_org, p_actor);
  perform private.demo_seed_pharmacy(v_org, p_actor);
  perform private.demo_seed_occupational_health(v_org, p_actor);
  perform private.demo_seed_prevention(v_org, p_actor);
  -- Full, coherent data in every screen (20261018120000).
  perform private.demo_seed_clinical(v_org, p_actor);
  perform private.demo_seed_current_month(v_org, p_actor);
  perform private.demo_seed_quality(v_org, p_actor);
  perform private.demo_seed_people_clinical_scales(v_org, p_actor);
  perform private.demo_seed_people_training(v_org, p_actor);
  perform private.demo_seed_people_employees(v_org, p_actor);
  perform private.demo_seed_people_occupational_health(v_org, p_actor);
  perform private.demo_seed_governance(v_org, p_actor);
  -- The kitchen (HACCP), 20261123110200.
  perform private.demo_seed_kitchen(v_org, p_actor);
  -- Οι ενότητες που ήταν άδειες στα Demo (20261231350000–20261231390000).
  -- Τα μητρώα πρώτα: προσθέτουν τα τμήματα Μαιευτικής, Τοκετών, ΤΕΠ και
  -- Ενδοσκοπικού, ώστε οι βάρδιες να βρουν όλα τα τμήματα.
  perform private.demo_seed_registers(v_org, p_actor);
  perform private.demo_seed_rosters_regulations(v_org, p_actor);
  perform private.demo_seed_interviews(v_org, p_actor);
  perform private.demo_seed_quality_resources(v_org, p_actor);
  perform private.demo_seed_quality_governance(v_org, p_actor);
  -- Η Μονάδα Τεχνητού Νεφρού, όταν η αιμοκάθαρση είναι ξεκλείδωτη (20261231649100).
  perform private.demo_seed_dialysis_unit(v_org, p_actor);
  return jsonb_build_object(
    'ok', true,
    'departments', (select count(*) from public.departments x where x.organization_id = v_org),
    'patients', (select count(*) from public.patients x where x.organization_id = v_org),
    'surveillanceCases', (select count(*) from public.surveillance_cases x where x.organization_id = v_org),
    'laboratorySamples', (select count(*) from public.laboratory_samples x where x.organization_id = v_org),
    'microbiologyResults', (select count(*) from public.microbiology_results x where x.organization_id = v_org),
    'handHygieneSessions', (select count(*) from public.hand_hygiene_sessions x where x.organization_id = v_org),
    'employees', (select count(*) from public.employees x where x.organization_id = v_org),
    'incidents', (select count(*) from public.quality_incidents x where x.organization_id = v_org),
    'capa', (select count(*) from public.quality_capa_actions x where x.organization_id = v_org),
    'documents', (select count(*) from public.controlled_documents x where x.organization_id = v_org),
    'committees', (select count(*) from public.committees x where x.organization_id = v_org),
    'controls', (select count(*) from public.control_definitions x where x.organization_id = v_org),
    'controlExecutions', (select count(*) from public.control_executions x where x.organization_id = v_org),
    'trainingPrograms', (select count(*) from public.training_programs x where x.organization_id = v_org),
    'trainingAssignments', (select count(*) from public.training_assignments x where x.organization_id = v_org),
    'antibioticDispensing', (select count(*) from public.antibiotic_dispensing_periods x where x.organization_id = v_org),
    'vaccinations', (select count(*) from public.employee_vaccinations x where x.organization_id = v_org),
    'occupationalVisits', (select count(*) from public.occupational_health_visits x where x.organization_id = v_org),
    'exposures', (select count(*) from public.occupational_exposure_incidents x where x.organization_id = v_org),
    'wasteRecords', (select count(*) from public.waste_measurements x where x.organization_id = v_org),
    'antisepticRecords', (select count(*) from public.antiseptic_consumption_periods x where x.organization_id = v_org),
    'bundleAudits', (select count(*) from public.prevention_bundle_assessments x where x.organization_id = v_org),
    'kitchenReceipts', (select count(*) from public.kitchen_receipts x where x.organization_id = v_org),
    'rosters', (select count(*) from public.department_rosters x where x.organization_id = v_org),
    'regulations', (select count(*) from public.regulations x where x.organization_id = v_org),
    'registers', (select count(*) from public.department_registers x where x.organization_id = v_org),
    'candidates', (select count(*) from public.hr_candidates x where x.organization_id = v_org),
    'suppliers', (select count(*) from public.quality_suppliers x where x.organization_id = v_org),
    'equipment', (select count(*) from public.quality_equipment x where x.organization_id = v_org),
    'departmentMeetings', (select count(*) from public.quality_department_meetings x where x.organization_id = v_org),
    'objectives', (select count(*) from public.quality_objectives x where x.organization_id = v_org),
    'dialysisPatients', (select count(*) from public.dialysis_patients x where x.organization_id = v_org)
  );
end;
$function$;

revoke all on function private.organization_type_profile() from public, anon, authenticated;
revoke all on function private.demo_seed_dialysis(uuid, uuid, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function private.demo_seed_dialysis_centre(uuid, uuid) from public, anon, authenticated;
revoke all on function private.demo_seed_dialysis_unit(uuid, uuid) from public, anon, authenticated;
