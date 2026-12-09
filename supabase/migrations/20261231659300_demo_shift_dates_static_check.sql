-- Η νυχτερινή μετακίνηση ημερομηνιών του demo περνά τον στατικό έλεγχο plpgsql_check:
-- η τιμή του μοναδικού κλειδιού διαβάζεται ως κείμενο αντί για εγγραφή με άγνωστα πεδία.
-- Το create or replace κρατά τα υπάρχοντα δικαιώματα της συνάρτησης.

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
  v_value text;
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
        for v_value in execute format('select s.%1$I::text from (select distinct %1$I from %2$s where organization_id = $1 and %1$I is not null) s order by s.%1$I desc', v_key, v_table) using v_org loop
          execute format('update %s set %s where organization_id = $1 and %I::text = $2', v_table, array_to_string(v_sets, ', '), v_key) using v_org, v_value;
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

