-- Τρέχει ο ιδιοκτήτης στο SQL Editor (ο agent δεν εκτελεί revoke).
-- «Βρείτε την αναφορά σας με τον κωδικό»: η συνάρτηση μόνο για συνδεδεμένους χρήστες.
revoke all on function public.quality_anonymous_report_status(uuid, text) from public, anon;
grant execute on function public.quality_anonymous_report_status(uuid, text) to authenticated;
