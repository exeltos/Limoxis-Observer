-- Έλεγχοι: «εμπρόθεσμη» και η καταχώριση που γίνεται νωρίτερα μέσα στην ίδια ημέρα (ιδιοκτήτης, 11/12/2026).
-- Ως τώρα η καταχώριση μετρούσε εμπρόθεσμη από 1 ώρα πριν την ώρα του ελέγχου· στην πράξη ο έλεγχος των 08:00
-- γίνεται συχνά από τη νυχτερινή βάρδια (π.χ. 00:30) και έβγαινε εκπρόθεσμος. Τώρα μετρά εμπρόθεσμη από την
-- προηγούμενη ώρα ελέγχου της ημέρας (η πρώτη από τα μεσάνυχτα) ως την επόμενη (η τελευταία ως τα μεσάνυχτα):
-- ο έλεγχος μία φορά την ημέρα μετρά εμπρόθεσμος όποια ώρα της ημέρας κι αν γίνει. Το παράθυρο καταχώρισης και ο
-- κανόνας «εκπρόθεσμος» δεν αλλάζουν. Οι σημάνσεις που έχουν αποθηκευτεί ξαναϋπολογίζονται.

create or replace function private.control_on_time_opens(p_frequency jsonb)
returns integer[] language plpgsql immutable set search_path = ''
as $function$
declare s integer[] := private.control_slot_starts(p_frequency); r integer[] := '{}'; i integer;
begin
  for i in 1 .. coalesce(cardinality(s), 0) loop
    r := r || case when i = 1 then 0 else s[i - 1] end;
  end loop;
  return case when cardinality(r) = 0 then null else r end;
end $function$;

do $$
declare v_sig text; v_def text;
begin
  foreach v_sig in array array[
    'private.control_marks_compute(uuid,uuid[],date,date)',
    'private.control_execution_marks_live(uuid,timestamp with time zone,timestamp with time zone,text)'] loop
    v_def := pg_get_functiondef(v_sig::regprocedure);
    if position('private.control_slot_opens(u.cfg) as opens' in v_def) = 0 then
      raise exception 'Unexpected definition of %', v_sig;
    end if;
    execute replace(v_def, 'private.control_slot_opens(u.cfg) as opens', 'private.control_on_time_opens(u.cfg) as opens');
  end loop;
end $$;

select private.control_marks_compute(null, null, null, null);
