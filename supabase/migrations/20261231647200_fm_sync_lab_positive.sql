-- Εργαστήριο ΙΑΣΩ (ιδιοκτήτης 01/12/2026, «ναι σε όλα»): τα θετικά δείγματα ασθενών του FileMaker («Lab» με αποτέλεσμα
-- «Θετικό») περνούν κάθε νύχτα στο Εργαστήριο. Μόνο τα θετικά, και μόνο από 21/10/2026 και μετά: τα προηγούμενα ήρθαν από το
-- Excel CULTURES του LIS. Τα ανοιχτά δείγματα, τα αρνητικά και οι περιβαλλοντικοί έλεγχοι δεν περνούν.
-- 1. Ο ασθενής: η νοσηλεία με τον αριθμό περιστατικού του FileMaker· αλλιώς ο ασθενής με το ίδιο ονοματεπώνυμο και την ίδια
--    ημερομηνία γέννησης (με νέα νοσηλεία)· αλλιώς νέος ασθενής FMP-… με τη νοσηλεία του.
-- 2. Το δείγμα (FM-LAB-<αρ. εγγραφής>), ολοκληρωμένο, με το θετικό αποτέλεσμα: μικροοργανισμοί από τα Type, Type 2, Type 3,
--    αλλιώς από το «ΠΡΟΣΔΙΟΡΙΣΜΟΣ ΓΙΑ …» του δείγματος· MDR όταν το FileMaker το γράφει.
-- 3. Χωρίς διπλά: κάθε εγγραφή του FileMaker περνά μία φορά (fm_stage_links)· ένα δείγμα που υπάρχει ήδη για τον ίδιο ασθενή,
--    την ίδια ημέρα και τον ίδιο μικροοργανισμό συνδέεται («matched») αντί να γραφτεί ξανά.
-- 4. Στον νυχτερινό συγχρονισμό, μετά την κουζίνα.

create or replace function private.fm_lab_organism(p_name text)
returns text language sql immutable set search_path to '' as $$
  select nullif(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), 'Clostridium\s+difficile', 'Clostridioides difficile', 'i'), '\s+', ' ', 'g')), '')
$$;

create or replace function private.fm_sync_lab()
returns jsonb language plpgsql security definer set search_path to '' as $fn$
declare
  v_org uuid := private.fm_org();
  v_owner uuid := '84066ee0-57b7-4cae-9186-09e491d3ea6d';
  r record;
  v_case text; v_name text; v_last text; v_first text; v_dob date; v_sex text; v_dept uuid; v_date date; v_at timestamptz;
  v_patient uuid; v_admission uuid; v_sample uuid; v_result uuid; v_existing uuid; v_organism text; v_specimen text; v_specimen_id uuid; v_library text;
  v_created integer := 0; v_matched integer := 0; v_patients integer := 0; v_skipped integer := 0;
begin
  -- Μόνο ο νυχτερινός συγχρονισμός (χωρίς χρήστη): ποτέ από χρήστη της εφαρμογής.
  if (select auth.uid()) is not null then raise exception 'Not allowed' using errcode = '42501'; end if;
  for r in
    select l.record_id, l.data as lab, c.data as cas
      from public.fm_stage_records l
      join public.fm_stage_records c on c.base_table = 'Limoxis' and c.data->>'Limoxi_CaseID' = l.data->>'Limoxi_ID'
     where l.base_table = 'Lab' and l.data->>'Result' = 'Θετικό' and l.data->>'SampleDate' >= '2026-10-21'
       and not exists (select 1 from public.fm_stage_links k where k.base_table = 'Lab' and k.record_id = l.record_id and k.target_table = 'laboratory_samples')
     order by l.data->>'SampleDate', l.record_id
  loop
    v_case := nullif(btrim(r.cas->>'Ar_Peristatikou'), '');
    v_name := btrim(regexp_replace(coalesce(r.cas->>'Asthenis_SurnameName', ''), '\s+', ' ', 'g'));
    v_specimen := nullif(btrim(r.lab->>'Eidos_Epixrismatos'), '');
    v_organism := nullif(array_to_string(array_remove(array[private.fm_lab_organism(r.lab->>'Type'), private.fm_lab_organism(r.lab->>'Type 2'), private.fm_lab_organism(r.lab->>'Type 3')], null), ', '), '');
    if v_organism is null and v_specimen ~* 'προσδιορισμ[οό]σ\s+για\s+' then
      v_organism := private.fm_lab_organism(regexp_replace(v_specimen, '^.*προσδιορισμ[οό]σ\s+για\s+', '', 'i'));
    end if;
    if v_name = '' or v_organism is null then v_skipped := v_skipped + 1; continue; end if;
    v_last := split_part(v_name, ' ', 1);
    v_first := nullif(btrim(substr(v_name, length(v_last) + 1)), '');
    v_dob := case when r.cas->>'patienBirthDay' ~ '^\d{4}-\d{2}-\d{2}$' then (r.cas->>'patienBirthDay')::date end;
    v_sex := case when r.cas->>'Sex' ~* '^γυν' then 'female' when r.cas->>'Sex' ~* '^ανδ' then 'male' end;
    v_dept := private.fm_department(r.cas->>'DepartmentAccount LK');
    v_date := (r.lab->>'SampleDate')::date;
    v_at := coalesce(case when left(r.lab->>'CreationTimestamp', 10) = r.lab->>'SampleDate' then private.fm_local_ts(r.lab->>'CreationTimestamp') end,
                     (v_date + time '08:00') at time zone 'Europe/Athens');

    -- 1. Ο ασθενής και η νοσηλεία.
    v_patient := null; v_admission := null;
    if v_case is not null then
      select a.patient_id, a.id into v_patient, v_admission from public.patient_admissions a
       where a.organization_id = v_org and lower(btrim(a.case_number)) = lower(v_case) limit 1;
    end if;
    if v_patient is null then
      select p.id into v_patient from public.patients p
       where p.organization_id = v_org and p.archived_at is null and upper(btrim(p.last_name)) = upper(v_last)
         and upper(btrim(coalesce(p.first_name, ''))) = upper(coalesce(v_first, '')) and p.date_of_birth is not distinct from v_dob
       order by p.created_at limit 1;
      if v_patient is not null then
        insert into public.patient_admissions (organization_id, patient_id, department_id, admission_date, status, created_by, case_number, notes)
        values (v_org, v_patient, v_dept, coalesce((r.cas->>'Date')::date, v_date), 'active', v_owner, v_case, 'Από το FileMaker (θετικό δείγμα).')
        returning id into v_admission;
      end if;
    end if;
    if v_patient is null then
      insert into public.patients (organization_id, patient_code, first_name, last_name, date_of_birth, sex, department_id, admission_date, status, created_by, notes)
      values (v_org, 'FMP-' || lpad((coalesce((select max(substring(p.patient_code from '^FMP-(\d+)$')::integer) from public.patients p where p.organization_id = v_org), 0) + 1)::text, 5, '0'),
              v_first, v_last, v_dob, v_sex, v_dept, coalesce((r.cas->>'Date')::date, v_date), 'active', v_owner, 'Από το FileMaker (θετικό δείγμα).')
      returning id into v_patient;
      v_patients := v_patients + 1;
      -- Η νοσηλεία που έφτιαξε ο trigger παίρνει τον αριθμό περιστατικού.
      update public.patient_admissions a set case_number = v_case, created_by = coalesce(a.created_by, v_owner)
       where a.patient_id = v_patient and a.case_number is null and v_case is not null
         and not exists (select 1 from public.patient_admissions b where b.organization_id = v_org and lower(btrim(b.case_number)) = lower(v_case));
    end if;

    -- 3. Υπάρχει ήδη (ίδιος ασθενής, ίδια ημέρα, ίδιος μικροοργανισμός);
    select s.id into v_existing from public.laboratory_samples s join public.microbiology_results m on m.sample_id = s.id
     where s.organization_id = v_org and s.patient_id = v_patient and (s.collected_at at time zone 'Europe/Athens')::date = v_date
       and m.result_status = 'positive' and m.organism ilike '%' || split_part(v_organism, ',', 1) || '%'
     limit 1;
    if v_existing is not null then
      insert into public.fm_stage_links (base_table, record_id, target_table, target_id, how, note)
      values ('Lab', r.record_id, 'laboratory_samples', v_existing, 'matched', 'ίδιος ασθενής, ημέρα και μικροοργανισμός')
      on conflict do nothing;
      v_matched := v_matched + 1;
      continue;
    end if;

    -- 2. Το δείγμα και το αποτέλεσμα. Το είδος δείγματος: όπως στα ίδια δείγματα που υπάρχουν ήδη.
    select s.specimen_type_id, s.clinical_context->>'specimen_library_code' into v_specimen_id, v_library
      from public.laboratory_samples s
     where s.organization_id = v_org and s.specimen_type_id is not null
       and (lower(s.source_site) = lower(v_specimen) or (v_organism ilike '%difficile%' and s.source_site ilike '%difficile%'))
     group by 1, 2 order by count(*) desc limit 1;
    insert into public.laboratory_samples (organization_id, patient_id, department_id, sample_code, sample_type, source_site, collected_at, received_at,
      status, subject_type, created_by, specimen_type_id, finalized_at, clinical_context)
    values (v_org, v_patient, v_dept, 'FM-LAB-' || r.record_id, 'specimen', coalesce(v_specimen, 'Δείγμα'), v_at, v_at,
      'completed', 'patient', v_owner, v_specimen_id, private.fm_local_ts(r.lab->>'ModificationTimestamp'),
      jsonb_strip_nulls(jsonb_build_object('source', 'filemaker_lab', 'specimen_source_raw', v_specimen, 'specimen_library_code', v_library,
        'source_case_number', v_case, 'source_department_code', r.cas->>'DepartmentAccount LK', 'filemaker_record', r.record_id)))
    returning id into v_sample;
    insert into public.microbiology_results (organization_id, sample_id, result_status, organism, resistance_class, resulted_at, created_by, validation_status, validated_at, validated_by)
    values (v_org, v_sample, 'positive', v_organism, case when coalesce(r.lab->>'MDR 1', '') ~* 'mdr' then 'MDR' end,
      coalesce(private.fm_local_ts(r.lab->>'ModificationTimestamp'), v_at), v_owner, 'validated', coalesce(private.fm_local_ts(r.lab->>'ModificationTimestamp'), v_at), v_owner)
    returning id into v_result;
    insert into public.fm_stage_links (base_table, record_id, target_table, target_id, how, note)
    values ('Lab', r.record_id, 'laboratory_samples', v_sample, 'created', v_organism);
    v_created := v_created + 1;
  end loop;
  return jsonb_build_object('created', v_created, 'matched', v_matched, 'patients', v_patients, 'skipped', v_skipped);
end;
$fn$;

do $do$
declare
  v_def text;
  v_old text := $o$'kitchen_products', private.fm_sync_kitchen_products(),$o$;
  v_new text := $n$'kitchen_products', private.fm_sync_kitchen_products(), 'lab', private.fm_sync_lab(),$n$;
begin
  select pg_get_functiondef('private.fm_sync_all()'::regprocedure) into v_def;
  if position('fm_sync_lab()' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'fm_sync_all: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;
