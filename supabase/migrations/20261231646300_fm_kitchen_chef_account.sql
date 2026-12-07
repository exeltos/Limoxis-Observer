-- Κουζίνα ΙΑΣΩ (ιδιοκτήτης 29/11/2026): ο λογαριασμός «Chef» του FileMaker είναι ο εργαζόμενος Γεώργιος Τσιούτσιος (μάγειρας,
-- Κεντρική Κουζίνα). Ο συγχρονισμός γράφει πλέον το όνομά του (και τον εργαζόμενο) όπου το FileMaker γράφει «Chef»· οι
-- εγγραφές που ήδη πέρασαν διορθώνονται με ερώτημα δεδομένων στην ίδια ημέρα.
create or replace function private.fm_kitchen_person_id(p_account text)
returns uuid language sql stable set search_path to '' as $$
  select case
    when lower(btrim(coalesce(p_account, ''))) = 'chef' then
      (select e.id from public.employees e
        where e.organization_id = private.fm_org() and e.first_name = 'ΓΕΩΡΓΙΟΣ' and e.last_name = 'ΤΣΙΟΥΤΣΙΟΣ'
        order by (e.employment_status = 'active') desc, e.created_at limit 1)
    else
      (select e.id from public.employees e
        where e.organization_id = private.fm_org() and btrim(coalesce(p_account, '')) ~ '^\d{8,}$'
          and right(regexp_replace(coalesce(e.phone, ''), '\D', '', 'g'), 10) = right(btrim(p_account), 10)
        order by (e.employment_status = 'active') desc, e.created_at limit 1)
  end
$$;
revoke all on function private.fm_kitchen_person_id(text) from public, anon, authenticated;
