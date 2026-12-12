-- «Βάρδιες τμημάτων» ανά νοσοκομείο (ιδιοκτήτης, 11/12/2026): το πρόγραμμα βαρδιών και τα αιτήματα του προσωπικού
-- ανοίγουν μόνο όταν το νοσοκομείο το θέλει. Αρχικά κλειστό· τα νοσοκομεία Demo μένουν ανοιχτά (και κάθε νέο Demo).
-- 1) organizations.rosters_enabled (not null, default false)· true στα υπάρχοντα Demo.
-- 2) Νέο Demo: ανοιχτό από τη δημιουργία (trigger, όπως το trg_organization_type_profile).
-- 3) public.set_organization_rosters: ο Ιδιοκτήτης πλατφόρμας ή ο Διαχειριστής του νοσοκομείου, με εγγραφή στο
--    system_audit_log, όπως το set_organization_lira_launcher (Κέντρο Διαχείρισης › Νοσοκομείο › Ασφάλεια).
-- 4) Στη βάση: περιοριστικές (RESTRICTIVE) πολιτικές <πίνακας>_rosters_switch στα department_rosters και
--    roster_requests, για όλες τις εντολές· ο Ιδιοκτήτης πλατφόρμας εξαιρείται, όπως στα *_module_gate. Οι υπάρχουσες
--    πολιτικές δεν αλλάζουν. Δεν υπάρχει συνάρτηση SECURITY DEFINER που γράφει βάρδιες ή αιτήματα για τον χρήστη
--    (μόνο το γέμισμα των Demo, που είναι ανοιχτά)· οι επισκοπήσεις (division_overview, department_home_*) μόνο
--    μετρούν, και η εφαρμογή κρύβει τους αριθμούς των βαρδιών όταν ο διακόπτης είναι κλειστός.
-- Τα revoke είναι στο τέλος («Δικαιώματα εκτέλεσης») και στο docs/sql/organization_rosters_switch_revoke.sql.

alter table public.organizations
  add column if not exists rosters_enabled boolean not null default false;

update public.organizations set rosters_enabled = true where is_demo = true and rosters_enabled = false;

-- Νέο Demo: με βάρδιες από την αρχή.
create or replace function private.organization_demo_rosters()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if new.is_demo then
    new.rosters_enabled := true;
  end if;
  return new;
end;
$function$;
create or replace trigger trg_organization_demo_rosters before insert on public.organizations
  for each row execute function private.organization_demo_rosters();

create or replace function public.set_organization_rosters(p_organization_id uuid, p_enabled boolean)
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

  select rosters_enabled into v_before from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;

  update public.organizations set rosters_enabled = p_enabled, updated_at = now() where id = p_organization_id;

  insert into public.system_audit_log(organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'organization', p_organization_id,
    jsonb_build_object('source', 'management_center', 'field', 'rosters_enabled', 'before', v_before, 'after', p_enabled));

  return p_enabled;
end;
$function$;

grant execute on function public.set_organization_rosters(uuid, boolean) to authenticated;

-- Η βάση κλείνει βάρδιες και αιτήματα όταν ο διακόπτης του νοσοκομείου είναι κλειστός (μόνο create policy).
do $policies$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'department_rosters' and policyname = 'department_rosters_rosters_switch') then
    create policy department_rosters_rosters_switch on public.department_rosters as restrictive for all to authenticated
      using ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = department_rosters.organization_id and o.rosters_enabled))
      with check ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = department_rosters.organization_id and o.rosters_enabled));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'roster_requests' and policyname = 'roster_requests_rosters_switch') then
    create policy roster_requests_rosters_switch on public.roster_requests as restrictive for all to authenticated
      using ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = roster_requests.organization_id and o.rosters_enabled))
      with check ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = roster_requests.organization_id and o.rosters_enabled));
  end if;
end;
$policies$;

-- Δικαιώματα εκτέλεσης ------------------------------------------------------------------------------------------
-- Τα τρέχει ο ιδιοκτήτης (ο agent δεν τρέχει revoke): ίδια με το docs/sql/organization_rosters_switch_revoke.sql.
revoke all on function public.set_organization_rosters(uuid, boolean) from public, anon;
revoke all on function private.organization_demo_rosters() from public, anon, authenticated;
