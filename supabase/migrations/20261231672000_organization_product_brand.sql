-- The product brand follows the open hospital, not only the address (owner, 13/12/2026): ΙΑΣΩ is «ISOWISE Limoxis»
-- for everyone who opens it, the Platform Owner included, from any address. The brand comes from the hospital's own
-- address (organization_network_policies.app_origin, read only by the Platform Owner), kept on the organization so
-- that its members read it with the organization. Same host map as src/core/brand/brand.ts.
alter table public.organizations add column if not exists product_brand text not null default 'limoxis';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'organizations_product_brand_check') then
    alter table public.organizations add constraint organizations_product_brand_check check (product_brand in ('limoxis', 'isowise'));
  end if;
end $$;

create or replace function private.product_brand_for_origin(p_origin text)
 returns text
 language sql
 immutable
 set search_path to ''
as $function$
  select case lower(coalesce(substring(p_origin from '^https?://([^/:]+)'), ''))
    when 'isowise-iaso.limoxis.gr' then 'isowise'
    else 'limoxis'
  end;
$function$;

-- The hospital's address sets its brand.
create or replace function private.sync_organization_product_brand()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  update public.organizations o set product_brand = private.product_brand_for_origin(new.app_origin)
   where o.id = new.organization_id and o.product_brand is distinct from private.product_brand_for_origin(new.app_origin);
  return new;
end
$function$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'organization_network_policies_product_brand') then
    create trigger organization_network_policies_product_brand after insert or update of app_origin on public.organization_network_policies
      for each row execute function private.sync_organization_product_brand();
  end if;
end $$;

-- Only the Platform Owner (or the address trigger above) changes the brand; a hospital administrator cannot.
create or replace function private.guard_organization_product_brand()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
begin
  if new.product_brand is distinct from old.product_brand
     and auth.uid() is not null
     and not public.current_user_is_platform_owner()
     and pg_trigger_depth() <= 1 then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  return new;
end
$function$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'organizations_product_brand_guard') then
    create trigger organizations_product_brand_guard before update of product_brand on public.organizations
      for each row execute function private.guard_organization_product_brand();
  end if;
end $$;

update public.organizations o set product_brand = private.product_brand_for_origin(p.app_origin)
  from public.organization_network_policies p
 where p.organization_id = o.id and o.product_brand is distinct from private.product_brand_for_origin(p.app_origin);
