-- «Ιατρικό προσωπικό» (and «Medical staff») is the medical category, as in src/core/staff/professionalCategory.ts.
-- The exact phrase only: «Τεχνολόγος ιατρικών οργάνων» stays paramedical/uncategorised.
create or replace function private.employee_professional_category(p_profession_name text, p_staff_category text)
 returns text
 language sql
 immutable
 set search_path to ''
as $function$
  with t as (
    select upper(translate(lower(coalesce(p_profession_name, '')), 'άέήίόύώϊϋΐΰ' || chr(769) || chr(776), 'αεηιουωιυιυ')) as v
  )
  select case
    when p_staff_category = 'physician' then 'medical'
    when t.v ~ '(ΝΟΣΗΛΕΥ|ΝΟΣΗΛΕΥΤ|ΜΑΙΑ|ΜΑΙΕΥΤ|ΒΟΗΘ.*ΝΟΣΗΛ|NURS|MIDWI)' then 'nursing'
    when t.v ~ '((^|[^Α-ΩA-Z])ΙΑΤΡ(ΟΣ|ΟΙ|ΟΥ|ΩΝ|ΙΝΑ|ΕΣ)|ΙΑΤΡΙΚΟ ΠΡΟΣΩΠ|ΟΔΟΝΤΙΑΤΡ|ΕΠΙΜΕΛΗΤ|ΕΙΔΙΚΕΥΟΜΕΝ|ΕΙΔΙΚΕΥΟΜΕΝΗ|PHYSICIAN|DOCTOR|MEDICAL STAFF)' then 'medical'
    when t.v ~ '(ΤΕΧΝΟΛΟΓ|ΕΡΓΑΣΤΗΡ|ΦΥΣΙΚΟΘΕΡΑΠ|ΕΡΓΟΘΕΡΑΠ|ΛΟΓΟΘΕΡΑΠ|ΨΥΧΟΛΟΓ|ΚΟΙΝΩΝΙΚ|ΔΙΑΙΤΟΛΟΓ|ΔΙΑΤΡΟΦΟΛΟΓ|ΦΑΡΜΑΚ|ΧΗΜΙΚ|ΒΙΟΛΟΓ|ΑΚΤΙΝΟΛΟΓ|ΡΑΔΙΟΛΟΓ|ΕΠΙΣΚΕΠΤ|ΦΥΣΙΚΟΣ|ΟΠΤΙΚ|ΑΚΟΥΟΛΟΓ|THERAPIST|PHARMAC|TECHNOLOGIST)' then 'paramedical'
    when t.v ~ '(ΤΕΧΝΙΚ|ΗΛΕΚΤΡΟΛΟΓ|ΗΛΕΚΤΡΟΝΙΚ|ΜΗΧΑΝΙΚ|ΜΗΧΑΝΟΤΕΧΝ|ΜΗΧΑΝΟΔΗΓ|ΥΔΡΑΥΛΙΚ|ΨΥΚΤΙΚ|ΘΕΡΜΑΣΤ|ΣΥΝΤΗΡΗΤ|ΠΛΗΡΟΦΟΡΙΚ|ΤΕΧΝΙΤ|ΞΥΛΟΥΡΓ|ΕΛΑΙΟΧΡΩΜΑΤ|ΚΑΥΣΤΗΡ|ENGINEER|TECHNICIAN|MAINTENANCE)' then 'technical'
    when t.v ~ '(ΔΙΟΙΚΗΤ|ΔΙΟΙΚΗΣ|ΓΡΑΜΜΑΤ|ΛΟΓΙΣΤ|ΟΙΚΟΝΟΜ|ΥΠΑΛΛΗΛ|ΝΟΜΙΚ|ΔΙΚΗΓΟΡ|ΓΡΑΦΕΙ|ΑΡΧΕΙΟΘΕΤ|ΑΡΧΕΙΟΥ|ΤΗΛΕΦΩΝ|ΠΡΟΣΩΠΙΚΟΥ|ΔΙΑΧΕΙΡΙΣ|ΠΡΟΜΗΘ|ΜΙΣΘΟΔΟΣ|ΚΙΝΗΣΗΣ|ΓΡΑΦΕΑΣ|ADMIN|SECRETAR|CLERK|ACCOUNT)' then 'administrative'
    when t.v ~ '(ΒΟΗΘ|ΚΑΘΑΡΙ|ΤΡΑΥΜΑΤΙΟΦΟΡ|ΦΥΛΑΚ|ΦΥΛΑΞ|ΜΑΓΕΙΡ|ΤΡΑΠΕΖΟΚΟΜ|ΙΜΑΤΙΟΘΗΚ|ΙΜΑΤΙΣΜ|ΠΛΥΝΤ|ΑΠΟΘΗΚ|ΘΥΡΩΡ|ΚΛΗΤΗΡ|ΣΙΤΙΣ|ΕΣΤΙΑΣ|ΒΑΡΔΙΑΝ|ΥΠΟΣΤΗΡΙΚ|ΟΔΗΓ|ΤΑΧΥΜΕΤΑΦ|ΕΡΓΑΤ|ΚΗΠΟΥΡ|PORTER|CLEAN|SECURITY|DRIVER|COOK|KITCHEN|LAUNDRY)' then 'support'
    else null
  end
  from t;
$function$;
