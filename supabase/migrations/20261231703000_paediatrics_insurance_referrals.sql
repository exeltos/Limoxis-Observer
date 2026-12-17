-- Παιδιατρική: δείκτες ζητημένοι από τον ιδιοκτήτη (17/12/2026).
-- 1. Δύο πεδία στο «Μητρώο νοσηλευομένων Παιδιατρικής», μετά το «Από τα ΤΕΠ»: «Ιδιωτική ασφάλεια» (ναι/όχι) και
--    «Παραπομπή από ιδιώτη παιδίατρο» (κείμενο, με ανάλυση «Ανά παραπομπή από ιδιώτη παιδίατρο» στους δείκτες).
-- 2. Πέντε δείκτες: ημέρες νοσηλείας (σύνολο), μέση ηλικία, εισαγωγές με και χωρίς ιδιωτική ασφάλεια, % με ασφάλεια.
-- 3. Εφαρμόζεται σε κάθε υπάρχον μητρώο Παιδιατρικής (ΙΑΣΩ: χωρίς εγγραφές ακόμη· Demo: τιμές στις υπάρχουσες εγγραφές)
--    και στην επαναφορά του Demo.
-- Μόνο προσθήκες· καμία υπάρχουσα τιμή δεν αλλάζει.

create or replace function private.register_add_paediatrics_referral(p_register_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  r public.department_registers;
  v_pos integer;
begin
  -- Μόνο από τη βάση (migration, επαναφορά Demo): ποτέ από χρήστη της εφαρμογής.
  if current_user in ('authenticated', 'anon') then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into r from public.department_registers where id = p_register_id;
  if r.id is null or r.template_key <> 'paediatrics' then return; end if;
  if not exists (select 1 from public.department_register_fields where register_id = r.id and key = 'from_ed') then return; end if;
  perform private.register_add_field_after(r.id, 'from_ed', jsonb_build_object('key', 'private_insurance', 'field_type', 'yes_no',
    'label_el', 'Ιδιωτική ασφάλεια', 'label_en', 'Private health insurance'));
  perform private.register_add_field_after(r.id, 'private_insurance', jsonb_build_object('key', 'referring_paediatrician', 'field_type', 'text',
    'label_el', 'Παραπομπή από ιδιώτη παιδίατρο', 'label_en', 'Referral from a private paediatrician',
    'help_el', 'Το επώνυμο και το αρχικό του ονόματος, γραμμένα πάντα με τον ίδιο τρόπο· κενό όταν δεν υπάρχει παραπομπή.',
    'help_en', 'The surname and first initial, always written the same way; empty when there is no referral.'));
  update public.department_register_fields set in_breakdown = true
  where register_id = r.id and key = 'referring_paediatrician' and not in_breakdown;

  select coalesce(max(position), 0) into v_pos from public.department_register_indicators where register_id = r.id;
  with defs(key, ord, title_el, title_en, aggregation, field_key, date_field_key, unit_el, unit_en, note_el, note_en) as (
    values
      ('patient_days_total', 1, 'Ημέρες νοσηλείας (σύνολο)', 'Patient-days (total)', 'sum', 'length_of_stay', 'discharge_date', 'ημέρες', 'days',
        'Οι ημέρες νοσηλείας όσων βγήκαν, στον μήνα εξόδου.', 'The stay days of those discharged, in the month of discharge.'),
      ('mean_age', 2, 'Μέση ηλικία', 'Mean age', 'mean', 'age', null, 'έτη', 'years', null, null),
      ('admissions_insured', 3, 'Εισαγωγές με ιδιωτική ασφάλεια', 'Admissions with private insurance', 'count', null, null, null, null, null, null),
      ('admissions_uninsured', 4, 'Εισαγωγές χωρίς ιδιωτική ασφάλεια', 'Admissions without private insurance', 'count', null, null, null, null, null, null),
      ('insured_share', 5, '% εισαγωγών με ιδιωτική ασφάλεια', '% admissions with private insurance', 'percent', null, null, '%', '%', null, null)
  ),
  ins as (
    insert into public.department_register_indicators (organization_id, register_id, key, position, title_el, title_en, aggregation, field_key, date_field_key,
      unit_el, unit_en, direction, note_el, note_en)
    select r.organization_id, r.id, d.key, v_pos + d.ord, d.title_el, d.title_en, d.aggregation, d.field_key, d.date_field_key,
      d.unit_el, d.unit_en, 'context', d.note_el, d.note_en
    from defs d
    where not exists (select 1 from public.department_register_indicators i where i.register_id = r.id and i.key = d.key)
    returning id, organization_id, register_id, key
  )
  insert into public.department_register_indicator_filters (organization_id, register_id, indicator_id, part, position, field_key, op, value)
  select ins.organization_id, ins.register_id, ins.id, f.part, 0, f.field_key, f.op, null
  from ins join (values
    ('patient_days_total', 'numerator', 'discharge_date', 'filled'),
    ('admissions_insured', 'numerator', 'private_insurance', 'yes'),
    ('admissions_uninsured', 'numerator', 'private_insurance', 'no'),
    ('insured_share', 'numerator', 'private_insurance', 'yes'),
    ('insured_share', 'denominator', 'private_insurance', 'filled')
  ) f(key, part, field_key, op) on f.key = ins.key;
end;
$function$;

-- Η επαναφορά του Demo: τα ίδια πεδία και τιμές (ίδια με το 20261231360000, με τρεις γραμμές επιπλέον).
create or replace function private.demo_seed_register_paediatrics(p_register_id uuid, p_actor uuid, d0 date)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  n constant integer := 132;
  v_rows jsonb := '[]'::jsonb;
  i integer;
  v_adm date; v_dis date; v_group text; v_age_days integer; v_reason text; v_los integer; v_iv boolean; v_line integer; v_outcome text; v_female boolean;
  r double precision[];
begin
  perform private.register_add_paediatrics_referral(p_register_id);
  for i in 1..n loop
    r := array(select private.demo_register_rand(i, 3000 + k) from generate_series(1, 22) k);
    v_adm := d0 - (floor((i - 1) * 182.0 / n) + floor(r[1] * 2))::integer;
    v_group := case when r[2] < 0.2 then 'infant' when r[2] < 0.5 then 'toddler' when r[2] < 0.82 then 'child' else 'adolescent' end;
    v_age_days := case v_group when 'infant' then 30 + floor(r[3] * 330) when 'toddler' then 366 + floor(r[3] * 1450)
      when 'child' then 1830 + floor(r[3] * 2550) else 4390 + floor(r[3] * 1640) end;
    v_reason := case when r[4] < 0.30 then 'respiratory' when r[4] < 0.50 then 'gastro' when r[4] < 0.62 then 'fever'
      when r[4] < 0.70 then 'uti' when r[4] < 0.76 then 'seizure' when r[4] < 0.85 then 'injury' when r[4] < 0.94 then 'surgical' else 'other' end;
    v_los := case when v_reason = 'surgical' then 1 + floor(r[5] * 3) else 1 + floor(r[5] * r[5] * 6) end;
    v_dis := case when v_adm + v_los <= d0 then v_adm + v_los end;
    v_iv := case v_reason when 'uti' then r[6] < 0.8 when 'fever' then r[6] < 0.6 when 'surgical' then r[6] < 0.5 when 'respiratory' then r[6] < 0.35 else r[6] < 0.1 end;
    v_line := case when r[7] < 0.8 then greatest(1, v_los - floor(r[8] * 2)::integer) else 0 end;
    v_outcome := case when v_dis is null then null when r[9] < 0.025 then 'picu' when r[9] < 0.05 then 'transfer_hospital'
      when r[9] < 0.065 then 'against_advice' else 'home' end;
    v_female := r[10] < 0.47;
    v_rows := v_rows || jsonb_build_object(
      'id', gen_random_uuid(), 'status', 'complete',
      'admission_date', v_adm, 'birth_date', v_adm - v_age_days, 'age_group', v_group,
      'sex', case when v_female then 'female' else 'male' end,
      'admission_reason', v_reason,
      'admission_reason_text', case when v_reason = 'other' then (array['Αλλεργική αντίδραση','Κοιλιακό άλγος προς διερεύνηση','Δηλητηρίαση από φάρμακο','Υπογλυκαιμία'])[1 + floor(r[11] * 4)::integer] end,
      'from_ed', r[12] < 0.72, 'readmission_30d', r[13] < 0.04,
      'private_insurance', r[20] < 0.38,
      'referring_paediatrician', case when r[21] < 0.55 then (array['Δ. Κωνσταντίνου','Δ. Κωνσταντίνου','Π. Νικολάου','Π. Νικολάου','Σ. Γεωργίου','Ι. Δημητρίου','Χ. Βασιλείου','Ν. Αθανασίου'])[1 + floor(r[22] * 8)::integer] end,
      'physician', (array['Α. Παπαδημητρίου','Ε. Σταυροπούλου','Κ. Μιχαηλίδης','Μ. Αλεξανδρή'])[1 + floor(r[14] * 4)::integer],
      'isolation', v_reason in ('respiratory', 'gastro') and r[15] < 0.45,
      'iv_antibiotics', v_iv, 'iv_antibiotic_days', case when v_iv then least(greatest(v_los, 1), 2 + floor(r[16] * 5)::integer) end,
      'peripheral_line_days', v_line, 'phlebitis', case when v_line > 0 then r[17] < 0.04 end,
      'hai', r[18] < 0.015, 'fall', r[19] < 0.012,
      'discharge_date', v_dis, 'outcome', v_outcome,
      '_case', 'ΠΑΙΔ-' || to_char(v_adm, 'YY') || '-' || lpad((n + 1 - i)::text, 4, '0'),
      '_name', private.demo_register_name(i, 3100, v_female));
  end loop;
  return private.demo_register_insert(p_register_id, p_actor, v_rows);
end;
$function$;

-- Τα υπάρχοντα μητρώα Παιδιατρικής· στα Demo, τιμές στις υπάρχουσες εγγραφές.
do $do$
declare
  reg record;
begin
  for reg in select r.id, r.table_name, o.is_demo from public.department_registers r join public.organizations o on o.id = r.organization_id
    where r.template_key = 'paediatrics'
  loop
    perform private.register_add_paediatrics_referral(reg.id);
    if reg.is_demo and reg.table_name is not null then
      execute format($sql$update public.%I set
        private_insurance = abs(hashtext(id::text || 'ins')) %% 100 < 38,
        referring_paediatrician = case when abs(hashtext(id::text || 'ref')) %% 100 < 55
          then (array['Δ. Κωνσταντίνου','Δ. Κωνσταντίνου','Π. Νικολάου','Π. Νικολάου','Σ. Γεωργίου','Ι. Δημητρίου','Χ. Βασιλείου','Ν. Αθανασίου'])[1 + abs(hashtext(id::text || 'who')) %% 8] end
        where private_insurance is null and referring_paediatrician is null$sql$, reg.table_name);
    end if;
  end loop;
end;
$do$;
