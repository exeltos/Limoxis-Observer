-- «Τύπος μονάδας» στο αίτημα παρουσίασης (ιδιοκτήτης, 08/12/2026): Νοσοκομείο, Κλινική ή Κέντρο αιμοκάθαρσης. Ο
-- Ιδιοκτήτης Πλατφόρμας το βλέπει στο αίτημα και ο οδηγός «Νέο Demo» το προσυμπληρώνει.
alter table public.demo_requests add column if not exists facility_type text not null default 'hospital';
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'demo_requests_facility_type_check') then
    alter table public.demo_requests add constraint demo_requests_facility_type_check check (facility_type in ('hospital', 'clinic', 'dialysis_centre'));
  end if;
end
$c$;

-- Νέα μορφή με τον τύπο μονάδας. Την παλιά (χωρίς p_facility_type) την αφαιρεί ο ιδιοκτήτης στο SQL Editor
-- (docs/sql/dialysis_module_owner.sql)· ως τότε η εφαρμογή καλεί πάντα τη νέα, με όλα τα ορίσματα.
create or replace function public.submit_demo_request(
  p_full_name text,
  p_organization text,
  p_role text,
  p_email text,
  p_phone text default null,
  p_message text default null,
  p_language text default 'el',
  p_privacy_accepted boolean default false,
  p_website text default null,
  p_facility_type text default 'hospital'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_id uuid := gen_random_uuid();
  v_now timestamptz := now();
  v_name text := btrim(coalesce(p_full_name, ''));
  v_org text := btrim(coalesce(p_organization, ''));
  v_role text := btrim(coalesce(p_role, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
  v_language text := case when p_language = 'en' then 'en' else 'el' end;
  v_to text;
  v_facility text := case when p_facility_type in ('hospital', 'clinic', 'dialysis_centre') then p_facility_type else 'hospital' end;
begin
  -- Η παγίδα: ένας άνθρωπος δεν βλέπει το πεδίο και το αφήνει κενό.
  if nullif(btrim(coalesce(p_website, '')), '') is not null then
    return jsonb_build_object('ok', true);
  end if;
  if char_length(v_name) not between 2 and 120
     or char_length(v_org) not between 2 and 200
     or char_length(v_role) not between 2 and 120
     or char_length(v_email) > 254
     or v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     or char_length(coalesce(v_phone, '')) > 40
     or char_length(coalesce(v_message, '')) > 2000 then
    raise exception 'DEMO_REQUEST_INVALID' using errcode = '22023';
  end if;
  if not coalesce(p_privacy_accepted, false) then
    raise exception 'DEMO_REQUEST_PRIVACY_REQUIRED' using errcode = '22023';
  end if;

  -- Ένα αίτημα τη φορά ανά email, ώστε το όριο να μη ξεπερνιέται με ταυτόχρονες αποστολές.
  perform pg_advisory_xact_lock(hashtext('demo_request:' || v_email));
  if (select count(*) from public.demo_requests r where lower(r.email) = v_email and r.created_at > v_now - interval '1 hour') >= 3
     or (select count(*) from public.demo_requests r where r.created_at > v_now - interval '1 hour') >= 30 then
    raise exception 'DEMO_REQUEST_RATE_LIMIT' using errcode = '54000';
  end if;

  insert into public.demo_requests(id, full_name, organization_name, role_title, email, phone, message, language, privacy_accepted_at, created_at, updated_at, facility_type)
  values (v_id, v_name, v_org, v_role, v_email, v_phone, v_message, v_language, v_now, v_now, v_now, v_facility);

  -- Ειδοποίηση στο email της Σελίδας παρουσίασης (Κονσόλα › Οργανισμοί › Ρυθμίσεις).
  v_to := (select nullif(btrim(s.public_email), '') from public.platform_settings s where s.id = 'global');
  if v_to is not null then
    insert into public.notification_outbox(organization_id, recipient_user_id, recipient_email, notification_type, entity_type, entity_id, subject, payload, status, attempts, available_at)
    values (null, null, v_to, 'public_demo_request', 'demo_request', v_id,
      'Αίτημα παρουσίασης: ' || v_org,
      jsonb_build_object('path', '/platform/demo-requests', 'fullName', v_name, 'organizationName', v_org, 'roleTitle', v_role,
        'email', v_email, 'phone', v_phone, 'message', v_message, 'language', v_language, 'facilityType', v_facility,
        'facilityLabel', case v_facility when 'clinic' then 'Κλινική' when 'dialysis_centre' then 'Κέντρο αιμοκάθαρσης' else 'Νοσοκομείο' end),
      'pending', 0, v_now);
    -- Στέλνεται τώρα· αν ο αποστολέας δεν απαντά, το στέλνει η επόμενη προγραμματισμένη εκτέλεση.
    begin
      perform private.platform_dispatch_task('send');
    exception when others then
      null;
    end;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$;

grant execute on function public.submit_demo_request(text, text, text, text, text, text, text, boolean, text, text) to anon, authenticated;
