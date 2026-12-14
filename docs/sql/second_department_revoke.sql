-- Για τον ιδιοκτήτη (SQL Editor). «Δεύτερο τμήμα» και είδος τμήματος «Εργαστήριο», 10/12/2026.
-- Το migration 20261231670500_second_department.sql έχει τα ίδια revoke στην ενότητα «7. Δικαιώματα εκτέλεσης»
-- (ο agent δεν τρέχει revoke). Αφαιρούν από τους ανώνυμους (anon) και από το public την εκτέλεση των νέων RPC, και
-- από όλους τις εσωτερικές συναρτήσεις (trigger και βοηθητικές). Μετά: έλεγχος μόνο ανάγνωσης με το τελευταίο
-- select (όλα πρέπει να είναι false).
revoke all on function public.set_member_second_department(uuid, uuid, uuid) from public, anon;
revoke all on function public.second_department_members(uuid) from public, anon;
revoke all on function public.my_workplace_state(uuid) from public, anon;
revoke all on function public.choose_my_workplace_department(uuid, uuid) from public, anon;
revoke all on function public.member_workplace_history(uuid, uuid, integer) from public, anon;
revoke all on function private.current_user_acts_in_second_department(uuid) from public, anon;
revoke all on function private.second_department_role(text) from public, anon, authenticated;
revoke all on function private.member_main_department(uuid) from public, anon, authenticated;
revoke all on function private.apply_laboratory_department(uuid, uuid) from public, anon, authenticated;
revoke all on function private.departments_laboratory_sync() from public, anon, authenticated;

select has_function_privilege('anon', 'public.set_member_second_department(uuid,uuid,uuid)', 'execute') a,
       has_function_privilege('anon', 'public.my_workplace_state(uuid)', 'execute') b,
       has_function_privilege('anon', 'public.choose_my_workplace_department(uuid,uuid)', 'execute') c,
       has_function_privilege('anon', 'public.member_workplace_history(uuid,uuid,integer)', 'execute') d,
       has_function_privilege('anon', 'public.second_department_members(uuid)', 'execute') e,
       has_function_privilege('authenticated', 'private.member_main_department(uuid)', 'execute') f,
       has_function_privilege('authenticated', 'private.departments_laboratory_sync()', 'execute') g;
