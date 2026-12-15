-- Live messages for indicators (owner, 15/12/2026): when a month closes, each indicator with a target is compared with
-- its target and with the month before. Crossing to the wrong side sends a red card («Εκτός στόχου»), coming back
-- within the target a green one («Πίσω στον στόχο»), once per indicator and month, in the bell as well.
-- Recipients: a department's indicator → its department manager, the infection control team and the quality manager;
-- a hospital-wide one → the infection control team, the quality manager and the administration.
--
-- Production hospitals do not store monthly values (the screens compute them from the records through
-- get_indicator_metric_snapshot, which needs a signed-in user). So the check runs in small steps (one hospital or one
-- department and one month per call, about a second each) started in the background when someone from infection
-- control, quality or the administration opens the app, from the 5th of the next month (time for the month's data to
-- be entered). What has been computed is kept, so each step runs once per hospital, department and month.

create table if not exists private.indicator_alert_runs (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid references public.departments(id) on delete cascade,
  period_start date not null,
  ran_at timestamptz not null default now(),
  ran_by uuid,
  constraint indicator_alert_runs_unique unique nulls not distinct (organization_id, department_id, period_start)
);
alter table private.indicator_alert_runs enable row level security;

create table if not exists private.indicator_alert_values (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid references public.departments(id) on delete cascade,
  period_start date not null,
  indicator_key text not null,
  value numeric not null,
  target_value numeric not null,
  direction text not null,
  computed_at timestamptz not null default now(),
  constraint indicator_alert_values_unique unique nulls not distinct (organization_id, department_id, period_start, indicator_key)
);
alter table private.indicator_alert_values enable row level security;

-- 72,5 / 72.5 and the unit (no space before %).
create or replace function private.indicator_alert_number(p_value numeric, p_unit text, p_greek boolean)
returns text
language sql
immutable
set search_path to ''
as $function$
  select case when p_greek then replace(trim_scale(round(p_value, 1))::text, '.', ',') else trim_scale(round(p_value, 1))::text end
    || case when nullif(p_unit, '') is null then '' when p_unit = '%' then '%' else ' ' || p_unit end;
$function$;

create or replace function private.indicator_alert_month(p_month date, p_greek boolean)
returns text
language sql
immutable
set search_path to ''
as $function$
  select (case when p_greek
    then array['Ιανουάριος','Φεβρουάριος','Μάρτιος','Απρίλιος','Μάιος','Ιούνιος','Ιούλιος','Αύγουστος','Σεπτέμβριος','Οκτώβριος','Νοέμβριος','Δεκέμβριος']
    else array['January','February','March','April','May','June','July','August','September','October','November','December'] end)[extract(month from p_month)::int];
$function$;

-- One step: returns true while there is more to do (the app calls it again), false when the month is done.
create or replace function public.indicator_alerts_step(p_organization_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_today date := (now() at time zone 'Europe/Athens')::date;
  v_month date := (date_trunc('month', (now() at time zone 'Europe/Athens')::date) - interval '1 month')::date;
  v_previous date := (date_trunc('month', (now() at time zone 'Europe/Athens')::date) - interval '2 months')::date;
  v_department uuid; v_period date; v_claimed integer; v_metrics jsonb; v_department_el text; v_department_en text;
  d record; v_num numeric; v_den numeric; v_value numeric; v_source text; v_before record; v_breach boolean; v_was_breach boolean;
  v_kind text; v_roles text[]; v_entity uuid; v_title_el text; v_title_en text; v_body_el text; v_body_en text;
begin
  if (select auth.uid()) is null or p_organization_id is null then
    return false;
  end if;
  if not (public.current_user_is_platform_owner()
    or public.current_user_has_org_role(p_organization_id, array['infection_control_lead', 'infection_control_member', 'quality_manager', 'hospital_admin', 'hospital_director']::public.app_role[])) then
    return false;
  end if;
  if extract(day from v_today) < 5 then
    return false;
  end if;

  -- The next hospital/department and month still to compute: the hospital first, then each department that has a
  -- department manager; the month before first, so the comparison has something to compare with.
  select s.department_id, p.period_start into v_department, v_period
  from (
    select null::uuid as department_id, 0 as ord
    union
    select sc.department_id, 1
    from public.organization_members m
    join public.organization_member_scopes sc on sc.membership_id = m.id
    where m.organization_id = p_organization_id and m.status = 'active' and m.role::text = 'department_manager' and sc.department_id is not null
  ) s
  cross join (values (v_previous), (v_month)) as p(period_start)
  where not exists (select 1 from private.indicator_alert_runs r
    where r.organization_id = p_organization_id and r.department_id is not distinct from s.department_id and r.period_start = p.period_start)
  order by s.ord, s.department_id, p.period_start
  limit 1;
  if v_period is null then
    return false;
  end if;

  -- Claim the step (two people opening the app at once do it once).
  insert into private.indicator_alert_runs (organization_id, department_id, period_start, ran_by)
  values (p_organization_id, v_department, v_period, auth.uid())
  on conflict do nothing;
  get diagnostics v_claimed = row_count;
  if v_claimed = 0 then
    return true;
  end if;

  begin
    v_metrics := public.get_indicator_metric_snapshot(p_organization_id, v_period, (v_period + interval '1 month' - interval '1 day')::date, v_department);
  exception when others then
    return true;
  end;
  if v_metrics is null then
    return true;
  end if;

  select d2.name, d2.name into v_department_el, v_department_en
  from public.departments d2 where d2.id = v_department;

  -- The hospital's indicators as the Indicators screen shows them: its own version over the shared one, the switched
  -- off shared ones left out, automatic ones with a target and a direction, valid in the month; a department only
  -- those meant for it.
  for d in
    select x.* from public.indicator_definitions x
    where x.status = 'active' and (x.organization_id = p_organization_id or x.organization_id is null)
      and not (x.organization_id is null and exists (select 1 from public.indicator_definitions own
        where own.organization_id = p_organization_id and own.status = 'active' and own.indicator_key = x.indicator_key))
      and not (x.organization_id is null and exists (select 1 from public.organization_indicator_settings o
        where o.organization_id = p_organization_id and o.indicator_key = x.indicator_key and o.enabled = false))
      and coalesce(x.calculation_type, 'auto') <> 'manual' and x.target_value is not null and x.direction in ('higher', 'lower')
      and nullif(x.numerator_metric, '') is not null
      and (x.effective_from is null or x.effective_from <= (v_period + interval '1 month' - interval '1 day')::date)
      and (x.effective_to is null or x.effective_to >= v_period)
      and (v_department is null or jsonb_typeof(x.visible_department_ids) is distinct from 'array' or jsonb_array_length(x.visible_department_ids) = 0
        or x.visible_department_ids ? v_department::text)
  loop
    -- The same rules as calculateCloudDefinition: no value is «not measured», never zero.
    if jsonb_typeof(v_metrics -> d.numerator_metric) is distinct from 'number' then
      continue;
    end if;
    v_num := (v_metrics ->> d.numerator_metric)::numeric;
    if d.numerator_metric in ('abhr_litres', 'antibiotic_ddd_total', 'aware_access_ddd_total') and v_num = 0 then
      continue;
    end if;
    v_source := case when d.numerator_metric ~ '^(bacteremia_|mdr_isolation_|mdro_bsi)' then 'microbiology_results_in_period'
      when d.numerator_metric = 'audit_major_findings' then 'audit_answers_applicable'
      when d.numerator_metric = 'open_high_incidents' then 'incidents_recorded' end;
    if v_source is not null and jsonb_typeof(v_metrics -> v_source) = 'number' and (v_metrics ->> v_source)::numeric = 0 then
      continue;
    end if;
    if nullif(d.denominator_metric, '') is not null then
      if jsonb_typeof(v_metrics -> d.denominator_metric) is distinct from 'number' then
        continue;
      end if;
      v_den := (v_metrics ->> d.denominator_metric)::numeric;
      if v_den = 0 then
        continue;
      end if;
      v_value := round(v_num / v_den * coalesce(d.multiplier, 1), 1);
    else
      v_value := round(v_num * coalesce(d.multiplier, 1), 1);
    end if;

    insert into private.indicator_alert_values (organization_id, department_id, period_start, indicator_key, value, target_value, direction)
    values (p_organization_id, v_department, v_period, d.indicator_key, v_value, d.target_value, d.direction)
    on conflict on constraint indicator_alert_values_unique do update set value = excluded.value, target_value = excluded.target_value, direction = excluded.direction, computed_at = now();

    -- Messages only for the month that just closed, and only when it crossed the target since the month before.
    continue when v_period <> v_month;
    select * into v_before from private.indicator_alert_values b
    where b.organization_id = p_organization_id and b.department_id is not distinct from v_department and b.period_start = v_previous and b.indicator_key = d.indicator_key;
    continue when not found;
    v_breach := case when d.direction = 'higher' then v_value < d.target_value else v_value > d.target_value end;
    v_was_breach := case when d.direction = 'higher' then v_before.value < d.target_value else v_before.value > d.target_value end;
    continue when v_breach = v_was_breach;

    v_kind := case when v_breach then 'indicator_breach' else 'indicator_recovered' end;
    v_roles := case when v_department is null
      then array['infection_control_lead', 'infection_control_member', 'quality_manager', 'hospital_admin', 'hospital_director']
      else array['department_manager', 'infection_control_lead', 'infection_control_member', 'quality_manager'] end;
    v_entity := md5(concat_ws('|', 'indicator', p_organization_id, coalesce(v_department::text, 'hospital'), d.indicator_key, v_period))::uuid;
    v_title_el := case when v_breach then 'Εκτός στόχου: ' else 'Πίσω στον στόχο: ' end || coalesce(nullif(d.title_el, ''), d.indicator_key);
    v_title_en := case when v_breach then 'Off target: ' else 'Back on target: ' end || coalesce(nullif(d.title_en, ''), nullif(d.title_el, ''), d.indicator_key);
    v_body_el := concat_ws(' · ', v_department_el,
      private.indicator_alert_month(v_period, true) || ': ' || private.indicator_alert_number(v_value, d.unit, true)
        || ' (στόχος ' || private.indicator_alert_number(d.target_value, d.unit, true) || ')',
      private.indicator_alert_month(v_previous, true) || ': ' || private.indicator_alert_number(v_before.value, d.unit, true));
    v_body_en := concat_ws(' · ', v_department_en,
      private.indicator_alert_month(v_period, false) || ': ' || private.indicator_alert_number(v_value, coalesce(nullif(d.unit_en, ''), d.unit), false)
        || ' (target ' || private.indicator_alert_number(d.target_value, coalesce(nullif(d.unit_en, ''), d.unit), false) || ')',
      private.indicator_alert_month(v_previous, false) || ': ' || private.indicator_alert_number(v_before.value, coalesce(nullif(d.unit_en, ''), d.unit), false));

    -- Written here rather than through push_user_message: whoever started the check gets the message as well.
    insert into public.user_messages (organization_id, recipient_user_id, kind, tone, title_el, title_en, body_el, body_en, link, entity_type, entity_id)
    select p_organization_id, u.user_id, v_kind, case when v_breach then 'danger' else 'info' end,
      v_title_el, v_title_en, v_body_el, v_body_en, '/indicators', 'indicator_month', v_entity
    from private.user_message_members(p_organization_id, v_roles, v_department) as u(user_id)
    on conflict do nothing;
  end loop;
  return true;
end;
$function$;

-- Run by the owner in the SQL Editor (the agent does not run revoke):
revoke all on function public.indicator_alerts_step(uuid) from public, anon;
grant execute on function public.indicator_alerts_step(uuid) to authenticated;
