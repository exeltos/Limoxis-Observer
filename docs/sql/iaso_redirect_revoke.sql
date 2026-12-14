-- ΙΑΣΩ: έλεγχος διεύθυνσης πριν τη σύνδεση — αφαίρεση του γενικού δικαιώματος (PUBLIC).
-- Η συνάρτηση εφαρμόστηκε· anon και authenticated έχουν ήδη δικαίωμα. Τρέξτε το στο Supabase › SQL Editor.
revoke all on function public.app_address_network_allowed() from public;
grant execute on function public.app_address_network_allowed() to anon, authenticated;
