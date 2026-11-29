-- Κουζίνα στον νυχτερινό συγχρονισμό με το FileMaker (ιδιοκτήτης 28/11/2026, «ναι ξεκίνα»): παραγγελίες (Orders, Order
-- Prodacts) και παραλαβές (Paralaves, Paralaves_Products) του ΙΑΣΩ. Όπως οι άλλοι συγχρονισμοί: μόνο ό,τι λείπει
-- προστίθεται, τίποτα δεν σβήνεται· από τις εγγραφές που ήρθαν από το FileMaker ενημερώνονται μόνο η κατάσταση και η
-- αποστολή της παραγγελίας (το FileMaker είναι ακόμη το κύριο αρχείο της κουζίνας).
-- 1. external_id (το PrimaryKey του FileMaker) σε παραγγελίες, γραμμές, παραλαβές και προϊόντα παραλαβής: κάθε εγγραφή
--    περνά μία φορά. Οι 735 παραλαβές της πρώτης μεταφοράς (17/10) παίρνουν το δικό τους από τον κωδικό παραγγελίας και την
--    ημερομηνία, ώστε να μη διπλασιαστούν.
-- 2. kitchen_orders.closed_at: η παραγγελία κλείστηκε ως παραληφθείσα (FileMaker «Παρελήφθει - close»· και από την εφαρμογή).
-- 3. Προμηθευτής: SUP-<Supplier ID − 22220000>, όπως στο fm_sync_suppliers. Προϊόν: το ίδιο όνομα στη λίστα προϊόντων.
-- 4. Η παραλαβή συνδέεται με την παραγγελία της (order_id) από τον κωδικό παραγγελίας.

alter table public.kitchen_orders add column if not exists closed_at timestamptz;
alter table public.kitchen_orders add column if not exists external_id text;
alter table public.kitchen_order_items add column if not exists external_id text;
alter table public.kitchen_receipts add column if not exists external_id text;
alter table public.kitchen_receipt_items add column if not exists external_id text;
create unique index if not exists kitchen_orders_external_idx on public.kitchen_orders (organization_id, external_id) where external_id is not null;
create unique index if not exists kitchen_order_items_external_idx on public.kitchen_order_items (organization_id, external_id) where external_id is not null;
create unique index if not exists kitchen_receipts_external_idx on public.kitchen_receipts (organization_id, external_id) where external_id is not null;
create unique index if not exists kitchen_receipt_items_external_idx on public.kitchen_receipt_items (organization_id, external_id) where external_id is not null;

-- «Κιλά / Τεμάχια / Λίτρα» → kg / pcs / l; «82,280» → 82.28.
create or replace function private.fm_kitchen_unit(p_unit text)
returns text language sql immutable set search_path to '' as $$
  select case when p_unit ~* 'τεμ|pcs|τμχ' then 'pcs' when p_unit ~* 'λιτ|lt|^l$' then 'l' else 'kg' end
$$;
create or replace function private.fm_kitchen_number(p_value text)
returns numeric language sql immutable set search_path to '' as $$
  select case when btrim(coalesce(p_value, '')) ~ '^-?[0-9]+([.,][0-9]+)?$' then replace(btrim(p_value), ',', '.')::numeric end
$$;
create or replace function private.fm_kitchen_name(p_value text)
returns text language sql immutable set search_path to '' as $$
  select upper(regexp_replace(btrim(coalesce(p_value, '')), '\s+', ' ', 'g'))
$$;

create or replace function private.fm_sync_kitchen()
returns jsonb language plpgsql security definer set search_path to '' as $fn$
declare
  v_org uuid := private.fm_org();
  v_orders integer := 0; v_order_items integer := 0; v_status integer := 0; v_linked integer := 0;
  v_receipts integer := 0; v_items integer := 0; v_order_links integer := 0; v_rows integer;
begin
  if v_org is null then return null; end if;

  -- Παραγγελίες που λείπουν. Ο κωδικός είναι ο αριθμός του FileMaker (20240098).
  insert into public.kitchen_orders (organization_id, code, ordered_on, supplier_id, supplier_name, status, sent_via, sent_at, sent_by_name, notes, source, closed_at, external_id, created_at)
  select v_org,
         coalesce(nullif(o.data->>'order _ID', ''), 'FM-' || o.record_id),
         coalesce(nullif(o.data->>'date', '')::date, (o.data->>'CreationTimestamp')::timestamptz::date),
         s.id, coalesce(s.name, c.name),
         case when o.data->>'Order Status' = 'Υπο Επεξεργασία' or nullif(o.data->>'Order Status', '') is null and nullif(o.data->>'send timestamp', '') is null then 'draft' else 'sent' end,
         case o.data->>'send method' when 'email' then 'email' when 'Τηλεφωνικά' then 'phone' end,
         nullif(o.data->>'send timestamp', '')::timestamptz, nullif(btrim(o.data->>'send by'), ''), nullif(btrim(o.data->>'Notes'), ''),
         'filemaker',
         case when o.data->>'Order Status' = 'Παρελήφθει - close' then coalesce(nullif(o.data->>'ModificationTimestamp', '')::timestamptz, now()) end,
         o.data->>'PrimaryKey', coalesce(nullif(o.data->>'CreationTimestamp', '')::timestamptz, now())
  from public.fm_stage_records o
  left join public.quality_suppliers s on s.organization_id = v_org and (o.data->>'Supplier ID') ~ '^\d+$' and s.code = 'SUP-' || ((o.data->>'Supplier ID')::bigint - 22220000)
  left join (select distinct on (c.data->>'Contact ID') c.data->>'Contact ID' as contact, btrim(c.data->>'Contact Company Name') as name from public.fm_stage_records c where c.base_table = 'Contacts' order by c.data->>'Contact ID', c.record_id) c on c.contact = o.data->>'Supplier ID'
  where o.base_table = 'Orders' and nullif(o.data->>'PrimaryKey', '') is not null
    and not exists (select 1 from public.kitchen_orders k where k.organization_id = v_org and (k.external_id = o.data->>'PrimaryKey' or k.code = coalesce(nullif(o.data->>'order _ID', ''), 'FM-' || o.record_id)))
  on conflict do nothing;
  get diagnostics v_orders = row_count;

  -- Η κατάσταση και η αποστολή των παραγγελιών του FileMaker ακολουθούν το FileMaker.
  update public.kitchen_orders k
     set status = n.status, sent_via = n.sent_via, sent_at = n.sent_at, sent_by_name = n.sent_by_name, closed_at = n.closed_at
    from (select o.data->>'PrimaryKey' as key,
                 case when o.data->>'Order Status' = 'Υπο Επεξεργασία' or nullif(o.data->>'Order Status', '') is null and nullif(o.data->>'send timestamp', '') is null then 'draft' else 'sent' end as status,
                 case o.data->>'send method' when 'email' then 'email' when 'Τηλεφωνικά' then 'phone' end as sent_via,
                 nullif(o.data->>'send timestamp', '')::timestamptz as sent_at, nullif(btrim(o.data->>'send by'), '') as sent_by_name,
                 case when o.data->>'Order Status' = 'Παρελήφθει - close' then coalesce(nullif(o.data->>'ModificationTimestamp', '')::timestamptz, now()) end as closed_at
            from public.fm_stage_records o where o.base_table = 'Orders' and nullif(o.data->>'PrimaryKey', '') is not null) n
   where k.organization_id = v_org and k.source = 'filemaker' and k.external_id = n.key
     and (k.status, k.sent_via, k.sent_at, k.sent_by_name, (k.closed_at is null)) is distinct from (n.status, n.sent_via, n.sent_at, n.sent_by_name, (n.closed_at is null));
  get diagnostics v_status = row_count;

  -- Τα προϊόντα των παραγγελιών που λείπουν.
  with products as (select distinct on (private.fm_kitchen_name(p.name)) private.fm_kitchen_name(p.name) as name, p.id from public.kitchen_products p where p.organization_id = v_org order by private.fm_kitchen_name(p.name), p.active desc)
  insert into public.kitchen_order_items (organization_id, order_id, position, product_id, product_name, quantity, unit, notes, external_id)
  select v_org, k.id, (i.data->>'ROWID')::bigint % 100000, p.id, btrim(i.data->>'Prodact name'),
         case when private.fm_kitchen_number(i.data->>'Quandity') > 0 then private.fm_kitchen_number(i.data->>'Quandity') end,
         private.fm_kitchen_unit(i.data->>'Unit'), nullif(btrim(concat_ws(' · ', nullif(btrim(i.data->>'Note'), ''), nullif(btrim(i.data->>'Delivered notes'), ''))), ''), i.data->>'PrimaryKey'
  from public.fm_stage_records i
  join public.kitchen_orders k on k.organization_id = v_org and k.code = i.data->>'Order id'
  left join products p on p.name = private.fm_kitchen_name(i.data->>'Prodact name')
  where i.base_table = 'Order Prodacts' and nullif(btrim(i.data->>'Prodact name'), '') is not null and nullif(i.data->>'PrimaryKey', '') is not null
    and not exists (select 1 from public.kitchen_order_items x where x.organization_id = v_org and x.external_id = i.data->>'PrimaryKey')
  on conflict do nothing;
  get diagnostics v_order_items = row_count;

  -- Οι παραλαβές της πρώτης μεταφοράς παίρνουν το PrimaryKey τους: ίδιος κωδικός παραγγελίας και ημερομηνία, μία προς μία.
  with fm as (
    select p.data->>'PAralaviID_PrimaryKey' as key, p.data->>'Order ID' as ref, (p.data->>'DateofParalavi')::date as day,
           row_number() over (partition by p.data->>'Order ID', p.data->>'DateofParalavi' order by p.record_id::bigint) as n
    from public.fm_stage_records p
    where p.base_table = 'Paralaves' and nullif(p.data->>'PAralaviID_PrimaryKey', '') is not null and nullif(p.data->>'DateofParalavi', '') is not null
      and not exists (select 1 from public.kitchen_receipts r where r.organization_id = v_org and r.external_id = p.data->>'PAralaviID_PrimaryKey')
  ), app as (
    select r.id, r.order_reference as ref, r.received_on as day, row_number() over (partition by r.order_reference, r.received_on order by r.code) as n
    from public.kitchen_receipts r where r.organization_id = v_org and r.source = 'filemaker' and r.external_id is null
  )
  update public.kitchen_receipts r set external_id = fm.key
    from fm join app on app.ref = fm.ref and app.day = fm.day and app.n = fm.n
   where r.id = app.id;
  get diagnostics v_linked = row_count;

  -- Παραλαβές που λείπουν (από 18/10 και μετά), με τον προμηθευτή της παραγγελίας τους. Όπως στην πρώτη μεταφορά, μία
  -- παραλαβή ανά παραγγελία και ημέρα: η δεύτερη καταχώριση της ίδιας ημέρας στο FileMaker είναι σχεδόν πάντα διπλή (συχνά
  -- μισοσυμπληρωμένη) και τα προϊόντα της πηγαίνουν στην ίδια παραλαβή.
  insert into public.kitchen_receipts (organization_id, code, supplier_id, supplier_name, received_on, received_time, order_reference, receiver_name,
    temperature_check, packaging_check, expiry_check, vehicle_check, coding_check, accepted, status, quality_notes, source, external_id, created_at)
  select v_org, '', o.supplier_id, o.supplier_name, (p.data->>'DateofParalavi')::date, nullif(p.data->>'Paralavi Time', '')::time, nullif(p.data->>'Order ID', ''),
         nullif(btrim(p.data->>'Paralavi_Responsibles'), ''),
         case p.data->>'Temprature' when 'Συμμόρφωση' then 'compliant' when 'Μη Συμμόρφωση' then 'noncompliant' end,
         case p.data->>'Optical' when 'Συμμόρφωση' then 'compliant' when 'Μη Συμμόρφωση' then 'noncompliant' end,
         case p.data->>'Expire Date' when 'Συμμόρφωση' then 'compliant' when 'Μη Συμμόρφωση' then 'noncompliant' end,
         case p.data->>'Vehicle Check' when 'Συμμόρφωση' then 'compliant' when 'Μη Συμμόρφωση' then 'noncompliant' end,
         case p.data->>'Coding' when 'Συμμόρφωση' then 'compliant' when 'Μη Συμμόρφωση' then 'noncompliant' end,
         case p.data->>'ParalaviStatus 2' when 'Όχι' then false else true end,
         case when p.data->>'ParalaviStatus' = 'Ολοκλήρωση Παραλαβής' then 'completed' else 'in_progress' end,
         nullif(btrim(p.data->>'Notes'), ''), 'filemaker', p.data->>'PAralaviID_PrimaryKey', coalesce(nullif(p.data->>'CreationTimestamp', '')::timestamptz, now())
  from (select distinct on (p.data->>'Order ID', p.data->>'DateofParalavi') p.*
          from public.fm_stage_records p
         where p.base_table = 'Paralaves' and nullif(p.data->>'PAralaviID_PrimaryKey', '') is not null and nullif(p.data->>'DateofParalavi', '') is not null
           and not exists (select 1 from public.kitchen_receipts r where r.organization_id = v_org and r.external_id = p.data->>'PAralaviID_PrimaryKey')
           and not exists (select 1 from public.kitchen_receipts r where r.organization_id = v_org and r.order_reference is not distinct from nullif(p.data->>'Order ID', '') and r.received_on = (p.data->>'DateofParalavi')::date)
         order by p.data->>'Order ID', p.data->>'DateofParalavi', (p.data->>'ParalaviStatus' = 'Ολοκλήρωση Παραλαβής') desc, p.record_id::bigint) p
  left join public.kitchen_orders o on o.organization_id = v_org and o.code = p.data->>'Order ID'
  order by (p.data->>'DateofParalavi')::date, p.record_id::bigint;
  get diagnostics v_receipts = row_count;

  -- Σε ποια παραλαβή ανήκει κάθε καταχώριση παραλαβής του FileMaker: η δική της, αλλιώς η παραλαβή της ίδιας παραγγελίας και ημέρας.
  create temporary table if not exists fm_kitchen_receipt_map (key text primary key, receipt_id uuid not null) on commit drop;
  truncate pg_temp.fm_kitchen_receipt_map;
  insert into pg_temp.fm_kitchen_receipt_map (key, receipt_id)
  select m.key, m.receipt_id from (
    select p.data->>'PAralaviID_PrimaryKey' as key,
           coalesce((select r.id from public.kitchen_receipts r where r.organization_id = v_org and r.external_id = p.data->>'PAralaviID_PrimaryKey'),
                    (select r.id from public.kitchen_receipts r where r.organization_id = v_org and r.order_reference is not distinct from nullif(p.data->>'Order ID', '')
                        and r.received_on = (p.data->>'DateofParalavi')::date order by r.code limit 1)) as receipt_id
    from public.fm_stage_records p
    where p.base_table = 'Paralaves' and nullif(p.data->>'PAralaviID_PrimaryKey', '') is not null and nullif(p.data->>'DateofParalavi', '') is not null) m
  where m.receipt_id is not null
  on conflict do nothing;

  -- Τα προϊόντα παραλαβής: τα ίδια της πρώτης μεταφοράς παίρνουν το PrimaryKey τους (ίδια παραλαβή και όνομα), τα υπόλοιπα προστίθενται.
  with fm as (
    select i.data->>'ProductParalaviID_PrimaryKey' as key, r.receipt_id, private.fm_kitchen_name(i.data->>'Product Name') as name,
           row_number() over (partition by r.receipt_id, private.fm_kitchen_name(i.data->>'Product Name') order by i.record_id::bigint) as n
    from public.fm_stage_records i
    join pg_temp.fm_kitchen_receipt_map r on r.key = i.data->>'Paralavi ID'
    where i.base_table = 'Paralaves_Products' and nullif(i.data->>'ProductParalaviID_PrimaryKey', '') is not null
      and not exists (select 1 from public.kitchen_receipt_items x where x.organization_id = v_org and x.external_id = i.data->>'ProductParalaviID_PrimaryKey')
  ), app as (
    select x.id, x.receipt_id, private.fm_kitchen_name(x.product_name) as name, row_number() over (partition by x.receipt_id, private.fm_kitchen_name(x.product_name) order by x.position, x.id) as n
    from public.kitchen_receipt_items x where x.organization_id = v_org and x.external_id is null
  )
  update public.kitchen_receipt_items x set external_id = fm.key
    from fm join app on app.receipt_id = fm.receipt_id and app.name = fm.name and app.n = fm.n
   where x.id = app.id;

  with products as (select distinct on (private.fm_kitchen_name(p.name)) private.fm_kitchen_name(p.name) as name, p.id from public.kitchen_products p where p.organization_id = v_org order by private.fm_kitchen_name(p.name), p.active desc)
  insert into public.kitchen_receipt_items (organization_id, receipt_id, position, product_id, product_name, quantity, unit, lot_label, notes, external_id)
  select v_org, r.receipt_id, (i.data->>'ROWID')::bigint % 100000, p.id, btrim(i.data->>'Product Name'),
         greatest(private.fm_kitchen_number(i.data->>'Quantity'), 0), private.fm_kitchen_unit(i.data->>'Quantity Unit'), nullif(btrim(i.data->>'Product_Date'), ''), nullif(btrim(i.data->>'Notes'), ''),
         i.data->>'ProductParalaviID_PrimaryKey'
  from public.fm_stage_records i
  join pg_temp.fm_kitchen_receipt_map r on r.key = i.data->>'Paralavi ID'
  left join products p on p.name = private.fm_kitchen_name(i.data->>'Product Name')
  where i.base_table = 'Paralaves_Products' and nullif(btrim(i.data->>'Product Name'), '') is not null and nullif(i.data->>'ProductParalaviID_PrimaryKey', '') is not null
    and not exists (select 1 from public.kitchen_receipt_items x where x.organization_id = v_org and x.external_id = i.data->>'ProductParalaviID_PrimaryKey')
  on conflict do nothing;
  get diagnostics v_items = row_count;

  -- Η παραλαβή στην παραγγελία της.
  update public.kitchen_receipts r set order_id = o.id
    from public.kitchen_orders o
   where r.organization_id = v_org and r.order_id is null and o.organization_id = v_org and o.code = r.order_reference;
  get diagnostics v_order_links = row_count;

  return jsonb_build_object('orders', v_orders, 'order_items', v_order_items, 'order_status', v_status, 'receipts_linked', v_linked,
    'receipts', v_receipts, 'receipt_items', v_items, 'receipts_to_orders', v_order_links);
end;
$fn$;
revoke all on function private.fm_sync_kitchen() from public, anon, authenticated;

-- Οι πίνακες της κουζίνας στο νυχτερινό διάβασμα του FileMaker.
create or replace function private.fm_sync_tables()
returns text[] language sql immutable set search_path to '' as $$
  select array['PerformedControls', 'People', 'Departments', 'Controls', 'Training', 'Training Participants', 'Meeting_REVIEWS', 'Μeeting_Decisions',
               'Commitees', 'Commitees_REVIEWS', 'Commitees_Decisions', 'IncidentManagement', 'Death', 'Deviations',
               'Indicators TEP', 'Indicators Α.Τ', 'Indicators Ενδοσκοπικό', 'Indicators eyelab', 'Indicator ΜΕΝΝ',
               'Contacts', 'Contacts Documents', 'Contacts Contact', 'Supplier Evaluation',
               'Orders', 'Order Prodacts', 'Paralaves', 'Paralaves_Products']
$$;

-- Και στον νυχτερινό συγχρονισμό (private.fm_sync_all): 'kitchen' μετά τους προμηθευτές.
do $do$
declare
  v_def text;
  v_old text := $o$'suppliers', private.fm_sync_suppliers(),$o$;
  v_new text := $n$'suppliers', private.fm_sync_suppliers(), 'kitchen', private.fm_sync_kitchen(),$n$;
begin
  select pg_get_functiondef('private.fm_sync_all()'::regprocedure) into v_def;
  if position('fm_sync_kitchen' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'fm_sync_all: the expected text was not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;
