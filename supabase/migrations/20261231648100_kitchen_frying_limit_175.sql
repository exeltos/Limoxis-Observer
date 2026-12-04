-- Owner, 04/12/2026: the frying critical limit follows Reg. (EU) 2017/2158 (acrylamide): frying
-- oil below 175 °C, instead of 180 °C. The default and the hospitals still on the old 180 °C.
create or replace function private.kitchen_default_limits()
returns table (limit_key text, label text, min_value numeric, max_value numeric, within_minutes integer)
language sql immutable set search_path = ''
as $$
  values
    ('receipt_chilled', 'Παραλαβή ψυχόμενου', null::numeric, 5::numeric, null::integer),
    ('receipt_frozen', 'Παραλαβή κατεψυγμένου', null, -18, null),
    ('receipt_hot', 'Παραλαβή ζεστού φαγητού', 63, null, null),
    ('cooking_core', 'Μαγείρεμα (θερμοκρασία πυρήνα)', 75, null, null),
    ('chilling', 'Ψύξη μετά το μαγείρεμα', null, 10, 120),
    ('reheating', 'Αναθέρμανση', 75, null, null),
    ('frying_oil', 'Τηγάνισμα (θερμοκρασία λαδιού)', null, 175, null),
    ('defrost', 'Απόψυξη (θερμοκρασία στο τέλος)', null, 5, 4320)
$$;

select set_config('request.jwt.claims', json_build_object('sub', '84066ee0-57b7-4cae-9186-09e491d3ea6d', 'role', 'authenticated')::text, true);
update public.kitchen_limits set max_value = 175 where limit_key = 'frying_oil' and max_value = 180;
update public.kitchen_haccp_steps set control_measure = replace(control_measure, 'Λάδι έως 180 °C', 'Λάδι έως 175 °C')
where step_key = 'frying' and control_measure like '%Λάδι έως 180 °C%';
