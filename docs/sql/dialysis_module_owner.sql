-- Αιμοκάθαρση (20261231648900): οι εντολές που τρέχει ο ιδιοκτήτης στο SQL Editor (ο agent δεν τρέχει revoke/drop).
revoke all on function private.organization_modules_guard() from public, anon, authenticated;
revoke all on function private.current_user_dialysis_orgs(text) from public, anon;
revoke all on function private.dialysis_touch() from public, anon, authenticated;
revoke all on public.dialysis_patients, public.dialysis_accesses, public.dialysis_sessions, public.dialysis_events, public.dialysis_census from anon;
revoke all on function public.dialysis_register_patient(uuid, uuid, uuid, text, text, text, date, text, text, date, text, smallint[], smallint, text, text, boolean, boolean, text, text, date) from public, anon;
revoke all on function private.dialysis_suggest_event_from_result() from public, anon, authenticated;

-- Ο παλιός κανόνας ξεχνούσε Κουζίνα, Προμηθευτές, Συνεντεύξεις, Ανάλυση, Πίνακα Διοίκησης και Αιμοκάθαρση·
-- τον αντικαθιστά ο έλεγχος trg_organization_modules_guard.
alter table public.organizations drop constraint if exists organizations_enabled_modules_check;
