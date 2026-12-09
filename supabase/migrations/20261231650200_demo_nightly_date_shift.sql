-- Τα Demo της βάσης μένουν «σημερινά» (ιδιοκτήτης, 09/12/2026, κατηγορία 3, σημείο 12).
-- Κάθε νύχτα, για κάθε οργανισμό Demo (organizations.is_demo) και μόνο για αυτόν, οι ημερομηνίες των δεδομένων του
-- προχωρούν όσες ημέρες πέρασαν από την προηγούμενη μετακίνηση. Μόνο UPDATE, μόνο γραμμές με organization_id Demo·
-- τα νοσοκομεία παραγωγής δεν αγγίζονται ποτέ.
-- 1. private.demo_date_shift: η ημέρα της τελευταίας μετακίνησης ανά Demo. Τα Demo που υπάρχουν ξεκινούν από σήμερα
--    (καμία αναδρομική μετακίνηση)· ένα νέο Demo ξεκινά από την ημέρα δημιουργίας του (τότε γεμίζει).
-- 2. private.demo_shift_org_dates: όλες οι στήλες ημερομηνίας και ώρας των πινάκων του οργανισμού
--    (private.organization_data_tables), εκτός από ιστορικό ελέγχου, ρυθμίσεις, συνδέσμους με λήξη και δεδομένα της
--    πλατφόρμας. Οι μηνιαίες περίοδοι (μήνας, αρχή και τέλος μήνα) προχωρούν κατά ημερολογιακό μήνα όταν αλλάζει ο μήνας·
--    οι συνεδρίες αιμοκάθαρσης κατά ολόκληρες εβδομάδες, ώστε να μένουν στις ημέρες του προγράμματος (Δ-Τ-Π ή Τ-Π-Σ).
--    Σε πίνακες με μοναδικότητα σε ημερομηνία η μετακίνηση γίνεται από την πιο πρόσφατη προς την παλαιότερη, ώστε να μη
--    συγκρούονται οι γραμμές. Οι triggers του πίνακα απενεργοποιούνται μόνο για τη μετακίνηση και ξαναενεργοποιούνται
--    αμέσως, μέσα στην ίδια συναλλαγή (ο πίνακας μένει κλειδωμένος ως το τέλος της, άρα καμία άλλη εγγραφή δεν περνά
--    χωρίς triggers): δεν γράφεται ιστορικό αλλαγών ούτε αλλάζει το «τελευταία ενημέρωση» για μια μετακίνηση.
--    Αν ο πίνακας είναι απασχολημένος (lock_timeout 3 s), παραλείπεται εκείνη τη νύχτα και καταγράφεται στο αποτέλεσμα.
-- 3. Τρέχει μέσα στη νυχτερινή εργασία limoxis-demo-housekeeping (private.platform_demo_housekeeping).

create table if not exists private.demo_date_shift (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  shifted_on date not null,
  last_days integer not null default 0,
  last_months integer not null default 0,
  last_week_days integer not null default 0,
  last_result jsonb,
  updated_at timestamptz not null default now()
);
alter table private.demo_date_shift enable row level security;
comment on table private.demo_date_shift is 'Demo: η ημέρα της τελευταίας νυχτερινής μετακίνησης των ημερομηνιών ανά οργανισμό Demo (20261231650200).';

-- Τα Demo που υπάρχουν ξεκινούν από σήμερα.
insert into private.demo_date_shift (organization_id, shifted_on)
select o.id, (now() at time zone 'Europe/Athens')::date from public.organizations o where o.is_demo
on conflict (organization_id) do nothing;

-- Μία ημερομηνία μετακινημένη: «days» κατά ημέρες, «months» κατά μήνες, «month_start» ο 1ος του μήνα κατά μήνες,
-- «month_end» το τέλος του μήνα κατά μήνες (ένα τέλος μέσα στον μήνα, π.χ. «ως σήμερα», κατά ημέρες μέσα στον νέο μήνα).
create or replace function private.demo_shift_value(p_value date, p_days integer, p_months integer, p_kind text)
returns date language sql immutable set search_path = ''
as $function$
  select case
    when p_value is null then null
    when p_kind = 'months' then (p_value + make_interval(months => p_months))::date
    when p_kind = 'month_start' and extract(day from p_value) = 1 then (p_value + make_interval(months => p_months))::date
    when p_kind = 'month_end' and extract(day from p_value + 1) = 1 then (date_trunc('month', p_value) + make_interval(months => p_months + 1))::date - 1
    when p_kind = 'month_end' then least(greatest(p_value + p_days, (date_trunc('month', p_value) + make_interval(months => p_months))::date),
                                         (date_trunc('month', p_value) + make_interval(months => p_months + 1))::date - 1)
    else p_value + p_days
  end
$function$;

-- Οι ώρες «at» μέσα σε λίστες json (ειδοποιήσεις και ημερολόγιο μιας ανάκλησης της κουζίνας).
create or replace function private.demo_shift_json_at(p_list jsonb, p_days integer)
returns jsonb language sql stable set search_path = ''
as $function$
  select coalesce(jsonb_agg(case when jsonb_typeof(x.e) = 'object' and coalesce(x.e ->> 'at', '') <> ''
      then jsonb_set(x.e, '{at}', to_jsonb(to_char(((x.e ->> 'at')::timestamptz + make_interval(days => p_days)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
      else x.e end order by x.ord), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_list) = 'array' then p_list else '[]'::jsonb end) with ordinality as x(e, ord)
$function$;

-- Οι ημερομηνίες ενός οργανισμού Demo, κατά p_days ημέρες, p_months μήνες (μηνιαίες περίοδοι) και p_week_days ημέρες
-- (πολλαπλάσιο της εβδομάδας, συνεδρίες αιμοκάθαρσης). Επιστρέφει τις γραμμές ανά πίνακα και όσους πίνακες απέτυχαν.
create or replace function private.demo_shift_org_dates(p_organization_id uuid, p_days integer, p_months integer, p_week_days integer)
returns jsonb language plpgsql set search_path = ''
as $function$
declare
  v_org uuid := p_organization_id;
  v_days integer := greatest(coalesce(p_days, 0), 0);
  v_months integer := greatest(coalesce(p_months, 0), 0);
  v_week_days integer := greatest(coalesce(p_week_days, 0), 0);
  -- Ιστορικό ελέγχου, ρυθμίσεις και ορισμοί, σύνδεσμοι και διακριτικά με λήξη, ουρές αποστολής, δεδομένα της πλατφόρμας.
  v_skip_tables text[] := array['organization_members', 'custom_roles', 'custom_role_capabilities', 'attachments', 'recycle_bin', 'system_audit_log',
    'clinical_audit_log', 'control_execution_revisions', 'committee_minutes_approval_history', 'training_history_events',
    'notification_outbox', 'content_translations', 'organization_translation_settings', 'external_reference_versions',
    'indicator_definitions', 'lira_knowledge_sources', 'lira_ai_provider_settings', 'prevention_bundle_templates',
    'department_register_fields', 'department_registers', 'clinical_scale_org_settings', 'environmental_standards',
    'master_library_items', 'who_ddd_reference', 'library_news', 'legacy_person_matches', 'protocol_text_versions',
    'hr_application_links', 'quality_supplier_renewal_settings'];
  v_skip_columns text[] := array['expires_at', 'token_expires_at', 'deleted_at', 'staging_purged_at', 'translated_at', 'configured_at', 'last_run_at', 'checked_at'];
  -- Πίνακες με μηνιαίες περιόδους (period_start ο 1ος, period_end το τέλος του μήνα).
  v_monthly text[] := array['antibiotic_dispensing_periods', 'antiseptic_consumption_periods', 'indicator_snapshots', 'patient_day_periods', 'waste_measurements'];
  v_lock text := current_setting('lock_timeout');
  v_enabled text[];
  v_modes text[];
  v_i integer;
  v_table regclass;
  v_name text;
  v_col record;
  v_kind text;
  v_expr text;
  v_sets text[];
  v_shifted text[];
  v_key text;
  v_value record;
  v_rows bigint;
  v_count bigint;
  v_err text;
  v_result jsonb := '{}'::jsonb;
  v_errors jsonb := '{}'::jsonb;
begin
  if not exists (select 1 from public.organizations o where o.id = v_org and o.is_demo) then
    raise exception 'Only Demo organizations have their dates shifted' using errcode = '42501';
  end if;
  if v_days = 0 and v_months = 0 and v_week_days = 0 then
    return jsonb_build_object('rows', v_result, 'errors', v_errors);
  end if;
  -- Χωρίς triggers: η μετακίνηση δεν είναι αλλαγή χρήστη (ούτε ιστορικό, ούτε κανόνες καταχώρισης).
  -- Ένας απασχολημένος πίνακας δεν κρατά τη νυχτερινή εργασία: παραλείπεται.
  perform set_config('lock_timeout', '3s', true);

  for v_table in select t from private.organization_data_tables() t loop
    select c.relname::text into v_name from pg_catalog.pg_class c where c.oid = v_table;
    continue when v_name = any (v_skip_tables) or v_name like 'platform\_%' or v_name like 'fm\_%' or v_name like 'account\_%';
    v_sets := '{}';
    v_shifted := '{}';
    for v_col in
      select a.attname::text as name, format_type(a.atttypid, a.atttypmod) as type
      from pg_catalog.pg_attribute a
      where a.attrelid = v_table and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
        and format_type(a.atttypid, a.atttypmod) in ('date', 'timestamp with time zone', 'timestamp without time zone')
        and a.attname::text <> all (v_skip_columns)
      order by a.attnum
    loop
      v_expr := null;
      if v_name = 'dialysis_sessions' and v_col.name = 'session_date' then
        if v_week_days > 0 then v_expr := format('%I + %s', v_col.name, v_week_days); end if;
      elsif v_col.type = 'date' then
        v_kind := case
          when v_name = 'dialysis_census' and v_col.name = 'census_date' then 'months'
          when v_col.name in ('month', 'period_month') then 'month_start'
          when v_name = any (v_monthly) and v_col.name = 'period_start' then 'month_start'
          when v_name = any (v_monthly) and v_col.name = 'period_end' then 'month_end'
          else 'days' end;
        if v_kind = 'days' then
          if v_days > 0 then v_expr := format('%I + %s', v_col.name, v_days); end if;
        elsif v_months > 0 or (v_kind = 'month_end' and v_days > 0) then
          v_expr := format('private.demo_shift_value(%I, %s, %s, %L)', v_col.name, v_days, v_months, v_kind);
        end if;
      elsif v_days > 0 then
        -- Η δημιουργία και η τελευταία ενημέρωση δεν περνούν το «τώρα».
        if v_col.name in ('created_at', 'updated_at') then
          v_expr := format('least(%I + make_interval(days => %s), %s)', v_col.name, v_days,
            case when v_col.type = 'timestamp with time zone' then 'now()' else 'localtimestamp' end);
        else
          v_expr := format('%I + make_interval(days => %s)', v_col.name, v_days);
        end if;
      end if;
      if v_expr is not null then
        v_sets := v_sets || format('%I = %s', v_col.name, v_expr);
        v_shifted := v_shifted || v_col.name;
      end if;
    end loop;
    continue when cardinality(v_sets) = 0;

    -- Μοναδικότητα σε μετακινούμενη ημερομηνία: από την πιο πρόσφατη τιμή προς την παλαιότερη.
    select a.attname::text into v_key
    from pg_catalog.pg_index x
    cross join lateral unnest(x.indkey::smallint[]) with ordinality as k(attnum, ord)
    join pg_catalog.pg_attribute a on a.attrelid = x.indrelid and a.attnum = k.attnum
    where x.indrelid = v_table and x.indisunique and a.attname::text = any (v_shifted)
    order by k.ord
    limit 1;

    begin
      -- Μόνο οι ενεργοί triggers του χρήστη· ξαναενεργοποιούνται με την ίδια λειτουργία (O, A ή R).
      select coalesce(array_agg(t.tgname::text order by t.tgname), '{}'), coalesce(array_agg(t.tgenabled::text order by t.tgname), '{}')
      into v_enabled, v_modes
      from pg_catalog.pg_trigger t
      where t.tgrelid = v_table and not t.tgisinternal and t.tgenabled <> 'D';
      for v_i in 1 .. cardinality(v_enabled) loop
        execute format('alter table %s disable trigger %I', v_table, v_enabled[v_i]);
      end loop;
      if v_key is null then
        execute format('update %s set %s where organization_id = $1', v_table, array_to_string(v_sets, ', ')) using v_org;
        get diagnostics v_rows = row_count;
      else
        v_rows := 0;
        for v_value in execute format('select distinct %1$I as v from %2$s where organization_id = $1 and %1$I is not null order by 1 desc', v_key, v_table) using v_org loop
          execute format('update %s set %s where organization_id = $1 and %I = $2', v_table, array_to_string(v_sets, ', '), v_key) using v_org, v_value.v;
          get diagnostics v_count = row_count;
          v_rows := v_rows + v_count;
        end loop;
        execute format('update %s set %s where organization_id = $1 and %I is null', v_table, array_to_string(v_sets, ', '), v_key) using v_org;
        get diagnostics v_count = row_count;
        v_rows := v_rows + v_count;
      end if;
      if v_name = 'kitchen_recalls' and v_days > 0 then
        update public.kitchen_recalls r set notifications = private.demo_shift_json_at(r.notifications, v_days), log = private.demo_shift_json_at(r.log, v_days)
        where r.organization_id = v_org;
      end if;
      for v_i in 1 .. cardinality(v_enabled) loop
        execute format('alter table %s enable %s trigger %I', v_table,
          case v_modes[v_i] when 'A' then 'always' when 'R' then 'replica' else '' end, v_enabled[v_i]);
      end loop;
      if v_rows > 0 then v_result := v_result || jsonb_build_object(v_name, v_rows); end if;
    exception when others then
      get stacked diagnostics v_err = message_text;
      v_errors := v_errors || jsonb_build_object(v_name, v_err);
    end;
  end loop;

  perform set_config('lock_timeout', v_lock, true);
  return jsonb_build_object('rows', v_result, 'errors', v_errors);
end;
$function$;

-- Όλα τα Demo: όσες ημέρες πέρασαν από την τελευταία μετακίνηση (σε ώρα Αθήνας)· οι συνεδρίες αιμοκάθαρσης μόλις
-- η τελευταία τους μείνει πίσω μία ή περισσότερες ολόκληρες εβδομάδες. Ένα Demo που αποτυγχάνει δεν σταματά τα άλλα.
create or replace function private.demo_shift_dates()
returns jsonb language plpgsql set search_path = ''
as $function$
declare
  v_today date := (now() at time zone 'Europe/Athens')::date;
  v_org record;
  v_state private.demo_date_shift%rowtype;
  v_days integer;
  v_months integer;
  v_last date;
  v_week integer;
  v_result jsonb;
  v_err text;
  v_all jsonb := '{}'::jsonb;
begin
  for v_org in select o.id, o.created_at from public.organizations o where o.is_demo order by o.created_at loop
    begin
      insert into private.demo_date_shift (organization_id, shifted_on)
      values (v_org.id, least(v_today, (v_org.created_at at time zone 'Europe/Athens')::date))
      on conflict (organization_id) do nothing;
      select * into v_state from private.demo_date_shift s where s.organization_id = v_org.id for update;
      v_days := v_today - v_state.shifted_on;
      v_months := (extract(year from v_today)::integer * 12 + extract(month from v_today)::integer)
        - (extract(year from v_state.shifted_on)::integer * 12 + extract(month from v_state.shifted_on)::integer);
      v_last := (select max(s.session_date) from public.dialysis_sessions s where s.organization_id = v_org.id);
      v_week := case when v_last is not null and v_today - v_last >= 7 then 7 * ((v_today - v_last) / 7) else 0 end;
      if v_days > 0 or v_week > 0 then
        v_result := private.demo_shift_org_dates(v_org.id, greatest(v_days, 0), greatest(v_months, 0), v_week);
        update private.demo_date_shift
           set shifted_on = greatest(shifted_on, v_today), last_days = greatest(v_days, 0), last_months = greatest(v_months, 0), last_week_days = v_week,
               last_result = v_result, updated_at = now()
         where organization_id = v_org.id;
        v_all := v_all || jsonb_build_object(v_org.id::text, jsonb_build_object('days', greatest(v_days, 0), 'months', greatest(v_months, 0), 'weekDays', v_week, 'errors', v_result -> 'errors'));
      end if;
    exception when others then
      get stacked diagnostics v_err = message_text;
      v_all := v_all || jsonb_build_object(v_org.id::text, jsonb_build_object('error', v_err));
    end;
  end loop;
  return v_all;
end;
$function$;

-- Η νυχτερινή εργασία limoxis-demo-housekeeping: όπως πριν (λήξη των Demo), και η μετακίνηση των ημερομηνιών τους.
create or replace function private.platform_demo_housekeeping()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_count integer := (select count(*) from public.platform_demo_entitlements e where e.status = 'active' and e.valid_until < current_date);
begin
  update public.platform_demo_entitlements e set status = 'expired', updated_at = now()
   where e.status = 'active' and e.valid_until < current_date;
  -- Τα Demo της βάσης μένουν «σημερινά» (20261231650200)· ένα σφάλμα εδώ δεν σταματά την υπόλοιπη εργασία.
  begin
    perform private.demo_shift_dates();
  exception when others then
    raise warning 'demo_shift_dates: %', sqlerrm;
  end;
  return v_count;
end;
$function$;
