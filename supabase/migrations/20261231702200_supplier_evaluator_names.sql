-- Evaluations brought over from the earlier register carry its account name as the evaluator
-- («qm», «Chef»). The owner asked (16/12/2026) for the person and the role instead; a later
-- run of private.fm_sync_suppliers() writes the same through the trigger below.
create or replace function private.fm_supplier_evaluator_label(p_account text)
returns text
language sql
immutable
set search_path = ''
as $fn$
  select case lower(trim(coalesce(p_account, '')))
    when 'qm' then 'Αριστείδης Φιλοκώστας · Υπεύθυνος Ποιότητας'
    when 'chef' then 'Γιώργος Τσιούτσιος · Προϊστάμενος κουζίνας'
    else p_account end
$fn$;

create or replace function private.fm_supplier_evaluator_name()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if new.source = 'filemaker' then new.evaluator := private.fm_supplier_evaluator_label(new.evaluator); end if;
  return new;
end;
$fn$;

create or replace trigger quality_supplier_evaluations_fm_evaluator
before insert or update of evaluator on public.quality_supplier_evaluations
for each row execute function private.fm_supplier_evaluator_name();

update public.quality_supplier_evaluations
set evaluator = private.fm_supplier_evaluator_label(evaluator)
where source = 'filemaker' and lower(trim(evaluator)) in ('qm', 'chef');
