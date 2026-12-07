-- Τεστ των καρτών τσέπης (ιδιοκτήτης, 06/12/2026): κάτω από κάθε κάρτα τσέπης ο χρήστης κάνει ένα σύντομο τεστ
-- (4 ερωτήσεις πολλαπλής επιλογής, βάση 3/4 = 75%). Το αποτέλεσμα γράφεται ως κανονική εκπαίδευση, ώστε να φαίνεται
-- στις «Οι δικές μου», στο ιστορικό, στην «Επάρκεια» και στην καρτέλα του εργαζομένου.
--
-- 1. Ο κατάλογος (private.pocket_card_quizzes / _questions / _options): οι 60 ερωτήσεις που ενέκρινε ο ιδιοκτήτης,
--    κοινές για όλα τα νοσοκομεία. Βρίσκεται στο σχήμα private (δεν εκτίθεται στο API) με RLS χωρίς πολιτικές:
--    οι σωστές απαντήσεις δεν φτάνουν ποτέ στον browser.
-- 2. Το πρόγραμμα της κάρτας: στο πρώτο άνοιγμα του τεστ σε ένα νοσοκομείο δημιουργείται το πρόγραμμα
--    «Κάρτα τσέπης: <τίτλος>» (program_key POCKET-<κάρτα>, Αυτοεκπαίδευση, βάση 75%, ισχύς 12 μήνες). Ο υπεύθυνος
--    εκπαίδευσης μπορεί να το ορίσει υποχρεωτικό στις «Απαιτήσεις», όπως κάθε πρόγραμμα.
-- 3. public.pocket_card_quiz_start(org, κάρτα): οι 4 ερωτήσεις με τις επιλογές ανακατεμένες (χωρίς τη σωστή), οι
--    προηγούμενες προσπάθειες του χρήστη και το τελευταίο πιστοποιητικό του.
-- 4. public.pocket_card_quiz_submit(org, κάρτα, απαντήσεις): η βαθμολόγηση γίνεται εδώ. Κάθε προσπάθεια είναι νέα
--    ολοκληρωμένη ανάθεση με βαθμό· με επιτυχία εκδίδεται πιστοποιητικό 12 μηνών. Προσπάθειες χωρίς όριο.
-- Και οι δύο: μόνο συνδεδεμένο, ενεργό μέλος του οργανισμού που έχει αλλάξει τον προσωρινό κωδικό, με ενεργή την
-- ενότητα Εκπαίδευση. Η λογική είναι σε SECURITY DEFINER συναρτήσεις του σχήματος private· το API καλεί τις public,
-- SECURITY INVOKER (όπως η training_my_access).
--
-- Μόνο create, create or replace, insert, update και grant.

create table if not exists private.pocket_card_quizzes (
  card_key text primary key,
  position integer not null default 0,
  title_el text not null,
  title_en text not null,
  category text not null default 'clinical'
);
create table if not exists private.pocket_card_quiz_questions (
  question_key text primary key,
  card_key text not null references private.pocket_card_quizzes(card_key) on delete cascade,
  position integer not null default 0,
  text_el text not null,
  text_en text not null
);
create index if not exists pocket_card_quiz_questions_card_idx on private.pocket_card_quiz_questions (card_key);
create table if not exists private.pocket_card_quiz_options (
  id uuid primary key default gen_random_uuid(),
  question_key text not null references private.pocket_card_quiz_questions(question_key) on delete cascade,
  position integer not null default 0,
  text_el text not null,
  text_en text not null,
  correct boolean not null default false,
  unique (question_key, position)
);
alter table private.pocket_card_quizzes enable row level security;
alter table private.pocket_card_quiz_questions enable row level security;
alter table private.pocket_card_quiz_options enable row level security;

-- Οι ερωτήσεις. Η σωστή επιλογή είναι η θέση 0· ο χρήστης βλέπει μόνο τυχαίο κωδικό επιλογής και τυχαία σειρά.
insert into private.pocket_card_quizzes(card_key, position, title_el, title_en, category) values
  ('ews-adult', 0, 'EWS ενηλίκων', 'Adult EWS', 'clinical'),
  ('pews', 1, 'PEWS παίδων', 'Paediatric PEWS', 'clinical'),
  ('mews', 2, 'MEWS εγκύων', 'Maternal MEWS', 'clinical'),
  ('blood-gases', 3, 'Αέρια αίματος', 'Blood gases', 'clinical'),
  ('bls-adult', 4, 'BLS ενηλίκων', 'Adult BLS', 'clinical'),
  ('als-adult', 5, 'ALS ενηλίκων', 'Adult ALS', 'clinical'),
  ('defibrillation', 6, 'Απινίδωση', 'Defibrillation', 'clinical'),
  ('paediatric-ls', 7, 'Αναζωογόνηση παίδων', 'Paediatric life support', 'clinical'),
  ('nls', 8, 'Αναζωογόνηση νεογνών', 'Newborn resuscitation', 'clinical'),
  ('anaphylaxis', 9, 'Αναφυλαξία', 'Anaphylaxis', 'clinical'),
  ('sepsis', 10, 'Σήψη: η πρώτη ώρα', 'Sepsis: the first hour', 'clinical'),
  ('isbar', 11, 'Δομημένη ενημέρωση (ISBAR)', 'Structured handover (ISBAR)', 'clinical'),
  ('hand-hygiene', 12, 'Οι 5 στιγμές υγιεινής χεριών', 'The 5 moments of hand hygiene', 'ipc'),
  ('isolation', 13, 'Προφυλάξεις απομόνωσης', 'Isolation precautions', 'ipc'),
  ('ppe', 14, 'Ένδυση και αφαίρεση ΜΑΠ', 'Putting on and taking off PPE', 'ipc')
on conflict (card_key) do update set position = excluded.position, title_el = excluded.title_el, title_en = excluded.title_en, category = excluded.category;

insert into private.pocket_card_quiz_questions(question_key, card_key, position, text_el, text_en) values
  ('ews-adult-1', 'ews-adult', 1, 'Αναπνοές 26/λεπτό. Πόσους βαθμούς παίρνει η παράμετρος;', 'Respiratory rate 26/min. How many points does it score?'),
  ('ews-adult-2', 'ews-adult', 2, 'Σύνολο EWS 3, χωρίς 3 σε καμία παράμετρο. Τι κάνετε;', 'EWS total 3, no parameter scoring 3. What do you do?'),
  ('ews-adult-3', 'ews-adult', 3, 'Σύνολο EWS 4, αλλά οι αναπνοές βαθμολογούνται με 3. Τι ισχύει;', 'EWS total 4, but the respiratory rate scores 3. What applies?'),
  ('ews-adult-4', 'ews-adult', 4, 'Σύνολο EWS 7. Ποια είναι η κλινική ανταπόκριση;', 'EWS total 7. What is the clinical response?'),
  ('pews-1', 'pews', 1, 'Τι επισημαίνει η κάρτα PEWS για το σκορ 0;', 'What does the PEWS card warn about a score of 0?'),
  ('pews-2', 'pews', 2, 'Παιδί 3 ετών με σφύξεις 155/λεπτό. Πόσους βαθμούς παίρνει;', 'A 3-year-old with a heart rate of 155/min. How many points?'),
  ('pews-3', 'pews', 3, 'Το παιδί λαμβάνει οξυγόνο. Πόσους βαθμούς παίρνει η παράμετρος;', 'The child is on oxygen. How many points does that score?'),
  ('pews-4', 'pews', 4, 'Σύνολο PEWS 3. Τι κάνετε;', 'PEWS total 3. What do you do?'),
  ('mews-1', 'mews', 1, 'Έγκυος με θερμοκρασία 38,2 °C. Πόσους βαθμούς παίρνει;', 'A pregnant woman with a temperature of 38.2 °C. How many points?'),
  ('mews-2', 'mews', 2, 'Σύνολο MEWS 2. Τι κάνετε;', 'MEWS total 2. What do you do?'),
  ('mews-3', 'mews', 3, 'Διούρηση κάτω από 30 ml/ώρα. Πόσους βαθμούς παίρνει;', 'Urine output below 30 ml/h. How many points?'),
  ('mews-4', 'mews', 4, 'Σύνολο MEWS 5 ή περισσότερο. Ποια είναι η ανταπόκριση;', 'MEWS total 5 or more. What is the response?'),
  ('blood-gases-1', 'blood-gases', 1, 'pH 7,30 · pCO₂ 50 mmHg · HCO₃⁻ 24 mmol/L. Τι δείχνουν;', 'pH 7.30 · pCO₂ 50 mmHg · HCO₃⁻ 24 mmol/L. What do they show?'),
  ('blood-gases-2', 'blood-gases', 2, 'pH 7,50 · pCO₂ 40 mmHg · HCO₃⁻ 30 mmol/L. Τι δείχνουν;', 'pH 7.50 · pCO₂ 40 mmHg · HCO₃⁻ 30 mmol/L. What do they show?'),
  ('blood-gases-3', 'blood-gases', 3, 'pH 7,31 · pCO₂ 30 mmHg · HCO₃⁻ 16 mmol/L. Τι δείχνουν;', 'pH 7.31 · pCO₂ 30 mmHg · HCO₃⁻ 16 mmol/L. What do they show?'),
  ('blood-gases-4', 'blood-gases', 4, 'Ποιο είναι το φυσιολογικό εύρος του pH;', 'What is the normal range of pH?'),
  ('bls-adult-1', 'bls-adult', 1, 'Πόσο βάθος έχουν οι θωρακικές συμπιέσεις σε ενήλικα;', 'How deep are chest compressions in an adult?'),
  ('bls-adult-2', 'bls-adult', 2, 'Με ποιον ρυθμό γίνονται οι συμπιέσεις;', 'At what rate are compressions given?'),
  ('bls-adult-3', 'bls-adult', 3, 'Ποια είναι η αναλογία συμπιέσεων και εμφυσήσεων σε ενήλικα;', 'What is the compression-to-breath ratio in an adult?'),
  ('bls-adult-4', 'bls-adult', 4, 'Ο ασθενής δεν ανταποκρίνεται και αναπνέει αργά και αγωνιωδώς. Τι κάνετε;', 'The patient is unresponsive with slow, agonal breathing. What do you do?'),
  ('als-adult-1', 'als-adult', 1, 'Σε απινιδώσιμο ρυθμό, πότε δίνεται η αδρεναλίνη 1 mg;', 'In a shockable rhythm, when is adrenaline 1 mg given?'),
  ('als-adult-2', 'als-adult', 2, 'Ασυστολία. Πότε δίνεται η αδρεναλίνη 1 mg IV/IO;', 'Asystole. When is adrenaline 1 mg IV/IO given?'),
  ('als-adult-3', 'als-adult', 3, 'Πώς δίνεται η αμιωδαρόνη σε κοιλιακή μαρμαρυγή;', 'How is amiodarone given in VF?'),
  ('als-adult-4', 'als-adult', 4, 'Ποιο είναι αναστρέψιμη αιτία ανακοπής (4 Η – 4 Τ);', 'Which is a reversible cause of cardiac arrest (4 Hs – 4 Ts)?'),
  ('defibrillation-1', 'defibrillation', 1, 'Ποια είναι η 1η ενέργεια απινίδωσης ενηλίκου με διφασικό απινιδωτή;', 'What is the first adult shock energy with a biphasic defibrillator?'),
  ('defibrillation-2', 'defibrillation', 2, 'Πού μπαίνει το πλάγιο ηλεκτρόδιο;', 'Where does the lateral pad go?'),
  ('defibrillation-3', 'defibrillation', 3, 'Τι κάνετε αμέσως μετά την απινίδωση;', 'What do you do straight after the shock?'),
  ('defibrillation-4', 'defibrillation', 4, 'Ο ασθενής έχει εμφυτευμένο βηματοδότη. Πού μπαίνει το ηλεκτρόδιο;', 'The patient has a pacemaker. Where does the pad go?'),
  ('paediatric-ls-1', 'paediatric-ls', 1, 'Πόσες αρχικές εμφυσήσεις δίνονται στο παιδί;', 'How many initial rescue breaths does a child get?'),
  ('paediatric-ls-2', 'paediatric-ls', 2, 'Ποια αναλογία χρησιμοποιεί ο εκπαιδευμένος στην αναζωογόνηση παίδων;', 'What ratio does someone trained in paediatric life support use?'),
  ('paediatric-ls-3', 'paediatric-ls', 3, 'Ποια είναι η δόση αδρεναλίνης IV/IO στο παιδί;', 'What is the IV/IO adrenaline dose in a child?'),
  ('paediatric-ls-4', 'paediatric-ls', 4, 'Με ποια ενέργεια γίνεται η απινίδωση στο παιδί;', 'What energy is used to defibrillate a child?'),
  ('nls-1', 'nls', 1, 'Πώς δίνονται οι εμφυσήσεις διάτασης στο νεογνό;', 'How are inflation breaths given to a newborn?'),
  ('nls-2', 'nls', 2, 'Πότε ξεκινούν οι θωρακικές συμπιέσεις στο νεογνό;', 'When do chest compressions start in a newborn?'),
  ('nls-3', 'nls', 3, 'Ποια αναλογία συμπιέσεων και αερισμού χρησιμοποιείται στο νεογνό;', 'What compression-to-ventilation ratio is used in a newborn?'),
  ('nls-4', 'nls', 4, 'Ποιος είναι ο αποδεκτός κορεσμός (δεξί χέρι) στα 5 λεπτά ζωής;', 'What is the acceptable saturation (right hand) at 5 minutes of age?'),
  ('anaphylaxis-1', 'anaphylaxis', 1, 'Ποια είναι η δόση αδρεναλίνης στην αναφυλαξία ενηλίκου;', 'What is the adrenaline dose in adult anaphylaxis?'),
  ('anaphylaxis-2', 'anaphylaxis', 2, 'Παιδί 8 ετών με αναφυλαξία. Πόση αδρεναλίνη ενδομυϊκά;', 'An 8-year-old with anaphylaxis. How much IM adrenaline?'),
  ('anaphylaxis-3', 'anaphylaxis', 3, 'Πού γίνεται η ενδομυϊκή ένεση αδρεναλίνης;', 'Where is the IM adrenaline injected?'),
  ('anaphylaxis-4', 'anaphylaxis', 4, 'Δεν υπάρχει βελτίωση μετά την 1η δόση. Τι κάνετε;', 'No improvement after the 1st dose. What do you do?'),
  ('sepsis-1', 'sepsis', 1, 'Τι γίνεται πριν από το αντιβιοτικό στη σήψη;', 'What is done before the antibiotic in sepsis?'),
  ('sepsis-2', 'sepsis', 2, 'Πόσα υγρά δίνονται σε υπόταση ή γαλακτικό ≥ 4 mmol/L;', 'How much fluid is given for hypotension or lactate ≥ 4 mmol/L?'),
  ('sepsis-3', 'sepsis', 3, 'Ποια είναι τα κριτήρια του qSOFA;', 'What are the qSOFA criteria?'),
  ('sepsis-4', 'sepsis', 4, 'Ποιος είναι ο στόχος της μέσης ΑΠ με τα αγγειοσυσπαστικά;', 'What is the mean BP target with vasopressors?'),
  ('isbar-1', 'isbar', 1, 'Τι λέτε στο «S · Κατάσταση»;', 'What do you say under “S · Situation”?'),
  ('isbar-2', 'isbar', 2, 'Πού αναφέρετε διάγνωση εισαγωγής, φάρμακα και αλλεργίες;', 'Where do you give the admission diagnosis, medicines and allergies?'),
  ('isbar-3', 'isbar', 3, 'Τι κάνετε στο «R · Αίτημα»;', 'What do you do under “R · Recommendation”?'),
  ('isbar-4', 'isbar', 4, 'Τι καταγράφετε μετά την κλήση;', 'What do you record after the call?'),
  ('hand-hygiene-1', 'hand-hygiene', 1, 'Ποια είναι μία από τις 5 στιγμές υγιεινής χεριών;', 'Which is one of the 5 moments of hand hygiene?'),
  ('hand-hygiene-2', 'hand-hygiene', 2, 'Πόση ώρα κρατά η αντισηψία με αλκοολούχο διάλυμα;', 'How long does an alcohol hand rub take?'),
  ('hand-hygiene-3', 'hand-hygiene', 3, 'Πότε προτιμάτε νερό και σαπούνι αντί για αλκοολούχο;', 'When do you use soap and water instead of alcohol rub?'),
  ('hand-hygiene-4', 'hand-hygiene', 4, 'Τι ισχύει για τα γάντια;', 'What is true about gloves?'),
  ('isolation-1', 'isolation', 1, 'Ασθενής με πνευμονική φυματίωση. Ποιες προφυλάξεις;', 'A patient with pulmonary TB. Which precautions?'),
  ('isolation-2', 'isolation', 2, 'Ασθενής με KPC. Ποιες προφυλάξεις;', 'A patient with KPC. Which precautions?'),
  ('isolation-3', 'isolation', 3, 'Ασθενής με γρίπη. Ποιες προφυλάξεις;', 'A patient with influenza. Which precautions?'),
  ('isolation-4', 'isolation', 4, 'Ασθενής με C. difficile. Πώς γίνεται η υγιεινή χεριών;', 'A patient with C. difficile. How is hand hygiene done?'),
  ('ppe-1', 'ppe', 1, 'Τι φοράτε τελευταίο;', 'What do you put on last?'),
  ('ppe-2', 'ppe', 2, 'Τι αφαιρείτε πρώτο;', 'What do you take off first?'),
  ('ppe-3', 'ppe', 3, 'Πού αφαιρείτε τη μάσκα FFP2/FFP3;', 'Where do you take off the FFP2/FFP3 respirator?'),
  ('ppe-4', 'ppe', 4, 'Τα χέρια λερώθηκαν κατά την αφαίρεση. Τι κάνετε;', 'Your hands got contaminated while taking off. What do you do?')
on conflict (question_key) do update set card_key = excluded.card_key, position = excluded.position, text_el = excluded.text_el, text_en = excluded.text_en;

insert into private.pocket_card_quiz_options(question_key, position, text_el, text_en, correct) values
  ('ews-adult-1', 0, '3', '3', true),
  ('ews-adult-1', 1, '2', '2', false),
  ('ews-adult-1', 2, '1', '1', false),
  ('ews-adult-1', 3, '0', '0', false),
  ('ews-adult-2', 0, 'Ζωτικά σημεία τουλάχιστον ανά 4–6 ώρες και ενημέρωση του Υπεύθυνου Νοσηλευτή', 'Vital signs at least every 4–6 hours and inform the nurse in charge', true),
  ('ews-adult-2', 1, 'Ζωτικά σημεία ανά 12 ώρες, καμία άλλη ενέργεια', 'Vital signs every 12 hours, nothing else', false),
  ('ews-adult-2', 2, 'Ζωτικά σημεία ανά 1 ώρα και ενημέρωση του ιατρού', 'Vital signs every hour and inform the doctor', false),
  ('ews-adult-2', 3, 'Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση ιατρού', 'Continuous monitoring and call the doctor at once', false),
  ('ews-adult-3', 0, 'Ζωτικά σημεία ανά 1 ώρα και ο Υπεύθυνος Νοσηλευτής ενημερώνει τον ιατρό', 'Vital signs every hour and the nurse in charge informs the doctor', true),
  ('ews-adult-3', 1, 'Μετρά μόνο το σύνολο: ζωτικά σημεία ανά 4–6 ώρες', 'Only the total counts: vital signs every 4–6 hours', false),
  ('ews-adult-3', 2, 'Ζωτικά σημεία ανά 12 ώρες', 'Vital signs every 12 hours', false),
  ('ews-adult-3', 3, 'Καμία αλλαγή μέχρι το σύνολο να φτάσει το 7', 'No change until the total reaches 7', false),
  ('ews-adult-4', 0, 'Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση του θεράποντος ή εφημερεύοντος ιατρού', 'Continuous monitoring and call the attending or on-call doctor at once', true),
  ('ews-adult-4', 1, 'Ζωτικά σημεία ανά 1 ώρα', 'Vital signs every hour', false),
  ('ews-adult-4', 2, 'Ζωτικά σημεία ανά 4–6 ώρες και ενημέρωση του Υπεύθυνου Νοσηλευτή', 'Vital signs every 4–6 hours and inform the nurse in charge', false),
  ('ews-adult-4', 3, 'Επανεκτίμηση σε 12 ώρες', 'Reassess in 12 hours', false),
  ('pews-1', 0, 'Ένα παιδί μπορεί να έχει σκορ 0 και να είναι άρρωστο', 'A child can score 0 and still be ill', true),
  ('pews-1', 1, 'Με σκορ 0 δεν χρειάζονται άλλα ζωτικά σημεία', 'With a score of 0 no more vital signs are needed', false),
  ('pews-1', 2, 'Το σκορ 0 ισχύει μόνο για βρέφη', 'A score of 0 applies to infants only', false),
  ('pews-1', 3, 'Σκορ 0 σημαίνει ότι το παιδί μπορεί να πάρει εξιτήριο', 'A score of 0 means the child can be discharged', false),
  ('pews-2', 0, '3', '3', true),
  ('pews-2', 1, '1', '1', false),
  ('pews-2', 2, '0', '0', false),
  ('pews-2', 3, '2', '2', false),
  ('pews-3', 0, '1', '1', true),
  ('pews-3', 1, '0', '0', false),
  ('pews-3', 2, '2', '2', false),
  ('pews-3', 3, '3', '3', false),
  ('pews-4', 0, 'Ζωτικά σημεία ανά 1 ώρα (με σύμφωνη γνώμη ιατρού) και ο Υπεύθυνος Νοσηλευτής ενημερώνει τον ιατρό', 'Vital signs every hour (with the doctor’s agreement) and the nurse in charge informs the doctor', true),
  ('pews-4', 1, 'Ζωτικά σημεία ανά 4–6 ώρες και ενημέρωση του Υπεύθυνου Νοσηλευτή', 'Vital signs every 4–6 hours and inform the nurse in charge', false),
  ('pews-4', 2, 'Ζωτικά σημεία ανά 12 ώρες', 'Vital signs every 12 hours', false),
  ('pews-4', 3, 'Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση ιατρού', 'Continuous monitoring and call the doctor at once', false),
  ('mews-1', 0, '3', '3', true),
  ('mews-1', 1, '2', '2', false),
  ('mews-1', 2, '1', '1', false),
  ('mews-1', 3, '0', '0', false),
  ('mews-2', 0, 'Ζωτικά σημεία και επαναξιολόγηση σε 30 λεπτά, ενημέρωση της Υπεύθυνης Μαίας', 'Vital signs and reassessment in 30 minutes, inform the midwife in charge', true),
  ('mews-2', 1, 'Ζωτικά σημεία ανά 12 ώρες', 'Vital signs every 12 hours', false),
  ('mews-2', 2, 'Ζωτικά σημεία ανά 4–6 ώρες', 'Vital signs every 4–6 hours', false),
  ('mews-2', 3, 'Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση ιατρού', 'Continuous monitoring and call the doctor at once', false),
  ('mews-3', 0, '2', '2', true),
  ('mews-3', 1, '0', '0', false),
  ('mews-3', 2, '1', '1', false),
  ('mews-3', 3, '3', '3', false),
  ('mews-4', 0, 'Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση ιατρού', 'Continuous monitoring and call the doctor at once', true),
  ('mews-4', 1, 'Επαναξιολόγηση σε 30 λεπτά και ενημέρωση της Υπεύθυνης Μαίας', 'Reassess in 30 minutes and inform the midwife in charge', false),
  ('mews-4', 2, 'Ζωτικά σημεία ανά 4–6 ώρες', 'Vital signs every 4–6 hours', false),
  ('mews-4', 3, 'Ζωτικά σημεία ανά 12 ώρες', 'Vital signs every 12 hours', false),
  ('blood-gases-1', 0, 'Αναπνευστική οξέωση', 'Respiratory acidosis', true),
  ('blood-gases-1', 1, 'Μεταβολική οξέωση', 'Metabolic acidosis', false),
  ('blood-gases-1', 2, 'Αναπνευστική αλκάλωση', 'Respiratory alkalosis', false),
  ('blood-gases-1', 3, 'Μεταβολική αλκάλωση', 'Metabolic alkalosis', false),
  ('blood-gases-2', 0, 'Μεταβολική αλκάλωση', 'Metabolic alkalosis', true),
  ('blood-gases-2', 1, 'Αναπνευστική αλκάλωση', 'Respiratory alkalosis', false),
  ('blood-gases-2', 2, 'Αναπνευστική οξέωση', 'Respiratory acidosis', false),
  ('blood-gases-2', 3, 'Μεταβολική οξέωση', 'Metabolic acidosis', false),
  ('blood-gases-3', 0, 'Μεταβολική οξέωση με αναπνευστική αντιρρόπηση', 'Metabolic acidosis with respiratory compensation', true),
  ('blood-gases-3', 1, 'Μικτή μεταβολική και αναπνευστική οξέωση', 'Mixed metabolic and respiratory acidosis', false),
  ('blood-gases-3', 2, 'Αναπνευστική οξέωση με μεταβολική αντιρρόπηση', 'Respiratory acidosis with metabolic compensation', false),
  ('blood-gases-3', 3, 'Αναπνευστική αλκάλωση', 'Respiratory alkalosis', false),
  ('blood-gases-4', 0, '7,35–7,45', '7.35–7.45', true),
  ('blood-gases-4', 1, '7,25–7,35', '7.25–7.35', false),
  ('blood-gases-4', 2, '7,45–7,55', '7.45–7.55', false),
  ('blood-gases-4', 3, '7,30–7,50', '7.30–7.50', false),
  ('bls-adult-1', 0, 'Τουλάχιστον 5 cm, όχι πάνω από 6 cm', 'At least 5 cm, not more than 6 cm', true),
  ('bls-adult-1', 1, '3–4 cm', '3–4 cm', false),
  ('bls-adult-1', 2, '6–8 cm', '6–8 cm', false),
  ('bls-adult-1', 3, 'Όσο πιο βαθιά γίνεται', 'As deep as possible', false),
  ('bls-adult-2', 0, '100–120 / λεπτό', '100–120 / min', true),
  ('bls-adult-2', 1, '60–80 / λεπτό', '60–80 / min', false),
  ('bls-adult-2', 2, '80–100 / λεπτό', '80–100 / min', false),
  ('bls-adult-2', 3, '120–150 / λεπτό', '120–150 / min', false),
  ('bls-adult-3', 0, '30 : 2', '30 : 2', true),
  ('bls-adult-3', 1, '15 : 2', '15 : 2', false),
  ('bls-adult-3', 2, '5 : 1', '5 : 1', false),
  ('bls-adult-3', 3, '3 : 1', '3 : 1', false),
  ('bls-adult-4', 0, 'Θεωρείτε ανακοπή, καλείτε την ομάδα και ξεκινάτε συμπιέσεις', 'Assume cardiac arrest, call the team and start compressions', true),
  ('bls-adult-4', 1, 'Πλάγια θέση ασφαλείας και αναμονή', 'Recovery position and wait', false),
  ('bls-adult-4', 2, 'Ψηλαφάτε σφυγμό για 1 λεπτό πριν κάνετε οτιδήποτε', 'Feel for a pulse for 1 minute before doing anything', false),
  ('bls-adult-4', 3, 'Περιμένετε τον ιατρό πριν ξεκινήσετε', 'Wait for the doctor before starting', false),
  ('als-adult-1', 0, 'Μετά την 3η απινίδωση, μετά κάθε 3–5 λεπτά', 'After the 3rd shock, then every 3–5 minutes', true),
  ('als-adult-1', 1, 'Πριν από την 1η απινίδωση', 'Before the 1st shock', false),
  ('als-adult-1', 2, 'Μετά την 1η απινίδωση', 'After the 1st shock', false),
  ('als-adult-1', 3, 'Μόνο αν αποτύχουν 5 απινιδώσεις', 'Only if 5 shocks fail', false),
  ('als-adult-2', 0, 'Το συντομότερο δυνατό', 'As soon as possible', true),
  ('als-adult-2', 1, 'Μετά την 3η απινίδωση', 'After the 3rd shock', false),
  ('als-adult-2', 2, 'Μετά από 10 λεπτά ΚΑΡΠΑ', 'After 10 minutes of CPR', false),
  ('als-adult-2', 3, 'Δεν δίνεται αδρεναλίνη', 'No adrenaline is given', false),
  ('als-adult-3', 0, '300 mg μετά την 3η απινίδωση και 150 mg μετά την 5η', '300 mg after the 3rd shock and 150 mg after the 5th', true),
  ('als-adult-3', 1, '150 mg μετά την 1η απινίδωση', '150 mg after the 1st shock', false),
  ('als-adult-3', 2, '300 mg πριν από την 1η απινίδωση', '300 mg before the 1st shock', false),
  ('als-adult-3', 3, '1 mg κάθε 3–5 λεπτά', '1 mg every 3–5 minutes', false),
  ('als-adult-4', 0, 'Πνευμοθώρακας υπό τάση', 'Tension pneumothorax', true),
  ('als-adult-4', 1, 'Αρτηριακή υπέρταση', 'Hypertension', false),
  ('als-adult-4', 2, 'Κολπική μαρμαρυγή με σφυγμό', 'Atrial fibrillation with a pulse', false),
  ('als-adult-4', 3, 'Χρόνια αναιμία', 'Chronic anaemia', false),
  ('defibrillation-1', 0, 'Τουλάχιστον 150 J', 'At least 150 J', true),
  ('defibrillation-1', 1, '50 J', '50 J', false),
  ('defibrillation-1', 2, '70 J', '70 J', false),
  ('defibrillation-1', 3, '100 J', '100 J', false),
  ('defibrillation-2', 0, 'Ακριβώς κάτω από την αριστερή μασχάλη, στη μέση μασχαλιαία γραμμή', 'Just below the left armpit, in the mid-axillary line', true),
  ('defibrillation-2', 1, 'Πάνω στο στέρνο', 'On the sternum', false),
  ('defibrillation-2', 2, 'Κάτω από την αριστερή κλείδα', 'Below the left clavicle', false),
  ('defibrillation-2', 3, 'Στον αριστερό ώμο', 'On the left shoulder', false),
  ('defibrillation-3', 0, 'Συμπιέσεις για 2 λεπτά, χωρίς έλεγχο σφυγμού', 'Compressions for 2 minutes, no pulse check', true),
  ('defibrillation-3', 1, 'Έλεγχο σφυγμού για 10 δευτερόλεπτα', 'Check the pulse for 10 seconds', false),
  ('defibrillation-3', 2, 'Νέα ανάλυση ρυθμού', 'Analyse the rhythm again', false),
  ('defibrillation-3', 3, 'Αναμονή 1 λεπτού', 'Wait 1 minute', false),
  ('defibrillation-4', 0, 'Πάνω από 8 cm μακριά από τη συσκευή', 'More than 8 cm from the device', true),
  ('defibrillation-4', 1, 'Πάνω στη συσκευή', 'On the device', false),
  ('defibrillation-4', 2, '2 cm από τη συσκευή', '2 cm from the device', false),
  ('defibrillation-4', 3, 'Δεν γίνεται απινίδωση', 'No shock is given', false),
  ('paediatric-ls-1', 0, '5', '5', true),
  ('paediatric-ls-1', 1, '2', '2', false),
  ('paediatric-ls-1', 2, '1', '1', false),
  ('paediatric-ls-1', 3, '10', '10', false),
  ('paediatric-ls-2', 0, '15 : 2', '15 : 2', true),
  ('paediatric-ls-2', 1, '30 : 2', '30 : 2', false),
  ('paediatric-ls-2', 2, '3 : 1', '3 : 1', false),
  ('paediatric-ls-2', 3, '5 : 1', '5 : 1', false),
  ('paediatric-ls-3', 0, '10 mcg/kg (μέγιστο 1 mg)', '10 mcg/kg (max 1 mg)', true),
  ('paediatric-ls-3', 1, '1 mg/kg', '1 mg/kg', false),
  ('paediatric-ls-3', 2, '100 mcg/kg', '100 mcg/kg', false),
  ('paediatric-ls-3', 3, '1 mg σε κάθε ηλικία', '1 mg at any age', false),
  ('paediatric-ls-4', 0, '4 J/kg', '4 J/kg', true),
  ('paediatric-ls-4', 1, '0,5 J/kg', '0.5 J/kg', false),
  ('paediatric-ls-4', 2, '10 J/kg', '10 J/kg', false),
  ('paediatric-ls-4', 3, '150 J σε κάθε ηλικία', '150 J at any age', false),
  ('nls-1', 0, '5 εμφυσήσεις διάρκειας 2–3 δευτερολέπτων', '5 breaths of 2–3 seconds each', true),
  ('nls-1', 1, '2 εμφυσήσεις του 1 δευτερολέπτου', '2 breaths of 1 second', false),
  ('nls-1', 2, '10 εμφυσήσεις του 1 δευτερολέπτου', '10 breaths of 1 second', false),
  ('nls-1', 3, '3 εμφυσήσεις των 5 δευτερολέπτων', '3 breaths of 5 seconds', false),
  ('nls-2', 0, 'ΚΣ κάτω από 60 μετά από 30 δευτ. αποτελεσματικού αερισμού', 'HR below 60 after 30 s of effective ventilation', true),
  ('nls-2', 1, 'ΚΣ κάτω από 100 αμέσως μετά τη γέννηση', 'HR below 100 straight after birth', false),
  ('nls-2', 2, 'ΚΣ κάτω από 80 πριν από τον αερισμό', 'HR below 80 before ventilation', false),
  ('nls-2', 3, 'Μόνο αν το νεογνό είναι κυανό', 'Only if the newborn is blue', false),
  ('nls-3', 0, '3 : 1, με οξυγόνο 100%', '3 : 1, with 100% oxygen', true),
  ('nls-3', 1, '15 : 2', '15 : 2', false),
  ('nls-3', 2, '30 : 2', '30 : 2', false),
  ('nls-3', 3, '5 : 1', '5 : 1', false),
  ('nls-4', 0, '80–85%', '80–85%', true),
  ('nls-4', 1, '60–65%', '60–65%', false),
  ('nls-4', 2, '95–100%', '95–100%', false),
  ('nls-4', 3, '70–75%', '70–75%', false),
  ('anaphylaxis-1', 0, '500 mcg (0,5 ml του 1 mg/ml) ενδομυϊκά', '500 mcg (0.5 ml of 1 mg/ml) IM', true),
  ('anaphylaxis-1', 1, '1 mg ενδοφλέβια', '1 mg IV', false),
  ('anaphylaxis-1', 2, '100 mcg υποδόρια', '100 mcg subcutaneously', false),
  ('anaphylaxis-1', 3, '50 mcg ενδοφλέβια από τον νοσηλευτή', '50 mcg IV by the nurse', false),
  ('anaphylaxis-2', 0, '300 mcg (0,3 ml)', '300 mcg (0.3 ml)', true),
  ('anaphylaxis-2', 1, '500 mcg (0,5 ml)', '500 mcg (0.5 ml)', false),
  ('anaphylaxis-2', 2, '150 mcg (0,15 ml)', '150 mcg (0.15 ml)', false),
  ('anaphylaxis-2', 3, '100 mcg (0,1 ml)', '100 mcg (0.1 ml)', false),
  ('anaphylaxis-3', 0, 'Στην πρόσθια-έξω πλευρά του μέσου τρίτου του μηρού', 'Into the anterolateral middle third of the thigh', true),
  ('anaphylaxis-3', 1, 'Στον δελτοειδή', 'Into the deltoid', false),
  ('anaphylaxis-3', 2, 'Στον γλουτό', 'Into the buttock', false),
  ('anaphylaxis-3', 3, 'Υποδόρια στην κοιλιά', 'Subcutaneously in the abdomen', false),
  ('anaphylaxis-4', 0, 'Νέα δόση μετά από 5 λεπτά και ενδοφλέβια υγρά', 'Repeat after 5 minutes and give IV fluid', true),
  ('anaphylaxis-4', 1, 'Περιμένετε 30 λεπτά', 'Wait 30 minutes', false),
  ('anaphylaxis-4', 2, 'Δίνετε μόνο αντιισταμινικό', 'Give an antihistamine only', false),
  ('anaphylaxis-4', 3, 'Δίνετε τη διπλή δόση ενδοφλέβια', 'Give double the dose IV', false),
  ('sepsis-1', 0, 'Αιμοκαλλιέργειες', 'Blood cultures', true),
  ('sepsis-1', 1, 'Αξονική τομογραφία', 'A CT scan', false),
  ('sepsis-1', 2, 'Αναμονή για το αποτέλεσμα του γαλακτικού', 'Waiting for the lactate result', false),
  ('sepsis-1', 3, 'Καλλιέργεια ούρων 24ώρου', '24-hour urine culture', false),
  ('sepsis-2', 0, '30 ml/kg κρυσταλλοειδή', '30 ml/kg crystalloid', true),
  ('sepsis-2', 1, '10 ml/kg κρυσταλλοειδή', '10 ml/kg crystalloid', false),
  ('sepsis-2', 2, '500 ml σε όλους', '500 ml for everyone', false),
  ('sepsis-2', 3, '1 L κολλοειδή', '1 L colloid', false),
  ('sepsis-3', 0, 'Αναπνοές ≥ 22, μεταβολή συνείδησης, συστολική ΑΠ ≤ 100', 'Breaths ≥ 22, altered mentation, systolic BP ≤ 100', true),
  ('sepsis-3', 1, 'Πυρετός > 38 °C, σφύξεις > 90, λευκά > 12.000', 'Fever > 38 °C, pulse > 90, white cells > 12,000', false),
  ('sepsis-3', 2, 'Γαλακτικό > 2, κρεατινίνη > 2, αιμοπετάλια < 100.000', 'Lactate > 2, creatinine > 2, platelets < 100,000', false),
  ('sepsis-3', 3, 'SpO₂ < 90%, θερμοκρασία < 36 °C, διούρηση < 30 ml/ώρα', 'SpO₂ < 90%, temperature < 36 °C, urine < 30 ml/h', false),
  ('sepsis-4', 0, '≥ 65 mmHg', '≥ 65 mmHg', true),
  ('sepsis-4', 1, '≥ 50 mmHg', '≥ 50 mmHg', false),
  ('sepsis-4', 2, '≥ 90 mmHg', '≥ 90 mmHg', false),
  ('sepsis-4', 3, '≥ 110 mmHg', '≥ 110 mmHg', false),
  ('isbar-1', 0, 'Τι συμβαίνει τώρα και γιατί καλείτε, με τα ζωτικά σημεία και το NEWS2', 'What is happening now and why you call, with vital signs and NEWS2', true),
  ('isbar-1', 1, 'Τη διάγνωση εισαγωγής και τα φάρμακα', 'The admission diagnosis and the medicines', false),
  ('isbar-1', 2, 'Τι χρειάζεστε από τον ιατρό', 'What you need from the doctor', false),
  ('isbar-1', 3, 'Το όνομά σας και το τμήμα', 'Your name and department', false),
  ('isbar-2', 0, 'B · Ιστορικό', 'B · Background', true),
  ('isbar-2', 1, 'S · Κατάσταση', 'S · Situation', false),
  ('isbar-2', 2, 'A · Εκτίμηση', 'A · Assessment', false),
  ('isbar-2', 3, 'R · Αίτημα', 'R · Recommendation', false),
  ('isbar-3', 0, 'Λέτε τι χρειάζεστε και πότε και επαναλαμβάνετε τις οδηγίες που πήρατε', 'Say what you need and when, and read back the instructions you got', true),
  ('isbar-3', 1, 'Λέτε ποιος είστε', 'Say who you are', false),
  ('isbar-3', 2, 'Διαβάζετε τα ζωτικά σημεία', 'Read out the vital signs', false),
  ('isbar-3', 3, 'Λέτε τη διάγνωση εισαγωγής', 'Give the admission diagnosis', false),
  ('isbar-4', 0, 'Την ώρα, ποιον ενημερώσατε και ποιες οδηγίες δόθηκαν', 'The time, whom you informed and what instructions were given', true),
  ('isbar-4', 1, 'Τίποτα, αν οι οδηγίες δόθηκαν προφορικά', 'Nothing, if the instructions were given verbally', false),
  ('isbar-4', 2, 'Μόνο το NEWS2', 'Only the NEWS2', false),
  ('isbar-4', 3, 'Μόνο το όνομα του ιατρού', 'Only the doctor’s name', false),
  ('hand-hygiene-1', 0, 'Μετά την επαφή με το περιβάλλον του ασθενή', 'After touching the patient’s surroundings', true),
  ('hand-hygiene-1', 1, 'Μόνο όταν τα χέρια είναι εμφανώς λερωμένα', 'Only when hands are visibly soiled', false),
  ('hand-hygiene-1', 2, 'Μόνο στην αρχή της βάρδιας', 'Only at the start of the shift', false),
  ('hand-hygiene-1', 3, 'Μόνο πριν από το φαγητό', 'Only before eating', false),
  ('hand-hygiene-2', 0, '20–30 δευτερόλεπτα', '20–30 seconds', true),
  ('hand-hygiene-2', 1, '5 δευτερόλεπτα', '5 seconds', false),
  ('hand-hygiene-2', 2, '10 δευτερόλεπτα', '10 seconds', false),
  ('hand-hygiene-2', 3, '2 λεπτά', '2 minutes', false),
  ('hand-hygiene-3', 0, 'Χέρια εμφανώς λερωμένα, C. difficile ή νοροϊός', 'Visibly soiled hands, C. difficile or norovirus', true),
  ('hand-hygiene-3', 1, 'Πριν από κάθε επαφή με ασθενή', 'Before every patient contact', false),
  ('hand-hygiene-3', 2, 'Μόνο σε ασθενή με MRSA', 'Only for a patient with MRSA', false),
  ('hand-hygiene-3', 3, 'Ποτέ', 'Never', false),
  ('hand-hygiene-4', 0, 'Δεν αντικαθιστούν την υγιεινή χεριών', 'They do not replace hand hygiene', true),
  ('hand-hygiene-4', 1, 'Με γάντια δεν χρειάζεται υγιεινή χεριών', 'With gloves no hand hygiene is needed', false),
  ('hand-hygiene-4', 2, 'Αλλάζουν μόνο στο τέλος της βάρδιας', 'They are changed only at the end of the shift', false),
  ('hand-hygiene-4', 3, 'Αντισηψία πάνω στα γάντια αντί για αλλαγή', 'Rub alcohol on the gloves instead of changing them', false),
  ('isolation-1', 0, 'Αερογενείς: μάσκα FFP2/FFP3 και θάλαμος αρνητικής πίεσης', 'Airborne: FFP2/FFP3 respirator and a negative-pressure room', true),
  ('isolation-1', 1, 'Σταγονιδίων: χειρουργική μάσκα', 'Droplet: surgical mask', false),
  ('isolation-1', 2, 'Επαφής: γάντια και ποδιά', 'Contact: gloves and gown', false),
  ('isolation-1', 3, 'Μόνο βασικές προφυλάξεις', 'Standard precautions only', false),
  ('isolation-2', 0, 'Επαφής: γάντια και ποδιά σε κάθε επαφή', 'Contact: gloves and gown for any contact', true),
  ('isolation-2', 1, 'Αερογενείς', 'Airborne', false),
  ('isolation-2', 2, 'Σταγονιδίων', 'Droplet', false),
  ('isolation-2', 3, 'Καμία, αρκεί η υγιεινή χεριών', 'None, hand hygiene is enough', false),
  ('isolation-3', 0, 'Σταγονιδίων: χειρουργική μάσκα κατά την είσοδο στον θάλαμο', 'Droplet: surgical mask on entering the room', true),
  ('isolation-3', 1, 'Αερογενείς: FFP3 και αρνητική πίεση', 'Airborne: FFP3 and negative pressure', false),
  ('isolation-3', 2, 'Μόνο γάντια', 'Gloves only', false),
  ('isolation-3', 3, 'Καμία', 'None', false),
  ('isolation-4', 0, 'Με νερό και σαπούνι', 'With soap and water', true),
  ('isolation-4', 1, 'Μόνο με αλκοολούχο διάλυμα', 'With alcohol rub only', false),
  ('isolation-4', 2, 'Αρκούν τα γάντια', 'Gloves are enough', false),
  ('isolation-4', 3, 'Δεν χρειάζεται', 'It is not needed', false),
  ('ppe-1', 0, 'Γάντια', 'Gloves', true),
  ('ppe-1', 1, 'Ποδιά ή μπλούζα', 'Gown or apron', false),
  ('ppe-1', 2, 'Μάσκα', 'Mask', false),
  ('ppe-1', 3, 'Γυαλιά ή προσωπίδα', 'Goggles or face shield', false),
  ('ppe-2', 0, 'Γάντια', 'Gloves', true),
  ('ppe-2', 1, 'Μάσκα', 'Mask', false),
  ('ppe-2', 2, 'Ποδιά ή μπλούζα', 'Gown or apron', false),
  ('ppe-2', 3, 'Γυαλιά ή προσωπίδα', 'Goggles or face shield', false),
  ('ppe-3', 0, 'Έξω από τον θάλαμο, με την πόρτα κλειστή', 'Outside the room, with the door shut', true),
  ('ppe-3', 1, 'Μέσα στον θάλαμο, δίπλα στον ασθενή', 'In the room, beside the patient', false),
  ('ppe-3', 2, 'Στον σταθμό νοσηλευτών', 'At the nurses’ station', false),
  ('ppe-3', 3, 'Μόνο στο τέλος της βάρδιας', 'Only at the end of the shift', false),
  ('ppe-4', 0, 'Υγιεινή χεριών αμέσως και συνεχίζετε', 'Clean your hands at once and continue', true),
  ('ppe-4', 1, 'Συνεχίζετε και πλένετε στο τέλος', 'Continue and wash at the end', false),
  ('ppe-4', 2, 'Φοράτε νέα γάντια από πάνω', 'Put new gloves on top', false),
  ('ppe-4', 3, 'Σκουπίζετε τα χέρια στην ποδιά', 'Wipe your hands on the gown', false)
on conflict (question_key, position) do update set text_el = excluded.text_el, text_en = excluded.text_en, correct = excluded.correct;


-- Το πρόγραμμα εκπαίδευσης της κάρτας στο νοσοκομείο (δημιουργείται μία φορά).
create or replace function private.pocket_card_quiz_program(p_organization_id uuid, p_card_key text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_quiz private.pocket_card_quizzes%rowtype;
  v_id uuid;
begin
  select * into v_quiz from private.pocket_card_quizzes q where q.card_key = p_card_key;
  if not found then raise exception 'POCKET_QUIZ_NOT_FOUND' using errcode = '22023'; end if;
  insert into public.training_programs(organization_id, program_key, title, title_en, category, method, owner, audience, description,
    valid_months, requires_assessment, pass_score, status, created_by, updated_by)
  values (p_organization_id, 'POCKET-' || upper(v_quiz.card_key), 'Κάρτα τσέπης: ' || v_quiz.title_el, 'Pocket card: ' || v_quiz.title_en,
    v_quiz.category, 'self_study', 'Νοσηλευτική Διεύθυνση', 'Όλο το προσωπικό',
    'Τεστ 4 ερωτήσεων της κάρτας τσέπης, από την καρτέλα «Κάρτες τσέπης» της Εκπαίδευσης. Βάση 3/4.',
    12, true, 75, 'active', auth.uid(), auth.uid())
  on conflict (organization_id, program_key) do nothing;
  select p.id into v_id from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = 'POCKET-' || upper(v_quiz.card_key);
  return v_id;
end
$function$;

-- Ο καλών: συνδεδεμένο, ενεργό μέλος, χωρίς εκκρεμή αλλαγή κωδικού, με ενεργή την Εκπαίδευση.
create or replace function private.pocket_card_quiz_caller(p_organization_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or p_organization_id is null or private.password_change_pending() then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.organization_members om
                  where om.user_id = auth.uid() and om.organization_id = p_organization_id and om.status = 'active') then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if 'training' = any (coalesce(private.org_disabled_modules(p_organization_id), '{}'::text[])) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
end
$function$;

-- Οι προσπάθειες του χρήστη και το τελευταίο πιστοποιητικό του σε ένα πρόγραμμα κάρτας.
create or replace function private.pocket_card_quiz_history(p_program_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'attempts', coalesce((select jsonb_agg(jsonb_build_object('key', x.assignment_key, 'date', x.completed_date, 'submittedAt', x.assessment_submitted_at,
        'score', x.score, 'passed', x.competent) order by x.assessment_submitted_at desc)
      from (select a.* from public.training_assignments a
             where a.program_id = p_program_id and a.employee_user_id = auth.uid() and a.status = 'completed'
             order by a.assessment_submitted_at desc nulls last limit 20) x), '[]'::jsonb),
    'certificate', (select jsonb_build_object('key', c.certificate_key, 'issuedDate', c.issued_date, 'validUntil', c.valid_until)
      from public.training_certificates c join public.training_assignments a on a.id = c.assignment_id
     where a.program_id = p_program_id and a.employee_user_id = auth.uid() and a.status = 'completed'
     order by c.issued_date desc, c.issued_at desc nulls last limit 1));
$function$;

create or replace function private.pocket_card_quiz_start(p_organization_id uuid, p_card_key text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_program_id uuid;
begin
  perform private.pocket_card_quiz_caller(p_organization_id);
  v_program_id := private.pocket_card_quiz_program(p_organization_id, p_card_key);
  if exists (select 1 from public.training_programs p where p.id = v_program_id and p.status = 'cancelled') then
    raise exception 'POCKET_QUIZ_NOT_AVAILABLE';
  end if;
  return jsonb_build_object(
    'programKey', (select p.program_key from public.training_programs p where p.id = v_program_id),
    'passScore', (select coalesce(p.pass_score, 75) from public.training_programs p where p.id = v_program_id),
    'questions', (select jsonb_agg(jsonb_build_object('key', q.question_key, 'text', q.text_el, 'textEn', q.text_en,
        'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text_el, 'textEn', o.text_en) order by random())
                      from private.pocket_card_quiz_options o where o.question_key = q.question_key)) order by random())
      from private.pocket_card_quiz_questions q where q.card_key = p_card_key)
  ) || private.pocket_card_quiz_history(v_program_id);
end
$function$;

create or replace function private.pocket_card_quiz_submit(p_organization_id uuid, p_card_key text, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_program public.training_programs%rowtype;
  v_employee public.employees%rowtype;
  v_now timestamptz := now();
  v_today date := (now() at time zone 'Europe/Athens')::date;
  v_total integer;
  v_answered integer;
  v_correct integer;
  v_score integer;
  v_passed boolean;
  v_id uuid;
  v_key text;
  v_certificate text;
begin
  perform private.pocket_card_quiz_caller(p_organization_id);
  select * into v_program from public.training_programs p where p.id = private.pocket_card_quiz_program(p_organization_id, p_card_key);
  if v_program.status = 'cancelled' then raise exception 'POCKET_QUIZ_NOT_AVAILABLE'; end if;
  if jsonb_typeof(coalesce(p_answers, 'null'::jsonb)) <> 'object' then raise exception 'POCKET_QUIZ_INCOMPLETE' using errcode = '22023'; end if;

  -- Κάθε ερώτηση με μία από τις δικές της επιλογές.
  select count(*), count(o.id), count(o.id) filter (where o.correct) into v_total, v_answered, v_correct
    from private.pocket_card_quiz_questions q
    left join private.pocket_card_quiz_options o on o.question_key = q.question_key
      and o.id::text = p_answers ->> q.question_key
   where q.card_key = p_card_key;
  if v_total = 0 or v_answered < v_total then raise exception 'POCKET_QUIZ_INCOMPLETE' using errcode = '22023'; end if;
  v_score := round(100.0 * v_correct / v_total);
  v_passed := v_score >= coalesce(v_program.pass_score, 75);

  select * into v_employee from public.employees e
   where e.organization_id = p_organization_id and e.user_id = auth.uid()
   order by e.updated_at desc limit 1;

  v_key := 'PC-' || upper(p_card_key) || '-' || to_char(v_now at time zone 'Europe/Athens', 'YYYYMMDDHH24MISS') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  insert into public.training_assignments(organization_id, assignment_key, program_id, employee_id, employee_code, employee_name, department_name,
    department_id, employee_user_id, account_linked, manual_entry, assigned_date, status, assessment_submitted_at, assessment_review_status,
    score, competent, completed_date, completion_confirmed_at, created_by, updated_by)
  values (p_organization_id, v_key, v_program.id, v_employee.id, v_employee.employee_code,
    nullif(btrim(coalesce(v_employee.last_name, '') || ' ' || coalesce(v_employee.first_name, '')), ''), v_employee.department_name,
    v_employee.department_id, auth.uid(), true, false, v_today, 'completed', v_now, 'not_required',
    v_score, v_passed, v_today, v_now, auth.uid(), auth.uid())
  returning id into v_id;

  insert into public.training_assessment_answers(organization_id, assignment_id, question_key, answer_kind, answer_text, awarded_points, created_by, updated_by)
  select p_organization_id, v_id, q.question_key, 'text', o.text_el, case when o.correct then 1 else 0 end, auth.uid(), auth.uid()
    from private.pocket_card_quiz_questions q
    join private.pocket_card_quiz_options o on o.question_key = q.question_key and o.id::text = p_answers ->> q.question_key
   where q.card_key = p_card_key;

  if v_passed then
    v_certificate := private.training_issue_certificate(v_id, v_now);
    update public.training_certificates c set issuer = 'Νοσηλευτική Διεύθυνση' where c.assignment_id = v_id;
  end if;

  return jsonb_build_object('score', v_score, 'passed', v_passed, 'correct', v_correct, 'total', v_total,
    'results', (select jsonb_object_agg(q.question_key, coalesce(o.correct, false))
                  from private.pocket_card_quiz_questions q
                  left join private.pocket_card_quiz_options o on o.question_key = q.question_key and o.id::text = p_answers ->> q.question_key
                 where q.card_key = p_card_key)
  ) || private.pocket_card_quiz_history(v_program.id);
end
$function$;

create or replace function public.pocket_card_quiz_start(p_organization_id uuid, p_card_key text)
returns jsonb
language sql
security invoker
set search_path to ''
as $function$
  select private.pocket_card_quiz_start(p_organization_id, p_card_key)
$function$;

create or replace function public.pocket_card_quiz_submit(p_organization_id uuid, p_card_key text, p_answers jsonb)
returns jsonb
language sql
security invoker
set search_path to ''
as $function$
  select private.pocket_card_quiz_submit(p_organization_id, p_card_key, p_answers)
$function$;

grant execute on function public.pocket_card_quiz_start(uuid, text) to authenticated;
grant execute on function public.pocket_card_quiz_submit(uuid, text, jsonb) to authenticated;
