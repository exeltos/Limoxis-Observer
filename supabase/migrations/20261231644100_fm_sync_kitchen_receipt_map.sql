-- fm_sync_kitchen: η αντιστοίχιση «καταχώριση παραλαβής του FileMaker → παραλαβή» γίνεται συνάρτηση αντί για προσωρινό
-- πίνακα, ώστε να τη βλέπει ο στατικός έλεγχος των PL/pgSQL συναρτήσεων (supabase/tests/plpgsql_functions_check.sql).
-- Η δική της παραλαβή (external_id), αλλιώς η παραλαβή της ίδιας παραγγελίας και ημέρας.
create or replace function private.fm_kitchen_receipt_map(p_org uuid)
returns table (key text, receipt_id uuid) language sql stable set search_path to '' as $$
  select m.key, m.receipt_id from (
    select p.data->>'PAralaviID_PrimaryKey' as key,
           coalesce((select r.id from public.kitchen_receipts r where r.organization_id = p_org and r.external_id = p.data->>'PAralaviID_PrimaryKey'),
                    (select r.id from public.kitchen_receipts r where r.organization_id = p_org and r.order_reference is not distinct from nullif(p.data->>'Order ID', '')
                        and r.received_on = (p.data->>'DateofParalavi')::date order by r.code limit 1)) as receipt_id
    from public.fm_stage_records p
    where p.base_table = 'Paralaves' and nullif(p.data->>'PAralaviID_PrimaryKey', '') is not null and nullif(p.data->>'DateofParalavi', '') is not null) m
  where m.receipt_id is not null
$$;
revoke all on function private.fm_kitchen_receipt_map(uuid) from public, anon, authenticated;

do $do$
declare
  v_def text;
  v_start integer;
  v_end integer;
begin
  select pg_get_functiondef('private.fm_sync_kitchen()'::regprocedure) into v_def;
  if position('pg_temp.fm_kitchen_receipt_map' in v_def) = 0 then return; end if;
  v_start := position('  create temporary table if not exists fm_kitchen_receipt_map' in v_def);
  v_end := position('  on conflict do nothing;' in substr(v_def, v_start));
  if v_start = 0 or v_end = 0 then raise exception 'fm_sync_kitchen: the expected text was not found'; end if;
  v_def := substr(v_def, 1, v_start - 1) || substr(v_def, v_start + v_end - 1 + length(E'  on conflict do nothing;\n'));
  v_def := replace(v_def, 'join pg_temp.fm_kitchen_receipt_map r on', 'join private.fm_kitchen_receipt_map(v_org) r on');
  if position('fm_kitchen_receipt_map r' in replace(v_def, 'fm_kitchen_receipt_map(v_org) r', '')) > 0 then raise exception 'fm_sync_kitchen: a map reference was left'; end if;
  execute v_def;
end
$do$;
