-- Κουζίνα ΙΑΣΩ (ιδιοκτήτης 01/12/2026, «ναι σε όλα»): η λίστα προϊόντων κάθε προμηθευτή από το ιστορικό παραγγελιών του
-- FileMaker, όπως τη βρίσκει το FileMaker, και οι μονάδες του (Κιβώτια, Τελάρο, Τσουβάλι, Καρτέλες, Δέματα). Θέλει πρώτα το
-- 20261231646500_kitchen_units_fm.sql (περιορισμός μονάδων, από τον ιδιοκτήτη).
-- 1. Η μονάδα του FileMaker → της εφαρμογής.
-- 2. private.fm_sync_kitchen_products(): κάθε προϊόν που παραγγέλθηκε από προμηθευτή και λείπει από τη λίστα προϊόντων
--    μπαίνει με τον πιο πρόσφατο προμηθευτή του και τη μονάδα της τελευταίας του παραγγελίας· ενεργό αν παραγγέλθηκε τον
--    τελευταίο χρόνο. Ένα υπάρχον προϊόν χωρίς προμηθευτή παίρνει τον προμηθευτή του. Οι γραμμές παραγγελιών και παραλαβών
--    χωρίς προϊόν συνδέονται με το προϊόν του ίδιου ονόματος· οι γραμμές του FileMaker παίρνουν τη σωστή μονάδα.
-- 3. Στον νυχτερινό συγχρονισμό, αμέσως μετά τις παραγγελίες και τις παραλαβές.

create or replace function private.fm_kitchen_unit(p_unit text)
returns text language sql immutable set search_path to '' as $$
  select case
    when p_unit ~* 'κιβ' then 'box'
    when p_unit ~* 'τελ[αά]ρ' then 'crate'
    when p_unit ~* 'τσουβ[αά]λ' then 'sack'
    when p_unit ~* 'καρτ[εέ]λ' then 'card'
    when p_unit ~* 'δ[εέ]μα' then 'bundle'
    when p_unit ~* 'τεμ|pcs|τμχ|κεσεδ' then 'pcs'
    when p_unit ~* 'λ[ιί]τ|lt|^l$' then 'l'
    else 'kg' end
$$;

create or replace function private.fm_sync_kitchen_products()
returns jsonb language plpgsql security definer set search_path to '' as $fn$
declare
  v_org uuid := private.fm_org();
  v_products integer; v_suppliers integer; v_order_units integer; v_receipt_units integer; v_order_links integer; v_receipt_links integer;
begin
  -- Οι μονάδες των γραμμών του FileMaker.
  update public.kitchen_order_items i set unit = private.fm_kitchen_unit(s.data->>'Unit'), updated_at = now()
    from public.fm_stage_records s
   where s.base_table = 'Order Prodacts' and i.organization_id = v_org and i.external_id = s.data->>'PrimaryKey'
     and i.unit is distinct from private.fm_kitchen_unit(s.data->>'Unit');
  get diagnostics v_order_units = row_count;
  update public.kitchen_receipt_items i set unit = private.fm_kitchen_unit(s.data->>'Quantity Unit'), updated_at = now()
    from public.fm_stage_records s
   where s.base_table = 'Paralaves_Products' and i.organization_id = v_org and i.external_id = s.data->>'ProductParalaviID_PrimaryKey'
     and i.unit is distinct from private.fm_kitchen_unit(s.data->>'Quantity Unit');
  get diagnostics v_receipt_units = row_count;

  -- Τα προϊόντα που παραγγέλθηκαν από προμηθευτή: η πιο πρόσφατη γραμμή κάθε ονόματος δίνει όνομα, προμηθευτή και μονάδα.
  with lines as (
    select distinct on (private.fm_kitchen_name(i.product_name))
           private.fm_kitchen_name(i.product_name) as key, btrim(regexp_replace(i.product_name, '\s+', ' ', 'g')) as name,
           o.supplier_id, i.unit, o.ordered_on
      from public.kitchen_order_items i join public.kitchen_orders o on o.id = i.order_id
     where o.organization_id = v_org and o.supplier_id is not null and length(btrim(coalesce(i.product_name, ''))) > 1
     order by private.fm_kitchen_name(i.product_name), o.ordered_on desc, o.created_at desc, i.position desc
  ), stored as (
    -- Η αποθήκευση από τις παραλαβές του (η συχνότερη)· αλλιώς ξηρή αποθήκη.
    select private.fm_kitchen_name(r.product_name) as key, mode() within group (order by r.storage) as storage
      from public.kitchen_receipt_items r where r.organization_id = v_org and r.storage is not null group by 1
  )
  insert into public.kitchen_products (organization_id, name, category, storage, unit, supplier_id, active, source, notes)
  select v_org, l.name, 'other', coalesce((select st.storage from stored st where st.key = l.key), 'ambient'), l.unit, l.supplier_id, l.ordered_on >= (now() at time zone 'Europe/Athens')::date - 365, 'filemaker',
         'Από το ιστορικό παραγγελιών του FileMaker· ελέγξτε κατηγορία και αποθήκευση.'
    from lines l
   where not exists (select 1 from public.kitchen_products p where p.organization_id = v_org and private.fm_kitchen_name(p.name) = l.key)
  on conflict do nothing;
  get diagnostics v_products = row_count;

  -- Ένα υπάρχον προϊόν χωρίς προμηθευτή παίρνει τον πιο πρόσφατο προμηθευτή του.
  with latest as (
    select distinct on (private.fm_kitchen_name(i.product_name)) private.fm_kitchen_name(i.product_name) as key, o.supplier_id
      from public.kitchen_order_items i join public.kitchen_orders o on o.id = i.order_id
     where o.organization_id = v_org and o.supplier_id is not null
     order by private.fm_kitchen_name(i.product_name), o.ordered_on desc, o.created_at desc
  )
  update public.kitchen_products p set supplier_id = l.supplier_id, updated_at = now()
    from latest l
   where p.organization_id = v_org and p.supplier_id is null and private.fm_kitchen_name(p.name) = l.key;
  get diagnostics v_suppliers = row_count;

  -- Οι γραμμές χωρίς προϊόν βρίσκουν το προϊόν του ίδιου ονόματος.
  with products as (select distinct on (private.fm_kitchen_name(p.name)) private.fm_kitchen_name(p.name) as key, p.id
                      from public.kitchen_products p where p.organization_id = v_org order by private.fm_kitchen_name(p.name), p.active desc)
  update public.kitchen_order_items i set product_id = p.id, updated_at = now()
    from products p
   where i.organization_id = v_org and i.product_id is null and private.fm_kitchen_name(i.product_name) = p.key;
  get diagnostics v_order_links = row_count;
  with products as (select distinct on (private.fm_kitchen_name(p.name)) private.fm_kitchen_name(p.name) as key, p.id
                      from public.kitchen_products p where p.organization_id = v_org order by private.fm_kitchen_name(p.name), p.active desc)
  update public.kitchen_receipt_items i set product_id = p.id, updated_at = now()
    from products p
   where i.organization_id = v_org and i.product_id is null and private.fm_kitchen_name(i.product_name) = p.key;
  get diagnostics v_receipt_links = row_count;

  return jsonb_build_object('products', v_products, 'suppliers', v_suppliers, 'order_units', v_order_units, 'receipt_units', v_receipt_units,
    'order_links', v_order_links, 'receipt_links', v_receipt_links);
end;
$fn$;
revoke all on function private.fm_sync_kitchen_products() from public, anon, authenticated;

do $do$
declare
  v_def text;
  v_old text := $o$'kitchen', private.fm_sync_kitchen(),$o$;
  v_new text := $n$'kitchen', private.fm_sync_kitchen(), 'kitchen_products', private.fm_sync_kitchen_products(),$n$;
begin
  select pg_get_functiondef('private.fm_sync_all()'::regprocedure) into v_def;
  if position('fm_sync_kitchen_products' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'fm_sync_all: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;
