-- Κλείδωμα διεύθυνσης/δικτύου (20261231659400) σε κάθε πίνακα νοσοκομείου, όχι μόνο στους κοινούς ελέγχους:
-- περιοριστική πολιτική <πίνακας>_network_gate σε κάθε πίνακα του public με organization_id, και στα αρχεία
-- (storage.objects). Υπολογίζεται μία φορά ανά ερώτημα ((select …)) και για όσους δεν ανήκουν σε νοσοκομείο
-- με κλείδωμα απαντά αμέσως «καμία απαγόρευση».
do $gate$
declare
  v_table record;
  v_policy text;
begin
  for v_table in
    select c.relname::text as name
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
    order by 1
  loop
    v_policy := left(v_table.name, 50) || '_network_gate';
    if not exists (select 1 from pg_catalog.pg_policies p where p.schemaname = 'public' and p.tablename = v_table.name and p.policyname = v_policy) then
      execute format('create policy %I on public.%I as restrictive for all to authenticated using ((select private.network_access_block()) is null) with check ((select private.network_access_block()) is null)', v_policy, v_table.name);
    end if;
  end loop;
  if not exists (select 1 from pg_catalog.pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname = 'objects_network_gate') then
    create policy objects_network_gate on storage.objects as restrictive for all to authenticated
      using ((select private.network_access_block()) is null) with check ((select private.network_access_block()) is null);
  end if;
end
$gate$;

-- Ο έλεγχος ρόλου που χρησιμοποιούν οι πολιτικές «fast_orgs_role»: εκτός διεύθυνσης/δικτύου, κανένας ρόλος.
create or replace function public.current_user_has_org_role(target_org uuid, allowed_roles app_role[])
returns boolean language sql stable security definer set search_path = public
as $function$
  select public.current_user_is_platform_owner() or (private.network_access_block() is null and exists (
    select 1 from public.organization_members om
    where om.user_id = auth.uid() and om.organization_id = target_org and om.status = 'active' and om.role = any(allowed_roles)
  ));
$function$;
