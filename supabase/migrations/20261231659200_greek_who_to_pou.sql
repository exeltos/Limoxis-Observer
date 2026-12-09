-- Στο ελληνικό UI ο Παγκόσμιος Οργανισμός Υγείας γράφεται «ΠΟΥ», όχι «WHO» (ιδιοκτήτης, 09/12/2026).
-- Μόνο ενημέρωση του ελληνικού τίτλου των ορισμών δεικτών· ο αγγλικός τίτλος κρατά το «WHO».
-- Η αλλαγή καταγράφεται στο ιστορικό διαχείρισης, που ζητά χρήστη: τρέχει στο SQL Editor ως ο ιδιοκτήτης πλατφόρμας.
begin;
select set_config('request.jwt.claims', json_build_object('sub', '84066ee0-57b7-4cae-9186-09e491d3ea6d', 'role', 'authenticated')::text, true);

update public.indicator_definitions
   set title_el = replace(title_el, '(WHO AWaRe)', '(AWaRe του ΠΟΥ)')
 where title_el like '%(WHO AWaRe)%';

update public.indicator_definitions
   set title_el = regexp_replace(title_el, '\mWHO\M', 'ΠΟΥ', 'g')
 where title_el ~ '\mWHO\M';
commit;
