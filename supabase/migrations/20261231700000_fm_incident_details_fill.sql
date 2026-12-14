-- FileMaker incidents (owner, 14/12/2026): the department, the blue code interventions, the details blocks and the corrective
-- actions that the hourly sync left empty. Fills only what is empty, never overwrites what someone wrote in the platform.

-- A FileMaker account is a department account, a person's account, or (since autumn 2026) the employee's mobile number:
-- the last one is matched to the platform's employee and takes their department.
create or replace function private.fm_department(p_account text)
returns uuid language sql stable set search_path = '' as $$
  select coalesce(
    (select l.target_id from public.fm_stage_records d
       join public.fm_stage_links l on l.base_table = 'Departments' and l.record_id = d.record_id and l.target_table = 'departments'
      where d.base_table = 'Departments' and lower(btrim(d.data->>'Account Name')) = lower(btrim(p_account)) limit 1),
    (select l.target_id from public.fm_stage_records p
       join public.fm_stage_records d on d.base_table = 'Departments' and lower(btrim(d.data->>'Account Name')) = lower(btrim(p.data->>'DepartmentAccount LK'))
       join public.fm_stage_links l on l.base_table = 'Departments' and l.record_id = d.record_id and l.target_table = 'departments'
      where p.base_table = 'People' and lower(btrim(p.data->>'account name')) = lower(btrim(p_account)) limit 1),
    (select e.department_id from public.employees e
      where btrim(coalesce(p_account, '')) ~ '^[0-9]{10}$' and e.organization_id = private.fm_org() and e.department_id is not null
        and right(regexp_replace(coalesce(e.phone, ''), '\D', '', 'g'), 10) = btrim(p_account)
      order by e.department_id limit 1))
$$;

-- One FileMaker value list to platform values: the lines of a multi-line field, each mapped, unknown ones as «other».
create or replace function private.fm_blue_interventions(p_value text)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct v order by v), '{}') from (
    select case
      when upper(x) like '%CPR%' or upper(x) like '%ΚΑΡΠΑ%' then 'cpr'
      when upper(x) like '%ΔΙΑΣΩΛΗΝ%' then 'intubation'
      when upper(x) like '%ΚΕΝΤΡΙΚ%' then 'central_line'
      when upper(x) like '%ΟΞΥΓΟΝ%' then 'oxygen'
      when upper(x) like '%ΠΕΡΙΦΕΡ%' then 'peripheral_line'
      else 'other' end v
    from regexp_split_to_table(coalesce(p_value, ''), E'[\\r\\n]+') x where btrim(x, E' ,\t') <> '') t
$$;

-- Fill one FileMaker incident from its record: the incident's own fields, then its details block (blue code, fall/injury,
-- sharps, obstetric). Only empty fields are filled.
create or replace function private.fm_fill_incident(p_incident uuid, d jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_type text; v_org uuid; v_sub text;
begin
  select q.event_type, q.organization_id into v_type, v_org from public.quality_incidents q where q.id = p_incident;
  if v_org is null then return; end if;
  update public.quality_incidents q set
    department_id = coalesce(q.department_id, private.fm_department(d->>'CreatedBy')),
    immediate_actions = coalesce(q.immediate_actions, private.fm_text(d->>'CorrentiveActions'), private.fm_text(d->>'Corection Actions')),
    root_cause = coalesce(q.root_cause, private.fm_text(d->>'Causes')),
    room = coalesce(q.room, private.fm_text(d->>'Room No')),
    patient_reference = coalesce(q.patient_reference, private.fm_text(d->>'Patient ID')),
    notes = coalesce(q.notes, private.fm_text(d->>'Notes'))
  where q.id = p_incident and (q.department_id is null or q.immediate_actions is null or q.root_cause is null or q.room is null or q.patient_reference is null or q.notes is null)
    and (private.fm_department(d->>'CreatedBy') is not null or coalesce(d->>'CorrentiveActions', d->>'Corection Actions', d->>'Causes', d->>'Room No', d->>'Patient ID', d->>'Notes') is not null);

  if v_type = 'blue_code' then
    insert into public.quality_incident_blue_codes (incident_id, organization_id, interventions, outcome, patient_status, transfer_to, doctor_label, nurse_label, staff_involved)
    values (p_incident, v_org, private.fm_blue_interventions(d->>'CRP'),
      case when d->>'ENVASIBLUE' like 'Επιτυχ%' then 'successful' when d->>'ENVASIBLUE' like 'Ανεπιτυχ%' then 'unsuccessful' end,
      replace(private.fm_text(d->>'StatusPatientBlue'), E'\n', ', '),
      case when nullif(btrim(d->>'TransportationBlue'), '') is null then null
           when upper(d->>'TransportationBlue') like '%ΜΕΘ%' then 'icu' when upper(d->>'TransportationBlue') like '%ΝΕΚΡΟΘ%' then 'mortuary'
           when upper(replace(d->>'TransportationBlue', 'TE', 'ΤΕ')) like '%ΤΕΠ%' then 'ed' when upper(d->>'TransportationBlue') like 'ΤΜΗΜΑ%' then 'ward'
           when upper(d->>'TransportationBlue') like '%ΧΕΙΡΟΥΡΓ%' then 'theatre' else 'other' end,
      private.fm_text(d->>'blue_Iatros'), private.fm_text(d->>'blue_Nosileutis'), private.fm_text(d->>'EmplekomenoiBlue'))
    on conflict (incident_id) do nothing;
    update public.quality_incident_blue_codes b set interventions = private.fm_blue_interventions(d->>'CRP')
    where b.incident_id = p_incident and cardinality(coalesce(b.interventions, '{}')) = 0 and nullif(btrim(d->>'CRP'), '') is not null;
  elsif v_type = 'obstetric' then
    v_sub := case
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%προεκλαμψ%' then 'preeclampsia'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%αιμορραγ%' then 'obstetric_haemorrhage'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%αποκόλληση πλακούντα%' or d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%ΔΑΠ%' then 'placental_abruption'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%δυστοκ%' then 'shoulder_dystocia'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%ατονία%' then 'uterine_atony'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%εμπύρετ%' then 'fever'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%κοιλιακ%' then 'abdominal_pain'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%ρήξη μήτρας%' then 'uterine_rupture'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%μήνιγγ%' then 'dural_puncture'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%ενδομήτρι%' then 'intrauterine_death'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%συρραφ%' then 'wound_repair'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%διάτρηση%' then 'bowel_perforation'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%αιμάτωμα%' then 'haematoma'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%ΟΜΣΣ%' then 'low_back_pain'
      when d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%μεκέλει%' or d->>'μαιευτικό συμβάν υποκατηγορία' ilike '%μεκελει%' then 'meckel_diverticulum_rupture'
      else 'other' end;
    insert into public.quality_incident_obstetric (incident_id, organization_id, subcategory) values (p_incident, v_org, v_sub)
    on conflict (incident_id) do nothing;
    -- Two kinds the first import had no value for: from «other» to their own value.
    update public.quality_incident_obstetric o set subcategory = v_sub
    where o.incident_id = p_incident and o.subcategory = 'other' and v_sub in ('placental_abruption', 'shoulder_dystocia');
  elsif v_type = 'injury_fall_exposure' then
    insert into public.quality_incident_falls (incident_id, organization_id, fall_type, floor_condition, bed_rails, location, examined_by_doctor, doctor_instructions, injury_category, injury_subcategory, injured_person_type, injury_description)
    values (p_incident, v_org,
      case d->>'Injury_FallType' when 'Πτώση' then 'fall' when 'Ολίσθημα' then 'slip' when 'Λιποθυμία' then 'faint' else case when nullif(d->>'Injury_FallType', '') is not null then 'other' end end,
      case d->>'Injury_FloorSlipery' when 'Στεγνό' then 'dry' when 'Υγρό' then 'wet' end,
      case d->>'Injury_BedGa' when 'Σε χρήση' then 'in_use' when 'Όχι σε χρήση' then 'not_in_use' end,
      private.fm_text(d->>'Injured_Place'),
      case when d->>'Injury_ExaminedByDoctor' = 'Ναι' then true when d->>'Injury_ExaminedByDoctor' in ('Οχι', 'Όχι') then false end,
      private.fm_text(d->>'Injury_DoctorInstructions'),
      case when d->>'Injured_Category' = 'Τραυματισμός' then 'injury' when d->>'Injured_Category' like 'Παρ%' then 'near_miss' when d->>'Injured_Category' like 'Έκθεση%' then 'hazard_exposure' end,
      case when d->>'Injured_SubcategoryCategory' = 'Πτώση' then 'fall' when d->>'Injured_SubcategoryCategory' like '%αιχμηρό%' then 'sharp_object'
           when d->>'Injured_SubcategoryCategory' like '%αίμα%' then 'blood_product_reaction' when d->>'Injured_SubcategoryCategory' like '%Φάρμακο%' then 'drug_allergy'
           when d->>'Injured_SubcategoryCategory' like 'Έκθεση%' then 'chemical_bio_radio_exposure' when d->>'Injured_SubcategoryCategory' like '%διαδικασίας%' then 'procedure_injury'
           when d->>'Injured_SubcategoryCategory' like '%πτώση αντικειμένου%' then 'falling_object' when nullif(d->>'Injured_SubcategoryCategory', '') is not null then 'other' end,
      case d->>'WhoInjured_type' when 'Ασθενή' then 'patient' when 'Εργαζόμενο' then 'employee' when 'Συνοδό' then 'companion' when 'Επισκέπτη' then 'visitor' end,
      private.fm_text(d->>'Injured_Description'))
    on conflict (incident_id) do nothing;
    if d->>'Injured_SubcategoryCategory' like '%αιχμηρό%' then
      insert into public.quality_incident_sharps (incident_id, organization_id, tool, tool_state, body_site, first_user)
      values (p_incident, v_org,
        case when d->>'Sharp Tool' like 'Βελόνα μιας%' then 'disposable_needle' when d->>'Sharp Tool' like 'Βελόνα ραμ%' then 'suture_needle' when d->>'Sharp Tool' = 'Βελόνα' then 'needle'
             when d->>'Sharp Tool' = 'Νυστέρι' then 'scalpel' when d->>'Sharp Tool' like 'Πεταλούδα%' then 'butterfly' when nullif(d->>'Sharp Tool', '') is not null then 'other' end,
        case btrim(d->>'Sharp_Tool_New') when 'Χρησιμοποιημένο' then 'used' when 'Καθαρό' then 'clean' end,
        case when btrim(d->>'Sharp_InjuryPoint') = 'Χέρια' then 'hands' when nullif(btrim(d->>'Sharp_InjuryPoint'), '') is not null then 'other' end,
        private.fm_text(d->>'Sharp_FirstUserofTool'))
      on conflict (incident_id) do nothing;
    end if;
  end if;
end;
$$;

-- Every incident the sync links is filled the moment it is linked.
create or replace function private.fm_fill_incident_on_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.base_table = 'IncidentManagement' and new.target_table = 'quality_incidents' then
    perform private.fm_fill_incident(new.target_id, (select r.data from public.fm_stage_records r where r.base_table = 'IncidentManagement' and r.record_id = new.record_id));
  end if;
  return new;
end;
$$;

create or replace trigger fm_stage_links_fill_incident
  after insert on public.fm_stage_links
  for each row when (new.base_table = 'IncidentManagement')
  execute function private.fm_fill_incident_on_link();

-- The incidents already brought over.
do $$
declare r record;
begin
  for r in select l.target_id, s.data from public.fm_stage_links l
             join public.fm_stage_records s on s.base_table = 'IncidentManagement' and s.record_id = l.record_id
            where l.base_table = 'IncidentManagement' and l.target_table = 'quality_incidents'
  loop
    perform private.fm_fill_incident(r.target_id, r.data);
  end loop;
end $$;
