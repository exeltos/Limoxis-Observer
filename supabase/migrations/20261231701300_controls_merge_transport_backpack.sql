-- Έλεγχοι (ιδιοκτήτης, 15/12/2026): τα «Σακίδιο επείγουσας μεταφοράς» (FM-CTRL-0011) και
-- «Τσάντα επείγουσας μεταφοράς» (FM-CTRL-1242, FM-CTRL-0012) είναι ο ίδιος μηνιαίος έλεγχος
-- και η ΜΕΘ και το ΤΕΠ τον έβλεπαν δύο φορές. Μένει ο FM-CTRL-0012 με τίτλο «Σακίδιο επείγουσας
-- μεταφοράς», ανατεθειμένος όπου ήταν οι άλλοι δύο· οι αναθέσεις των άλλων σταματούν (paused) και
-- οι ίδιοι αρχειοθετούνται. Οι λίγες ολοκληρωμένες εκτελέσεις τους μένουν στη θέση τους: η βάση
-- δέχεται αλλαγή ολοκληρωμένης εκτέλεσης μόνο από συνδεδεμένο χρήστη (ιστορικό αλλαγών). Τίποτα
-- δεν διαγράφεται.
do $merge$
declare
  v_org uuid;
  v_keep uuid;
  v_old record;
begin
  for v_org in
    select k.organization_id from public.control_definitions k
     where k.code = 'FM-CTRL-0012'
       and exists (select 1 from public.control_definitions o where o.organization_id = k.organization_id and o.code in ('FM-CTRL-0011', 'FM-CTRL-1242') and o.status <> 'archived')
  loop
    select id into v_keep from public.control_definitions where organization_id = v_org and code = 'FM-CTRL-0012';
    for v_old in
      select id from public.control_definitions
       where organization_id = v_org and code in ('FM-CTRL-0011', 'FM-CTRL-1242') and status <> 'archived'
         and title ~* '(σακίδιο|τσάντα) επείγουσας μεταφοράς'
    loop
      insert into public.control_assignments (organization_id, control_id, department_id, status)
      select v_org, v_keep, a.department_id, 'scheduled' from public.control_assignments a
       where a.control_id = v_old.id and a.status <> 'paused'
      on conflict (control_id, department_id) do nothing;
      update public.control_assignments set status = 'paused' where control_id = v_old.id;
      update public.control_definitions set status = 'archived' where id = v_old.id;
    end loop;
    update public.control_definitions
       set title = 'Σακίδιο επείγουσας μεταφοράς',
           response_config = jsonb_set(coalesce(response_config, '{}'::jsonb), '{__meta,titleEn}', '"Emergency transport backpack"'::jsonb, true)
     where id = v_keep;
  end loop;
end
$merge$;
