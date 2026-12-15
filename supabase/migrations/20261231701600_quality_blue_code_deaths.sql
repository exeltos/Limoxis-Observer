-- A blue code that failed is a death too (owner, 15/12/2026): its death details are kept beside the blue code's, and the
-- FileMaker Death records linked to such a blue code are brought over (inserts only).

create or replace function private.fm_fill_death(p_incident uuid, d jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_neonate boolean;
begin
  select q.organization_id into v_org from public.quality_incidents q where q.id = p_incident and q.event_type in ('death', 'blue_code');
  if v_org is null or d is null then return; end if;
  v_neonate := lower(coalesce(d->>'CreatedBy', '')) in ('newborn', 'nicu') or nullif(btrim(coalesce(d->>'Newborn_surname', '')), '') is not null;
  insert into public.quality_incident_deaths (incident_id, organization_id, death_date, death_time, admission_date, case_number, registry_number, sex,
    autopsy_referral, is_neonate, newborn_surname, mother_name, burial, kya, doctor_employee_id, doctor_label, evaluator_employee_id, evaluator_label, status)
  values (p_incident, v_org,
    case when d->>'Date of exit' ~ '^\d{4}-\d{2}-\d{2}$' then (d->>'Date of exit')::date end,
    private.fm_death_time(d->>'Time'),
    case when d->>'Date of entry' ~ '^\d{4}-\d{2}-\d{2}$' then (d->>'Date of entry')::date end,
    private.fm_text(d->>'Kodikos Eisagogis'), private.fm_text(d->>'Patient ID'),
    case d->>'sex' when 'Άρρεν' then 'male' when 'Θήλυ' then 'female' end,
    case when d->>'mortuary' = 'Ναι' then true when d->>'mortuary' in ('Όχι', 'Οχι') then false end,
    v_neonate,
    case when v_neonate then private.fm_text(d->>'Newborn_surname') end,
    case when v_neonate then private.fm_text(d->>'Mothers_name surname') end,
    case when not v_neonate then null when upper(coalesce(d->>'Ταφή', '')) like 'ΓΟΝ%' then 'parents' when nullif(btrim(coalesce(d->>'Ταφή', '')), '') is not null then 'hospital' end,
    case when v_neonate then null when d->>'ΚΥΑ' = 'Ναι' then true when d->>'ΚΥΑ' in ('Όχι', 'Οχι') then false end,
    private.fm_employee_by_name(v_org, d->>'Doctor'), private.fm_text(d->>'Doctor'),
    private.fm_employee_by_name(v_org, d->>'Evaluator'), private.fm_text(d->>'Evaluator'),
    case when d->>'status' = 'Ολοκληρωμένη' then 'completed' end)
  on conflict (incident_id) do nothing;
end;
$$;

-- A blue code with a FileMaker death record failed: its outcome says so where it is empty.
update public.quality_incident_blue_codes b set outcome = 'unsuccessful'
from public.fm_stage_links l
where l.base_table = 'Death' and l.target_table = 'quality_incidents' and l.target_id = b.incident_id and b.outcome is null;

do $$
declare r record;
begin
  for r in
    select l.target_id as incident_id, d.data
    from public.fm_stage_records d
    join public.fm_stage_links l on l.base_table = 'Death' and l.record_id = d.record_id and l.target_table = 'quality_incidents'
    join public.quality_incidents q on q.id = l.target_id and q.event_type = 'blue_code'
    where d.base_table = 'Death'
  loop
    perform private.fm_fill_death(r.incident_id, r.data);
  end loop;
end
$$;
