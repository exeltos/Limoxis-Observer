-- Για τον ιδιοκτήτη (SQL Editor). «Τμήμα εργαστηρίου», 10/12/2026.
-- Το migration 20261231670400_laboratory_department_setting.sql δεν έχει γραμμές revoke (ο agent δεν τρέχει revoke).
-- Αφαιρούν από τους ανώνυμους (anon) και από το public την εκτέλεση της νέας RPC και των δύο συναρτήσεων των triggers.
-- Μετά: έλεγχος μόνο ανάγνωσης με το τελευταίο select (όλα πρέπει να είναι false).
revoke all on function public.set_organization_laboratory_department(uuid, uuid) from public, anon;
revoke all on function private.organization_members_lab_department() from public, anon, authenticated;
revoke all on function private.organization_member_scopes_keep_lab() from public, anon, authenticated;

select has_function_privilege('anon', 'public.set_organization_laboratory_department(uuid,uuid)', 'execute') a,
       has_function_privilege('anon', 'private.organization_members_lab_department()', 'execute') b,
       has_function_privilege('authenticated', 'private.organization_member_scopes_keep_lab()', 'execute') c;
