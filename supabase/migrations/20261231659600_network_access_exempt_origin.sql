-- «Πρόσβαση από παντού» (organization_network_exemptions) εξαιρεί και από τα δύο κλειδώματα: δίκτυο και
-- διεύθυνση (ιδιοκτήτης 10/12/2026). Ο χρήστης με εξαίρεση συνδέεται από παντού και από την κύρια διεύθυνση.
--
-- Και: η διεύθυνση του νοσοκομείου (π.χ. https://isowise-iaso.limoxis.gr) εκτός των δικτύων του δεν δείχνει
-- φόρμα σύνδεσης· η εφαρμογή ρωτά πρώτα την public.app_address_network_allowed() και, με false, στέλνει
-- στο https://www.limoxis.com/login?outside=<host>. Είναι μόνο διευκόλυνση: το πραγματικό κλείδωμα μένει
-- στην private.network_access_block() και στο username-login. Χωρίς κεφαλίδες απαντά true.

-- Ίδιο σώμα με το 20261231659400, με την εξαίρεση και στον έλεγχο διεύθυνσης.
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
    -- «Πρόσβαση από παντού»: ούτε διεύθυνση ούτε δίκτυο (ιδιοκτήτης 10/12/2026).
    if v_policy.enforce_origin and not v_policy.exempt and v_policy.app_origin is not null and v_origin is not null and v_origin <> v_policy.app_origin then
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

-- Πριν τη σύνδεση (anon): ανοίγει αυτή η διεύθυνση της εφαρμογής από αυτό το δίκτυο; false μόνο όταν
-- υπάρχει νοσοκομείο με αυτή τη διεύθυνση, κλείδωμα δικτύων και η IP του αιτήματος είναι εκτός όλων των δικτύων του.
-- Δεν επιστρέφει τίποτα άλλο (ούτε νοσοκομείο ούτε δίκτυα).
create or replace function public.app_address_network_allowed()
returns boolean language plpgsql stable security definer set search_path = ''
as $function$
declare
  v_headers json;
  v_origin text;
  v_request_ip inet;
begin
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    v_headers := null;
  end;
  v_origin := lower(regexp_replace(coalesce(v_headers ->> 'origin', ''), '/+$', ''));
  v_request_ip := private.inet_or_null(v_headers ->> 'x-forwarded-for');
  if v_origin = '' or v_request_ip is null then
    return true;
  end if;
  return not exists (
    select 1 from public.organization_network_policies p
    where p.app_origin = v_origin
      and p.enforce_networks
      and not exists (
        select 1 from public.organization_allowed_networks n
        where n.organization_id = p.organization_id and v_request_ip <<= n.network
      )
  );
end;
$function$;

revoke all on function public.app_address_network_allowed() from public;
grant execute on function public.app_address_network_allowed() to anon, authenticated;
