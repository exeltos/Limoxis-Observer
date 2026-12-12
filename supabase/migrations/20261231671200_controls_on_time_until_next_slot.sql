-- Έλεγχοι: «εμπρόθεσμη» καταχώριση ως την επόμενη ώρα ελέγχου της ημέρας (ιδιοκτήτης, 11/12/2026).
-- Ως τώρα ο έλεγχος των 07:00 μετρούσε εμπρόθεσμος μόνο ως τις 08:00 (1 ώρα μετά)· στην πράξη οι καταχωρίσεις
-- γίνονται μέσα στη βάρδια και η εμπρόθεσμη τήρηση έβγαινε πολύ χαμηλή. Τώρα μετρά εμπρόθεσμος ως την επόμενη ώρα
-- ελέγχου της ημέρας (07:00 → ως τις 15:00), ο τελευταίος της ημέρας ως τα μεσάνυχτα. Αν ο έλεγχος έχει δικό του
-- περιθώριο (toleranceMinutes), μετρά εκείνο. Το άνοιγμα (1 ώρα πριν), το παράθυρο καταχώρισης και ο κανόνας
-- «εκπρόθεσμος» δεν αλλάζουν. Οι σημάνσεις που έχουν αποθηκευτεί ξαναϋπολογίζονται.

create or replace function private.control_on_time_deadlines(p_frequency jsonb)
returns integer[] language plpgsql immutable set search_path = ''
as $function$
declare s integer[] := private.control_slot_starts(p_frequency); r integer[] := '{}'; i integer; nxt integer; tol integer;
begin
  if p_frequency ->> 'toleranceMinutes' ~ '^[0-9]+$' and (p_frequency ->> 'toleranceMinutes')::integer > 0 then
    tol := (p_frequency ->> 'toleranceMinutes')::integer;
  end if;
  for i in 1 .. coalesce(cardinality(s), 0) loop
    nxt := coalesce(s[i + 1], 1440);
    r := r || case when tol is not null then least(s[i] + tol, nxt) else nxt end;
  end loop;
  return case when cardinality(r) = 0 then null else r end;
end $function$;

-- Οι δύο υπολογισμοί των σημάνσεων (αποθηκευμένος και ζωντανός) παίρνουν τα νέα όρια.
do $$
declare v_sig text; v_def text;
begin
  foreach v_sig in array array[
    'private.control_marks_compute(uuid,uuid[],date,date)',
    'private.control_execution_marks_live(uuid,timestamp with time zone,timestamp with time zone,text)'] loop
    v_def := pg_get_functiondef(v_sig::regprocedure);
    if position('private.control_slot_deadlines(u.cfg) as deadlines' in v_def) = 0 then
      raise exception 'Unexpected definition of %', v_sig;
    end if;
    execute replace(v_def, 'private.control_slot_deadlines(u.cfg) as deadlines', 'private.control_on_time_deadlines(u.cfg) as deadlines');
  end loop;
end $$;

-- Ξαναϋπολογισμός όλων των αποθηκευμένων σημάνσεων (αλλάζουν μόνο όσες διαφέρουν).
select private.control_marks_compute(null, null, null, null);
