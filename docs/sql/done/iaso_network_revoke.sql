-- ΙΑΣΩ: κλείδωμα διεύθυνσης και δικτύου — δικαιώματα των νέων συναρτήσεων.
-- Τρέξτε το όλο μαζί στο Supabase › SQL Editor.
revoke all on function private.inet_or_null(text) from public, anon, authenticated;
revoke all on function private.network_access_block() from public, anon;
grant execute on function private.network_access_block() to authenticated;
revoke all on function public.current_network_access() from public, anon;
revoke all on function public.platform_organization_network_access(uuid) from public, anon;
revoke all on function public.platform_save_organization_network_access(uuid, text, boolean, boolean, jsonb) from public, anon;
revoke all on function public.platform_set_network_exemption(uuid, uuid, boolean) from public, anon;
-- Πρόχειρη συνάρτηση της δοκιμής, που αντικαταστάθηκε από την current_network_access().
drop function if exists public.current_network_access_block();
