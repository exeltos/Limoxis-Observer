-- Υγιεινή χεριών στην αρχική του Διευθυντή Διεύθυνσης: οι παρατηρήσεις των τελευταίων
-- 12 μηνών (365 ημέρες) αντί για 90 ημέρες (ιδιοκτήτης, 15/12/2026): οι παρατηρήσεις γίνονται
-- σε γύρους μερικές φορές τον χρόνο και με 90 ημέρες η στήλη έμενε κενή. Αλλάζει μόνο το
-- παράθυρο της υγιεινής χεριών· η υπόλοιπη συνάρτηση μένει όπως είναι στη βάση.
do $migration$
declare
  v_def text := pg_get_functiondef('public.division_overview(uuid, uuid)'::regprocedure);
  v_old text := 'h.observation_date between v_today - 90 and v_today';
  v_new text := 'h.observation_date between v_today - 365 and v_today';
begin
  if position(v_old in v_def) = 0 and position(v_new in v_def) = 0 then
    raise exception 'division_overview: hand hygiene window not found';
  end if;
  execute replace(v_def, v_old, v_new);
end
$migration$;
