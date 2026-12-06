-- Σχέδιο ανάκλησης HACCP (06/12/2026, migration 20261231648800_kitchen_recall_plan).
-- Τα revoke δεν τα εκτελεί ο agent: τα τρέχει ο ιδιοκτήτης στο SQL Editor του Supabase.
-- Ο πίνακας και οι συναρτήσεις λειτουργούν ήδη· αυτά κλείνουν μόνο ό,τι δεν χρειάζεται (anon, εκτέλεση trigger από χρήστες).
revoke all on function private.kitchen_recall_rules() from public, anon, authenticated;
revoke all on public.kitchen_recalls from anon;
revoke all on function private.kitchen_batch_held(uuid, uuid) from public, anon;
revoke all on function private.kitchen_usage_rules() from public, anon, authenticated;
revoke all on function private.kitchen_defrost_rules() from public, anon, authenticated;
