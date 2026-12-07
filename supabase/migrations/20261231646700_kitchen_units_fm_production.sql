-- Κουζίνα ΙΑΣΩ (ιδιοκτήτης 01/12/2026): οι μονάδες του FileMaker (Κιβώτια, Τελάρα, Τσουβάλια, Καρτέλες, Δέματα) και στην
-- απόψυξη, στη χρήση υλικών και στις ασκήσεις ανάκλησης, όπως στα προϊόντα, τις παραγγελίες και τις παραλαβές
-- (20261231646500). Τρέχει από τον ιδιοκτήτη στο SQL Editor (αφαίρεση περιορισμού).
alter table public.kitchen_defrosting drop constraint if exists kitchen_defrosting_unit_check;
alter table public.kitchen_defrosting add constraint kitchen_defrosting_unit_check check (unit = any (array['kg', 'pcs', 'l', 'box', 'crate', 'sack', 'card', 'bundle']));
alter table public.kitchen_material_usage drop constraint if exists kitchen_material_usage_unit_check;
alter table public.kitchen_material_usage add constraint kitchen_material_usage_unit_check check (unit = any (array['kg', 'pcs', 'l', 'box', 'crate', 'sack', 'card', 'bundle']));
alter table public.kitchen_recall_drills drop constraint if exists kitchen_recall_drills_quantity_unit_check;
alter table public.kitchen_recall_drills add constraint kitchen_recall_drills_quantity_unit_check check (quantity_unit is null or quantity_unit = any (array['kg', 'pcs', 'l', 'box', 'crate', 'sack', 'card', 'bundle', 'mixed']));
