-- Αιτήματα αντικατάστασης ληγμένων (17/12/2026): τα revoke που τρέχει ο ιδιοκτήτης στο SQL Editor
-- (ίδια με το τέλος του supabase/migrations/20261231703300_expiry_replacement_requests.sql).
revoke all on table public.expiry_replacement_requests from anon;
revoke all on table public.expiry_replacement_items from anon;
revoke all on function public.submit_expiry_replacement(uuid, uuid, jsonb, text) from public, anon;
revoke all on function public.decide_expiry_replacement(uuid, boolean, jsonb, text) from public, anon;
revoke all on function public.deliver_expiry_replacement(uuid[]) from public, anon;
revoke all on function private.current_user_has_member_addon(uuid, text) from public, anon;
revoke all on function private.expiry_replacement_guard(uuid) from public, anon;

-- Επιβεβαίωση: όλα false εκτός από το τελευταίο (true).
select
  has_table_privilege('anon', 'public.expiry_replacement_requests', 'select') as a,
  has_table_privilege('anon', 'public.expiry_replacement_items', 'select') as b,
  has_function_privilege('anon', 'public.submit_expiry_replacement(uuid, uuid, jsonb, text)', 'execute') as c,
  has_function_privilege('anon', 'public.decide_expiry_replacement(uuid, boolean, jsonb, text)', 'execute') as d,
  has_function_privilege('anon', 'public.deliver_expiry_replacement(uuid[])', 'execute') as e,
  has_function_privilege('anon', 'private.current_user_has_member_addon(uuid, text)', 'execute') as f,
  has_function_privilege('authenticated', 'private.expiry_replacement_guard(uuid)', 'execute') as g,
  has_function_privilege('authenticated', 'public.submit_expiry_replacement(uuid, uuid, jsonb, text)', 'execute') as h;
