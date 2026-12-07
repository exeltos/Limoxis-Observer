-- Κουζίνα › Αποψύξεις, κανόνας HACCP (ιδιοκτήτης 29/11/2026): ένα αποψυγμένο προϊόν δεν ξανακαταψύχεται, άρα μια παρτίδα
-- του αποθέματος αποψύχεται μία φορά. Μια δεύτερη απόψυξη της ίδιας παρτίδας από την εφαρμογή απορρίπτεται
-- (KITCHEN_ALREADY_DEFROSTED)· οι εγγραφές του FileMaker περνούν όπως είναι. Οι άλλοι δύο κανόνες (λήξη μέσα σε 72 ώρες
-- στους 5 °C το πολύ, χρήση μέσα σε 24 ώρες από τη λήξη) είναι ήδη το όριο 'defrost' και οι ειδοποιήσεις της εφαρμογής.
create or replace function private.kitchen_defrost_rules()
returns trigger language plpgsql set search_path = ''
as $$
declare
  v_minutes numeric := case when new.ended_at is not null then extract(epoch from (new.ended_at - new.started_at)) / 60 end;
begin
  new.limit_status := private.kitchen_check(new.organization_id, 'defrost', new.end_temp, v_minutes);
  if coalesce(new.source, 'app') = 'app' and new.receipt_item_id is not null
     and (tg_op = 'INSERT' or new.receipt_item_id is distinct from old.receipt_item_id)
     and exists (select 1 from public.kitchen_defrosting d where d.receipt_item_id = new.receipt_item_id and d.id <> new.id) then
    raise exception 'KITCHEN_ALREADY_DEFROSTED' using errcode = '23514', hint = 'A defrosted batch is not frozen and defrosted again.';
  end if;
  if tg_op = 'UPDATE' then
    perform private.kitchen_signoff_guard(new.organization_id, old.verified_at, new.verified_at,
      (to_jsonb(new) - array['verified_at','verified_by','verified_by_employee_id','verified_by_name','reopen_reason','updated_at','limit_status'])
        is distinct from (to_jsonb(old) - array['verified_at','verified_by','verified_by_employee_id','verified_by_name','reopen_reason','updated_at','limit_status']),
      new.reopen_reason);
  elsif new.verified_at is not null and coalesce(new.source, 'app') = 'app' then
    perform private.kitchen_signoff_guard(new.organization_id, null, new.verified_at, false, null);
  end if;
  perform private.kitchen_require_action(new.source, new.limit_status, new.corrective_action);
  return new;
end;
$$;
revoke all on function private.kitchen_defrost_rules() from public, anon, authenticated;
create index if not exists kitchen_defrosting_item_idx on public.kitchen_defrosting (receipt_item_id) where receipt_item_id is not null;
