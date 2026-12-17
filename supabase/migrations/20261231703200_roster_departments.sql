-- Βάρδιες ανά τμήμα (ιδιοκτήτης, 17/12/2026): ο διακόπτης «Βάρδιες τμημάτων» του νοσοκομείου μένει, και από κάτω
-- επιλέγονται τα τμήματα που έχουν Βάρδιες. Καμία επιλογή = όλα τα τμήματα (όπως μέχρι σήμερα).
-- 1) organizations.roster_department_ids (uuid[], κενό = όλα).
-- 2) public.set_organization_roster_departments: ο Ιδιοκτήτης πλατφόρμας ή ο Διαχειριστής του νοσοκομείου, μόνο τμήματα
--    του ίδιου νοσοκομείου, με εγγραφή στο system_audit_log (όπως το set_organization_rosters).
-- 3) Στη βάση: νέες περιοριστικές (RESTRICTIVE) πολιτικές <πίνακας>_roster_department στα department_rosters και
--    roster_requests· ο Ιδιοκτήτης πλατφόρμας εξαιρείται. Οι υπάρχουσες πολιτικές δεν αλλάζουν.
-- Το revoke (public, anon) το τρέχει ο ιδιοκτήτης: docs/sql/roster_departments_revoke.sql.

alter table public.organizations
  add column if not exists roster_department_ids uuid[] not null default '{}';

create or replace function public.set_organization_roster_departments(p_organization_id uuid, p_department_ids uuid[])
returns uuid[]
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_before uuid[];
  v_after uuid[];
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then raise exception 'ORG_ADMIN_REQUIRED'; end if;

  select roster_department_ids into v_before from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;

  -- Only departments of this hospital, each once.
  select coalesce(array_agg(distinct d.id), '{}') into v_after
  from public.departments d
  where d.organization_id = p_organization_id and d.id = any(coalesce(p_department_ids, '{}'));
  if cardinality(v_after) <> cardinality(array(select distinct unnest(coalesce(p_department_ids, '{}'))))
    then raise exception 'INVALID_DEPARTMENT'; end if;

  update public.organizations set roster_department_ids = v_after, updated_at = now() where id = p_organization_id;

  insert into public.system_audit_log(organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'organization', p_organization_id,
    jsonb_build_object('source', 'management_center', 'field', 'roster_department_ids', 'before', to_jsonb(v_before), 'after', to_jsonb(v_after)));

  return v_after;
end;
$function$;

grant execute on function public.set_organization_roster_departments(uuid, uuid[]) to authenticated;

-- Η βάση κλείνει βάρδιες και αιτήματα των τμημάτων εκτός επιλογής (μόνο create policy).
do $policies$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'department_rosters' and policyname = 'department_rosters_roster_department') then
    create policy department_rosters_roster_department on public.department_rosters as restrictive for all to authenticated
      using ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = department_rosters.organization_id
        and (cardinality(o.roster_department_ids) = 0 or department_rosters.department_id = any(o.roster_department_ids))))
      with check ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = department_rosters.organization_id
        and (cardinality(o.roster_department_ids) = 0 or department_rosters.department_id = any(o.roster_department_ids))));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'roster_requests' and policyname = 'roster_requests_roster_department') then
    create policy roster_requests_roster_department on public.roster_requests as restrictive for all to authenticated
      using ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = roster_requests.organization_id
        and (cardinality(o.roster_department_ids) = 0 or roster_requests.department_id = any(o.roster_department_ids))))
      with check ((select public.current_user_is_platform_owner()) or exists (select 1 from public.organizations o where o.id = roster_requests.organization_id
        and (cardinality(o.roster_department_ids) = 0 or roster_requests.department_id = any(o.roster_department_ids))));
  end if;
end;
$policies$;

-- Δικαιώματα εκτέλεσης ------------------------------------------------------------------------------------------
-- Τα τρέχει ο ιδιοκτήτης (ο agent δεν τρέχει revoke): ίδια με το docs/sql/roster_departments_revoke.sql.
revoke all on function public.set_organization_roster_departments(uuid, uuid[]) from public, anon;
