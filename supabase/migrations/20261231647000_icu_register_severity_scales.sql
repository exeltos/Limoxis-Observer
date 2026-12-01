-- Μητρώο ΜΕΘ: «Κλίμακα βαρύτητας» (ιδιοκτήτης 01/12/2026, «ναι σε όλα»). Σε κάθε περιστατικό διαλέγεται ποια κλίμακα
-- βαθμολογείται, APACHE II, EuroSCORE II ή και οι δύο, ανεξάρτητα από την κατηγορία ασθενούς (Γενική / Καρδιοχειρουργική).
-- 1. Νέο πεδίο πολλαπλής επιλογής severity_scales στην ενότητα «Βαρύτητα», πριν από το APACHE II.
-- 2. Τα πεδία APACHE II (score, μετεγχειρητικός, θνητότητα) εμφανίζονται όταν έχει επιλεγεί το APACHE II· το EuroSCORE II όταν
--    έχει επιλεγεί το EuroSCORE II (όχι πια μόνο στην Καρδιοχειρουργική ΜΕΘ).
-- 3. Τα παλιά περιστατικά παίρνουν την κλίμακα από ό,τι ήδη έχουν (APACHE, EuroSCORE ή και τα δύο)· καμία τιμή δεν σβήνεται.
-- 4. Η επαναφορά του Demo φτιάχνει το ίδιο πεδίο και τιμές.

create or replace function private.register_add_severity_scales(p_register_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  r public.department_registers;
  v_after text;
  v_field uuid;
begin
  -- Μόνο από τη βάση (migration, επαναφορά Demo): ποτέ από χρήστη της εφαρμογής.
  if current_user in ('authenticated', 'anon') then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into r from public.department_registers where id = p_register_id;
  if r.id is null or r.template_key is distinct from 'icu'
    or not exists (select 1 from public.department_register_fields where register_id = r.id and key = 'apache_score') then return; end if;

  if not exists (select 1 from public.department_register_fields where register_id = r.id and key = 'severity_scales') then
    select f.key into v_after from public.department_register_fields f
     where f.register_id = r.id and f.position < (select a.position from public.department_register_fields a where a.register_id = r.id and a.key = 'apache_score')
     order by f.position desc limit 1;
    perform private.register_add_field_after(r.id, v_after, jsonb_build_object('key', 'severity_scales', 'field_type', 'multi_choice',
      'label_el', 'Κλίμακα βαρύτητας', 'label_en', 'Severity score',
      'help_el', 'Ποια κλίμακα βαθμολογείται σε αυτό το περιστατικό: APACHE II, EuroSCORE II ή και οι δύο.',
      'help_en', 'Which score is recorded for this case: APACHE II, EuroSCORE II or both.'));
    update public.department_register_fields set section_key = 'severity' where register_id = r.id and key = 'severity_scales';
  end if;

  select id into v_field from public.department_register_fields where register_id = r.id and key = 'severity_scales';
  insert into public.department_register_options (organization_id, register_id, field_id, value, label_el, label_en, position, archived)
  values (r.organization_id, r.id, v_field, 'apache', 'APACHE II', 'APACHE II', 1, false),
         (r.organization_id, r.id, v_field, 'euroscore', 'EuroSCORE II', 'EuroSCORE II', 2, false)
  on conflict (field_id, value) do nothing;

  update public.department_register_fields set show_when_key = 'severity_scales', show_when_value = 'apache'
   where register_id = r.id and key in ('apache_score', 'apache_postop', 'apache_mortality');
  update public.department_register_fields set show_when_key = 'severity_scales', show_when_value = 'euroscore',
         help_el = 'Προβλεπόμενη θνητότητα, ως %.', help_en = 'Predicted mortality, as %.'
   where register_id = r.id and key = 'euroscore';

  -- Τα παλιά περιστατικά: η κλίμακα από ό,τι έχουν ήδη. Χωρίς τον trigger της γραμμής, ώστε να μην αλλάξουν το «τελευταία
  -- αλλαγή» και ο χρήστης της (συμπλήρωση δεδομένων, όχι επεξεργασία).
  if r.table_name is not null then
    set local session_replication_role = replica;
    execute format($u$update public.%I set severity_scales = nullif(array_remove(array[
        case when apache_score is not null or apache_postop is true then 'apache' end,
        case when euroscore is not null then 'euroscore' end], null), '{}')
      where severity_scales is null$u$, r.table_name);
    set local session_replication_role = origin;
  end if;
end;
$function$;

-- Η επαναφορά του Demo: το πεδίο και τιμές (APACHE II σε όλους, και EuroSCORE II στους καρδιοχειρουργικούς).
do $do$
declare
  v_def text;
begin
  select pg_get_functiondef('private.demo_seed_register_icu(uuid,uuid,date)'::regprocedure) into v_def;
  if position('register_add_severity_scales' in v_def) = 0 then
    if position('perform private.register_add_device_days(p_register_id);' in v_def) = 0 then raise exception 'demo_seed_register_icu: the expected text was not found'; end if;
    v_def := replace(v_def, 'perform private.register_add_device_days(p_register_id);', 'perform private.register_add_device_days(p_register_id);
  perform private.register_add_severity_scales(p_register_id);');
  end if;
  if position('''severity_scales''' in v_def) = 0 then
    if position($o$'apache_score', v_apache, 'apache_postop', v_postop,$o$ in v_def) = 0 then raise exception 'demo_seed_register_icu: the APACHE values were not found'; end if;
    v_def := replace(v_def, $o$'apache_score', v_apache, 'apache_postop', v_postop,$o$,
      $n$'severity_scales', case when v_cardiac then jsonb_build_array('apache', 'euroscore') else jsonb_build_array('apache') end,
      'apache_score', v_apache, 'apache_postop', v_postop,$n$);
  end if;
  execute v_def;
end
$do$;

-- Τα υπάρχοντα μητρώα ΜΕΘ (ΙΑΣΩ και Demo).
do $$
declare v_id uuid;
begin
  for v_id in select id from public.department_registers where template_key = 'icu' and table_name is not null loop
    perform private.register_add_severity_scales(v_id);
  end loop;
end $$;
