-- Κουζίνα: Σχέδιο ανάκλησης κατά HACCP (ιδιοκτήτης, 06/12/2026).
--
-- 1. Το γραπτό σχέδιο ανάκλησης ζει στις ρυθμίσεις της κουζίνας (kitchen_settings): υπεύθυνος και
--    αναπληρωτής, ομάδα, πότε ξεκινά μια ανάκληση, τα βήματα (ένα ανά γραμμή) και οι επαφές
--    (ρόλος, όνομα, τηλέφωνο, email). Όσο είναι κενά, η εφαρμογή δείχνει τα προτεινόμενα.
-- 2. Η πραγματική ανάκληση (όχι η άσκηση): kitchen_recalls. Ξεκινά από μια παρτίδα προμηθευτή ή
--    από ένα προϊόν, κρατά την ιχνηλάτηση όπως βρέθηκε, ποιοι ειδοποιήθηκαν και πότε, ημερολόγιο
--    ενεργειών με ώρα, και κλείνει με αποτέλεσμα (επιστροφή, καταστροφή, δεν επηρεάστηκε, άλλο).
-- 3. Δέσμευση: όσο μια ανάκληση είναι ανοιχτή, οι παρτίδες της (held_item_ids) δεν χρησιμοποιούνται
--    στην παραγωγή ούτε αποψύχονται από την εφαρμογή (KITCHEN_BATCH_HELD). Οι εγγραφές του FileMaker
--    περνούν όπως είναι: καταγράφουν κάτι που έγινε ήδη. Η απόσυρση (kitchen_stock_writeoffs) επιτρέπεται.
--
-- Πρόσβαση όπως οι ασκήσεις ανάκλησης: ανάγνωση με «view», καταχώριση και ενημέρωση με «record»,
-- διαγραφή με «manage»· κλείδωμα της ενότητας Κουζίνα όπως οι άλλοι πίνακές της.

-- 1. Το σχέδιο ----------------------------------------------------------------------------------
alter table public.kitchen_settings
  add column if not exists recall_lead text,
  add column if not exists recall_deputy text,
  add column if not exists recall_team text,
  add column if not exists recall_triggers text,
  add column if not exists recall_steps text,
  add column if not exists recall_contacts jsonb not null default '[]'::jsonb check (jsonb_typeof(recall_contacts) = 'array');

comment on column public.kitchen_settings.recall_lead is 'Σχέδιο ανάκλησης: υπεύθυνος ανάκλησης.';
comment on column public.kitchen_settings.recall_deputy is 'Σχέδιο ανάκλησης: αναπληρωτής υπεύθυνος.';
comment on column public.kitchen_settings.recall_team is 'Σχέδιο ανάκλησης: μέλη της ομάδας ανάκλησης.';
comment on column public.kitchen_settings.recall_triggers is 'Σχέδιο ανάκλησης: πότε ξεκινά μια ανάκληση (ένα ανά γραμμή).';
comment on column public.kitchen_settings.recall_steps is 'Σχέδιο ανάκλησης: τα βήματα (ένα ανά γραμμή).';
comment on column public.kitchen_settings.recall_contacts is 'Σχέδιο ανάκλησης: επαφές [{role, name, phone, email}].';

-- 2. Η πραγματική ανάκληση ---------------------------------------------------------------------
create table if not exists public.kitchen_recalls (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  scenario text not null default 'supplier_lot' check (scenario in ('supplier_lot','product')),
  receipt_item_id uuid,
  product_id uuid,
  product_name text,
  held_item_ids uuid[] not null default '{}',
  source text not null default 'supplier' check (source in ('supplier','authority','internal','illness','other')),
  reason text,
  hazard text,
  lead_name text,
  lead_employee_id uuid references public.employees(id) on delete set null,
  notifications jsonb not null default '[]'::jsonb check (jsonb_typeof(notifications) = 'array'),
  log jsonb not null default '[]'::jsonb check (jsonb_typeof(log) = 'array'),
  stock_quantity numeric check (stock_quantity is null or stock_quantity >= 0),
  quantity_unit text check (quantity_unit is null or quantity_unit in ('kg','pcs','l','mixed')),
  batches_count integer check (batches_count is null or batches_count >= 0),
  affected_days integer check (affected_days is null or affected_days >= 0),
  affected_meals integer check (affected_meals is null or affected_meals >= 0),
  affected_portions integer check (affected_portions is null or affected_portions >= 0),
  trace_snapshot jsonb,
  outcome text check (outcome in ('returned','destroyed','not_affected','other')),
  outcome_notes text,
  lessons text,
  status text not null default 'open' check (status in ('open','closed')),
  notes text,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code),
  foreign key (receipt_item_id, organization_id) references public.kitchen_receipt_items(id, organization_id) on delete set null (receipt_item_id),
  foreign key (product_id, organization_id) references public.kitchen_products(id, organization_id) on delete set null (product_id),
  check (closed_at is null or closed_at >= opened_at),
  check (status = 'open' or (outcome is not null and closed_at is not null))
);
create index if not exists kitchen_recalls_org_idx on public.kitchen_recalls (organization_id, opened_at desc);
create index if not exists kitchen_recalls_open_held_idx on public.kitchen_recalls using gin (held_item_ids) where status = 'open';

-- Ο κωδικός (ANA-0001, …) και ποιος την άλλαξε τελευταίος.
create or replace function private.kitchen_recall_rules()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := 'ANA-' || lpad((coalesce((select max(substring(r.code from '^ANA-([0-9]+)$')::integer) from public.kitchen_recalls r where r.organization_id = new.organization_id), 0) + 1)::text, 4, '0');
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;
revoke all on function private.kitchen_recall_rules() from public, anon, authenticated;
create or replace trigger trg_kitchen_recalls_rules before insert or update on public.kitchen_recalls for each row execute function private.kitchen_recall_rules();

alter table public.kitchen_recalls enable row level security;
revoke all on public.kitchen_recalls from anon;
grant select, insert, update, delete on public.kitchen_recalls to authenticated;
create policy kitchen_recalls_read on public.kitchen_recalls for select to authenticated
  using ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_kitchen_orgs('view'))::uuid[]));
create policy kitchen_recalls_insert on public.kitchen_recalls for insert to authenticated
  with check ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_kitchen_orgs('record'))::uuid[]));
create policy kitchen_recalls_update on public.kitchen_recalls for update to authenticated
  using ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_kitchen_orgs('record'))::uuid[]))
  with check ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_kitchen_orgs('record'))::uuid[]));
create policy kitchen_recalls_delete on public.kitchen_recalls for delete to authenticated
  using ((select public.current_user_is_platform_owner()) or organization_id = any ((select private.current_user_kitchen_orgs('manage'))::uuid[]));
-- Κλείδωμα της ενότητας Κουζίνα (όπως οι άλλοι πίνακες, 20261201200000).
create policy kitchen_recalls_module_gate on public.kitchen_recalls as restrictive for all to authenticated
  using ((select (not private.current_user_has_locked_modules())) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs('{kitchen}'::text[]))::uuid[])))
  with check ((select (not private.current_user_has_locked_modules())) or organization_id is null or not (organization_id = any ((select private.current_user_locked_module_orgs('{kitchen}'::text[]))::uuid[])));

-- Ο κατάλογος των πινάκων με κλείδωμα ενότητας (private.module_gated_tables) τον περιλαμβάνει.
do $do$
declare
  v_def text;
  v_old text := $o$('kitchen_recall_drills', array['kitchen']),$o$;
  v_new text := $n$('kitchen_recall_drills', array['kitchen']),
    ('kitchen_recalls', array['kitchen']),$n$;
begin
  select pg_get_functiondef('private.module_gated_tables()'::regprocedure) into v_def;
  if position('kitchen_recalls' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'module_gated_tables: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;

-- 3. Δέσμευση: μια παρτίδα ανοιχτής ανάκλησης δεν χρησιμοποιείται ούτε αποψύχεται από την εφαρμογή.
create or replace function private.kitchen_batch_held(p_organization_id uuid, p_receipt_item_id uuid)
returns boolean language sql stable set search_path = ''
as $$
  select p_receipt_item_id is not null and exists (
    select 1 from public.kitchen_recalls r
    where r.organization_id = p_organization_id and r.status = 'open' and p_receipt_item_id = any (r.held_item_ids));
$$;
-- SECURITY INVOKER: όποιος καταχωρεί στην κουζίνα βλέπει και τις ανακλήσεις της (record ⊇ view).
revoke all on function private.kitchen_batch_held(uuid, uuid) from public, anon;
grant execute on function private.kitchen_batch_held(uuid, uuid) to authenticated;

-- Οι κανόνες της χρήσης υλικών (20261123110000) και η δέσμευση. Ελέγχεται μια νέα χρήση, η αλλαγή
-- παρτίδας και η αύξηση της ποσότητας· μια διόρθωση προς τα κάτω ή μια σημείωση περνά.
create or replace function private.kitchen_usage_rules()
returns trigger language plpgsql set search_path = ''
as $$
declare
  v_item record;
  v_remaining numeric;
begin
  if new.receipt_item_id is not null then
    select i.product_id, i.product_name, i.unit, i.expiry_on, i.lot_label, i.batch_code, s.in_stock, s.remaining_quantity
      into v_item
    from public.kitchen_receipt_items i join public.kitchen_stock s on s.receipt_item_id = i.id
    where i.id = new.receipt_item_id;
    if found then
      new.product_id := coalesce(new.product_id, v_item.product_id);
      new.lot_label := coalesce(new.lot_label, v_item.lot_label, v_item.batch_code);
      if coalesce(new.source, 'app') = 'app' then
        if (tg_op = 'INSERT' or new.receipt_item_id is distinct from old.receipt_item_id or coalesce(new.quantity, 0) > coalesce(old.quantity, 0))
           and private.kitchen_batch_held(new.organization_id, new.receipt_item_id) then
          raise exception 'KITCHEN_BATCH_HELD' using errcode = '23514', hint = 'The batch is held by an open recall.';
        end if;
        if not v_item.in_stock then
          raise exception 'KITCHEN_BATCH_REJECTED' using errcode = '23514';
        end if;
        if v_item.expiry_on is not null and v_item.expiry_on < new.used_on then
          raise exception 'KITCHEN_BATCH_EXPIRED' using errcode = '23514';
        end if;
        v_remaining := v_item.remaining_quantity + case when tg_op = 'UPDATE' and old.receipt_item_id = new.receipt_item_id then coalesce(old.quantity, 0) else 0 end;
        if coalesce(new.quantity, 0) > v_remaining + 0.0005 then
          raise exception 'KITCHEN_STOCK_INSUFFICIENT' using errcode = '23514';
        end if;
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.kitchen_usage_rules() from public, anon, authenticated;

-- Οι κανόνες της απόψυξης (20261231645100) και η δέσμευση.
create or replace function private.kitchen_defrost_rules()
returns trigger language plpgsql set search_path = ''
as $$
declare
  v_minutes numeric := case when new.ended_at is not null then extract(epoch from (new.ended_at - new.started_at)) / 60 end;
begin
  new.limit_status := private.kitchen_check(new.organization_id, 'defrost', new.end_temp, v_minutes);
  if coalesce(new.source, 'app') = 'app' and new.receipt_item_id is not null
     and (tg_op = 'INSERT' or new.receipt_item_id is distinct from old.receipt_item_id)
     and private.kitchen_batch_held(new.organization_id, new.receipt_item_id) then
    raise exception 'KITCHEN_BATCH_HELD' using errcode = '23514', hint = 'The batch is held by an open recall.';
  end if;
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

comment on table public.kitchen_recalls is 'Κουζίνα: πραγματική ανάκληση (παρτίδα ή προϊόν, ιχνηλάτηση, δέσμευση, ειδοποιήσεις, ημερολόγιο ενεργειών, αποτέλεσμα).';
comment on column public.kitchen_recalls.held_item_ids is 'Οι παρτίδες σε δέσμευση όσο η ανάκληση είναι ανοιχτή (δεν χρησιμοποιούνται ούτε αποψύχονται).';
