-- Για τον ιδιοκτήτη (SQL Editor). Βάρδιες ανά τμήμα, 17/12/2026 (migration 20261231703200_roster_departments.sql).
-- Η public.set_organization_roster_departments καλείται μόνο από συνδεδεμένους χρήστες (authenticated).
-- Μετά: έλεγχος μόνο ανάγνωσης με το select (a, b false· c true· d 2 πολιτικές).
revoke all on function public.set_organization_roster_departments(uuid, uuid[]) from public, anon;

select has_function_privilege('anon', 'public.set_organization_roster_departments(uuid, uuid[])', 'execute') a,
       has_function_privilege('public', 'public.set_organization_roster_departments(uuid, uuid[])', 'execute') b,
       has_function_privilege('authenticated', 'public.set_organization_roster_departments(uuid, uuid[])', 'execute') c,
       (select count(*) from pg_policies where policyname in ('department_rosters_roster_department', 'roster_requests_roster_department')) d;
