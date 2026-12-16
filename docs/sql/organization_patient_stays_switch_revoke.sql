-- Για τον ιδιοκτήτη (SQL Editor). «Εισιτήρια και εξιτήρια ασθενών» ανά νοσοκομείο, 15/12/2026.
-- Το migration 20261231701400_organization_patient_stays_switch.sql έχει τα ίδια revoke στο τέλος (ο agent δεν τρέχει
-- revoke). Οι δύο συναρτήσεις καλούνται μόνο από συνδεδεμένους χρήστες (authenticated). Μετά: έλεγχος μόνο ανάγνωσης
-- με το τελευταίο select (a, b πρέπει να είναι false, c, d true).
revoke all on function public.set_organization_patient_stays(uuid, boolean) from public, anon;
revoke all on function public.patient_last_samples(uuid) from public, anon;

select has_function_privilege('anon', 'public.set_organization_patient_stays(uuid, boolean)', 'execute') a,
       has_function_privilege('anon', 'public.patient_last_samples(uuid)', 'execute') b,
       has_function_privilege('authenticated', 'public.set_organization_patient_stays(uuid, boolean)', 'execute') c,
       has_function_privilege('authenticated', 'public.patient_last_samples(uuid)', 'execute') d;
