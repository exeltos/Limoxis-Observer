-- Επιπλέον ρόλοι χρήστη (ιδιοκτήτης 01/12/2026, «ναι»): πάνω από τον ρόλο του, ένας χρήστης μπορεί να είναι «Σύνδεσμος
-- λοιμώξεων» ή «Σύνδεσμος ποιότητας» (και, όπως ήδη, «Παρατηρητής υγιεινής χεριών», «Διαχείριση αποβλήτων»). Τα δίνουν ο
-- Διαχειριστής νοσοκομείου και ο Ιδιοκτήτης πλατφόρμας· κανείς στον εαυτό του (trigger organization_member_capabilities_self_guard).
-- 1. current_user_has_capability: τα επιπλέον δικαιώματα αυτών των ρόλων (στο τμήμα του χρήστη, όπου η εγγραφή ζητά τμήμα).
-- 2. public.member_addons(org): οι επιπλέον ρόλοι των μελών, για τη λίστα και την κάρτα «Πρόσβαση».
-- 3. public.set_member_addon(org, membership, addon, enabled).
-- Η «Ανανέωση πιστοποιητικών προμηθευτών» μένει μόνο στον Ιδιοκτήτη (set_member_supplier_renewal_sender).

do $do$
declare
  v_def text;
  v_old text := $o$(omc.capability='quality_access' and capability_key in ('view_quality','view_controls'))$o$;
  v_new text := $n$(omc.capability='quality_access' and capability_key in ('view_quality','view_controls'))
                or (omc.capability='infection_link' and capability_key in ('view_prevention','record_hand_hygiene','record_antiseptic','record_prevention_bundle','record_waste'))
                or (omc.capability='quality_link' and capability_key in ('view_quality','view_indicators','view_controls','execute_control','edit_control_execution'))
                or (omc.capability='hand_hygiene_observer' and capability_key in ('view_prevention','record_hand_hygiene'))
                or (omc.capability='waste_management' and capability_key in ('view_prevention','record_waste'))$n$;
begin
  select pg_get_functiondef('public.current_user_has_capability(uuid,text)'::regprocedure) into v_def;
  if position('infection_link' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'current_user_has_capability: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;

create or replace function public.member_addons(p_organization_id uuid)
returns table (membership_id uuid, capability text)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if auth.uid() is null or not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  return query
    select c.membership_id, c.capability
      from public.organization_member_capabilities c
      join public.organization_members m on m.id = c.membership_id
     where m.organization_id = p_organization_id and coalesce(c.effect, 'grant') = 'grant';
end;
$function$;
revoke all on function public.member_addons(uuid) from public, anon;
grant execute on function public.member_addons(uuid) to authenticated;

create or replace function public.set_member_addon(p_organization_id uuid, p_membership_id uuid, p_addon text, p_enabled boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
begin
  if auth.uid() is null or not (public.current_user_is_platform_owner() or public.is_org_admin(p_organization_id)) then
    raise exception 'PERMISSION_DENIED';
  end if;
  if p_addon is null or p_addon not in ('infection_link', 'quality_link', 'hand_hygiene_observer', 'waste_management') then
    raise exception 'ADDON_NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.organization_members m where m.id = p_membership_id and m.organization_id = p_organization_id) then
    raise exception 'MEMBER_NOT_FOUND';
  end if;
  if exists (select 1 from public.organization_members m where m.id = p_membership_id and m.user_id = auth.uid()) then
    raise exception 'SELF_PRIVILEGE_CHANGE';
  end if;
  if coalesce(p_enabled, false) then
    insert into public.organization_member_capabilities(membership_id, capability, granted_by, effect)
    values (p_membership_id, p_addon, auth.uid(), 'grant')
    on conflict (membership_id, capability) do update set effect = 'grant', granted_by = auth.uid();
  else
    delete from public.organization_member_capabilities c where c.membership_id = p_membership_id and c.capability = p_addon;
  end if;
  return jsonb_build_object('ok', true, 'addon', p_addon, 'enabled', coalesce(p_enabled, false));
end;
$function$;
revoke all on function public.set_member_addon(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.set_member_addon(uuid, uuid, text, boolean) to authenticated;
