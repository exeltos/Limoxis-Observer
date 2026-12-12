-- «Βρείτε την αναφορά σας με τον κωδικό» (ιδιοκτήτης, 12/12/2026): ο συντάκτης μιας ανώνυμης αναφοράς δεν μπορεί να
-- τη διαβάσει (δεν κρατά όνομα). Με τον κωδικό που πήρε βλέπει μόνο την κατάστασή της: τίποτε άλλο από την αναφορά.
-- Μόνο μέλη του νοσοκομείου και μόνο ανώνυμες αναφορές: οι επώνυμες φαίνονται ήδη στις «Αναφορές μου».
create or replace function public.quality_anonymous_report_status(p_organization_id uuid, p_code text)
returns text
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_status text;
begin
  if auth.uid() is null or p_organization_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'PERMISSION_DENIED';
  end if;
  -- Ο κωδικός όπως εμφανίζεται (INC-ΕΕΜΜΗΗ-ΩΩΛΛΔΔ) ή ολόκληρος.
  if v_code !~ '^INC-[0-9]{6}-[0-9]{6,}$' then
    return null;
  end if;
  select i.status into v_status
  from public.quality_incidents i
  where i.organization_id = p_organization_id and i.is_anonymous
    and (i.code = v_code or i.code like v_code || '%')
  order by i.created_at desc
  limit 1;
  return v_status;
end;
$function$;

-- Το revoke το τρέχει ο ιδιοκτήτης (docs/sql/quality_anonymous_report_status_revoke.sql)· μέχρι τότε η συνάρτηση αρνείται
-- κάθε κλήση χωρίς σύνδεση (auth.uid() κενό).
revoke all on function public.quality_anonymous_report_status(uuid, text) from public, anon;
grant execute on function public.quality_anonymous_report_status(uuid, text) to authenticated;
