-- FileMaker → Limoxis (ιδιοκτήτης 01/12/2026, «ναι σε όλα, μόνο τα θετικά δείγματα»): οι πίνακες «Lab» (δείγματα του
-- μητρώου λοιμώξεων) και «Limoxis» (τα περιστατικά τους) διαβάζονται κάθε βράδυ όπως οι υπόλοιποι· από τις 04/11/2026 δεν
-- ανανεώνονταν. Η μεταφορά των θετικών δειγμάτων στο Εργαστήριο ακολουθεί, μετά τον έλεγχο της λίστας από τον ιδιοκτήτη.
create or replace function private.fm_sync_tables()
returns text[] language sql immutable set search_path to '' as $$
  select array['PerformedControls', 'People', 'Departments', 'Controls', 'Training', 'Training Participants', 'Meeting_REVIEWS', 'Μeeting_Decisions',
               'Commitees', 'Commitees_REVIEWS', 'Commitees_Decisions', 'IncidentManagement', 'Death', 'Deviations',
               'Indicators TEP', 'Indicators Α.Τ', 'Indicators Ενδοσκοπικό', 'Indicators eyelab', 'Indicator ΜΕΝΝ',
               'Contacts', 'Contacts Documents', 'Contacts Contact', 'Supplier Evaluation',
               'Orders', 'Order Prodacts', 'Paralaves', 'Paralaves_Products',
               'KitchenPlan', 'Kitchen_DEFROZE', 'Kitchen_Poltopoiisi', 'Kitchen_ThermalProcess', 'Kitchen_UsedMaterial',
               'Lab', 'Limoxis']
$$;

-- Τα δύο διαβάζονται ξανά τώρα (όχι μόνο από απόψε).
update public.fm_stage_tables t
   set status = 'pending', next_skip = 0, fetched = 0, finished_at = null, last_error = null
 where t.base_table in ('Lab', 'Limoxis') and t.status in ('done', 'error');
