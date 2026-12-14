-- Αυτόματη ταξινόμηση της αναφοράς (ιδιοκτήτης, 12/12/2026): το σύστημα γράφει στο report_kind το είδος που
-- προτείνει (κλινικό, μη κλινικό, παράπονο, πρόταση) και η αναφορά μένει στις «Νέες αναφορές» μέχρι να το
-- επιβεβαιώσει ή να το αλλάξει η Ποιότητα (awaiting_classification = true).
-- Το report_kind δεν δέχεται 'report' στη βάση, γι' αυτό η αποστολή από τη φόρμα αποτύγχανε στην παραγωγή.
alter table public.quality_incidents
  add column if not exists awaiting_classification boolean not null default false;

comment on column public.quality_incidents.awaiting_classification is
  'true: νέα αναφορά που δεν έχει ταξινομήσει η Ποιότητα· το report_kind είναι η πρόταση του συστήματος.';
