-- fm_sync_kitchen: μια παραγγελία «σταλμένη» στο FileMaker χωρίς ώρα αποστολής παίρνει ώρα από την εφαρμογή
-- (kitchen_order_rules)· ο συγχρονισμός την κρατά αντί να την ξαναγράφει κάθε βράδυ.
do $do$
declare
  v_def text;
  v_old1 text := $o$set status = n.status, sent_via = n.sent_via, sent_at = n.sent_at,$o$;
  v_new1 text := $n$set status = n.status, sent_via = n.sent_via, sent_at = coalesce(n.sent_at, k.sent_at),$n$;
  v_old2 text := $o$is distinct from (n.status, n.sent_via, n.sent_at, n.sent_by_name,$o$;
  v_new2 text := $n$is distinct from (n.status, n.sent_via, coalesce(n.sent_at, k.sent_at), n.sent_by_name,$n$;
begin
  select pg_get_functiondef('private.fm_sync_kitchen()'::regprocedure) into v_def;
  if position(v_new1 in v_def) > 0 then return; end if;
  if position(v_old1 in v_def) = 0 or position(v_old2 in v_def) = 0 then raise exception 'fm_sync_kitchen: the expected text was not found'; end if;
  execute replace(replace(v_def, v_old1, v_new1), v_old2, v_new2);
end
$do$;
