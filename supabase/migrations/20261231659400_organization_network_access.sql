-- Πρόσβαση ανά νοσοκομείο μόνο από τη δική του διεύθυνση και τα δικά του δίκτυα (ΙΑΣΩ, ιδιοκτήτης 9/12/2026).
--
--   organization_network_policies    ένα ανά νοσοκομείο: η διεύθυνση της εφαρμογής του (π.χ. https://www.isowiselimoxis-iaso.gr)
--                                    και δύο διακόπτες: «μόνο από αυτή τη διεύθυνση», «μόνο από τα δίκτυα του νοσοκομείου».
--   organization_allowed_networks    οι επιτρεπτές διευθύνσεις δικτύου (IP ή εύρος) με περιγραφή.
--   organization_network_exemptions  «Πρόσβαση από παντού» ανά χρήστη (εξαιρείται μόνο από τα δίκτυα, όχι από τη διεύθυνση).
--
-- Ο Ιδιοκτήτης Πλατφόρμας μπαίνει από παντού και είναι ο μόνος που αλλάζει αυτές τις ρυθμίσεις.
-- Το κλείδωμα ζει στη βάση: η private.password_change_pending(), που ήδη κόβει όλους τους κοινούς ελέγχους
-- μέλους και δικαιωμάτων (is_org_member, current_user_has_capability, …), κόβει και τον χρήστη που είναι
-- εκτός διεύθυνσης ή εκτός δικτύου. Η IP: του ίδιου του αιτήματος ή, για κλήσεις μέσω Edge Function,
-- η τελευταία IP της σύνδεσης όπως την είδε ο server (σύνδεση και παλμός της εφαρμογής κάθε 2 λεπτά).

create table if not exists public.organization_network_policies (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  app_origin text check (app_origin is null or app_origin ~ '^https://[a-z0-9.-]+$'),
  enforce_origin boolean not null default false,
  enforce_networks boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.organization_network_policies enable row level security;
create policy organization_network_policies_owner_read on public.organization_network_policies
  for select to authenticated using (public.current_user_is_platform_owner());

create table if not exists public.organization_allowed_networks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  network cidr not null,
  label text,
  created_at timestamptz not null default now(),
  created_by uuid,
  unique (organization_id, network)
);
alter table public.organization_allowed_networks enable row level security;
create policy organization_allowed_networks_owner_read on public.organization_allowed_networks
  for select to authenticated using (public.current_user_is_platform_owner());

create table if not exists public.organization_network_exemptions (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  granted_at timestamptz not null default now(),
  granted_by uuid,
  primary key (organization_id, user_id)
);
create index if not exists organization_network_exemptions_user_idx on public.organization_network_exemptions (user_id);
alter table public.organization_network_exemptions enable row level security;
create policy organization_network_exemptions_owner_read on public.organization_network_exemptions
  for select to authenticated using (public.current_user_is_platform_owner());

-- Μια διεύθυνση από κείμενο (κεφαλίδα ή καταγεγραμμένη σύνδεση)· ό,τι δεν είναι IP → null.
create or replace function private.inet_or_null(p_value text)
returns inet language plpgsql immutable set search_path = ''
as $function$
begin
  return nullif(trim(split_part(coalesce(p_value, ''), ',', 1)), '')::inet;
exception when others then
  return null;
end;
$function$;

-- Γιατί ο τρέχων χρήστης δεν έχει πρόσβαση: 'origin' (άλλη διεύθυνση εφαρμογής), 'network' (εκτός δικτύου) ή null.
create or replace function private.network_access_block()
returns text language plpgsql stable security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_headers json;
  v_origin text;
  v_request_ip inet;
  v_session uuid;
  v_session_ip inet;
  v_policy record;
begin
  if v_user is null then
    return null;
  end if;
  -- Τα περισσότερα νοσοκομεία δεν έχουν κλείδωμα: γρήγορη έξοδος.
  if not exists (select 1 from public.organization_network_policies p where p.enforce_origin or p.enforce_networks) then
    return null;
  end if;
  if public.current_user_is_platform_owner() then
    return null;
  end if;
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    v_headers := null;
  end;
  v_origin := lower(nullif(v_headers ->> 'origin', ''));
  v_request_ip := private.inet_or_null(v_headers ->> 'x-forwarded-for');
  begin
    v_session := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then
    v_session := null;
  end;
  if v_session is not null then
    select private.inet_or_null(coalesce(s.last_ip, s.ip)) into v_session_ip
    from public.platform_login_sessions s where s.session_id = v_session and s.user_id = v_user;
  end if;

  for v_policy in
    select p.organization_id, p.app_origin, p.enforce_origin, p.enforce_networks,
      exists (select 1 from public.organization_network_exemptions e where e.organization_id = p.organization_id and e.user_id = v_user) as exempt
    from public.organization_network_policies p
    join public.organization_members om on om.organization_id = p.organization_id and om.user_id = v_user and om.status = 'active'
    where p.enforce_origin or p.enforce_networks
  loop
    -- Ο browser στέλνει πάντα Origin· οι κλήσεις από Edge Functions δεν στέλνουν.
    if v_policy.enforce_origin and v_policy.app_origin is not null and v_origin is not null and v_origin <> v_policy.app_origin then
      return 'origin';
    end if;
    if v_policy.enforce_networks and not v_policy.exempt and not exists (
      select 1 from public.organization_allowed_networks n
      where n.organization_id = v_policy.organization_id
        and ((v_request_ip is not null and v_request_ip <<= n.network) or (v_session_ip is not null and v_session_ip <<= n.network))
    ) then
      return 'network';
    end if;
  end loop;
  return null;
end;
$function$;

-- Ο κοινός φραγμός όλων των ελέγχων μέλους/δικαιωμάτων: προσωρινός κωδικός ή πρόσβαση εκτός διεύθυνσης/δικτύου.
create or replace function private.password_change_pending()
returns boolean language sql stable security definer set search_path = ''
as $function$
  select coalesce((select p.must_change_password from public.profiles p where p.id = auth.uid()), false)
    or private.network_access_block() is not null
$function$;

-- Η εφαρμογή ρωτά στην αρχή και σε κάθε παλμό· με απάντηση αποσυνδέει και λέει γιατί (και πού να πάει).
create or replace function public.current_network_access()
returns jsonb language plpgsql stable security definer set search_path = ''
as $function$
declare
  v_block text := private.network_access_block();
begin
  if v_block is null then
    return null;
  end if;
  return jsonb_build_object('block', v_block, 'app_origin', (
    select p.app_origin from public.organization_network_policies p
    join public.organization_members om on om.organization_id = p.organization_id and om.user_id = auth.uid() and om.status = 'active'
    where p.enforce_origin or p.enforce_networks
    order by p.organization_id limit 1));
end;
$function$;

-- Ιδιοκτήτης Πλατφόρμας: οι ρυθμίσεις ενός νοσοκομείου.
create or replace function public.platform_organization_network_access(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $function$
begin
  if not public.current_user_is_platform_owner() then
    raise exception 'Platform Owner only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'app_origin', (select p.app_origin from public.organization_network_policies p where p.organization_id = p_organization_id),
    'enforce_origin', coalesce((select p.enforce_origin from public.organization_network_policies p where p.organization_id = p_organization_id), false),
    'enforce_networks', coalesce((select p.enforce_networks from public.organization_network_policies p where p.organization_id = p_organization_id), false),
    'networks', coalesce((select jsonb_agg(jsonb_build_object('network', host(n.network) || case when masklen(n.network) < (case when family(n.network) = 4 then 32 else 128 end) then '/' || masklen(n.network) else '' end, 'label', n.label) order by n.created_at, n.network)
      from public.organization_allowed_networks n where n.organization_id = p_organization_id), '[]'::jsonb),
    'exempt_user_ids', coalesce((select jsonb_agg(e.user_id order by e.granted_at) from public.organization_network_exemptions e where e.organization_id = p_organization_id), '[]'::jsonb)
  );
end;
$function$;

-- Αποθήκευση όλων μαζί· η λίστα δικτύων αντικαθίσταται. Δεν ενεργοποιείται κλείδωμα δικτύων χωρίς κανένα δίκτυο.
create or replace function public.platform_save_organization_network_access(p_organization_id uuid, p_app_origin text, p_enforce_origin boolean, p_enforce_networks boolean, p_networks jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_origin text := nullif(lower(regexp_replace(trim(coalesce(p_app_origin, '')), '/+$', '')), '');
  v_item jsonb;
  v_networks cidr[] := '{}';
  v_labels text[] := '{}';
  v_network cidr;
  v_i integer;
begin
  if not public.current_user_is_platform_owner() then
    raise exception 'Platform Owner only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.organizations o where o.id = p_organization_id) then
    raise exception 'Organization not found' using errcode = 'P0002';
  end if;
  if v_origin is not null and v_origin !~ '^https://[a-z0-9.-]+$' then
    raise exception 'INVALID_APP_ORIGIN' using errcode = '22023';
  end if;
  if coalesce(p_enforce_origin, false) and v_origin is null then
    raise exception 'APP_ORIGIN_REQUIRED' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(coalesce(p_networks, '[]'::jsonb)) loop
    begin
      v_network := trim(v_item ->> 'network')::cidr;
    exception when others then
      raise exception 'INVALID_NETWORK: %', v_item ->> 'network' using errcode = '22023';
    end;
    if v_network = any (v_networks) then
      continue;
    end if;
    v_networks := v_networks || v_network;
    v_labels := v_labels || nullif(left(trim(coalesce(v_item ->> 'label', '')), 120), '');
  end loop;
  if coalesce(p_enforce_networks, false) and cardinality(v_networks) = 0 then
    raise exception 'NETWORKS_REQUIRED' using errcode = '22023';
  end if;

  insert into public.organization_network_policies (organization_id, app_origin, enforce_origin, enforce_networks, updated_at, updated_by)
  values (p_organization_id, v_origin, coalesce(p_enforce_origin, false), coalesce(p_enforce_networks, false), now(), auth.uid())
  on conflict (organization_id) do update set app_origin = excluded.app_origin, enforce_origin = excluded.enforce_origin,
    enforce_networks = excluded.enforce_networks, updated_at = now(), updated_by = auth.uid();
  delete from public.organization_allowed_networks n where n.organization_id = p_organization_id and n.network <> all (v_networks);
  for v_i in 1 .. cardinality(v_networks) loop
    insert into public.organization_allowed_networks (organization_id, network, label, created_by)
    values (p_organization_id, v_networks[v_i], v_labels[v_i], auth.uid())
    on conflict (organization_id, network) do update set label = excluded.label;
  end loop;
  return public.platform_organization_network_access(p_organization_id);
end;
$function$;

-- «Πρόσβαση από παντού» για ένα μέλος του νοσοκομείου.
create or replace function public.platform_set_network_exemption(p_organization_id uuid, p_user_id uuid, p_exempt boolean)
returns boolean language plpgsql security definer set search_path = ''
as $function$
begin
  if not public.current_user_is_platform_owner() then
    raise exception 'Platform Owner only' using errcode = '42501';
  end if;
  if coalesce(p_exempt, false) then
    if not exists (select 1 from public.organization_members om where om.organization_id = p_organization_id and om.user_id = p_user_id) then
      raise exception 'Member not found' using errcode = 'P0002';
    end if;
    insert into public.organization_network_exemptions (organization_id, user_id, granted_by)
    values (p_organization_id, p_user_id, auth.uid())
    on conflict (organization_id, user_id) do nothing;
  else
    delete from public.organization_network_exemptions e where e.organization_id = p_organization_id and e.user_id = p_user_id;
  end if;
  return coalesce(p_exempt, false);
end;
$function$;

revoke all on function private.inet_or_null(text) from public, anon, authenticated;
revoke all on function private.network_access_block() from public, anon;
grant execute on function private.network_access_block() to authenticated;
revoke all on function public.current_network_access() from public, anon;
grant execute on function public.current_network_access() to authenticated;
revoke all on function public.platform_organization_network_access(uuid) from public, anon;
grant execute on function public.platform_organization_network_access(uuid) to authenticated;
revoke all on function public.platform_save_organization_network_access(uuid, text, boolean, boolean, jsonb) from public, anon;
grant execute on function public.platform_save_organization_network_access(uuid, text, boolean, boolean, jsonb) to authenticated;
revoke all on function public.platform_set_network_exemption(uuid, uuid, boolean) from public, anon;
grant execute on function public.platform_set_network_exemption(uuid, uuid, boolean) to authenticated;
