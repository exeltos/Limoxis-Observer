-- Έγγραφα › Πρωτόκολλα (ιδιοκτήτης 29/11/2026): νέο είδος «Μαιευτικό πρωτόκολλο» (midwifery) δίπλα στο ιατρικό, το
-- νοσηλευτικό, το διοικητικό και το εγχειρίδιο.
-- Το τρέχει ο ιδιοκτήτης στο SQL Editor (περιέχει DROP CONSTRAINT, που ο agent δεν εκτελεί).
alter table public.controlled_documents drop constraint if exists controlled_documents_protocol_kind_check;
alter table public.controlled_documents add constraint controlled_documents_protocol_kind_check
  check (protocol_kind is null or protocol_kind in ('medical', 'nursing', 'midwifery', 'administrative', 'manual'));
