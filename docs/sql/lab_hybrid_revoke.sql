-- Για τον ιδιοκτήτη (SQL Editor). Φάσεις 2 και 3 (εργαστήριο και υβριδικό προσωπικό), 10/12/2026.
-- Τα migrations 20261231659920 και 20261231670000 εφαρμόστηκαν χωρίς τις γραμμές revoke (ο agent δεν τρέχει revoke).
-- Αφαιρούν από τους ανώνυμους (anon) και από το public την εκτέλεση των νέων συναρτήσεων και τον νέο πίνακα.
-- Μετά: έλεγχος μόνο ανάγνωσης με το τελευταίο select (όλα πρέπει να είναι false).
revoke all on function private.laboratory_sample_proposals_guard() from public, anon, authenticated;
revoke all on public.laboratory_sample_proposals from anon;
revoke all on function public.complete_laboratory_proposal(uuid, uuid, jsonb, uuid, text, date) from public, anon;
revoke all on function public.dismiss_laboratory_proposal(uuid, text) from public, anon;
revoke all on function private.current_user_reads_workplaces(uuid) from public, anon;
revoke all on function private.organization_member_scopes_keep_hybrid() from public, anon, authenticated;
revoke all on function private.organization_members_hybrid_role_guard() from public, anon, authenticated;
revoke all on function public.set_organization_blood_bank_department(uuid, uuid) from public, anon;
revoke all on function public.hybrid_members(uuid) from public, anon;
revoke all on function public.set_member_hybrid(uuid, uuid, boolean) from public, anon;
revoke all on function public.choose_my_workplace(uuid, text) from public, anon;
revoke all on function public.workplace_on_duty(uuid, date) from public, anon;

select has_function_privilege('anon', 'public.complete_laboratory_proposal(uuid,uuid,jsonb,uuid,text,date)', 'execute') a,
       has_function_privilege('anon', 'public.choose_my_workplace(uuid,text)', 'execute') b,
       has_function_privilege('anon', 'public.workplace_on_duty(uuid,date)', 'execute') c,
       has_table_privilege('anon', 'public.laboratory_sample_proposals', 'select') d;
