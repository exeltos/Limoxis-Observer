-- Τα δεδομένα των Demo της βάσης όσο πλούσια όσο το demo του φυλλομετρητή (ιδιοκτήτης, 09/12/2026, κατηγορία 3, σημείο 11).
-- Ισχύουν για τα νέα Demo και μετά την «Επαναφορά δεδομένων»· τα υπάρχοντα Demo δεν ξαναγεμίζουν εδώ.
-- 1) Αιμοκάθαρση: 12 μήνες μηνιαίας μέτρησης και συνεδριών, τρεις ασθενείς που βγήκαν από το πρόγραμμα (μεταφορά,
--    μεταμόσχευση, θάνατος), συμβάντα σε όλο το έτος (και επιμόλυνση που απορρίφθηκε)· κωδικοί αντί για ονόματα.
-- 2) Κουζίνα: 25 προϊόντα, σχέδιο ανάκλησης, 12 εβδομάδες ιστορικού (παραγγελίες, παραλαβές, παραγωγή με υπογραφή),
--    παραγγελίες της εβδομάδας (πλήρης, μερική, σε σύνταξη, ακυρωμένη), μία κλειστή και μία ανοιχτή ανάκληση με
--    δεσμευμένη παρτίδα· ρόλοι αντί για ονόματα («Μάγειρας Α», «Σεφ», «Υπεύθυνος κουζίνας»).
-- 3) Νομοθεσία του νοσοκομείου (συμμόρφωση στα κείμενα της πλατφόρμας) και η δική του Βιβλιοθήκη.
-- 4) Κάρτες τσέπης: αποτελέσματα τεστ υπαλλήλων με πιστοποιητικά.
-- Οι νέες βοηθητικές συναρτήσεις δεν είναι SECURITY DEFINER: καλούνται μόνο από το private.demo_seed_data.

-- 1. Αιμοκάθαρση -----------------------------------------------------------------------------------------
create or replace function private.demo_seed_dialysis(p_organization_id uuid, p_actor uuid, p_department_id uuid, p_isolation_id uuid, p_count integer)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_org uuid := p_organization_id;
  d0 date := (now() at time zone 'Europe/Athens')::date;
  bugs text[] := array['Staphylococcus aureus','Staphylococcus epidermidis','Klebsiella pneumoniae','Escherichia coli','Enterococcus faecalis','Pseudomonas aeruginosa'];
  v_start integer;
  g integer;
  v_patient uuid;
  v_dp uuid;
  v_type text;
  v_code text;
  v_dept uuid;
  v_started date;
  v_ended date;
  v_reason text;
  v_shift smallint;
  v_days smallint[];
  v_station text;
  v_machine text;
  v_cvc_from date;
  v_month date;
  v_census date;
begin
  v_start := coalesce((select max(substring(p.patient_code from '^ΑΙΜ-([0-9]+)$')::integer) from public.patients p where p.organization_id = v_org), 0);
  perform set_config('limoxis.skip_initial_admission', 'on', true);
  for g in 1..p_count loop
    v_code := 'ΑΙΜ-' || lpad((v_start + g)::text, 4, '0');
    v_dept := case when g % 24 = 4 and p_isolation_id is not null then p_isolation_id else p_department_id end;
    -- Οι τρεις τελευταίοι βγήκαν από το πρόγραμμα μέσα στο έτος: μεταφορά, μεταμόσχευση, θάνατος.
    v_ended := case when g = p_count - 2 then d0 - 200 when g = p_count - 1 then d0 - 110 when g = p_count then d0 - 35 end;
    v_reason := case when g = p_count - 2 then 'transfer' when g = p_count - 1 then 'transplant' when g = p_count then 'death' end;
    v_started := case when v_ended is not null then d0 - (600 + g * 5) else d0 - (40 + (g * 97) % 1700) end;
    v_shift := (1 + ((g - 1) / 2) % 3)::smallint;
    v_days := case when g % 2 = 1 then '{1,3,5}'::smallint[] else '{2,4,6}'::smallint[] end;
    v_station := (1 + (g - 1) / 6)::text;
    v_machine := 'Μ-' || lpad((1 + (g - 1) % 12)::text, 2, '0');

    -- Κωδικός στη θέση του ονόματος: «Ασθενής ΑΙΜ-0007».
    insert into public.patients(organization_id, patient_code, first_name, last_name, sex, date_of_birth,
      hospital_record_number, department_id, status, created_by)
    values (v_org, v_code, v_code, 'Ασθενής',
      case when g % 2 = 0 then 'female' else 'male' end,
      d0 - ((45 + (g * 37) % 40) * 365 + g * 11),
      'ΑΜ-' || (310000 + g * 173), v_dept,
      case v_reason when 'death' then 'deceased' when 'transfer' then 'transferred' else 'active' end, p_actor)
    returning id into v_patient;

    insert into public.dialysis_patients(organization_id, patient_id, department_id, started_on, schedule, schedule_days, shift,
      station, machine, dedicated_machine, hbsag_positive, status, ended_on, end_reason, created_by, updated_by)
    values (v_org, v_patient, v_dept, v_started,
      case when g % 2 = 1 then 'mwf' else 'tts' end, v_days, v_shift, v_station, v_machine,
      g % 24 = 4, g % 24 = 4,
      case when v_ended is null then 'active' else 'ended' end, v_ended, v_reason,
      p_actor, p_actor)
    returning id into v_dp;

    -- Προσπέλαση: κυρίως φίστουλα· κάθε 8ος καθετήρας με σήραγγα, κάθε 16ος χωρίς σήραγγα, κάθε 7ος μόσχευμα.
    v_type := case when g % 16 = 5 then 'nontunneled_cvc' when g % 8 = 3 then 'tunneled_cvc' when g % 7 = 6 then 'avg' else 'avf' end;
    v_cvc_from := null;
    if g % 12 = 2 then
      -- Φίστουλα που θρομβώθηκε και καθετήρας με σήραγγα μετά.
      insert into public.dialysis_accesses(organization_id, dialysis_patient_id, access_type, site, placed_on, ended_on, end_reason, created_by, updated_by)
      values (v_org, v_dp, 'avf', 'Αριστερό αντιβράχιο', v_started - 60, d0 - 50, 'thrombosis', p_actor, p_actor);
      v_type := 'tunneled_cvc';
      v_cvc_from := d0 - 49;
      insert into public.dialysis_accesses(organization_id, dialysis_patient_id, access_type, site, placed_on, created_by, updated_by)
      values (v_org, v_dp, v_type, 'Δεξιά έσω σφαγίτιδα', v_cvc_from, p_actor, p_actor);
    elsif v_type = 'nontunneled_cvc' then
      -- Φίστουλα που δυσλειτούργησε και προσωρινός καθετήρας χωρίς σήραγγα.
      insert into public.dialysis_accesses(organization_id, dialysis_patient_id, access_type, site, placed_on, ended_on, end_reason, created_by, updated_by)
      values (v_org, v_dp, 'avf', 'Αριστερό αντιβράχιο', v_started - 60, d0 - 10, 'dysfunction', p_actor, p_actor);
      v_cvc_from := d0 - 9;
      insert into public.dialysis_accesses(organization_id, dialysis_patient_id, access_type, site, placed_on, created_by, updated_by)
      values (v_org, v_dp, v_type, 'Δεξιά μηριαία', v_cvc_from, p_actor, p_actor);
    else
      if v_type = 'tunneled_cvc' then v_cvc_from := v_started; end if;
      insert into public.dialysis_accesses(organization_id, dialysis_patient_id, access_type, site, placed_on, created_by, updated_by)
      values (v_org, v_dp, v_type,
        case v_type when 'avf' then 'Αριστερό αντιβράχιο' when 'avg' then 'Αριστερός βραχίονας' else 'Δεξιά έσω σφαγίτιδα' end,
        case when v_type in ('avf', 'avg') then v_started - 60 else v_started end, p_actor, p_actor);
    end if;

    -- Συνεδρίες των τελευταίων 12 μηνών (ή από την έναρξη ως την έξοδο)· σήμερα μόνο η 1η βάρδια· μια απουσία που και πού.
    insert into public.dialysis_sessions(organization_id, dialysis_patient_id, session_date, shift, station, machine, status, created_by, updated_by)
    select v_org, v_dp, x.day, v_shift, v_station, v_machine,
      case when (g * 7 + (d0 - x.day)) % 29 = 0 then 'missed' else 'done' end, p_actor, p_actor
    from generate_series(greatest(v_started, d0 - 364), coalesce(v_ended - 1, d0), interval '1 day') s(ts), lateral (select s.ts::date as day) x
    where extract(isodow from x.day)::smallint = any (v_days)
      and (x.day < d0 or v_shift = 1);

    -- Συμβάντα σε όλο το έτος, μόνο όσο ο ασθενής ήταν στο πρόγραμμα.
    insert into public.dialysis_events(organization_id, dialysis_patient_id, event_date, kind, access_type, organism, antimicrobial, bsi_source, access_signs, status, notes, created_by, updated_by)
    select v_org, v_dp, e.d, e.kind, e.access, e.organism, e.anti, e.src, e.signs, e.status, e.notes, p_actor, p_actor
    from (values
      -- Καθετήρας: πρόσφατη βακτηριαιμία και βανκομυκίνη την επόμενη ημέρα.
      (case when v_cvc_from is not null then greatest(v_cvc_from + 1, d0 - (8 + (g * 13) % 70)) end, 'positive_blood_culture', v_type, bugs[1 + g % 6], null::text,
        case when g % 5 = 0 then 'other_site' else 'access' end, '{}'::text[], 'confirmed', null::text),
      (case when v_cvc_from is not null then greatest(v_cvc_from + 2, d0 - (7 + (g * 13) % 70)) end, 'iv_antimicrobial', v_type, null, 'Βανκομυκίνη', null, '{}', 'confirmed', null),
      -- Παλαιότερο επεισόδιο στους μόνιμους καθετήρες.
      (case when v_type = 'tunneled_cvc' and g % 12 <> 2 then d0 - (120 + (g * 29) % 220) end, 'positive_blood_culture', v_type, bugs[1 + (g + 2) % 6], null, 'access', '{}', 'confirmed', null),
      (case when v_type = 'tunneled_cvc' and g % 12 <> 2 then d0 - (119 + (g * 29) % 220) end, 'iv_antimicrobial', v_type, null, 'Βανκομυκίνη', null, '{}', 'confirmed', null),
      -- Σημεία λοίμωξης στην προσπέλαση (φίστουλα ή μόσχευμα) και κεφαζολίνη.
      (case when g % 9 = 1 then d0 - (10 + (g * 23) % 330) end, 'access_signs', v_type, null, null, null,
        case when g % 2 = 0 then '{redness,swelling}'::text[] else '{redness}'::text[] end, 'confirmed', null),
      (case when g % 9 = 1 then d0 - (10 + (g * 23) % 330) end, 'iv_antimicrobial', v_type, null, 'Κεφαζολίνη', null, '{}', 'confirmed', null),
      -- Βακτηριαιμία από άλλη εστία (ουρολοίμωξη) σε ασθενείς με φίστουλα.
      (case when g % 10 = 7 then d0 - (30 + (g * 17) % 300) end, 'positive_blood_culture', v_type, case when g % 20 = 7 then 'Escherichia coli' else 'Klebsiella pneumoniae' end, null,
        'other_site', '{}', 'confirmed', 'Ουρολοίμωξη'),
      (case when g % 10 = 7 then d0 - (30 + (g * 17) % 300) end, 'iv_antimicrobial', v_type, null, 'Κεφτριαξόνη', null, '{}', 'confirmed', null),
      -- Επιμόλυνση: θετική μία από δύο φιάλες, το συμβάν απορρίφθηκε.
      (case when g % 11 = 4 then d0 - (15 + (g * 19) % 300) end, 'positive_blood_culture', v_type, 'Staphylococcus epidermidis', null,
        'contamination', '{}', 'dismissed', 'Θετική μία από δύο φιάλες· επιμόλυνση.'),
      -- Μία πρόσφατη θετική αιμοκαλλιέργεια από το Εργαστήριο, για επιβεβαίωση.
      (case when g = 11 then d0 - 1 end, 'positive_blood_culture', v_type, 'Klebsiella pneumoniae', null, null, '{}', 'suggested', 'Από το Εργαστήριο')
    ) as e(d, kind, access, organism, anti, src, signs, status, notes)
    where e.d is not null and e.d between v_started and coalesce(v_ended, d0);
  end loop;
  perform set_config('limoxis.skip_initial_admission', '', true);

  -- Μηνιαία μέτρηση των 12 τελευταίων μηνών, τη 2η εργάσιμη του μήνα, από τις προσπελάσεις εκείνης της ημέρας.
  for g in 0..11 loop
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

-- 2. Κουζίνα ---------------------------------------------------------------------------------------------
-- Ο κατάλογος (25 προϊόντα), τα μενού, οι ρυθμίσεις με το σχέδιο ανάκλησης, οι παραλαβές και οι ημέρες της εβδομάδας.
create or replace function private.demo_seed_kitchen_base(p_organization_id uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare
  v_org uuid := p_organization_id;
  d0 date := (now() at time zone 'Europe/Athens')::date;
  v_cook text := 'Μάγειρας Α';
  v_chef text := 'Σεφ';
  v_manager text := 'Υπεύθυνος κουζίνας';
  v_meat text := 'Κρεατεμπορική Θεσσαλίας Α.Ε.';
  v_dairy text := 'Γαλακτοκομικά Κάμπου Α.Ε.';
  v_fruit text := 'Οπωροπωλείο Θεσσαλίας Ο.Ε.';
  v_menus text[] := array[
    E'Μεσημεριανό\nΚοτόπουλο λεμονάτο με πατάτες\nΣαλάτα εποχής\n\nΒραδινό\nΡύζι με λαχανικά\nΓιαούρτι',
    E'Μεσημεριανό\nΜοσχάρι κοκκινιστό με κριθαράκι\nΣαλάτα λάχανο-καρότο\n\nΒραδινό\nΚοτόσουπα\nΦρούτο',
    E'Μεσημεριανό\nΨάρι φιλέτο φούρνου με λαχανικά\nΣαλάτα εποχής\n\nΒραδινό\nΜακαρόνια με σάλτσα ντομάτας\nΓιαούρτι',
    E'Μεσημεριανό\nΚεφτεδάκια κοτόπουλο με πουρέ\nΣαλάτα εποχής\n\nΒραδινό\nΧορτόσουπα\nΦρούτο',
    E'Μεσημεριανό\nΧοιρινή μπριζόλα σχάρας με ρύζι\nΣαλάτα λάχανο\n\nΒραδινό\nΟμελέτα με λαχανικά\nΓιαούρτι',
    E'Μεσημεριανό\nΚοτόπουλο φούρνου με πατάτες\nΣαλάτα εποχής\n\nΒραδινό\nΦακές σούπα\nΦρούτο',
    E'Μεσημεριανό\nΜοσχάρι λεμονάτο με πουρέ\nΣαλάτα εποχής\n\nΒραδινό\nΚοτόσουπα\nΓιαούρτι'];
  i integer;
begin
  if not exists (select 1 from public.organizations o where o.id = v_org and o.is_demo) then
    raise exception 'Only Demo organizations get the Demo kitchen' using errcode = '42501';
  end if;
  -- A refill starts from an empty kitchen (the Demo's own rows only).
  delete from public.kitchen_material_usage where organization_id = v_org;
  delete from public.kitchen_thermal_processes where organization_id = v_org;
  delete from public.kitchen_pureeing where organization_id = v_org;
  delete from public.kitchen_defrosting where organization_id = v_org;
  delete from public.kitchen_stock_writeoffs where organization_id = v_org;
  delete from public.kitchen_receipts where organization_id = v_org;
  delete from public.kitchen_productions where organization_id = v_org;
  delete from public.kitchen_menus where organization_id = v_org;
  delete from public.kitchen_products where organization_id = v_org;
  perform private.kitchen_seed_defaults(v_org);
  -- Το σχέδιο ανάκλησης: υπεύθυνοι, ομάδα και επαφές· τα βήματα και τα κριτήρια μένουν τα προτεινόμενα.
  update public.kitchen_settings set haccp_last_review_on = d0 - 340,
    haccp_team = v_manager || ', Υπεύθυνος Ποιότητας, Νοσηλευτής/τρια Επιτήρησης Λοιμώξεων',
    recall_lead = v_manager, recall_deputy = v_chef,
    recall_team = 'Υπεύθυνος Ποιότητας, Νοσηλευτής/τρια Επιτήρησης Λοιμώξεων, Αποθηκάριος',
    recall_contacts = jsonb_build_array(
      jsonb_build_object('role', 'ΕΦΕΤ (Περιφερειακή Διεύθυνση)', 'name', '', 'phone', '2410 000100', 'email', 'efet-region@example.org'),
      jsonb_build_object('role', 'Διοίκηση', 'name', 'Διοικητής', 'phone', '2410 000101', 'email', ''),
      jsonb_build_object('role', 'Επιτροπή Λοιμώξεων', 'name', 'Πρόεδρος ΕΝΛ', 'phone', '2410 000102', 'email', ''),
      jsonb_build_object('role', 'Γραφείο Ποιότητας', 'name', 'Υπεύθυνος Ποιότητας', 'phone', '2410 000103', 'email', ''))
  where organization_id = v_org;

  insert into public.kitchen_products (organization_id, name, category, storage, unit, low_stock_quantity, source)
  values (v_org, 'Στήθος κοτόπουλο φιλέτο', 'poultry', 'chilled', 'kg', 15, 'demo'), (v_org, 'Μπούτι κοτόπουλο κατεψυγμένο', 'poultry', 'frozen', 'kg', 10, 'demo'),
    (v_org, 'Κιμάς μόσχου', 'meat', 'chilled', 'kg', 5, 'demo'), (v_org, 'Χοιρινή μπριζόλα', 'meat', 'chilled', 'kg', null, 'demo'),
    (v_org, 'Φιλέτο γλώσσας κατεψυγμένο', 'fish', 'frozen', 'kg', null, 'demo'), (v_org, 'Γάλα φρέσκο', 'dairy', 'chilled', 'l', 10, 'demo'),
    (v_org, 'Γιαούρτι αγελάδος', 'dairy', 'chilled', 'pcs', 40, 'demo'), (v_org, 'Ντομάτες', 'vegetables', 'ambient', 'kg', null, 'demo'),
    (v_org, 'Μήλα', 'fruit', 'ambient', 'kg', null, 'demo'), (v_org, 'Πατάτες', 'vegetables', 'ambient', 'kg', null, 'demo'),
    (v_org, 'Αυγά', 'eggs', 'chilled', 'pcs', 60, 'demo'), (v_org, 'Τυρί φέτα', 'dairy', 'chilled', 'kg', 3, 'demo'),
    (v_org, 'Ρύζι γλασέ', 'dry', 'ambient', 'kg', 10, 'demo'), (v_org, 'Κριθαράκι', 'dry', 'ambient', 'kg', 5, 'demo'),
    (v_org, 'Μακαρόνια', 'dry', 'ambient', 'kg', 10, 'demo'), (v_org, 'Φακές', 'dry', 'ambient', 'kg', 5, 'demo'),
    (v_org, 'Αλεύρι', 'dry', 'ambient', 'kg', null, 'demo'), (v_org, 'Ελαιόλαδο', 'other', 'ambient', 'l', 10, 'demo'),
    (v_org, 'Ψωμί τοστ', 'bakery', 'ambient', 'pcs', 20, 'demo'), (v_org, 'Κολοκυθάκια', 'vegetables', 'ambient', 'kg', null, 'demo'),
    (v_org, 'Καρότα', 'vegetables', 'ambient', 'kg', null, 'demo'), (v_org, 'Λάχανο', 'vegetables', 'ambient', 'kg', null, 'demo'),
    (v_org, 'Πορτοκάλια', 'fruit', 'ambient', 'kg', null, 'demo'), (v_org, 'Μπανάνες', 'fruit', 'ambient', 'kg', null, 'demo'),
    (v_org, 'Χυμός πορτοκάλι', 'beverages', 'chilled', 'l', 10, 'demo');

  for i in 1..7 loop
    insert into public.kitchen_menus (organization_id, name, weekday, menu_text, source)
    -- The i-th menu is the one cooked i − 7 days from today, so the week's records match their menus.
    values (v_org, (array['Δευτέρα','Τρίτη','Τετάρτη','Πέμπτη','Παρασκευή','Σάββατο','Κυριακή'])[extract(isodow from d0 + i - 7)::integer],
      extract(isodow from d0 + i - 7)::integer, v_menus[i], 'demo');
  end loop;

  perform private.demo_seed_kitchen_receipts(v_org, d0, v_cook, v_chef, v_meat, v_dairy, v_fruit);
  perform private.demo_seed_kitchen_days(v_org, d0, v_chef, v_manager);
end;
$function$;

-- Raw materials used and the batch withdrawn (the roles in place of names).
create or replace function private.demo_seed_kitchen_records(p_organization_id uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare
  v_org uuid := p_organization_id;
  d0 date := (now() at time zone 'Europe/Athens')::date;
  v_cook text := 'Μάγειρας Α';
  v_chef text := 'Σεφ';
  v_manager text := 'Υπεύθυνος κουζίνας';
begin
  -- Raw materials from the batches: (day, receipt, position, quantity, dish)
  insert into public.kitchen_material_usage (organization_id, production_id, receipt_item_id, product_id, product_name, lot_label, dish_name, used_on, quantity, unit, recorded_by_name, source)
  select v_org, p.id, i.id, i.product_id, i.product_name, i.batch_code, x.dish, d0 + x.off, x.qty, i.unit, v_cook, 'demo'
  from (values (-6, 'PAR-0001', 0, 6::numeric, 'Κοτόπουλο λεμονάτο'), (-6, 'PAR-0002', 0, 4, 'Ρυζόγαλο'), (-5, 'PAR-0001', 1, 5, 'Μοσχάρι κοκκινιστό με κριθαράκι'), (-5, 'PAR-0001', 0, 5, 'Κοτόσουπα'),
    (-4, 'PAR-0003', 1, 6, 'Ψάρι φιλέτο φούρνου'), (-4, 'PAR-0002', 0, 6, 'Πουρές'), (-3, 'PAR-0001', 0, 7, 'Κεφτεδάκια κοτόπουλο'), (-3, 'PAR-0004', 2, 12, 'Πουρές'),
    (-2, 'PAR-0005', 0, 9, 'Χοιρινή μπριζόλα σχάρας'), (-2, 'PAR-0004', 0, 6, 'Σαλάτα εποχής'), (-1, 'PAR-0003', 0, 12, 'Κοτόπουλο φούρνου με πατάτες'), (-1, 'PAR-0004', 2, 15, 'Κοτόπουλο φούρνου με πατάτες'),
    (-1, 'PAR-0002', 0, 8, 'Ρυζόγαλο'), (0, 'PAR-0005', 1, 10, 'Μοσχάρι λεμονάτο με πουρέ'), (0, 'PAR-0004', 2, 8, 'Πουρές'), (0, 'PAR-0006', 0, 6, 'Γιαούρτι')
  ) as x(off, code, pos, qty, dish)
  join public.kitchen_receipts k on k.organization_id = v_org and k.code = x.code
  join public.kitchen_receipt_items i on i.receipt_id = k.id and i.position = x.pos
  join public.kitchen_productions p on p.organization_id = v_org and p.production_date = d0 + x.off;

  insert into public.kitchen_stock_writeoffs (organization_id, receipt_item_id, written_off_on, quantity, reason, notes, recorded_by_name)
  select v_org, i.id, d0 - 2, 1, 'expired', 'Το υπόλοιπο έληξε· απορρίφθηκε.', v_chef
  from public.kitchen_receipts k join public.kitchen_receipt_items i on i.receipt_id = k.id and i.position = 1 where k.organization_id = v_org and k.code = 'PAR-0001';

  perform private.demo_seed_kitchen_records2(v_org, d0, v_cook, v_manager);
end;
$function$;

-- The two recall drills, with the kitchen manager's role in place of a name.
create or replace function private.demo_seed_kitchen_recall_drills(v_org uuid)
returns void language plpgsql set search_path = ''
as $function$
declare
  d0 date := (now() at time zone 'Europe/Athens')::date;
  v_manager text := 'Υπεύθυνος κουζίνας';
  v_item record; v_used numeric := 0; v_written numeric := 0; v_stock numeric; v_days integer := 0; v_meals integer := 0; v_portions integer := 0;
begin
  insert into public.kitchen_recall_drills (organization_id, code, drill_date, started_at, finished_at, scenario, trigger_text, dish_name, target_minutes, elapsed_minutes,
    received_quantity, used_quantity, stock_quantity, written_off_quantity, quantity_unit, accounted_percent, batches_count, affected_days, affected_meals, affected_portions,
    traced_within_target, trace_snapshot, notified, actions, result, lessons, conducted_by_name, status)
  values (v_org, 'ANK-0001', d0 - 220, (d0 - 220 + time '09:00') at time zone 'Europe/Athens', (d0 - 220 + time '13:50') at time zone 'Europe/Athens', 'dish',
    'Κρούσμα γαστρεντερίτιδας σε δύο ασθενείς μετά το βραδινό· έλεγχος του ρυζόγαλου.', 'Ρυζόγαλο', 240, 290,
    0, 0, 0, 0, null, null, 0, 0, 0, 0, false,
    jsonb_build_object('batches', '[]'::jsonb, 'uses', '[]'::jsonb, 'writeoffs', '[]'::jsonb, 'backward', '[]'::jsonb, 'untraced', 0, 'unit', '', 'received', 0, 'used', 0, 'inStock', 0,
      'writtenOff', 0, 'accounted', 0, 'percent', null, 'balanced', false, 'affectedDays', 0, 'affectedMeals', 0, 'affectedPortions', 0, 'stockCounts', '{}'::jsonb),
    'Υπεύθυνος Ποιότητας, Επιτροπή Λοιμώξεων, προμηθευτής γάλακτος.', 'Αναζητήθηκαν οι παρτίδες γάλακτος· δεν βρέθηκαν οι μερίδες της πολτώδους δίαιτας στο πλάνο.', 'fail',
    'Το πλάνο γευμάτων να γράφει πάντα τις μερίδες ανά δίαιτα· οι καταναλώσεις να καταχωρίζονται με την παρτίδα την ίδια ώρα.', v_manager, 'completed');

  select i.id, i.product_id, i.product_name, i.quantity, i.unit into v_item
  from public.kitchen_receipt_items i where i.organization_id = v_org and i.batch_code = 'L2410-118' order by i.created_at limit 1;
  if v_item.id is not null then
    select coalesce(sum(u.quantity), 0), count(distinct u.production_id) into v_used, v_days from public.kitchen_material_usage u where u.organization_id = v_org and u.receipt_item_id = v_item.id;
    select coalesce(sum(w.quantity), 0) into v_written from public.kitchen_stock_writeoffs w where w.organization_id = v_org and w.receipt_item_id = v_item.id;
    select count(distinct m.id), coalesce(sum(m.portions), 0) into v_meals, v_portions
    from public.kitchen_material_usage u join public.kitchen_production_meals m on m.production_id = u.production_id and m.organization_id = u.organization_id
    where u.organization_id = v_org and u.receipt_item_id = v_item.id and u.dish_name is not null
      and (lower(m.dish) like '%' || lower(u.dish_name) || '%' or lower(u.dish_name) like '%' || lower(m.dish) || '%');
  end if;
  v_stock := greatest(coalesce(v_item.quantity, 20) - v_used - v_written, 0);
  insert into public.kitchen_recall_drills (organization_id, code, drill_date, started_at, finished_at, scenario, trigger_text, receipt_item_id, product_id, product_name, target_minutes,
    elapsed_minutes, received_quantity, used_quantity, stock_quantity, written_off_quantity, quantity_unit, accounted_percent, batches_count, affected_days, affected_meals, affected_portions,
    traced_within_target, trace_snapshot, notified, actions, result, lessons, conducted_by_name, status)
  values (v_org, 'ANK-0002', d0 - 2, (d0 - 2 + time '10:00') at time zone 'Europe/Athens', (d0 - 2 + time '11:35') at time zone 'Europe/Athens', 'supplier_lot',
    'Ειδοποίηση προμηθευτή για μολυσμένη παρτίδα (Salmonella) στο στήθος κοτόπουλο L2410-118.', v_item.id, v_item.product_id, coalesce(v_item.product_name, 'Στήθος κοτόπουλο φιλέτο'), 240,
    95, coalesce(v_item.quantity, 20), v_used, v_stock, v_written, case when v_item.unit in ('kg', 'pcs', 'l') then v_item.unit else 'kg' end,
    case when coalesce(v_item.quantity, 20) > 0 then round((v_used + v_stock + v_written) * 100 / coalesce(v_item.quantity, 20), 1) end,
    case when v_item.id is null then 0 else 1 end, v_days, v_meals, v_portions, true,
    jsonb_build_object('stockCounts', case when v_item.id is null then '{}'::jsonb else jsonb_build_object(v_item.id::text, v_stock::text) end),
    'Υπεύθυνος Ποιότητας, Διοίκηση, Ομάδα Πρόληψης Λοιμώξεων, προμηθευτής (Κρεατεμπορική Θεσσαλίας).',
    'Το υπόλοιπο απομονώθηκε στον θάλαμο ψύξης με σήμανση «ΔΕΣΜΕΥΜΕΝΟ»· βρέθηκαν οι ημέρες και τα γεύματα που σερβιρίστηκε.', 'pass',
    'Η ιχνηλάτηση ολοκληρώθηκε εντός στόχου· να προστεθεί στη διαδικασία το τηλέφωνο του προμηθευτή εκτός ωραρίου.', v_manager, 'completed');
end;
$function$;

-- 12 εβδομάδες ιστορικού πριν από την εβδομάδα: κάθε εβδομάδα μία παραγγελία με την παραλαβή της (και μία κατεψυγμένη
-- κάθε 4η εβδομάδα), δύο ημέρες παραγωγής με υπογραφή που καταναλώνουν τις παρτίδες, οι θερμοκρασίες και η πολτοποίηση.
create or replace function private.demo_seed_kitchen_history(v_org uuid, d0 date, v_cook text, v_chef text, v_manager text)
returns void language plpgsql set search_path = ''
as $function$
declare
  v_meat text := 'Κρεατεμπορική Θεσσαλίας Α.Ε.';
  v_dairy text := 'Γαλακτοκομικά Κάμπου Α.Ε.';
  v_fruit text := 'Οπωροπωλείο Θεσσαλίας Ο.Ε.';
  w integer;
  n integer;
  part integer;
  v_monday date;
  v_day date;
  v_kind integer;
  v_supplier text;
  v_class text;
  v_vehicle boolean;
  v_order uuid;
  v_receipt uuid;
  v_frozen uuid;
  v_production uuid;
  v_lunch text;
  v_out integer := 0;
  v_short boolean;
begin
  for w in reverse 12..1 loop
    n := 13 - w;
    v_monday := date_trunc('week', d0)::date - 7 * (w + 1);
    v_kind := w % 3;
    v_supplier := (array[v_meat, v_dairy, v_fruit])[1 + v_kind];
    v_class := case when v_kind = 2 then 'ambient' else 'chilled' end;
    v_vehicle := w % 9 = 4 and v_class = 'chilled';

    insert into public.kitchen_orders (organization_id, code, ordered_on, supplier_name, status, sent_via, sent_at, sent_by_name, expected_on, source)
    values (v_org, 'PRG-' || lpad(n::text, 4, '0'), v_monday - 3, v_supplier, 'sent', case when w % 2 = 0 then 'email' else 'phone' end,
      (v_monday - 3 + time '10:20') at time zone 'Europe/Athens', v_manager, v_monday, 'demo')
    returning id into v_order;
    insert into public.kitchen_order_items (organization_id, order_id, position, product_id, product_name, quantity, unit)
    select v_org, v_order, x.pos, p.id, p.name, x.qty, case when p.unit in ('kg', 'pcs', 'l') then p.unit else 'kg' end
    from (values (0, 0, 'Στήθος κοτόπουλο φιλέτο', 18::numeric), (0, 1, 'Κιμάς μόσχου', 6), (1, 0, 'Γάλα φρέσκο', 30), (1, 1, 'Γιαούρτι αγελάδος', 50),
      (2, 0, 'Πατάτες', 35), (2, 1, 'Ντομάτες', 12)) as x(kind, pos, product, qty)
    join public.kitchen_products p on p.organization_id = v_org and p.name = x.product
    where x.kind = v_kind;

    insert into public.kitchen_receipts (organization_id, code, supplier_name, received_on, received_time, order_reference, order_id, receiver_name,
      temperature_check, packaging_check, expiry_check, vehicle_check, coding_check, temperature_class, measured_temperature, accepted, status, quality_notes, corrective_action, source)
    values (v_org, 'PAR-' || to_char(v_monday, 'YYYY') || '-' || lpad(n::text, 3, '0'), v_supplier, v_monday, ('0' || (6 + w % 3) || ':' || (array['10','35','50'])[1 + w % 3])::time,
      'PRG-' || lpad(n::text, 4, '0'), v_order, case when w % 2 = 1 then v_chef else v_cook end,
      'compliant', 'compliant', 'compliant', case when v_vehicle then 'noncompliant' else 'compliant' end, 'compliant', v_class,
      case when v_class = 'chilled' then case when v_vehicle then 5 else 3 + v_kind end end, true, 'completed',
      case when v_vehicle then 'Το ψυγείο του οχήματος έδειχνε 8 °C· τα προϊόντα μετρήθηκαν εντός ορίων.' end,
      case when v_vehicle then 'Ενημερώθηκε ο προμηθευτής και ζητήθηκε έλεγχος του οχήματος.' end, 'demo')
    returning id into v_receipt;
    insert into public.kitchen_receipt_items (organization_id, receipt_id, position, product_id, product_name, batch_code, expiry_on, quantity, unit, storage, temperature, accepted)
    select v_org, v_receipt, x.pos, p.id, p.name, case when x.exp is null then null else 'H' || lpad(n::text, 2, '0') || '-' || (x.pos + 1) end,
      case when x.exp is null then null else v_monday + x.exp end, x.qty, p.unit, p.storage, x.temp, true
    from (values (0, 0, 'Στήθος κοτόπουλο φιλέτο', 18::numeric, 6, 3::numeric), (0, 1, 'Κιμάς μόσχου', 6, 4, 2.5), (1, 0, 'Γάλα φρέσκο', 30, 6, 4), (1, 1, 'Γιαούρτι αγελάδος', 50, 18, 4),
      (2, 0, 'Πατάτες', 35, null, null), (2, 1, 'Ντομάτες', 12, null, null)) as x(kind, pos, product, qty, exp, temp)
    join public.kitchen_products p on p.organization_id = v_org and p.name = x.product
    where x.kind = v_kind;

    -- Κάθε 4η εβδομάδα μια κατεψυγμένη παραλαβή (φιλέτο γλώσσας), που αποψύχεται στο ψυγείο.
    v_frozen := null;
    if w % 4 = 1 then
      insert into public.kitchen_receipts (organization_id, code, supplier_name, received_on, received_time, order_reference, receiver_name,
        temperature_check, packaging_check, expiry_check, vehicle_check, coding_check, temperature_class, measured_temperature, accepted, status, source)
      values (v_org, 'PAR-' || to_char(v_monday, 'YYYY') || '-' || lpad(n::text, 3, '0') || 'F', v_meat, v_monday + 1, time '08:15', null, v_chef,
        'compliant', 'compliant', 'compliant', 'compliant', 'compliant', 'frozen', -19, true, 'completed', 'demo')
      returning id into v_receipt;
      insert into public.kitchen_receipt_items (organization_id, receipt_id, position, product_id, product_name, batch_code, expiry_on, quantity, unit, storage, temperature, accepted)
      select v_org, v_receipt, 0, p.id, p.name, 'FS-H' || lpad(n::text, 2, '0'), v_monday + 181, 10, p.unit, p.storage, -19, true
      from public.kitchen_products p where p.organization_id = v_org and p.name = 'Φιλέτο γλώσσας κατεψυγμένο'
      returning id into v_frozen;
      insert into public.kitchen_defrosting (organization_id, receipt_item_id, product_id, product_name, quantity, unit, method, started_at, start_temp, ended_at, end_temp,
        verified_at, verified_by_name, recorded_by_name, source)
      select v_org, i.id, i.product_id, i.product_name, i.quantity, 'kg', 'refrigerator', (v_monday + 2 + time '20:00') at time zone 'Europe/Athens', -18,
        (v_monday + 3 + time '08:00') at time zone 'Europe/Athens', -1, (v_monday + 3 + time '09:00') at time zone 'Europe/Athens', v_manager, v_cook, 'demo'
      from public.kitchen_receipt_items i where i.id = v_frozen;
    end if;

    -- Δύο ημέρες παραγωγής, Δευτέρα και Πέμπτη, με υπογραφή· η καθεμία χρησιμοποιεί τις μισές παρτίδες της εβδομάδας.
    for part in 1..2 loop
      v_day := v_monday + (part - 1) * 3;
      v_production := null;
      insert into public.kitchen_productions (organization_id, production_date, menu_id, menu_text, disinfection_vegetables, disinfection_fruit, disinfection_agent,
        disinfection_concentration_ppm, disinfection_minutes, recorded_by_name, source, verified_at, verified_by_name, verification_notes)
      select v_org, v_day, m.id, m.menu_text, true, true, 'Διάλυμα χλωρίου', 100, 5, v_chef, 'demo',
        (v_day + time '15:30') at time zone 'Europe/Athens', v_manager, 'Όλες οι καταγραφές πλήρεις.'
      from public.kitchen_menus m where m.organization_id = v_org and m.weekday = extract(isodow from v_day)::integer
      order by m.created_at limit 1
      returning id, split_part(menu_text, E'\n', 2) into v_production, v_lunch;
      continue when v_production is null;
      insert into public.kitchen_production_meals (organization_id, production_id, position, meal, diet, dish, portions)
      select v_org, p.id, x.pos, x.meal, x.diet, x.dish, x.portions
      from public.kitchen_productions p
      cross join lateral (values
        (0, 'lunch', 'normal', split_part(p.menu_text, E'\n', 2), 110 + (w * 7 + part * 3) % 20), (1, 'lunch', 'diabetic', split_part(p.menu_text, E'\n', 2) || ' (χωρίς σάλτσα)', 14 + (w + part) % 8),
        (2, 'lunch', 'puree', split_part(p.menu_text, E'\n', 2) || ' (πολτός)', 6 + (w * 3 + part) % 5), (3, 'dinner', 'normal', split_part(p.menu_text, E'\n', 6), 100 + (w * 5 + part) % 20)) as x(pos, meal, diet, dish, portions)
      where p.id = v_production and length(btrim(x.dish)) > 0;

      insert into public.kitchen_material_usage (organization_id, production_id, receipt_item_id, product_id, product_name, lot_label, dish_name, used_on, quantity, unit, recorded_by_name, source)
      select v_org, v_production, i.id, i.product_id, i.product_name, i.batch_code, v_lunch, v_day,
        case when part = 1 then ceil(i.quantity / 2) else i.quantity - ceil(i.quantity / 2) end, i.unit, v_cook, 'demo'
      from public.kitchen_receipt_items i join public.kitchen_receipts k on k.id = i.receipt_id
      where k.organization_id = v_org and k.code = 'PAR-' || to_char(v_monday, 'YYYY') || '-' || lpad(n::text, 3, '0');
      if part = 2 and v_frozen is not null then
        insert into public.kitchen_material_usage (organization_id, production_id, receipt_item_id, product_id, product_name, lot_label, dish_name, used_on, quantity, unit, recorded_by_name, source)
        select v_org, v_production, i.id, i.product_id, i.product_name, i.batch_code, 'Ψάρι φιλέτο φούρνου', v_day, i.quantity, i.unit, v_cook, 'demo'
        from public.kitchen_receipt_items i where i.id = v_frozen;
      end if;

      -- Περίπου μία μέτρηση στις δώδεκα βγαίνει χαμηλή και το μαγείρεμα συνεχίζεται ως το όριο.
      v_out := v_out + 1;
      v_short := v_out % 12 = 7;
      insert into public.kitchen_thermal_processes (organization_id, production_id, process_date, process_time, dish_name, cooking_temp, corrective_action, recorded_by_name, source)
      values (v_org, v_production, v_day, time '12:05', v_lunch, case when v_short then 71 else 78 + (w * 5 + part * 7) % 14 end,
        case when v_short then 'Το μαγείρεμα συνεχίστηκε ως τους 82 °C και ξαναμετρήθηκε πριν τη διανομή.' end, v_cook, 'demo');
      if part = 2 then
        insert into public.kitchen_thermal_processes (organization_id, production_id, process_date, process_time, dish_name, cooking_temp, chill_temp, chill_minutes, recorded_by_name, source)
        values (v_org, v_production, v_day, time '13:40', v_lunch || ' (για την επόμενη ημέρα)', 80 + w % 10, 4 + w % 5, 70 + (w * 9) % 40, v_cook, 'demo');
      end if;
      insert into public.kitchen_pureeing (organization_id, production_id, pureed_on, method, product_name, visual_check, blade_check, recorded_by_name, source)
      values (v_org, v_production, v_day, case when (w + part) % 3 = 0 then 'sieving' else 'pureeing' end, v_lunch, true, true, v_cook, 'demo');
    end loop;
  end loop;
end;
$function$;

-- Οι παραγγελίες της εβδομάδας, οι προμηθευτές των προϊόντων και οι ανακλήσεις. Τρέχει μετά τους προμηθευτές της
-- Ποιότητας (demo_seed_quality_resources), ώστε να δεθούν οι παραγγελίες και οι παραλαβές με τον προμηθευτή τους.
create or replace function private.demo_seed_kitchen_extras(p_organization_id uuid, p_actor uuid)
returns void language plpgsql set search_path = ''
as $function$
declare
  v_org uuid := p_organization_id;
  d0 date := (now() at time zone 'Europe/Athens')::date;
  v_cook text := 'Μάγειρας Α';
  v_chef text := 'Σεφ';
  v_manager text := 'Υπεύθυνος κουζίνας';
  v_meat text := 'Κρεατεμπορική Θεσσαλίας Α.Ε.';
  v_dairy text := 'Γαλακτοκομικά Κάμπου Α.Ε.';
  v_fruit text := 'Οπωροπωλείο Θεσσαλίας Ο.Ε.';
  v_order uuid;
  v_item record;
  v_days integer;
  v_meals integer;
  v_portions integer;
begin
  if not exists (select 1 from public.organizations o where o.id = v_org and o.is_demo) then
    raise exception 'Only Demo organizations get the Demo kitchen' using errcode = '42501';
  end if;
  -- Μόνο σε Demo με την κουζίνα του Demo και χωρίς παραγγελίες ακόμη.
  if not exists (select 1 from public.kitchen_receipts r where r.organization_id = v_org and r.code = 'PAR-0007')
     or exists (select 1 from public.kitchen_orders o where o.organization_id = v_org) then
    return;
  end if;

  perform private.demo_seed_kitchen_history(v_org, d0, v_cook, v_chef, v_manager);

  -- Οι παραγγελίες της εβδομάδας: μία παραλήφθηκε όλη (PAR-0005), μία μερικώς (PAR-0006 έφερε το γάλα, όχι τα
  -- γιαούρτια), μία σε σύνταξη και μία ακυρωμένη.
  insert into public.kitchen_orders (organization_id, code, ordered_on, supplier_name, status, sent_via, sent_at, sent_by_name, expected_on, notes, source)
  values (v_org, 'PRG-0013', d0 - 3, v_meat, 'sent', 'email', (d0 - 3 + time '10:20') at time zone 'Europe/Athens', v_manager, d0 - 2, null, 'demo')
  returning id into v_order;
  insert into public.kitchen_order_items (organization_id, order_id, position, product_id, product_name, quantity, unit)
  select v_org, v_order, x.pos, p.id, p.name, x.qty, p.unit
  from (values (0, 'Χοιρινή μπριζόλα', 14::numeric), (1, 'Στήθος κοτόπουλο φιλέτο', 18)) as x(pos, product, qty)
  join public.kitchen_products p on p.organization_id = v_org and p.name = x.product;
  update public.kitchen_receipts set order_id = v_order, order_reference = 'PRG-0013' where organization_id = v_org and code = 'PAR-0005';

  insert into public.kitchen_orders (organization_id, code, ordered_on, supplier_name, status, sent_via, sent_at, sent_by_name, expected_on, notes, source)
  values (v_org, 'PRG-0014', d0 - 2, v_dairy, 'sent', 'phone', (d0 - 2 + time '12:05') at time zone 'Europe/Athens', v_manager, d0 - 1, null, 'demo')
  returning id into v_order;
  insert into public.kitchen_order_items (organization_id, order_id, position, product_id, product_name, quantity, unit)
  select v_org, v_order, x.pos, p.id, p.name, x.qty, p.unit
  from (values (0, 'Γάλα φρέσκο', 30::numeric), (1, 'Γιαούρτι αγελάδος', 40)) as x(pos, product, qty)
  join public.kitchen_products p on p.organization_id = v_org and p.name = x.product;
  update public.kitchen_receipts set order_id = v_order, order_reference = 'PRG-0014' where organization_id = v_org and code = 'PAR-0006';

  insert into public.kitchen_orders (organization_id, code, ordered_on, supplier_name, status, expected_on, notes, source)
  values (v_org, 'PRG-0015', d0, v_fruit, 'draft', d0 + 1, 'Για την επόμενη παραλαβή.', 'demo')
  returning id into v_order;
  insert into public.kitchen_order_items (organization_id, order_id, position, product_id, product_name, quantity, unit)
  select v_org, v_order, x.pos, p.id, p.name, x.qty, p.unit
  from (values (0, 'Ντομάτες', 15::numeric), (1, 'Πατάτες', 40), (2, 'Κολοκυθάκια', 8)) as x(pos, product, qty)
  join public.kitchen_products p on p.organization_id = v_org and p.name = x.product;

  insert into public.kitchen_orders (organization_id, code, ordered_on, supplier_name, status, sent_via, sent_at, sent_by_name, expected_on, notes, source)
  values (v_org, 'PRG-0016', d0 - 4, v_meat, 'cancelled', 'phone', (d0 - 4 + time '09:40') at time zone 'Europe/Athens', v_manager, d0 - 3,
    'Ακυρώθηκε: ο προμηθευτής δεν είχε φιλέτο γλώσσας αυτή την εβδομάδα.', 'demo')
  returning id into v_order;
  insert into public.kitchen_order_items (organization_id, order_id, position, product_id, product_name, quantity, unit)
  select v_org, v_order, 0, p.id, p.name, 12, p.unit
  from public.kitchen_products p where p.organization_id = v_org and p.name = 'Φιλέτο γλώσσας κατεψυγμένο';

  -- Ο προμηθευτής κάθε προϊόντος, παραγγελίας και παραλαβής, από τους προμηθευτές της Ποιότητας.
  update public.kitchen_products p set supplier_id = s.id
  from public.quality_suppliers s
  where p.organization_id = v_org and s.organization_id = v_org and p.supplier_id is null
    and s.name = case when p.category in ('meat', 'poultry', 'fish') then v_meat when p.category in ('dairy', 'eggs') then v_dairy
                      when p.category in ('vegetables', 'fruit') then v_fruit end;
  update public.kitchen_orders o set supplier_id = s.id
  from public.quality_suppliers s where o.organization_id = v_org and s.organization_id = v_org and s.name = o.supplier_name and o.supplier_id is null;
  update public.kitchen_receipts r set supplier_id = s.id
  from public.quality_suppliers s where r.organization_id = v_org and s.organization_id = v_org and s.name = r.supplier_name and r.supplier_id is null;

  -- Κλειστή ανάκληση: ο προμηθευτής ανακάλεσε μια παρτίδα κιμά (Salmonella) που είχε ήδη χρησιμοποιηθεί όλη.
  select i.id, i.product_id, i.product_name, i.batch_code into v_item
  from public.kitchen_receipt_items i join public.kitchen_receipts k on k.id = i.receipt_id
  where k.organization_id = v_org and i.product_name = 'Κιμάς μόσχου' and k.code like 'PAR-____-0%' order by k.received_on desc limit 1;
  if v_item.id is not null then
    select count(distinct u.production_id) into v_days from public.kitchen_material_usage u where u.organization_id = v_org and u.receipt_item_id = v_item.id;
    select count(distinct m.id), coalesce(sum(m.portions), 0) into v_meals, v_portions
    from public.kitchen_material_usage u join public.kitchen_production_meals m on m.production_id = u.production_id and m.organization_id = u.organization_id
    where u.organization_id = v_org and u.receipt_item_id = v_item.id and m.meal = 'lunch';
    insert into public.kitchen_recalls (organization_id, code, opened_at, closed_at, scenario, receipt_item_id, product_id, product_name, source, reason, hazard, lead_name,
      notifications, log, stock_quantity, quantity_unit, batches_count, affected_days, affected_meals, affected_portions, outcome, outcome_notes, lessons, status)
    values (v_org, 'ANA-0001', (d0 - 3 + time '09:15') at time zone 'Europe/Athens', (d0 - 3 + time '15:40') at time zone 'Europe/Athens', 'supplier_lot',
      v_item.id, v_item.product_id, v_item.product_name, 'supplier',
      'Ο προμηθευτής ανακαλεί την παρτίδα ' || v_item.batch_code || ': θετική σε Salmonella στον έλεγχο του εργοστασίου.', 'Salmonella spp.', v_manager,
      jsonb_build_array(
        jsonb_build_object('key', 'supplier', 'label', 'Προμηθευτής', 'at', to_char((d0 - 3 + time '09:20') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'byName', v_manager, 'note', ''),
        jsonb_build_object('key', 'c0', 'label', 'ΕΦΕΤ (Περιφερειακή Διεύθυνση)', 'at', to_char((d0 - 3 + time '09:30') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'byName', v_manager, 'note', ''),
        jsonb_build_object('key', 'c1', 'label', 'Διοίκηση · Διοικητής', 'at', to_char((d0 - 3 + time '09:45') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'byName', v_manager, 'note', ''),
        jsonb_build_object('key', 'c2', 'label', 'Επιτροπή Λοιμώξεων · Πρόεδρος ΕΝΛ', 'at', to_char((d0 - 3 + time '10:05') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'byName', v_manager, 'note', ''),
        jsonb_build_object('key', 'c3', 'label', 'Γραφείο Ποιότητας · Υπεύθυνος Ποιότητας', 'at', '', 'byName', '', 'note', '')),
      jsonb_build_array(
        jsonb_build_object('at', to_char((d0 - 3 + time '09:25') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'text', 'Η ιχνηλάτηση δείχνει ότι η παρτίδα χρησιμοποιήθηκε όλη σε δύο ημέρες παραγωγής.', 'byName', v_manager),
        jsonb_build_object('at', to_char((d0 - 3 + time '10:30') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'text', 'Η Επιτροπή Λοιμώξεων ενημέρωσε τα τμήματα για παρακολούθηση γαστρεντερικών συμπτωμάτων 72 ωρών.', 'byName', v_manager),
        jsonb_build_object('at', to_char((d0 - 3 + time '15:30') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'text', 'Ο ΕΦΕΤ ενημερώθηκε γραπτά με την «Ενημέρωση για ανάκληση τροφίμου».', 'byName', v_manager)),
      0, 'kg', 1, v_days, v_meals, v_portions, 'other',
      'Η παρτίδα είχε χρησιμοποιηθεί όλη. Η Επιτροπή Λοιμώξεων ενημέρωσε τα τμήματα να προσέχουν γαστρεντερικά συμπτώματα για 72 ώρες· κανένα κρούσμα.',
      'Η ιχνηλάτηση βρήκε αμέσως τις ημέρες και τα γεύματα. Να ζητάμε από τον προμηθευτή ενημέρωση και εκτός ωραρίου.', 'closed');
  end if;

  -- Ανοιχτή ανάκληση: η σημερινή παρτίδα κοτόπουλου L2410-140 είναι δεσμευμένη (KITCHEN_BATCH_HELD) ως την απάντηση
  -- του προμηθευτή· δεν έχει χρησιμοποιηθεί.
  select i.id, i.product_id, i.product_name, i.batch_code, i.quantity into v_item
  from public.kitchen_receipt_items i join public.kitchen_receipts k on k.id = i.receipt_id
  where k.organization_id = v_org and k.code = 'PAR-0007' and i.batch_code = 'L2410-140' limit 1;
  if v_item.id is not null then
    insert into public.kitchen_recalls (organization_id, code, opened_at, scenario, receipt_item_id, product_id, product_name, held_item_ids, source, reason, hazard, lead_name,
      notifications, log, stock_quantity, quantity_unit, batches_count, affected_days, affected_meals, affected_portions, status)
    values (v_org, 'ANA-0002', (d0 + time '08:40') at time zone 'Europe/Athens', 'supplier_lot', v_item.id, v_item.product_id, v_item.product_name, array[v_item.id], 'supplier',
      'Ο προμηθευτής ανακαλεί προληπτικά την παρτίδα ' || v_item.batch_code || ': πιθανή επιμόλυνση με Listeria στη γραμμή συσκευασίας.', 'Listeria monocytogenes', v_manager,
      jsonb_build_array(
        jsonb_build_object('key', 'supplier', 'label', 'Προμηθευτής', 'at', to_char((d0 + time '08:50') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'byName', v_manager, 'note', 'Επιβεβαίωσε την ανάκληση· θα παραλάβει την παρτίδα.'),
        jsonb_build_object('key', 'c0', 'label', 'ΕΦΕΤ (Περιφερειακή Διεύθυνση)', 'at', '', 'byName', '', 'note', ''),
        jsonb_build_object('key', 'c1', 'label', 'Διοίκηση · Διοικητής', 'at', to_char((d0 + time '09:05') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'byName', v_manager, 'note', ''),
        jsonb_build_object('key', 'c2', 'label', 'Επιτροπή Λοιμώξεων · Πρόεδρος ΕΝΛ', 'at', to_char((d0 + time '09:10') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'byName', v_manager, 'note', ''),
        jsonb_build_object('key', 'c3', 'label', 'Γραφείο Ποιότητας · Υπεύθυνος Ποιότητας', 'at', '', 'byName', '', 'note', '')),
      jsonb_build_array(
        jsonb_build_object('at', to_char((d0 + time '08:45') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'text', 'Η ιχνηλάτηση δείχνει ότι η παρτίδα δεν έχει χρησιμοποιηθεί.', 'byName', v_manager),
        jsonb_build_object('at', to_char((d0 + time '08:55') at time zone 'Europe/Athens', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'text', 'Η παρτίδα απομονώθηκε στον θάλαμο ψύξης με σήμανση «ΔΕΣΜΕΥΜΕΝΟ».', 'byName', v_chef)),
      v_item.quantity, 'kg', 1, 0, 0, 0, 'open');
  end if;
end;
$function$;

-- 3. Νομοθεσία και Βιβλιοθήκη του νοσοκομείου --------------------------------------------------------------
-- Η συμμόρφωση του νοσοκομείου στα κείμενα της πλατφόρμας (legislation_texts) και οι δικοί του σύνδεσμοι της Βιβλιοθήκης.
-- Ένα κέντρο αιμοκάθαρσης δεν παίρνει τα κείμενα των τροφίμων.
create or replace function private.demo_seed_legislation_library(p_organization_id uuid, p_actor uuid)
returns void language plpgsql set search_path = ''
as $function$
declare
  v_org uuid := p_organization_id;
  d0 date := (now() at time zone 'Europe/Athens')::date;
  v_centre boolean := (select o.operating_profile = 'dialysis' from public.organizations o where o.id = p_organization_id);
begin
  if not exists (select 1 from public.organizations o where o.id = v_org and o.is_demo) then
    raise exception 'Only Demo organizations get Demo data' using errcode = '42501';
  end if;
  -- (κείμενο, υπεύθυνος, επόμενη ανασκόπηση σε ημέρες, απαίτηση «μερικώς», απαίτηση «δεν συμμορφώνεται», σημείωση, τρόφιμα)
  insert into public.organization_legislation (organization_id, text_id, applicable, accepted_version, responsible, compliance, next_review_on, reviewed_at, reviewed_by)
  select v_org, t.id, true, t.version, x.responsible,
    coalesce((select jsonb_object_agg(r.value ->> 'id', jsonb_build_object(
        'status', case when r.ord = x.partial_at then 'partial' when r.ord = x.non_at then 'non_compliant' else 'compliant' end,
        'evidence', case when r.ord = 1 and x.partial_at <> 1 then 'Τεκμήριο στο αρχείο του Γραφείου Ποιότητας' else '' end,
        'note', case when r.ord in (x.partial_at, x.non_at) then x.note else '' end,
        'checkedOn', to_char(d0 - 40, 'YYYY-MM-DD')))
      from jsonb_array_elements(t.requirements) with ordinality as r(value, ord)), '{}'::jsonb),
    d0 + x.review, (d0 - 40 + time '10:00') at time zone 'Europe/Athens', p_actor
  from (values
    ('LEG-001', 'Υπεύθυνος Ποιότητας', 200, 3, 0, 'Ο χώρος προσωρινής αποθήκευσης δεν έχει ακόμη ψύξη.', false),
    ('LEG-002', 'Ομάδα Πρόληψης Λοιμώξεων', 90, 4, 0, 'Η επιτήρηση καλύπτει ακόμη όχι όλα τα τμήματα.', false),
    ('LEG-003', 'Τεχνική Υπηρεσία', 60, 2, 0, 'Λείπουν δύο μετρήσεις Legionella του εξαμήνου.', false),
    ('LEG-005', 'Τεχνικός Ασφαλείας', 240, 4, 0, 'Δύο ατυχήματα αναγγέλθηκαν με καθυστέρηση.', false),
    ('LEG-006', 'Υπεύθυνος Προστασίας Δεδομένων', 300, 0, 3, 'Η εκτίμηση αντικτύπου για το νέο σύστημα δεν έχει γίνει.', false),
    ('LEG-007', 'Βιοϊατρική Τεχνολογία', 150, 1, 0, 'Το αρχείο εμφυτευμάτων δεν έχει παντού τον κωδικό UDI.', false),
    ('LEG-008', 'Υπεύθυνος Ποιότητας', -12, 3, 0, 'Η τελευταία ανασκόπηση από τη Διοίκηση έγινε πριν από 14 μήνες.', false),
    ('LEG-004', 'Υπεύθυνος κουζίνας', 120, 0, 0, '', true),
    ('LEG-009', 'Υπεύθυνος κουζίνας', 160, 0, 0, '', true),
    ('LEG-018', 'Υπεύθυνος κουζίνας', 90, 0, 2, 'Δύο πιστοποιητικά υγείας έληξαν.', true)
  ) as x(code, responsible, review, partial_at, non_at, note, food)
  join public.legislation_texts t on t.code = x.code
  where not (x.food and coalesce(v_centre, false))
  on conflict (organization_id, text_id) do nothing;

  -- Οι δικοί του σύνδεσμοι (παραδείγματα διευθύνσεων του ενδοδικτύου).
  insert into public.library_items (organization_id, kind, link_group, name, abbreviation, organisation, url, description_el, description_en, tags, language, is_proposed, status, sort_order, created_by, created_at, updated_at)
  select v_org, x.kind, 'hospital', x.name, x.abbr, x.org, x.url, x.el, x.en, x.tags, x.lang, false, 'published', x.sort, p_actor, now() - make_interval(days => x.days), now() - make_interval(days => x.days)
  from (values
    ('link', 'Πρωτόκολλα ΜΕΘ του νοσοκομείου', 'ΠΡΩ', null::text, 'https://intranet.example.org/icu-protocols', 'Τα εσωτερικά πρωτόκολλα της ΜΕΘ: καθετήρες, απομόνωση, εμπειρική αγωγή.', 'The ICU''s internal protocols: catheters, isolation, empirical treatment.', '{internal}'::text[], 'el', 10, 9),
    ('clinical_guide', 'Οι 5 στιγμές της υγιεινής των χεριών', 'WHO', 'WHO', 'https://www.who.int/campaigns/world-hand-hygiene-day', 'Η αφίσα του WHO «My 5 Moments for Hand Hygiene» για τους θαλάμους.', 'The WHO poster «My 5 Moments for Hand Hygiene» for the wards.', '{hand_hygiene}', 'en', 10, 4),
    ('link', 'Εμπειρική αντιμικροβιακή αγωγή του νοσοκομείου', 'ΕΑΑ', null, 'https://intranet.example.org/empirical-therapy', 'Ο οδηγός εμπειρικής αγωγής ανά λοίμωξη, με τα τοπικά ποσοστά αντοχής του έτους.', 'The empirical treatment guide by infection, with this year’s local resistance rates.', '{stewardship,treatment,internal}', 'el', 13, 2),
    ('link', 'Δέσμη μέτρων για τους κεντρικούς φλεβικούς καθετήρες', 'ΚΑΘ', null, 'https://intranet.example.org/clabsi-bundle', 'Η δέσμη τοποθέτησης και συντήρησης με τη λίστα ελέγχου του θαλάμου.', 'The insertion and maintenance bundle with the bedside checklist.', '{catheters,ipc,internal}', 'el', 14, 21),
    ('link', 'Οδηγός απομόνωσης και προφύλαξης επαφής', 'ΑΠΟ', null, 'https://intranet.example.org/isolation', 'Ποιος ασθενής χρειάζεται απομόνωση, πού και για πόσο, με τις κάρτες της πόρτας.', 'Which patient needs isolation, where and for how long, with the door cards.', '{isolation,mdro,internal}', 'el', 15, 35),
    ('link', 'Καθαρισμός και απολύμανση χώρων: πρόγραμμα ανά ζώνη κινδύνου', 'ΚΑΘ', null, 'https://intranet.example.org/cleaning', 'Το πρόγραμμα καθαριότητας ανά ζώνη, τα απολυμαντικά και οι χρόνοι επαφής.', 'The cleaning programme by risk zone, the disinfectants and the contact times.', '{environment,internal}', 'el', 16, 60),
    ('link', 'Πρόληψη λοιμώξεων στη μονάδα αιμοκάθαρσης', 'ΑΙΜ', null, 'https://intranet.example.org/dialysis-ipc', 'Φροντίδα της αγγειακής προσπέλασης, απομόνωση φορέων ηπατίτιδας B και αιμοκαλλιέργειες.', 'Vascular access care, isolation of hepatitis B carriers and blood cultures.', '{catheters,ipc,internal}', 'el', 17, 5)
  ) as x(kind, name, abbr, org, url, el, en, tags, lang, sort, days)
  where not exists (select 1 from public.library_items l where l.organization_id = v_org and l.name = x.name);
end;
$function$;

-- 4. Κάρτες τσέπης -----------------------------------------------------------------------------------------
-- Μία προσπάθεια τεστ, όπως την καταγράφει το private.pocket_card_quiz_submit: η ανάθεση, οι απαντήσεις (σωστές οι
-- πρώτες ερωτήσεις ως τον βαθμό) και, με βάση 75, το πιστοποιητικό.
create or replace function private.demo_seed_pocket_attempt(p_organization_id uuid, p_program_id uuid, p_card_key text, p_employee_id uuid, p_score integer, p_at timestamptz)
returns void language plpgsql set search_path = ''
as $function$
declare
  v_employee public.employees%rowtype;
  v_id uuid;
  v_day date := (p_at at time zone 'Europe/Athens')::date;
  v_passed boolean := p_score >= 75;
begin
  select * into v_employee from public.employees e where e.id = p_employee_id;
  insert into public.training_assignments(organization_id, assignment_key, program_id, employee_id, employee_code, employee_name, department_name,
    department_id, employee_user_id, account_linked, manual_entry, assigned_date, status, assessment_submitted_at, assessment_review_status,
    score, competent, completed_date, completion_confirmed_at)
  values (p_organization_id, 'PC-' || upper(p_card_key) || '-' || to_char(p_at at time zone 'Europe/Athens', 'YYYYMMDDHH24MISS') || '-' || substr(md5(p_employee_id::text || p_card_key || p_at::text), 1, 6),
    p_program_id, v_employee.id, v_employee.employee_code,
    nullif(btrim(coalesce(v_employee.last_name, '') || ' ' || coalesce(v_employee.first_name, '')), ''), v_employee.department_name,
    v_employee.department_id, v_employee.user_id, v_employee.user_id is not null, false, v_day, 'completed', p_at, 'not_required',
    p_score, v_passed, v_day, p_at)
  returning id into v_id;

  insert into public.training_assessment_answers(organization_id, assignment_id, question_key, answer_kind, answer_text, awarded_points)
  select p_organization_id, v_id, q.question_key, 'text',
    (select o.text_el from private.pocket_card_quiz_options o where o.question_key = q.question_key and coalesce(o.correct, false) = (q.n <= p_score / 25) order by o.position limit 1),
    case when q.n <= p_score / 25 then 1 else 0 end
  from (select qq.question_key, row_number() over (order by qq.position) as n from private.pocket_card_quiz_questions qq where qq.card_key = p_card_key) q;

  if v_passed then
    perform private.training_issue_certificate(v_id, p_at);
    update public.training_certificates c set issuer = 'Νοσηλευτική Διεύθυνση' where c.assignment_id = v_id;
  end if;
end;
$function$;

-- Αποτελέσματα των τεστ καρτών τσέπης από τους υπαλλήλους του Demo στους τελευταίους μήνες· όποιος δεν πέρασε,
-- ξαναδοκίμασε και πέρασε δύο ημέρες μετά.
create or replace function private.demo_seed_pocket_quizzes(p_organization_id uuid, p_actor uuid)
returns void language plpgsql set search_path = ''
as $function$
declare
  v_org uuid := p_organization_id;
  d0 date := (now() at time zone 'Europe/Athens')::date;
  v_cards text[] := array['hand-hygiene', 'isolation', 'ppe', 'bls-adult', 'sepsis'];
  v_scores integer[] := array[100, 75, 100, 50, 75, 100, 100, 75, 25, 100];
  v_card text;
  v_program uuid;
  v_employee record;
  v_n integer := 0;
  v_k integer := 0;
  v_score integer;
  v_at timestamptz;
begin
  if not exists (select 1 from public.organizations o where o.id = v_org and o.is_demo) then
    raise exception 'Only Demo organizations get Demo data' using errcode = '42501';
  end if;
  if 'training' = any (coalesce(private.org_disabled_modules(v_org), '{}'::text[])) then return; end if;
  if exists (select 1 from public.training_assignments a where a.organization_id = v_org and a.assignment_key like 'PC-%') then return; end if;
  foreach v_card in array v_cards loop
    continue when not exists (select 1 from private.pocket_card_quizzes q where q.card_key = v_card);
    v_k := v_k + 1;
    v_program := private.pocket_card_quiz_program(v_org, v_card);
    for v_employee in
      select e.id from public.employees e where e.organization_id = v_org order by e.employee_code, e.id limit 8 offset (v_k - 1) * 3
    loop
      v_n := v_n + 1;
      v_score := v_scores[1 + v_n % 10];
      v_at := (d0 - (3 + (v_n * 11) % 150) + time '11:00' + make_interval(mins => (v_n * 17) % 300)) at time zone 'Europe/Athens';
      perform private.demo_seed_pocket_attempt(v_org, v_program, v_card, v_employee.id, v_score, v_at);
      if v_score < 75 then
        perform private.demo_seed_pocket_attempt(v_org, v_program, v_card, v_employee.id, 100, v_at + interval '2 days');
      end if;
    end loop;
  end loop;
end;
$function$;

-- 5. Το Demo ενός κέντρου αιμοκάθαρσης: όπως στο 20261231649100, με τη Νομοθεσία, τη Βιβλιοθήκη και τις κάρτες τσέπης.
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
  perform private.demo_seed_legislation_library(v_org, p_actor);
  perform private.demo_seed_pocket_quizzes(v_org, p_actor);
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

-- 6. Το γέμισμα του Demo: όπως στο 20261231649100, με τις παραγγελίες, το ιστορικό και τις ανακλήσεις της κουζίνας
-- (μετά τους προμηθευτές της Ποιότητας), τη Νομοθεσία, τη Βιβλιοθήκη και τις κάρτες τσέπης.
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
  -- Η κουζίνα όπως στο demo του φυλλομετρητή, η Νομοθεσία, η Βιβλιοθήκη και οι κάρτες τσέπης (20261231650100).
  perform private.demo_seed_kitchen_extras(v_org, p_actor);
  perform private.demo_seed_legislation_library(v_org, p_actor);
  perform private.demo_seed_pocket_quizzes(v_org, p_actor);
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
    'kitchenOrders', (select count(*) from public.kitchen_orders x where x.organization_id = v_org),
    'kitchenRecalls', (select count(*) from public.kitchen_recalls x where x.organization_id = v_org),
    'rosters', (select count(*) from public.department_rosters x where x.organization_id = v_org),
    'regulations', (select count(*) from public.regulations x where x.organization_id = v_org),
    'registers', (select count(*) from public.department_registers x where x.organization_id = v_org),
    'candidates', (select count(*) from public.hr_candidates x where x.organization_id = v_org),
    'suppliers', (select count(*) from public.quality_suppliers x where x.organization_id = v_org),
    'equipment', (select count(*) from public.quality_equipment x where x.organization_id = v_org),
    'departmentMeetings', (select count(*) from public.quality_department_meetings x where x.organization_id = v_org),
    'objectives', (select count(*) from public.quality_objectives x where x.organization_id = v_org),
    'dialysisPatients', (select count(*) from public.dialysis_patients x where x.organization_id = v_org),
    'legislation', (select count(*) from public.organization_legislation x where x.organization_id = v_org),
    'libraryItems', (select count(*) from public.library_items x where x.organization_id = v_org)
  );
end;
$function$;
