-- Για τον ιδιοκτήτη (SQL Editor). Εκπαίδευση τμήματος για όλους τους Προϊσταμένους τμημάτων, 11/12/2026.
-- Το migration 20261231670600_training_department_heads.sql έχει τα ίδια revoke στην ενότητα «9. Δικαιώματα εκτέλεσης»
-- (ο agent δεν τρέχει revoke). Αφαιρούν από τους ανώνυμους (anon) και από το public την εκτέλεση των νέων RPC, από
-- όλους τις εσωτερικές βοηθητικές συναρτήσεις, και κάθε εγγραφή στον πίνακα των τροποποιήσεων (γράφεται μόνο από τις
-- συναρτήσεις). Μετά: έλεγχος μόνο ανάγνωσης με το τελευταίο select (όλα πρέπει να είναι false).
revoke all on table public.training_program_amendments from anon;
revoke insert, update, delete, truncate on table public.training_program_amendments from authenticated;
revoke all on function public.training_department_save_program(uuid, jsonb, text) from public, anon;
revoke all on function public.training_department_set_participants(uuid, text, uuid[], text) from public, anon;
revoke all on function public.training_department_amend_files(uuid, text, text, jsonb) from public, anon;
revoke all on function private.training_department_save_program(uuid, jsonb, text) from public, anon;
revoke all on function private.training_department_set_participants(uuid, text, uuid[], text) from public, anon;
revoke all on function private.training_department_amend_files(uuid, text, text, jsonb) from public, anon;
revoke all on function private.training_department_head_role(text) from public, anon, authenticated;
revoke all on function private.training_amendment_reason(text) from public, anon, authenticated;
revoke all on function private.training_department_record_amendment(uuid, uuid, text, text, jsonb) from public, anon, authenticated;

select has_function_privilege('anon', 'public.training_department_save_program(uuid,jsonb,text)', 'execute') a,
       has_function_privilege('anon', 'public.training_department_set_participants(uuid,text,uuid[],text)', 'execute') b,
       has_function_privilege('anon', 'public.training_department_amend_files(uuid,text,text,jsonb)', 'execute') c,
       has_function_privilege('authenticated', 'private.training_department_record_amendment(uuid,uuid,text,text,jsonb)', 'execute') d,
       has_function_privilege('authenticated', 'private.training_amendment_reason(text)', 'execute') e,
       has_table_privilege('authenticated', 'public.training_program_amendments', 'insert') f,
       has_table_privilege('anon', 'public.training_program_amendments', 'select') g;
