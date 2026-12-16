-- Death details of a quality incident (owner, 15/12/2026): the FileMaker «ΣΤΟΙΧΕΙΑ ΘΑΝΑΤΟΥ» form.
-- One row per incident of type death: when the patient died, the admission, the case and registry numbers, sex, the autopsy
-- referral, for a neonate the newborn's surname, the mother and who buries, otherwise the joint ministerial decision (Κ.Υ.Α.),
-- the treating doctor, the evaluator and the status. Then the FileMaker Death records are brought over (inserts only).

create table if not exists public.quality_incident_deaths (
  incident_id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  death_date date,
  death_time time,
  admission_date date,
  case_number text,
  registry_number text,
  sex text check (sex in ('male', 'female')),
  autopsy_referral boolean,
  is_neonate boolean,
  newborn_surname text,
  mother_name text,
  burial text check (burial in ('hospital', 'parents')),
  kya boolean,
  doctor_employee_id uuid references public.employees(id) on delete set null,
  doctor_label text,
  evaluator_employee_id uuid references public.employees(id) on delete set null,
  evaluator_label text,
  status text check (status in ('pending', 'completed')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  foreign key (incident_id, organization_id) references public.quality_incidents(id, organization_id) on delete cascade
);
create index if not exists quality_incident_deaths_org_idx on public.quality_incident_deaths (organization_id);
create index if not exists quality_incident_deaths_parent_idx on public.quality_incident_deaths (incident_id, organization_id);
create index if not exists quality_incident_deaths_doctor_idx on public.quality_incident_deaths (doctor_employee_id);
create index if not exists quality_incident_deaths_evaluator_idx on public.quality_incident_deaths (evaluator_employee_id);
comment on table public.quality_incident_deaths is 'Death details of an incident (1:1), the FileMaker «ΣΤΟΙΧΕΙΑ ΘΑΝΑΤΟΥ» form.';

alter table public.quality_incident_deaths enable row level security;

-- The same policies as the other detail blocks (read, insert, update, delete, module and network gates): copied from the
-- obstetric block, so the two never differ.
do $$
declare p record; v_sql text;
begin
  for p in select * from pg_policies where schemaname = 'public' and tablename = 'quality_incident_obstetric' loop
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'quality_incident_deaths'
               and policyname = replace(p.policyname, 'quality_incident_obstetric', 'quality_incident_deaths')) then continue; end if;
    v_sql := format('create policy %I on public.quality_incident_deaths as %s for %s to %s',
      replace(p.policyname, 'quality_incident_obstetric', 'quality_incident_deaths'), p.permissive, p.cmd,
      (select string_agg(quote_ident(r), ', ') from unnest(p.roles) r));
    if p.qual is not null then v_sql := v_sql || ' using (' || replace(p.qual, 'quality_incident_obstetric.', 'quality_incident_deaths.') || ')'; end if;
    if p.with_check is not null then v_sql := v_sql || ' with check (' || replace(p.with_check, 'quality_incident_obstetric.', 'quality_incident_deaths.') || ')'; end if;
    execute v_sql;
  end loop;
end
$$;

grant select, insert, update, delete on public.quality_incident_deaths to authenticated;

create or replace trigger trg_quality_incident_deaths_audit_fields
  before insert or update on public.quality_incident_deaths
  for each row execute function public.set_repository_audit_fields();

-- FileMaker writes a time as «7:35», «07:35:00» or, now and then, «735:00:00» (the colon forgotten).
create or replace function private.fm_death_time(p_value text)
returns time language sql immutable set search_path = '' as $$
  select case
    when btrim(coalesce(p_value, '')) ~ '^\d{1,2}:\d{2}' and split_part(btrim(p_value), ':', 1)::int < 24
      then make_time(split_part(btrim(p_value), ':', 1)::int, least(split_part(btrim(p_value), ':', 2)::int, 59), 0)
    when btrim(coalesce(p_value, '')) ~ '^\d{3,4}:' and left(btrim(p_value), length(split_part(btrim(p_value), ':', 1)) - 2)::int < 24
         and right(split_part(btrim(p_value), ':', 1), 2)::int < 60
      then make_time(left(btrim(p_value), length(split_part(btrim(p_value), ':', 1)) - 2)::int, right(split_part(btrim(p_value), ':', 1), 2)::int, 0)
  end
$$;

-- An employee of the hospital by a name as FileMaker wrote it («Επώνυμο Όνομα» or «Όνομα Επώνυμο»), only when one matches.
create or replace function private.fm_employee_by_name(p_org uuid, p_name text)
returns uuid language sql stable set search_path = '' as $$
  select case when count(*) = 1 then min(e.id::text)::uuid end
  from public.employees e
  where e.organization_id = p_org and nullif(btrim(coalesce(p_name, '')), '') is not null
    and lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g')) in (lower(btrim(e.last_name || ' ' || e.first_name)), lower(btrim(e.first_name || ' ' || e.last_name)))
$$;

-- One FileMaker Death record into the death details of its incident; nothing is overwritten.
create or replace function private.fm_fill_death(p_incident uuid, d jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_neonate boolean;
begin
  select q.organization_id into v_org from public.quality_incidents q where q.id = p_incident and q.event_type = 'death';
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

-- Every Death record the hourly sync links is brought over the moment it is linked.
create or replace function private.fm_fill_death_on_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.base_table = 'Death' and new.target_table = 'quality_incidents' then
    perform private.fm_fill_death(new.target_id, (select r.data from public.fm_stage_records r where r.base_table = 'Death' and r.record_id = new.record_id));
  end if;
  return new;
end;
$$;

create or replace trigger fm_stage_links_fill_death
  after insert on public.fm_stage_links
  for each row when (new.base_table = 'Death')
  execute function private.fm_fill_death_on_link();

-- The Death records already in: through their link, or the incident the first import made from them.
do $$
declare r record;
begin
  for r in
    select coalesce(l.target_id, q.id) as incident_id, d.data
    from public.fm_stage_records d
    left join public.fm_stage_links l on l.base_table = 'Death' and l.record_id = d.record_id and l.target_table = 'quality_incidents'
    left join public.quality_incidents q on q.id = md5('fm-Death-' || d.record_id)::uuid
    where d.base_table = 'Death' and coalesce(l.target_id, q.id) is not null
  loop
    perform private.fm_fill_death(r.incident_id, r.data);
  end loop;
end
$$;
