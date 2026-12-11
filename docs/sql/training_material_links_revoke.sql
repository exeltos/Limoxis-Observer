-- Για τον ιδιοκτήτη (SQL Editor). «Προσθήκη συνδέσμου» στο εκπαιδευτικό υλικό, 11/12/2026.
-- Το migration 20261231670800_training_material_links.sql έχει τα ίδια revoke στην ενότητα «Δικαιώματα εκτέλεσης»
-- (ο agent δεν τρέχει revoke). Οι δύο συναρτήσεις καλούνται μόνο από συνδεδεμένους χρήστες (authenticated)· ο κοινός
-- έλεγχος private.training_material_link_program καλείται μόνο από αυτές. Μετά: έλεγχος μόνο ανάγνωσης με το τελευταίο
-- select (όλα πρέπει να είναι false).
revoke all on function public.training_program_set_material_link(uuid, text, text, text, text, text) from public, anon;
revoke all on function private.training_program_set_material_link(uuid, text, text, text, text, text) from public, anon;
revoke all on function public.training_program_remove_material_link(uuid, text, text, text) from public, anon;
revoke all on function private.training_program_remove_material_link(uuid, text, text, text) from public, anon;
revoke all on function private.training_material_link_program(uuid, text, text, jsonb) from public, anon, authenticated;

select has_function_privilege('anon', 'public.training_program_set_material_link(uuid, text, text, text, text, text)', 'execute') a,
       has_function_privilege('anon', 'public.training_program_remove_material_link(uuid, text, text, text)', 'execute') b,
       has_function_privilege('anon', 'private.training_program_set_material_link(uuid, text, text, text, text, text)', 'execute') c,
       has_function_privilege('authenticated', 'private.training_material_link_program(uuid, text, text, jsonb)', 'execute') d;
