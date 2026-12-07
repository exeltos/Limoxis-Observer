-- Κουζίνα, φάση Β2 (ιδιοκτήτης 29/11/2026, «ναι ξεκίνα τη Β2»): η παραγωγή του FileMaker στον νυχτερινό συγχρονισμό, ημέρες
-- παραγωγής (KitchenPlan), αποψύξεις (Kitchen_DEFROZE), πολτοποιήσεις (Kitchen_Poltopoiisi), θερμικές επεξεργασίες
-- (Kitchen_ThermalProcess) και υλικά που χρησιμοποιήθηκαν (Kitchen_UsedMaterial). Όπως στην πρώτη μεταφορά (18/10):
-- - η ώρα δημιουργίας της εγγραφής είναι η ώρα δημιουργίας του FileMaker σε ώρα Αθήνας (private.fm_local_ts). Με αυτήν
--   αναγνωρίζεται ό,τι έχει ήδη περάσει: μόνο ό,τι λείπει προστίθεται, τίποτα δεν αλλάζει ή σβήνεται.
-- - ο λογαριασμός του FileMaker (CreatedBy, Validation Account) είναι το κινητό του εργαζομένου (employees.phone)· αλλιώς
--   κρατιέται όπως είναι (π.χ. «Chef»).
-- - ψύξη «5-60» = 5 °C σε 60 λεπτά· μια τιμή που δεν διαβάζεται ως αριθμός μένει ως κείμενο.
-- Επίσης διορθώνει τις παραγγελίες και παραλαβές του 20261231644000: οι ώρες του FileMaker είναι ώρα Αθήνας και ο
-- αποστολέας / παραλήπτης είναι το κινητό του εργαζομένου.

-- Ο εργαζόμενος ενός λογαριασμού του FileMaker (το κινητό του) και το όνομα που φαίνεται.
create or replace function private.fm_kitchen_person_id(p_account text)
returns uuid language sql stable set search_path to '' as $$
  select e.id from public.employees e
   where e.organization_id = private.fm_org() and btrim(coalesce(p_account, '')) ~ '^\d{8,}$'
     and right(regexp_replace(coalesce(e.phone, ''), '\D', '', 'g'), 10) = right(btrim(p_account), 10)
   order by (e.employment_status = 'active') desc, e.created_at limit 1
$$;
create or replace function private.fm_kitchen_person_name(p_account text)
returns text language sql stable set search_path to '' as $$
  select coalesce((select btrim(concat_ws(' ', e.first_name, e.last_name)) from public.employees e where e.id = private.fm_kitchen_person_id(p_account)),
                  nullif(btrim(p_account), ''))
$$;
-- Θερμοκρασία: «-18», «78», «4,5» → αριθμός· αλλιώς null (και η τιμή μένει ως κείμενο).
create or replace function private.fm_kitchen_temp(p_value text)
returns numeric language sql immutable set search_path to '' as $$
  select private.fm_kitchen_number(replace(replace(p_value, '°', ''), 'C', ''))
$$;
revoke all on function private.fm_kitchen_person_id(text) from public, anon, authenticated;
revoke all on function private.fm_kitchen_person_name(text) from public, anon, authenticated;

create or replace function private.fm_sync_kitchen_production()
returns jsonb language plpgsql security definer set search_path to '' as $fn$
declare
  v_org uuid := private.fm_org();
  v_days integer := 0; v_defrost integer := 0; v_puree integer := 0; v_thermal integer := 0; v_usage integer := 0;
begin
  if v_org is null then return null; end if;

  -- Ημέρες παραγωγής που λείπουν: μενού (το τυπικό μενού με το ίδιο κείμενο), απολύμανση λαχανικών / φρούτων, σημειώσεις.
  insert into public.kitchen_productions (organization_id, production_date, menu_id, menu_text, notes, disinfection_vegetables, disinfection_fruit,
    disinfection_notes, recorded_by_employee_id, recorded_by_name, source, created_at)
  select v_org, (p.data->>'Date')::date,
         (select m.id from public.kitchen_menus m where m.organization_id = v_org and private.fm_text(m.menu_text) = private.fm_text(p.data->>'Standard Menu LK') order by m.active desc limit 1),
         private.fm_text(p.data->>'Standard Menu LK'), private.fm_text(p.data->>'notes'),
         upper(coalesce(p.data->>'Apolimansi Vegetables', '')) = 'ΝΑΙ', upper(coalesce(p.data->>'Apolimansi Fruit', '')) = 'ΝΑΙ',
         private.fm_text(p.data->>'Apolimansi Notes'),
         private.fm_kitchen_person_id(p.data->>'CreatedBy'), private.fm_kitchen_person_name(p.data->>'CreatedBy'), 'filemaker',
         private.fm_local_ts(p.data->>'CreationTimestamp')
  from public.fm_stage_records p
  where p.base_table = 'KitchenPlan' and (p.data->>'Date') ~ '^\d{4}-\d{2}-\d{2}$' and private.fm_local_ts(p.data->>'CreationTimestamp') is not null
    and not exists (select 1 from public.kitchen_productions x where x.organization_id = v_org and x.created_at = private.fm_local_ts(p.data->>'CreationTimestamp'));
  get diagnostics v_days = row_count;

  -- Αποψύξεις που λείπουν, με την επαλήθευση HACCP του FileMaker.
  insert into public.kitchen_defrosting (organization_id, production_id, product_id, product_name, quantity, unit, method, started_at, start_temp, start_text,
    ended_at, end_temp, end_text, temperature_unparsed, verified_at, verified_by_employee_id, verified_by_name, notes, recorded_by_employee_id, recorded_by_name, source, created_at)
  select v_org, pd.id, pr.id, btrim(d.data->>'ProductName'), private.fm_kitchen_number(d.data->>'Quantity'), 'kg',
         case when d.data->>'START_METHOD' ~* 'συντήρ|ψυγ' then 'refrigerator' when d.data->>'START_METHOD' ~* 'φούρν|μικρο' then 'microwave'
              when d.data->>'START_METHOD' ~* 'νερ' then 'running_water' when d.data->>'START_METHOD' ~* 'μαγείρ|ψήσ' then 'cooking' end,
         private.fm_local_ts((d.data->>'START_DATE') || ' ' || coalesce(nullif(d.data->>'START_TIME', ''), '00:00:00')),
         private.fm_kitchen_temp(d.data->>'START_TEMP'), case when private.fm_kitchen_temp(d.data->>'START_TEMP') is null then nullif(btrim(d.data->>'START_TEMP'), '') end,
         case when nullif(d.data->>'END_DATE', '') is not null then private.fm_local_ts((d.data->>'END_DATE') || ' ' || coalesce(nullif(d.data->>'END_TIME', ''), '00:00:00')) end,
         private.fm_kitchen_temp(d.data->>'END_TEMP'), case when private.fm_kitchen_temp(d.data->>'END_TEMP') is null then nullif(btrim(d.data->>'END_TEMP'), '') end,
         (nullif(btrim(d.data->>'START_TEMP'), '') is not null and private.fm_kitchen_temp(d.data->>'START_TEMP') is null)
           or (nullif(btrim(d.data->>'END_TEMP'), '') is not null and private.fm_kitchen_temp(d.data->>'END_TEMP') is null),
         private.fm_local_ts(d.data->>'Validation Timestamp'),
         case when nullif(d.data->>'Validation Timestamp', '') is not null then private.fm_kitchen_person_id(d.data->>'Validation Account') end,
         case when nullif(d.data->>'Validation Timestamp', '') is not null then private.fm_kitchen_person_name(d.data->>'Validation Account') end,
         private.fm_text(d.data->>'Notes'),
         private.fm_kitchen_person_id(d.data->>'CreatedBy'), private.fm_kitchen_person_name(d.data->>'CreatedBy'), 'filemaker',
         private.fm_local_ts(d.data->>'CreationTimestamp')
  from public.fm_stage_records d
  left join public.fm_stage_records pp on pp.base_table = 'KitchenPlan' and pp.data->>'ProductionID_PrimaryKey' = d.data->>'ProductionID'
  left join public.kitchen_productions pd on pd.organization_id = v_org and pd.created_at = private.fm_local_ts(pp.data->>'CreationTimestamp')
  left join lateral (select p.id from public.kitchen_products p where p.organization_id = v_org and private.fm_kitchen_name(p.name) = private.fm_kitchen_name(d.data->>'ProductName') order by p.active desc limit 1) pr on true
  where d.base_table = 'Kitchen_DEFROZE' and nullif(btrim(d.data->>'ProductName'), '') is not null and (d.data->>'START_DATE') ~ '^\d{4}-\d{2}-\d{2}$'
    and private.fm_local_ts(d.data->>'CreationTimestamp') is not null
    and not exists (select 1 from public.kitchen_defrosting x where x.organization_id = v_org and x.created_at = private.fm_local_ts(d.data->>'CreationTimestamp'))
    and (nullif(d.data->>'END_DATE', '') is null
         or private.fm_local_ts((d.data->>'END_DATE') || ' ' || coalesce(nullif(d.data->>'END_TIME', ''), '00:00:00'))
            >= private.fm_local_ts((d.data->>'START_DATE') || ' ' || coalesce(nullif(d.data->>'START_TIME', ''), '00:00:00')));
  get diagnostics v_defrost = row_count;

  -- Πολτοποιήσεις που λείπουν: οπτικός έλεγχος και έλεγχος λεπίδας «Ναι / Όχι».
  insert into public.kitchen_pureeing (organization_id, production_id, pureed_on, method, product_name, visual_check, blade_check, notes,
    recorded_by_employee_id, recorded_by_name, source, created_at)
  select v_org, pd.id, coalesce(nullif(p.data->>'Date Poltopoiisis', '')::date, (p.data->>'Date')::date), 'pureeing', btrim(p.data->>'ProductName'),
         case p.data->>'OptikosElegxosPoltopoiisis' when 'Ναι' then true when 'Όχι' then false end,
         case p.data->>'Lepida Control1' when 'Ναι' then true when 'Όχι' then false end,
         private.fm_text(p.data->>'Notes'),
         private.fm_kitchen_person_id(p.data->>'CreatedBy'), private.fm_kitchen_person_name(p.data->>'CreatedBy'), 'filemaker',
         private.fm_local_ts(p.data->>'CreationTimestamp')
  from public.fm_stage_records p
  left join public.fm_stage_records pp on pp.base_table = 'KitchenPlan' and pp.data->>'ProductionID_PrimaryKey' = p.data->>'ProductionID'
  left join public.kitchen_productions pd on pd.organization_id = v_org and pd.created_at = private.fm_local_ts(pp.data->>'CreationTimestamp')
  where p.base_table = 'Kitchen_Poltopoiisi' and nullif(btrim(p.data->>'ProductName'), '') is not null and (p.data->>'Date') ~ '^\d{4}-\d{2}-\d{2}$'
    and private.fm_local_ts(p.data->>'CreationTimestamp') is not null
    and not exists (select 1 from public.kitchen_pureeing x where x.organization_id = v_org and x.created_at = private.fm_local_ts(p.data->>'CreationTimestamp'));
  get diagnostics v_puree = row_count;

  -- Θερμικές επεξεργασίες που λείπουν: μαγείρεμα, ψύξη («5-60» = 5 °C σε 60 λεπτά), αναθέρμανση, τηγάνισμα.
  insert into public.kitchen_thermal_processes (organization_id, production_id, process_date, dish_name, cooking_temp, cooking_text, chill_temp, chill_minutes, chill_text,
    reheat_temp, reheat_text, frying_temp, frying_text, temperature_unparsed, notes, recorded_by_employee_id, recorded_by_name, source, created_at)
  select v_org, pd.id, (t.data->>'Date')::date, btrim(t.data->>'ProductName'),
         private.fm_kitchen_temp(c.cook), case when private.fm_kitchen_temp(c.cook) is null then c.cook end,
         coalesce(private.fm_kitchen_temp(c.chill), private.fm_kitchen_temp(substring(c.chill from '^(-?[0-9]+(?:[.,][0-9]+)?)\s*-\s*[0-9]+$'))),
         substring(c.chill from '^-?[0-9]+(?:[.,][0-9]+)?\s*-\s*([0-9]+)$')::integer,
         case when private.fm_kitchen_temp(c.chill) is null and c.chill !~ '^-?[0-9]+(?:[.,][0-9]+)?\s*-\s*[0-9]+$' then c.chill end,
         private.fm_kitchen_temp(c.reheat), case when private.fm_kitchen_temp(c.reheat) is null then c.reheat end,
         private.fm_kitchen_temp(c.fry), case when private.fm_kitchen_temp(c.fry) is null then c.fry end,
         (c.cook is not null and private.fm_kitchen_temp(c.cook) is null) or (c.reheat is not null and private.fm_kitchen_temp(c.reheat) is null)
           or (c.fry is not null and private.fm_kitchen_temp(c.fry) is null)
           or (c.chill is not null and private.fm_kitchen_temp(c.chill) is null and c.chill !~ '^-?[0-9]+(?:[.,][0-9]+)?\s*-\s*[0-9]+$'),
         private.fm_text(t.data->>'Notes'),
         private.fm_kitchen_person_id(t.data->>'CreatedBy'), private.fm_kitchen_person_name(t.data->>'CreatedBy'), 'filemaker',
         private.fm_local_ts(t.data->>'CreationTimestamp')
  from public.fm_stage_records t
  cross join lateral (select nullif(btrim(t.data->>'CookedTemperature'), '') as cook, nullif(btrim(t.data->>'TemperatureAfterChiller'), '') as chill,
                             nullif(btrim(t.data->>'TemperatureAnathermansi'), '') as reheat, nullif(btrim(t.data->>'TemperatureFried'), '') as fry) c
  left join public.fm_stage_records pp on pp.base_table = 'KitchenPlan' and pp.data->>'ProductionID_PrimaryKey' = t.data->>'ProductionID'
  left join public.kitchen_productions pd on pd.organization_id = v_org and pd.created_at = private.fm_local_ts(pp.data->>'CreationTimestamp')
  where t.base_table = 'Kitchen_ThermalProcess' and nullif(btrim(t.data->>'ProductName'), '') is not null and (t.data->>'Date') ~ '^\d{4}-\d{2}-\d{2}$'
    and private.fm_local_ts(t.data->>'CreationTimestamp') is not null
    and not exists (select 1 from public.kitchen_thermal_processes x where x.organization_id = v_org and x.created_at = private.fm_local_ts(t.data->>'CreationTimestamp'));
  get diagnostics v_thermal = row_count;

  -- Υλικά που χρησιμοποιήθηκαν: η παρτίδα της παραλαβής από την ετικέτα της («12/10/2026_Κοτόπουλα μπούτια»).
  insert into public.kitchen_material_usage (organization_id, production_id, receipt_item_id, product_id, product_name, lot_label, dish_name, used_on, quantity, unit, notes,
    recorded_by_employee_id, recorded_by_name, source, created_at)
  select v_org, pd.id, ri.id, ri.product_id, coalesce(ri.product_name, nullif(split_part(u.data->>'ProductDate', '_', 2), ''), btrim(u.data->>'ProductName')),
         nullif(btrim(u.data->>'ProductDate'), ''), nullif(btrim(u.data->>'ProductName'), ''), (u.data->>'Date')::date,
         greatest(private.fm_kitchen_number(u.data->>'Quantity'), 0), private.fm_kitchen_unit(u.data->>'Unit'), private.fm_text(u.data->>'Notes'),
         private.fm_kitchen_person_id(u.data->>'CreatedBy'), private.fm_kitchen_person_name(u.data->>'CreatedBy'), 'filemaker',
         private.fm_local_ts(u.data->>'CreationTimestamp')
  from public.fm_stage_records u
  left join public.fm_stage_records pp on pp.base_table = 'KitchenPlan' and pp.data->>'ProductionID_PrimaryKey' = u.data->>'ProductionID'
  left join public.kitchen_productions pd on pd.organization_id = v_org and pd.created_at = private.fm_local_ts(pp.data->>'CreationTimestamp')
  left join lateral (select i.id, i.product_id, i.product_name from public.kitchen_receipt_items i
                      where i.organization_id = v_org and i.lot_label = btrim(u.data->>'ProductDate') order by i.created_at desc limit 1) ri on true
  where u.base_table = 'Kitchen_UsedMaterial' and (u.data->>'Date') ~ '^\d{4}-\d{2}-\d{2}$'
    and coalesce(nullif(btrim(u.data->>'ProductDate'), ''), nullif(btrim(u.data->>'ProductName'), '')) is not null
    and private.fm_local_ts(u.data->>'CreationTimestamp') is not null
    and not exists (select 1 from public.kitchen_material_usage x where x.organization_id = v_org and x.created_at = private.fm_local_ts(u.data->>'CreationTimestamp'));
  get diagnostics v_usage = row_count;

  return jsonb_build_object('days', v_days, 'defrosting', v_defrost, 'pureeing', v_puree, 'thermal', v_thermal, 'usage', v_usage);
end;
$fn$;
revoke all on function private.fm_sync_kitchen_production() from public, anon, authenticated;

-- Παραγγελίες και παραλαβές (20261231644000): ώρες του FileMaker σε ώρα Αθήνας, αποστολέας / παραλήπτης με το όνομά του.
do $do$
declare
  v_def text;
begin
  select pg_get_functiondef('private.fm_sync_kitchen()'::regprocedure) into v_def;
  if position('fm_kitchen_person_name' in v_def) > 0 then return; end if;
  v_def := regexp_replace(v_def, $r$nullif\(([a-z]\.data->>'[^']+'), ''\)::timestamptz$r$, 'private.fm_local_ts(\1)', 'g');
  v_def := replace(v_def, $o$(o.data->>'CreationTimestamp')::timestamptz::date$o$, $n$private.fm_local_ts(o.data->>'CreationTimestamp')::date$n$);
  v_def := replace(v_def, $o$nullif(btrim(o.data->>'send by'), '')$o$, $n$private.fm_kitchen_person_name(o.data->>'send by')$n$);
  v_def := replace(v_def, $o$nullif(btrim(p.data->>'Paralavi_Responsibles'), '')$o$, $n$private.fm_kitchen_person_name(coalesce(nullif(btrim(p.data->>'Paralavi_Responsibles'), ''), p.data->>'CreatedBy'))$n$);
  if v_def ~ '::timestamptz' then raise exception 'fm_sync_kitchen: a FileMaker time was left in UTC'; end if;
  execute v_def;
end
$do$;

-- Οι παραγγελίες και οι παραλαβές που πέρασαν στις 29/11 με τις ώρες σε UTC (οι παραλαβές της πρώτης μεταφοράς έχουν ήδη
-- την ώρα Αθήνας και δεν αλλάζουν): ώρα Αθήνας και όνομα.
update public.kitchen_orders k
   set closed_at = case when k.closed_at is not null then coalesce(private.fm_local_ts(o.data->>'ModificationTimestamp'), k.closed_at) end,
       created_at = coalesce(private.fm_local_ts(o.data->>'CreationTimestamp'), k.created_at)
  from public.fm_stage_records o
 where o.base_table = 'Orders' and k.organization_id = private.fm_org() and k.source = 'filemaker' and k.external_id = o.data->>'PrimaryKey';
update public.kitchen_receipts r
   set created_at = coalesce(private.fm_local_ts(p.data->>'CreationTimestamp'), r.created_at),
       receiver_name = private.fm_kitchen_person_name(coalesce(nullif(btrim(p.data->>'Paralavi_Responsibles'), ''), p.data->>'CreatedBy')),
       receiver_employee_id = private.fm_kitchen_person_id(coalesce(nullif(btrim(p.data->>'Paralavi_Responsibles'), ''), p.data->>'CreatedBy'))
  from public.fm_stage_records p
 where p.base_table = 'Paralaves' and r.organization_id = private.fm_org() and r.source = 'filemaker' and r.external_id = p.data->>'PAralaviID_PrimaryKey'
   and r.created_at = (p.data->>'CreationTimestamp')::timestamptz;

-- Οι πίνακες της παραγωγής στο νυχτερινό διάβασμα και η παραγωγή στον νυχτερινό συγχρονισμό, μετά τις παραλαβές (τα υλικά
-- βρίσκουν την παρτίδα τους).
create or replace function private.fm_sync_tables()
returns text[] language sql immutable set search_path to '' as $$
  select array['PerformedControls', 'People', 'Departments', 'Controls', 'Training', 'Training Participants', 'Meeting_REVIEWS', 'Μeeting_Decisions',
               'Commitees', 'Commitees_REVIEWS', 'Commitees_Decisions', 'IncidentManagement', 'Death', 'Deviations',
               'Indicators TEP', 'Indicators Α.Τ', 'Indicators Ενδοσκοπικό', 'Indicators eyelab', 'Indicator ΜΕΝΝ',
               'Contacts', 'Contacts Documents', 'Contacts Contact', 'Supplier Evaluation',
               'Orders', 'Order Prodacts', 'Paralaves', 'Paralaves_Products',
               'KitchenPlan', 'Kitchen_DEFROZE', 'Kitchen_Poltopoiisi', 'Kitchen_ThermalProcess', 'Kitchen_UsedMaterial']
$$;
do $do$
declare
  v_def text;
  v_old text := $o$'kitchen', private.fm_sync_kitchen(),$o$;
  v_new text := $n$'kitchen', private.fm_sync_kitchen(), 'kitchen_production', private.fm_sync_kitchen_production(),$n$;
begin
  select pg_get_functiondef('private.fm_sync_all()'::regprocedure) into v_def;
  if position('fm_sync_kitchen_production' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'fm_sync_all: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;
