-- Το όνομα του πεδίου διαβάζεται σωστά και στην ανάλυση («Ανά παραπομπή από ιδιώτη παιδίατρο»).
update public.department_register_fields
set label_el = 'Παραπομπή από ιδιώτη παιδίατρο', label_en = 'Referral from a private paediatrician'
where key = 'referring_paediatrician'
  and register_id in (select id from public.department_registers where template_key = 'paediatrics')
  and label_el = 'Παραπέμπων ιδιώτης παιδίατρος';
