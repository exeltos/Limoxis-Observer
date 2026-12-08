-- Αιμοκάθαρση: διορθώσεις από τον έλεγχο κώδικα του PR.

-- 1. Στοιχεία ταυτότητας των ασθενών του προγράμματος. Όταν ο ασθενής νοσηλεύεται σε άλλο τμήμα, το patients.department_id
-- αλλάζει και οι πολιτικές του πίνακα patients δεν τον δείχνουν πια στον χρήστη της μονάδας· η μονάδα όμως πρέπει να
-- ξέρει ποιον αιμοκαθαίρει. Μόνο κωδικός, ονοματεπώνυμο και ημερομηνία γέννησης, μόνο για όποιον βλέπει την Αιμοκάθαρση.
create or replace function public.dialysis_patient_identities(p_organization_id uuid)
returns table (dialysis_patient_id uuid, patient_code text, first_name text, last_name text, date_of_birth date)
language sql
stable security definer
set search_path = ''
as $$
  select dp.id, p.patient_code, p.first_name, p.last_name, p.date_of_birth
  from public.dialysis_patients dp
  join public.patients p on p.id = dp.patient_id and p.organization_id = dp.organization_id
  where dp.organization_id = p_organization_id
    and ((select public.current_user_is_platform_owner())
      or p_organization_id = any ((select private.current_user_dialysis_orgs('view'))::uuid[]))
    and not (p_organization_id = any ((select private.current_user_locked_module_orgs('{dialysis}'::text[]))::uuid[]))
$$;

comment on function public.dialysis_patient_identities(uuid) is 'Κωδικός, ονοματεπώνυμο και ημερομηνία γέννησης των ασθενών του προγράμματος αιμοκάθαρσης, ανεξάρτητα από το τμήμα όπου νοσηλεύονται.';
revoke all on function public.dialysis_patient_identities(uuid) from public, anon;
grant execute on function public.dialysis_patient_identities(uuid) to authenticated;

-- 2. Θετική αιμοκαλλιέργεια → πρόταση συμβάντος: η προσπέλαση της ημέρας λήψης (όπως το accessOn της εφαρμογής),
-- όχι η σημερινή, ώστε μια αλλαγή προσπέλασης ανάμεσα σε λήψη και αποτέλεσμα να μη χρεώνει λάθος τύπο.
create or replace function private.dialysis_suggest_event_from_result()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_sample record;
  v_dialysis record;
  v_date date;
begin
  if new.result_status <> 'positive' then return new; end if;
  if tg_op = 'UPDATE' and old.result_status = 'positive' then return new; end if;
  select s.patient_id, s.sample_type, s.collected_at into v_sample
    from public.laboratory_samples s where s.id = new.sample_id and s.organization_id = new.organization_id;
  if v_sample.patient_id is null or v_sample.sample_type <> 'bloodCulture' then return new; end if;
  if 'dialysis' = any (private.org_disabled_modules(new.organization_id)) then return new; end if;
  select dp.id into v_dialysis from public.dialysis_patients dp
   where dp.organization_id = new.organization_id and dp.patient_id = v_sample.patient_id and dp.status = 'active';
  if v_dialysis.id is null then return new; end if;
  v_date := coalesce((v_sample.collected_at at time zone 'Europe/Athens')::date, (now() at time zone 'Europe/Athens')::date);
  insert into public.dialysis_events (organization_id, dialysis_patient_id, event_date, kind, access_type,
    microbiology_result_id, organism, status, created_by, updated_by)
  values (new.organization_id, v_dialysis.id, v_date, 'positive_blood_culture',
    (select a.access_type from public.dialysis_accesses a
      where a.dialysis_patient_id = v_dialysis.id and a.placed_on <= v_date and (a.ended_on is null or a.ended_on > v_date)
      order by a.placed_on desc limit 1),
    new.id, new.organism, 'suggested', auth.uid(), auth.uid())
  on conflict do nothing;
  return new;
end;
$$;
