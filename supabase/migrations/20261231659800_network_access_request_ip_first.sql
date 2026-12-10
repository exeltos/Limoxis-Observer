-- Κλείδωμα δικτύου: ο browser κρίνεται από την IP του ίδιου του αιτήματος· η IP της σύνδεσης μετρά μόνο για
-- κλήσεις χωρίς Origin (Edge Functions) και μόνο για ζωντανή σύνδεση (παλμός τα τελευταία 5 λεπτά).
-- Έτσι όποιος βγει από το δίκτυο δεν συνεχίζει με την παλιά επιτρεπτή IP (review PR 712).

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
    -- Μόνο ζωντανή σύνδεση (παλμός κάθε 2 λεπτά): μια παλιά IP δεν μένει άδεια για πάντα.
    select private.inet_or_null(coalesce(s.last_ip, s.ip)) into v_session_ip
    from public.platform_login_sessions s where s.session_id = v_session and s.user_id = v_user
      and s.ended_at is null and s.last_seen_at > now() - interval '5 minutes';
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
        and ((v_request_ip is not null and v_request_ip <<= n.network)
          -- Η IP της σύνδεσης μόνο για κλήσεις χωρίς Origin (Edge Functions) ή χωρίς IP αιτήματος:
          -- ο browser κρίνεται πάντα από τη δική του IP, όχι από μια παλιότερη επιτρεπτή.
          or ((v_origin is null or v_request_ip is null) and v_session_ip is not null and v_session_ip <<= n.network))
    ) then
      return 'network';
    end if;
  end loop;
  return null;
end;
$function$;
