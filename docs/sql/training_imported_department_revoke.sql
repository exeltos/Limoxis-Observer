-- Για τον ιδιοκτήτη (SQL Editor). Εκπαιδεύσεις από το FileMaker στο τμήμα τους, 11/12/2026.
-- Το migration 20261231670700_training_imported_department.sql έχει το ίδιο revoke στην ενότητα «Δικαιώματα εκτέλεσης»
-- (ο agent δεν τρέχει revoke). Η νέα βοηθητική συνάρτηση private.training_program_department καλείται μόνο από τις
-- συναρτήσεις training_department_*· κανείς δεν χρειάζεται να την εκτελεί απευθείας. Μετά: έλεγχος μόνο ανάγνωσης με το
-- τελευταίο select (όλα πρέπει να είναι false).
revoke all on function private.training_program_department(public.training_programs) from public, anon, authenticated;

select has_function_privilege('anon', 'private.training_program_department(public.training_programs)', 'execute') a,
       has_function_privilege('authenticated', 'private.training_program_department(public.training_programs)', 'execute') b;
