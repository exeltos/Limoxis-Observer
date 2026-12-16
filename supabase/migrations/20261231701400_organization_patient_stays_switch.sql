-- «Εισιτήρια και εξιτήρια ασθενών» ανά νοσοκομείο (ιδιοκτήτης, 15/12/2026): όταν το νοσοκομείο δεν κρατά τον ιατρικό
-- φάκελο στην εφαρμογή, ο νέος ασθενής δεν ζητά ημερομηνία εισαγωγής, η λίστα δείχνει το τελευταίο δείγμα αντί
-- για την εισαγωγή και η καρτέλα του ασθενή δεν οργανώνεται ανά νοσηλεία (χωρίς επιλογή νοσηλείας και εξιτήριο).
-- 1) organizations.patient_stays_enabled (not null, default true): τα υπάρχοντα νοσοκομεία μένουν όπως είναι.
-- 2) public.set_organization_patient_stays: ο Ιδιοκτήτης πλατφόρμας ή ο Διαχειριστής του νοσοκομείου, με εγγραφή
--    στο system_audit_log, όπως το set_organization_rosters (Κέντρο Διαχείρισης › Νοσοκομείο › Ασφάλεια).
-- 3) public.patient_last_samples: η ημερομηνία του τελευταίου δείγματος κάθε ασθενή, για τη λίστα. SECURITY INVOKER:
--    διαβάζει με τα δικαιώματα (RLS) του χρήστη.
-- Τα revoke είναι στο docs/sql/organization_patient_stays_switch_revoke.sql (τα τρέχει ο ιδιοκτήτης).

alter table public.organizations
  add column if not exists patient_stays_enabled boolean not null default true;

create or replace function public.set_organization_patient_stays(p_organization_id uuid, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_before boolean;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_enabled is null then raise exception 'INVALID_VALUE'; end if;
  if not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then raise exception 'ORG_ADMIN_REQUIRED'; end if;

  select patient_stays_enabled into v_before from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;

  update public.organizations set patient_stays_enabled = p_enabled, updated_at = now() where id = p_organization_id;

  insert into public.system_audit_log(organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'organization', p_organization_id,
    jsonb_build_object('source', 'management_center', 'field', 'patient_stays_enabled', 'before', v_before, 'after', p_enabled));

  return p_enabled;
end;
$function$;

grant execute on function public.set_organization_patient_stays(uuid, boolean) to authenticated;

create or replace function public.patient_last_samples(p_organization_id uuid)
returns table(patient_id uuid, last_sample_at timestamptz)
language sql
stable
security invoker
set search_path to ''
as $function$
  select s.patient_id, max(coalesce(s.collected_at, s.requested_at))
  from public.laboratory_samples s
  where s.organization_id = p_organization_id
    and s.patient_id is not null
  group by s.patient_id;
$function$;

grant execute on function public.patient_last_samples(uuid) to authenticated;

-- Δικαιώματα εκτέλεσης ------------------------------------------------------------------------------------------
-- Τα τρέχει ο ιδιοκτήτης (ο agent δεν τρέχει revoke): ίδια με το docs/sql/organization_patient_stays_switch_revoke.sql.
revoke all on function public.set_organization_patient_stays(uuid, boolean) from public, anon;
revoke all on function public.patient_last_samples(uuid) from public, anon;
