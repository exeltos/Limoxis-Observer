-- Για τον ιδιοκτήτη (SQL Editor). «Βάρδιες τμημάτων» ανά νοσοκομείο, 11/12/2026.
-- Το migration 20261231670900_organization_rosters_switch.sql έχει τα ίδια revoke στην ενότητα «Δικαιώματα εκτέλεσης»
-- (ο agent δεν τρέχει revoke). Η public.set_organization_rosters καλείται μόνο από συνδεδεμένους χρήστες (authenticated)·
-- η private.organization_demo_rosters είναι συνάρτηση trigger και δεν καλείται από κανέναν. Μετά: έλεγχος μόνο ανάγνωσης
-- με το τελευταίο select (a, b, c πρέπει να είναι false, d true, e 2 πολιτικές, f όλα τα Demo ανοιχτά).
revoke all on function public.set_organization_rosters(uuid, boolean) from public, anon;
revoke all on function private.organization_demo_rosters() from public, anon, authenticated;

select has_function_privilege('anon', 'public.set_organization_rosters(uuid, boolean)', 'execute') a,
       has_function_privilege('public', 'public.set_organization_rosters(uuid, boolean)', 'execute') b,
       has_function_privilege('authenticated', 'private.organization_demo_rosters()', 'execute') c,
       has_function_privilege('authenticated', 'public.set_organization_rosters(uuid, boolean)', 'execute') d,
       (select count(*) from pg_policies where schemaname = 'public' and policyname in ('department_rosters_rosters_switch', 'roster_requests_rosters_switch')) e,
       (select bool_and(rosters_enabled) from public.organizations where is_demo) f;
