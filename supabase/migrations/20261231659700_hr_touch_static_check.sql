-- private.hr_touch() μπαίνει σε τέσσερις πίνακες· μόνο οι δύο έχουν updated_by. Ο στατικός έλεγχος (plpgsql_check)
-- ελέγχει τη συνάρτηση με όποιον πίνακα βρει και έπεφτε στο new.updated_by. Ίδια συμπεριφορά, μέσω jsonb.
create or replace function private.hr_touch()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  new.updated_at := now();
  if tg_table_name in ('hr_candidates','hr_interviews') then
    new := jsonb_populate_record(new, jsonb_build_object('updated_by', coalesce(auth.uid()::text, to_jsonb(new) ->> 'updated_by')));
  end if;
  return new;
end;
$function$;
