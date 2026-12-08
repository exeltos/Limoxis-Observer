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

-- 20261231649100 / 20261231649200 (08/12/2026): κλείδωμα των νέων εσωτερικών συναρτήσεων και αφαίρεση της παλιάς
-- μορφής του αιτήματος παρουσίασης (η εφαρμογή καλεί τη νέα, με τον τύπο μονάδας).
revoke all on function private.organization_type_profile() from public, anon, authenticated;
revoke all on function private.demo_seed_dialysis(uuid, uuid, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function private.demo_seed_dialysis_centre(uuid, uuid) from public, anon, authenticated;
revoke all on function private.demo_seed_dialysis_unit(uuid, uuid) from public, anon, authenticated;
drop function if exists public.submit_demo_request(text, text, text, text, text, text, text, boolean, text);

-- Ένδειξη «Νοσηλεύεται» (20261231649300): μόνο συνδεδεμένοι χρήστες.
revoke all on function public.dialysis_inpatients(uuid) from public, anon;

-- «Προσθήκη από το τμήμα» (20261231649500): μόνο συνδεδεμένοι χρήστες.
revoke all on function public.dialysis_unit_candidates(uuid) from public, anon;

-- Ονόματα ασθενών της μονάδας όταν νοσηλεύονται σε άλλο τμήμα (20261231649700): μόνο συνδεδεμένοι χρήστες.
revoke all on function public.dialysis_patient_identities(uuid) from public, anon;

-- Για βάση που στήνεται από την αρχή: ο τύπος «κέντρο αιμοκάθαρσης» βάζει το πακέτο 'dialysis', που πρέπει να επιτρέπεται.
-- (Στη ζωντανή βάση ισχύει ήδη από 08/12/2026· δεν χρειάζεται να ξανατρέξει.)
alter table public.organizations drop constraint if exists organizations_operating_profile_check;
alter table public.organizations add constraint organizations_operating_profile_check
  check (operating_profile = any (array['basic', 'laboratory', 'surveillance', 'full', 'custom', 'dialysis']));
