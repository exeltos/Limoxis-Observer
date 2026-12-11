-- Επαναφορά των δύο Demo νοσοκομείων (ιδιοκτήτης, 11/12/2026): σβήνει τα δεδομένα τους και τα γράφει ξανά με
-- σημερινές ημερομηνίες (οι καταχωρίσεις των Ελέγχων μέσα στην ώρα τους). Οι χρήστες και οι κωδικοί μένουν ίδιοι.
-- Τρέχει μόνο σε νοσοκομεία με is_demo = true· για οποιοδήποτε άλλο σταματά με σφάλμα.
-- Το τρέχει ο ιδιοκτήτης στο SQL Editor (ο agent δεν σβήνει δεδομένα). Τα triggers ιστορικού ζητούν συνδεδεμένο
-- χρήστη: η πρώτη γραμμή του μπλοκ δηλώνει τον ιδιοκτήτη ως χρήστη μόνο για αυτή τη συναλλαγή, ώστε το ιστορικό να
-- γράψει ποιος έκανε την επαναφορά (η πρώτη εκτέλεση, χωρίς αυτή, σταμάτησε με «Authentication required»).
do $$
declare
  v_org uuid;
  v_owner uuid := '84066ee0-57b7-4cae-9186-09e491d3ea6d';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  foreach v_org in array array['9fdc7fb5-c514-41c0-8fac-0b39ba0c8735', '9c3e02f1-1328-46bc-b432-1b13507861b3']::uuid[] loop
    if not exists (select 1 from public.organizations o where o.id = v_org and o.is_demo) then
      raise exception 'Not a Demo organization: %', v_org;
    end if;
    perform private.demo_wipe_data(v_org);
    perform private.demo_seed_data(v_org, v_owner);
  end loop;
end $$;
