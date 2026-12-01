-- Κουζίνα ΙΑΣΩ (ιδιοκτήτης 01/12/2026): οι μονάδες του FileMaker πέρα από Κιλά/Τεμάχια/Λίτρα — Κιβώτια (box), Τελάρο (crate),
-- Τσουβάλι (sack), Καρτέλες (card), Δέματα (bundle). Τρέχει από τον ιδιοκτήτη στο SQL Editor (αφαίρεση περιορισμού).
alter table public.kitchen_products drop constraint if exists kitchen_products_unit_check;
alter table public.kitchen_products add constraint kitchen_products_unit_check check (unit = any (array['kg', 'pcs', 'l', 'box', 'crate', 'sack', 'card', 'bundle']));
alter table public.kitchen_order_items drop constraint if exists kitchen_order_items_unit_check;
alter table public.kitchen_order_items add constraint kitchen_order_items_unit_check check (unit = any (array['kg', 'pcs', 'l', 'box', 'crate', 'sack', 'card', 'bundle']));
alter table public.kitchen_receipt_items drop constraint if exists kitchen_receipt_items_unit_check;
alter table public.kitchen_receipt_items add constraint kitchen_receipt_items_unit_check check (unit = any (array['kg', 'pcs', 'l', 'box', 'crate', 'sack', 'card', 'bundle']));
