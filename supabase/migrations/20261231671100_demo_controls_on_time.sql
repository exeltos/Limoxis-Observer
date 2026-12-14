-- Έλεγχοι Demo: οι καταχωρίσεις μέσα στο παράθυρο ώρας τους (ιδιοκτήτης, 11/12/2026).
-- Το πακέτο Demo έγραφε τις εκτελέσεις στις 09:00 UTC (11:00/12:00 ώρα Αθήνας), έξω από το παράθυρο 08:00–10:00
-- του καθημερινού ελέγχου ψυγείου: η εμπρόθεσμη τήρηση του Demo έβγαινε 0%. Τώρα:
-- 1. private.demo_seed_controls: κάθε εκτέλεση γύρω από την ώρα του ελέγχου σε ώρα Αθήνας (±40 λεπτά), λίγες
--    του καθημερινού ελέγχου αργοπορημένες (+75 λεπτά, περίπου 1 στις 16)· οι χαμένες ημέρες μένουν όπως ήταν.
-- 2. Τα υπάρχοντα Demo δεν αλλάζουν εδώ: οι ολοκληρωμένες εκτελέσεις προστατεύονται (αλλαγή μόνο από
--    συνδεδεμένο χρήστη, με ιστορικό). Παίρνουν τη νέα ώρα όταν το Demo ξαναστηθεί.

create or replace function private.demo_seed_controls(p_organization_id uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare
  v_org uuid := p_organization_id;
  v_now timestamptz := now();
  v_depts uuid[] := array(
    select dep.id from (values ('ΜΕΘ',1),('ΠΑΘ',2),('ΧΕΙΡ',3),('ΚΑΡΔ',4),('ΟΡΘ',5),('ΝΕΦ',6),('ΠΑΙΔ',7),('ΜΕΝΝ',8)) o(code,ord)
    join public.departments dep on dep.organization_id = p_organization_id and dep.code = o.code order by o.ord);
begin
  insert into public.control_definitions(organization_id, code, title, category, description, response_config, frequency_config, status, created_by, updated_by, created_at)
  select v_org, c.code, c.title, c.category, c.descr,
    c.cfg || jsonb_build_object('__meta', jsonb_build_object('titleEn', c.title_en, 'ownerLabel', c.owner_label, 'createdByScope', 'infection_control',
      'createdForDepartment', null, 'createdByName', 'Ομάδα Ελέγχου Λοιμώξεων', 'updatedByName', '')),
    jsonb_build_object('kind', c.kind, 'timesPerDay', 1, 'times', jsonb_build_array(c.at_time), 'interval', 1),
    'active', p_actor, p_actor, v_now - interval '100 days'
  from (values
    ('CTRL-0001', 'Θερμοκρασία ψυγείου φαρμάκων', 'Θερμοκρασίες', 'Καταγραφή θερμοκρασίας ψυγείου φαρμάκων και εμβολίων στην αρχή της πρωινής βάρδιας.',
      '{"mode":"numeric","label":"Θερμοκρασία","unit":"°C","min":2,"max":8,"criticality":"high","requiresEvidence":false}'::jsonb, 'Medication fridge temperature', 'Υπεύθυνος βάρδιας', 'daily', '09:00'),
    ('CTRL-0002', 'Απολύμανση επιφανειών υψηλής επαφής', 'Καθαριότητα / Απολύμανση', 'Οπτικός έλεγχος καθαριότητας και απολύμανσης επιφανειών υψηλής επαφής.',
      '{"mode":"choice","label":"Κατάσταση","options":["Συμμορφώνεται","Μερική συμμόρφωση","Μη συμμόρφωση"],"reportOn":["Μερική συμμόρφωση","Μη συμμόρφωση"],"criticality":"medium"}'::jsonb, 'High-touch surface disinfection', 'Προϊστάμενος τμήματος', 'weekly', '10:00'),
    ('CTRL-0003', 'Λήξεις φαρμάκων και υλικών', 'Φάρμακα / Υλικά', 'Έλεγχος ημερομηνιών λήξης φαρμάκων, ορών και αποστειρωμένων υλικών.',
      private.demo_expiry_control_config(v_now), 'Medication and supply expiry', 'Προϊστάμενος τμήματος', 'monthly', '10:00'),
    ('CTRL-0004', 'Αντισηπτικά χεριών στο σημείο φροντίδας', 'Άλλο', 'Διαθεσιμότητα και λειτουργία δοχείων αλκοολούχου αντισηπτικού σε κάθε κλίνη.',
      '{"mode":"choice","label":"Διαθεσιμότητα","options":["Πλήρης","Ελλείψεις"],"reportOn":["Ελλείψεις"],"criticality":"medium"}'::jsonb, 'Point-of-care hand rub availability', 'Σύνδεσμος νοσηλευτής', 'weekly', '11:00'),
    ('CTRL-0005', 'Καλλιέργεια νερού για Legionella', 'Καλλιέργειες', 'Δειγματοληψία νερού από βρύσες και ντους για Legionella spp.',
      '{"mode":"text","label":"Αποτέλεσμα (CFU/L)","criticality":"high"}'::jsonb, 'Water culture for Legionella', 'Τεχνική υπηρεσία', 'monthly', '08:00'),
    ('CTRL-0006', 'Τροχήλατο ανάνηψης', 'Εξοπλισμός', 'Πληρότητα και λειτουργικότητα τροχήλατου ανάνηψης και απινιδωτή.',
      '{"mode":"choice","label":"Κατάσταση","options":["Πλήρες","Ελλείψεις"],"reportOn":["Ελλείψεις"],"criticality":"high"}'::jsonb, 'Crash cart check', 'Προϊστάμενος τμήματος', 'weekly', '08:30')
  ) c(code, title, category, descr, cfg, title_en, owner_label, kind, at_time);

  insert into public.control_assignments(control_id, organization_id, department_id, status)
  select cd.id, v_org, v_depts[d], 'scheduled'
  from public.control_definitions cd
  join (values ('CTRL-0001', array[1,2,3,7]), ('CTRL-0002', array[1,2,3,4,5,6]), ('CTRL-0003', array[1,2,4,6]),
               ('CTRL-0004', array[1,2,3,5,7,8]), ('CTRL-0005', array[1,6]), ('CTRL-0006', array[1,4])) a(code, dept_idx) on a.code = cd.code
  cross join lateral unnest(a.dept_idx) d
  where cd.organization_id = v_org and v_depts[d] is not null;

  -- History: one execution per period, with gaps and findings; two assignments
  -- (surgery disinfection, orthopaedics hand rub) skip the last period so they show as overdue.
  -- Each execution is around the check's time in Athens (±40 minutes); about one daily entry in 16 is 75 minutes late.
  insert into public.control_executions(assignment_id, control_id, organization_id, department_id, status, value_text, response_data, has_finding, performed_at, performed_by, created_at)
  select x.assignment_id, x.control_id, v_org, x.department_id, 'completed', x.value_text,
    jsonb_build_object('structuredData', null, 'evidence', '[]'::jsonb, 'actorName', 'Ομάδα Ελέγχου Λοιμώξεων', 'actorEmail', ''),
    x.finding, x.performed_at, p_actor, x.performed_at
  from (
    select ca.id assignment_id, ca.control_id, ca.department_id,
      (date_trunc('day', v_now at time zone 'Europe/Athens') + (cd.frequency_config->'times'->>0)::time - (k - 1) * s.step - s.phase
        + make_interval(mins => case when cd.frequency_config->>'kind' = 'daily' and (k * 7 + s.a) % 16 = 3 then 75 else (k * 29 + s.a * 3) % 81 - 40 end))
        at time zone 'Europe/Athens' performed_at,
      case cd.response_config->>'mode'
        when 'numeric' then case when (k * 13 + s.a) % 17 = 0 then '8.9' else to_char(3.2 + ((k * 7 + s.a) % 40) / 10.0, 'FM0.0') end
        when 'text' then case when (k + s.a) % 4 = 0 then '1.200' else '< 50' end
        else case when (k * 5 + s.a) % 9 = 0 then cd.response_config->'options'->>1 else cd.response_config->'options'->>0 end
      end value_text,
      case cd.response_config->>'mode'
        when 'numeric' then (k * 13 + s.a) % 17 = 0
        when 'text' then (k + s.a) % 4 = 0
        else (k * 5 + s.a) % 9 = 0
      end finding
    from public.control_assignments ca
    join public.control_definitions cd on cd.id = ca.control_id
    join public.departments dep on dep.id = ca.department_id
    cross join lateral (select case cd.frequency_config->>'kind' when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else interval '1 month' end step,
                               case cd.frequency_config->>'kind' when 'daily' then 45 when 'weekly' then 13 else 4 end n,
                               abs(hashtext(ca.id::text)) % 100 a,
                               case when cd.frequency_config->>'kind' = 'daily' then interval '0 days' else make_interval(days => abs(hashtext(ca.id::text)) % 6) end phase) s
    cross join lateral generate_series(case when (cd.code, dep.code) in (('CTRL-0002', 'ΧΕΙΡ'), ('CTRL-0004', 'ΟΡΘ')) then 2 else 1 end, s.n) k
    where ca.organization_id = v_org and (k < 4 or (k * 11 + s.a) % 13 <> 0)
  ) x
  where x.performed_at <= v_now;

  update public.control_assignments ca
  set last_completed_at = l.last_at,
      next_due_at = l.last_at + case cd.frequency_config->>'kind' when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else interval '1 month' end
  from public.control_definitions cd,
       (select ce.assignment_id, max(ce.performed_at) last_at from public.control_executions ce
        where ce.organization_id = v_org group by ce.assignment_id) l
  where ca.organization_id = v_org and cd.id = ca.control_id and l.assignment_id = ca.id;
end;
$function$;
