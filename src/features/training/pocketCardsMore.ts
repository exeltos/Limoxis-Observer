// The pocket cards the hospital did not have in print (owner, 06/12/2026): resuscitation, emergencies, communication
// and infection prevention. Written in our own words from the guidelines named on each card, never copied from their
// diagrams; every number was checked against the source. They stay a draft until the Nursing Directorate approves.
//   Resuscitation: ERC / Resuscitation Council UK Guidelines 2025 (adult BLS, adult ALS, post-resuscitation care,
//   paediatric life support, newborn resuscitation). Anaphylaxis: Resuscitation Council UK 2021. Sepsis: Surviving
//   Sepsis Campaign Hour-1 bundle (2018). Hand hygiene: WHO «My 5 moments». Isolation and PPE: CDC 2007 isolation
//   guideline and its PPE sequence.
import type { PocketCard, PocketText } from './pocketCards'

const t = (el: string, en: string): PocketText => ({ el, en })
const DRAFT = { issuer: t('Νοσηλευτική Διεύθυνση', 'Nursing Directorate'), version: '1', draft: true } as const
const ERC = t('ERC / Resuscitation Council UK, Οδηγίες 2025', 'ERC / Resuscitation Council UK, Guidelines 2025')
const CALL_TEAM = t('Φωνάξτε βοήθεια και καλέστε την ομάδα αναζωογόνησης στο εσωτερικό τηλέφωνο του νοσοκομείου· ζητήστε απινιδωτή.', 'Shout for help and call the resuscitation team on the hospital’s internal number; ask for a defibrillator.')

export const MORE_POCKET_CARDS: PocketCard[] = [
  {
    key: 'bls-adult', group: 'resus', audience: 'adult', ...DRAFT, source: ERC,
    title: t('BLS ενηλίκων', 'Adult BLS'), subtitle: t('Βασική υποστήριξη της ζωής μέσα στο νοσοκομείο', 'Basic life support in hospital'),
    lists: [{ title: t('Βήματα', 'Steps'), ordered: true, items: [
      t('Ασφάλεια: βεβαιωθείτε ότι ο χώρος είναι ασφαλής για εσάς και τον ασθενή.', 'Safety: make sure the area is safe for you and the patient.'),
      t('Ανταπόκριση: αγγίξτε τους ώμους και ρωτήστε δυνατά «Είστε καλά;».', 'Response: touch the shoulders and ask loudly “Are you all right?”.'),
      t('Δεν ανταποκρίνεται και δεν αναπνέει φυσιολογικά (αργή, κοπιώδης ή αγωνιώδης αναπνοή): θεωρήστε ανακοπή.', 'Unresponsive and not breathing normally (slow, laboured or agonal breathing): assume cardiac arrest.'),
      CALL_TEAM,
      t('Ξεκινήστε αμέσως θωρακικές συμπιέσεις, 30 συμπιέσεις : 2 εμφυσήσεις.', 'Start chest compressions at once, 30 compressions : 2 breaths.'),
      t('Μόλις φτάσει ο απινιδωτής, κολλήστε τα ηλεκτρόδια χωρίς να σταματήσετε τις συμπιέσεις και ακολουθήστε τις οδηγίες του.', 'As soon as the defibrillator arrives, attach the pads without stopping compressions and follow its prompts.'),
      t('Συνεχίστε μέχρι να αναλάβει η ομάδα ή ο ασθενής να δείξει σημεία ζωής.', 'Continue until the team takes over or the patient shows signs of life.'),
    ] }],
    tables: [{ title: t('Ποιοτικές συμπιέσεις', 'High-quality compressions'), columns: [t('Τι', 'What'), t('Πώς', 'How')], rows: [
      ['Θέση|Position', 'Κάτω μισό του στέρνου («στο κέντρο του θώρακα»)|Lower half of the sternum (“centre of the chest”)'],
      ['Βάθος|Depth', 'Τουλάχιστον 5 cm, όχι πάνω από 6 cm|At least 5 cm, not more than 6 cm'],
      ['Ρυθμός|Rate', '100–120 / λεπτό|100–120 / min'],
      ['Επαναφορά|Recoil', 'Ο θώρακας επανέρχεται πλήρως· μη στηρίζεστε πάνω του|Let the chest recoil fully; do not lean on it'],
      ['Αναλογία|Ratio', '30 : 2 (χωρίς εμφυσήσεις: συνεχείς συμπιέσεις)|30 : 2 (without breaths: continuous compressions)'],
      ['Εναλλαγή|Swap', 'Αλλάζει άτομο κάθε 2 λεπτά, με ελάχιστη διακοπή|Change compressor every 2 minutes, with minimal pause'],
      ['Στο κρεβάτι|In bed', 'Ξεκινήστε στο κρεβάτι, μη μεταφέρετε στο πάτωμα· πιέστε βαθύτερα αν το στρώμα είναι μαλακό|Start in bed, do not move to the floor; compress deeper on a soft mattress'],
    ] }],
  },
  {
    key: 'als-adult', group: 'resus', audience: 'adult', ...DRAFT, source: ERC, tablesFirst: true,
    title: t('ALS ενηλίκων', 'Adult ALS'), subtitle: t('Εξειδικευμένη υποστήριξη της ζωής: ρυθμοί, φάρμακα, αιτίες', 'Advanced life support: rhythms, drugs, causes'),
    tables: [
      { title: t('Ανά ρυθμό', 'By rhythm'), columns: [t('', ''), t('Απινιδώσιμος: κοιλιακή μαρμαρυγή / άσφυγμη κοιλιακή ταχυκαρδία', 'Shockable: VF / pulseless VT'), t('Μη απινιδώσιμος: ασυστολία / άσφυγμη ηλεκτρική δραστηριότητα', 'Non-shockable: asystole / PEA')], rows: [
        ['Απινίδωση|Shock', '1 απινίδωση και αμέσως ΚΑΡΠΑ 2 λεπτά|1 shock, then CPR for 2 min at once', 'Όχι· ΚΑΡΠΑ 2 λεπτά|No; CPR for 2 min'],
        ['Αδρεναλίνη 1 mg IV/IO|Adrenaline 1 mg IV/IO', 'Μετά την 3η απινίδωση, μετά κάθε 3–5 λεπτά|After the 3rd shock, then every 3–5 min', 'Το συντομότερο, μετά κάθε 3–5 λεπτά|As soon as possible, then every 3–5 min'],
        ['Αμιωδαρόνη IV|Amiodarone IV', '300 mg μετά την 3η απινίδωση· 150 mg μετά την 5η|300 mg after the 3rd shock; 150 mg after the 5th', '—'],
        ['ή Λιδοκαΐνη IV|or Lidocaine IV', '100 mg μετά την 3η· 50 mg μετά την 5η|100 mg after the 3rd; 50 mg after the 5th', '—'],
        ['Έλεγχος ρυθμού|Rhythm check', 'Κάθε 2 λεπτά|Every 2 min', 'Κάθε 2 λεπτά|Every 2 min'],
      ] },
      { title: t('Αναστρέψιμες αιτίες (4 Η – 4 Τ)', 'Reversible causes (4 Hs – 4 Ts)'), columns: [t('Η', 'H'), t('Τ', 'T')], rows: [
        ['Υποξία|Hypoxia', 'Θρόμβωση (στεφανιαία ή πνευμονική)|Thrombosis (coronary or pulmonary)'],
        ['Υποογκαιμία|Hypovolaemia', 'Πνευμοθώρακας υπό τάση|Tension pneumothorax'],
        ['Υπο- / υπερκαλιαιμία, μεταβολικές|Hypo- / hyperkalaemia, metabolic', 'Επιπωματισμός καρδιάς|Cardiac tamponade'],
        ['Υποθερμία / υπερθερμία|Hypothermia / hyperthermia', 'Τοξίνες|Toxins'],
      ] },
    ],
    lists: [
      { title: t('Κατά τη ΚΑΡΠΑ', 'During CPR'), items: [
        t('Ποιοτικές συμπιέσεις· διακοπή κάτω από 5 δευτερόλεπτα για την απινίδωση.', 'High-quality compressions; under 5 seconds’ pause for a shock.'),
        t('Οξυγόνο και σταδιακή διαχείριση αεραγωγού· με τραχειοσωλήνα ή υπεργλωττιδική συσκευή 10 αναπνοές/λεπτό χωρίς διακοπή συμπιέσεων.', 'Oxygen and a stepwise airway; with a tracheal tube or supraglottic airway 10 breaths/min without pausing compressions.'),
        t('Καπνογραφία κυματομορφής· φλεβική ή ενδοοστική πρόσβαση.', 'Waveform capnography; IV or IO access.'),
      ] },
      { title: t('Μετά την επάνοδο της κυκλοφορίας', 'After return of circulation'), items: [
        t('SpO₂ 94–98%, φυσιολογικό CO₂.', 'SpO₂ 94–98%, normal CO₂.'),
        t('Συστολική ΑΠ > 100 mmHg ή μέση ΑΠ > 60–65 mmHg.', 'Systolic BP > 100 mmHg or mean BP > 60–65 mmHg.'),
        t('Ηλεκτροκαρδιογράφημα 12 απαγωγών· αποφυγή πυρετού (≤ 37,5 °C) αν παραμένει σε κώμα.', '12-lead ECG; prevent fever (≤ 37.5 °C) if still comatose.'),
      ] },
    ],
  },
  {
    key: 'defibrillation', group: 'resus', audience: 'all', ...DRAFT, source: ERC,
    title: t('Απινίδωση', 'Defibrillation'), subtitle: t('Ασφαλής απινίδωση, ηλεκτρόδια, ενέργεια, συγχρονισμένη ανάταξη', 'Safe shocks, pads, energy, synchronised cardioversion'),
    lists: [{ title: t('Ασφαλής απινίδωση', 'Safe shock'), ordered: true, items: [
      t('Συνεχίστε τις συμπιέσεις όσο κολλάτε τα ηλεκτρόδια και όσο φορτίζει ο απινιδωτής.', 'Keep compressing while the pads go on and the defibrillator charges.'),
      t('Οξυγόνο μακριά από το στήθος· κανείς δεν ακουμπά τον ασθενή ή το κρεβάτι: «Όλοι μακριά».', 'Oxygen away from the chest; nobody touches the patient or the bed: “Stand clear”.'),
      t('Απινίδωση με διακοπή των συμπιέσεων κάτω από 5 δευτερόλεπτα.', 'Shock with under 5 seconds’ pause in compressions.'),
      t('Αμέσως συμπιέσεις για 2 λεπτά, χωρίς έλεγχο σφυγμού.', 'Compressions at once for 2 minutes, no pulse check.'),
    ] }],
    tables: [
      { title: t('Ηλεκτρόδια και ενέργεια', 'Pads and energy'), columns: [t('Τι', 'What'), t('Πώς', 'How')], rows: [
        ['Θέση|Position', 'Ένα κάτω από τη δεξιά κλείδα, δεξιά του στέρνου· το άλλο ακριβώς κάτω από την αριστερή μασχάλη, στη μέση μασχαλιαία γραμμή|One below the right clavicle, right of the sternum; the other just below the left armpit, mid-axillary line'],
        ['Βηματοδότης / απινιδωτής εμφυτευμένος|Pacemaker / ICD', 'Ηλεκτρόδιο πάνω από 8 cm μακριά από τη συσκευή|Pad more than 8 cm from the device'],
        ['Ανθεκτική μαρμαρυγή|Refractory VF', 'Μετά από 3 αποτυχημένες απινιδώσεις: νέα ηλεκτρόδια σε πρόσθια-οπίσθια θέση|After 3 failed shocks: fresh pads in the antero-posterior position'],
        ['Ενέργεια ενηλίκων|Adult energy', 'Διφασικός: η 1η τουλάχιστον 150 J (παλμικός διφασικός 130–150 J)· αύξηση στις επόμενες· αν δεν τη γνωρίζετε, η μέγιστη|Biphasic: first at least 150 J (pulsed biphasic 130–150 J); increase for the next; if unsure, the highest'],
        ['Ενέργεια παιδιών|Child energy', '4 J/kg (όχι πάνω από τη δόση ενηλίκων)|4 J/kg (not above the adult dose)'],
      ] },
      { title: t('Συγχρονισμένη ανάταξη (ασθενής με σφυγμό, ασταθής)', 'Synchronised cardioversion (unstable, with a pulse)'), columns: [t('Ρυθμός', 'Rhythm'), t('1η απινίδωση', 'First shock')], rows: [
        ['Κολπική μαρμαρυγή|Atrial fibrillation', 'Μέγιστη ενέργεια|Maximum energy'],
        ['Κολπικός πτερυγισμός, υπερκοιλιακή ταχυκαρδία|Atrial flutter, SVT', '70–120 J, μετά σταδιακή αύξηση|70–120 J, then stepwise increase'],
        ['Κοιλιακή ταχυκαρδία με σφυγμό|VT with a pulse', '120–150 J, μετά σταδιακή αύξηση|120–150 J, then stepwise increase'],
      ] },
    ],
    notes: [t('Ο ασθενής που έχει συνείδηση χρειάζεται καταστολή πριν από τη συγχρονισμένη ανάταξη. Ημερήσιος έλεγχος απινιδωτή: ένδειξη αυτοελέγχου και μπαταρίας, ηλεκτρόδια ενηλίκων και παιδικά σφραγισμένα και σε ισχύ, ξυριστική, ψαλίδι, γάντια, καταγραφή στο έντυπο.', 'A conscious patient needs sedation before synchronised cardioversion. Daily defibrillator check: self-test and battery indicator, adult and child pads sealed and in date, razor, scissors, gloves, record on the log.')],
  },
  {
    key: 'paediatric-ls', group: 'resus', audience: 'paediatric', ...DRAFT, source: ERC,
    title: t('Αναζωογόνηση παίδων', 'Paediatric life support'), subtitle: t('Βασική και εξειδικευμένη υποστήριξη: συμπιέσεις και δόσεις ανά κιλό', 'Basic and advanced support: compressions and doses per kilo'),
    lists: [{ title: t('Βήματα', 'Steps'), ordered: true, items: [
      t('Ανταπόκριση· φωνάξτε βοήθεια και καλέστε την ομάδα αναζωογόνησης.', 'Response; shout for help and call the resuscitation team.'),
      t('Άνοιγμα αεραγωγού και έλεγχος αναπνοής.', 'Open the airway and check breathing.'),
      t('5 αρχικές εμφυσήσεις.', '5 initial rescue breaths.'),
      t('Συμπιέσεις 15 : 2 (αν δεν έχετε εκπαίδευση στα παιδιά: 30 : 2).', 'Compressions 15 : 2 (without paediatric training: 30 : 2).'),
      t('Απινιδωτής και φάρμακα κατά τον πίνακα.', 'Defibrillator and drugs as in the table.'),
    ] }],
    tables: [
      { title: t('Συμπιέσεις', 'Compressions'), columns: [t('Τι', 'What'), t('Πώς', 'How')], rows: [
        ['Θέση|Position', 'Κάτω μισό του στέρνου σε όλες τις ηλικίες|Lower half of the sternum at every age'],
        ['Βρέφη|Infants', 'Δύο αντίχειρες με περίσφιξη του θώρακα|Two thumbs, hands encircling the chest'],
        ['Παιδιά > 1 έτους|Children > 1 year', 'Με το ένα ή με τα δύο χέρια|One or two hands'],
        ['Βάθος|Depth', 'Τουλάχιστον 1/3 του θώρακα· έφηβοι 5–6 cm· ποτέ πάνω από 6 cm|At least 1/3 of the chest; adolescents 5–6 cm; never more than 6 cm'],
        ['Ρυθμός|Rate', '100–120 / λεπτό|100–120 / min'],
      ] },
      { title: t('Δόσεις', 'Doses'), columns: [t('Τι', 'What'), t('Δόση', 'Dose'), t('Πότε', 'When')], rows: [
        ['Αδρεναλίνη IV/IO|Adrenaline IV/IO', '10 mcg/kg (μέγ. 1 mg)|10 mcg/kg (max 1 mg)', 'Μη απινιδώσιμος: το συντομότερο. Απινιδώσιμος: μετά την 3η και την 5η απινίδωση. Μετά κάθε 3–5 λεπτά|Non-shockable: as soon as possible. Shockable: after the 3rd and 5th shock. Then every 3–5 min'],
        ['Απινίδωση|Shock', '4 J/kg|4 J/kg', 'Ανθεκτική (πάνω από 5 απινιδώσεις): σταδιακά έως 8 J/kg (μέγ. 360 J)|Refractory (more than 5 shocks): stepwise up to 8 J/kg (max 360 J)'],
        ['Αμιωδαρόνη IV/IO|Amiodarone IV/IO', '5 mg/kg (μέγ. 300 mg)|5 mg/kg (max 300 mg)', 'Μετά την 3η απινίδωση· 2η δόση 5 mg/kg (μέγ. 150 mg) μετά την 5η|After the 3rd shock; 2nd dose 5 mg/kg (max 150 mg) after the 5th'],
        ['ή Λιδοκαΐνη IV|or Lidocaine IV', '1 mg/kg|1 mg/kg', 'Αντί της αμιωδαρόνης|Instead of amiodarone'],
      ] },
    ],
    notes: [t('Μετά την επάνοδο: SpO₂ 94–98% με το χαμηλότερο δυνατό οξυγόνο.', 'After return of circulation: SpO₂ 94–98% with the least oxygen possible.')],
  },
  {
    key: 'nls', group: 'resus', audience: 'maternity', ...DRAFT, source: ERC,
    title: t('Αναζωογόνηση νεογνών', 'Newborn resuscitation'), subtitle: t('Στήριξη της μετάβασης και αναζωογόνηση στη γέννηση', 'Support of transition and resuscitation at birth'),
    lists: [{ title: t('Βήματα', 'Steps'), ordered: true, items: [
      t('Ζεστασιά: στεγνώστε, σκούφος, ζεστές πετσέτες· κάτω από 32 εβδομάδες σε πλαστική σακούλα χωρίς στέγνωμα.', 'Warmth: dry, hat, warm towels; under 32 weeks in a plastic bag without drying.'),
      t('Καθυστερημένη απολίνωση ομφαλίου τουλάχιστον 60 δευτερόλεπτα, αν δεν χρειάζεται άμεση υποστήριξη.', 'Delay cord clamping at least 60 seconds if no immediate support is needed.'),
      t('Εκτίμηση τόνου, αναπνοής και καρδιακής συχνότητας (ΚΣ).', 'Assess tone, breathing and heart rate (HR).'),
      t('Δεν αναπνέει κανονικά ή ΚΣ < 100: άνοιγμα αεραγωγού και 5 εμφυσήσεις διάτασης 2–3 δευτ. (≥ 32 εβδ. 30 cmH₂O, < 32 εβδ. 25 cmH₂O).', 'Not breathing well or HR < 100: open the airway and give 5 inflation breaths of 2–3 s (≥ 32 wk 30 cmH₂O, < 32 wk 25 cmH₂O).'),
      t('Αερισμός 30 / λεπτό· επανεκτίμηση ΚΣ κάθε 30 δευτερόλεπτα.', 'Ventilate at 30 / min; reassess HR every 30 seconds.'),
      t('ΚΣ < 60 μετά από 30 δευτ. αποτελεσματικού αερισμού: συμπιέσεις 3 : 1 με δύο αντίχειρες, οξυγόνο 100%, ζητήστε έμπειρη βοήθεια.', 'HR < 60 after 30 s of effective ventilation: compressions 3 : 1 with two thumbs, 100% oxygen, call experienced help.'),
    ] }],
    tables: [
      { title: t('Οξυγόνο και SpO₂ (δεξί χέρι)', 'Oxygen and SpO₂ (right hand)'), columns: [t('Πότε', 'When'), t('Τιμή', 'Value')], rows: [
        ['Έναρξη ≥ 32 εβδ.|Start ≥ 32 wk', '21% O₂'], ['Έναρξη < 32 εβδ.|Start < 32 wk', '≥ 30% O₂'],
        ['3 λεπτά|3 min', '70–75%'], ['5 λεπτά|5 min', '80–85%'], ['10 λεπτά|10 min', '85–95%'],
        ['Πάνω από 95%|Above 95%', 'Μειώστε το οξυγόνο|Reduce oxygen'],
      ] },
      { title: t('Φάρμακα (ΚΣ < 60 παρά αερισμό και συμπιέσεις)', 'Drugs (HR < 60 despite ventilation and compressions)'), columns: [t('Τι', 'What'), t('Δόση', 'Dose')], rows: [
        ['Αδρεναλίνη IV/IO|Adrenaline IV/IO', '20 mcg/kg (0,2 ml/kg του 1:10.000), κάθε 4 λεπτά|20 mcg/kg (0.2 ml/kg of 1:10,000), every 4 min'],
        ['Αδρεναλίνη ενδοτραχειακά|Adrenaline intratracheal', '100 mcg/kg (1 ml/kg του 1:10.000)|100 mcg/kg (1 ml/kg of 1:10,000)'],
        ['Γλυκόζη (αν χαμηλό σάκχαρο)|Glucose (if low)', '200 mg/kg (2 ml/kg γλυκόζης 10%)|200 mg/kg (2 ml/kg glucose 10%)'],
        ['Όγκος|Volume', '10 ml/kg αίμα O Rh αρνητικό ή ισότονο κρυσταλλοειδές|10 ml/kg O Rh-negative blood or isotonic crystalloid'],
      ] },
    ],
  },
  {
    key: 'anaphylaxis', group: 'emergency', audience: 'all', ...DRAFT, source: t('Resuscitation Council UK, Αναφυλαξία 2021', 'Resuscitation Council UK, Anaphylaxis 2021'),
    title: t('Αναφυλαξία', 'Anaphylaxis'), subtitle: t('Αναγνώριση και ενδομυϊκή αδρεναλίνη', 'Recognition and intramuscular adrenaline'),
    warning: t('Αιφνίδιο πρόβλημα αεραγωγού, αναπνοής ή κυκλοφορίας, συνήθως με δερματικά (κνίδωση): δώστε αδρεναλίνη ενδομυϊκά χωρίς καθυστέρηση.', 'Sudden airway, breathing or circulation problem, usually with skin changes (rash): give IM adrenaline without delay.'),
    lists: [{ title: t('Βήματα', 'Steps'), ordered: true, items: [
      CALL_TEAM,
      t('Αφαιρέστε την αιτία αν γίνεται (π.χ. σταματήστε την έγχυση).', 'Remove the trigger if possible (e.g. stop the infusion).'),
      t('Ύπτια θέση, με ή χωρίς ανύψωση των ποδιών· καθιστή αν δυσκολεύεται να αναπνεύσει· έγκυος σε αριστερή πλάγια.', 'Lie flat, with or without legs raised; sitting if breathing is hard; pregnant on the left side.'),
      t('Αδρεναλίνη ενδομυϊκά, στην πρόσθια-έξω πλευρά του μέσου τρίτου του μηρού.', 'IM adrenaline into the anterolateral middle third of the thigh.'),
      t('Οξυγόνο υψηλής ροής, παρακολούθηση SpO₂, ΗΚΓ, ΑΠ.', 'High-flow oxygen, monitor SpO₂, ECG, BP.'),
      t('Χωρίς βελτίωση: νέα δόση μετά από 5 λεπτά και ενδοφλέβια υγρά (ενήλικες 500–1000 ml, παιδιά 10 ml/kg κρυσταλλοειδές).', 'No better: repeat after 5 minutes and give IV fluid (adults 500–1000 ml, children 10 ml/kg crystalloid).'),
      t('Χωρίς βελτίωση μετά από 2 δόσεις: ανθεκτική αναφυλαξία, η ομάδα αναλαμβάνει.', 'No better after 2 doses: refractory anaphylaxis, the team takes over.'),
    ] }],
    tables: [{ title: t('Αδρεναλίνη 1 mg/ml (1:1000) ενδομυϊκά', 'Adrenaline 1 mg/ml (1:1000) IM'), columns: [t('Ηλικία', 'Age'), t('Δόση', 'Dose')], rows: [
      ['Ενήλικες και παιδιά > 12 ετών|Adults and children > 12 years', '500 mcg (0,5 ml)|500 mcg (0.5 ml)'],
      ['Παιδιά 6–12 ετών|Children 6–12 years', '300 mcg (0,3 ml)|300 mcg (0.3 ml)'],
      ['6 μηνών – 6 ετών|6 months – 6 years', '150 mcg (0,15 ml)|150 mcg (0.15 ml)'],
      ['Κάτω από 6 μηνών|Under 6 months', '100–150 mcg (0,1–0,15 ml)|100–150 mcg (0.1–0.15 ml)'],
    ] }],
    notes: [t('Οι δόσεις είναι μόνο για ενδομυϊκή χορήγηση. Ενδοφλέβια αδρεναλίνη μόνο από έμπειρο ιατρό.', 'These doses are for IM injection only. IV adrenaline only by an experienced doctor.')],
  },
  {
    key: 'sepsis', group: 'emergency', audience: 'adult', ...DRAFT, source: t('Surviving Sepsis Campaign, δέσμη της 1ης ώρας', 'Surviving Sepsis Campaign, Hour-1 bundle'),
    title: t('Σήψη: η πρώτη ώρα', 'Sepsis: the first hour'), subtitle: t('Πότε να σκεφτείτε σήψη και τι γίνεται μέσα σε μία ώρα', 'When to think sepsis and what happens within one hour'),
    warning: t('Σκεφτείτε σήψη σε πιθανή λοίμωξη με NEWS2 ≥ 5 (ή 3 σε μία παράμετρο) ή qSOFA ≥ 2: αναπνοές ≥ 22, μεταβολή συνείδησης, συστολική ΑΠ ≤ 100.', 'Think sepsis with possible infection and NEWS2 ≥ 5 (or 3 in one parameter) or qSOFA ≥ 2: breaths ≥ 22, altered mentation, systolic BP ≤ 100.'),
    lists: [{ title: t('Μέσα σε 1 ώρα από την αναγνώριση', 'Within 1 hour of recognition'), ordered: true, items: [
      t('Γαλακτικό· επανάληψη αν είναι πάνω από 2 mmol/L.', 'Lactate; repeat if above 2 mmol/L.'),
      t('Αιμοκαλλιέργειες πριν από το αντιβιοτικό.', 'Blood cultures before the antibiotic.'),
      t('Αντιβιοτικό ευρέος φάσματος.', 'Broad-spectrum antibiotic.'),
      t('Κρυσταλλοειδή 30 ml/kg αν υπάρχει υπόταση ή γαλακτικό ≥ 4 mmol/L.', 'Crystalloid 30 ml/kg for hypotension or lactate ≥ 4 mmol/L.'),
      t('Αγγειοσυσπαστικά αν η υπόταση επιμένει κατά ή μετά τα υγρά, με στόχο μέση ΑΠ ≥ 65 mmHg.', 'Vasopressors if hypotension persists during or after fluids, aiming for mean BP ≥ 65 mmHg.'),
    ] }],
    notes: [t('Στην εφαρμογή: το «Πρωτόκολλο σήψης» ξεκινά από το επεισόδιο επιτήρησης του ασθενή και μετρά την ώρα.', 'In the platform: the “Sepsis protocol” starts from the patient’s surveillance episode and keeps the time.')],
  },
  {
    key: 'isbar', group: 'emergency', audience: 'all', ...DRAFT, source: t('Εργαλείο δομημένης επικοινωνίας ISBAR', 'ISBAR structured communication tool'),
    title: t('Δομημένη ενημέρωση (ISBAR)', 'Structured handover (ISBAR)'), subtitle: t('Όταν καλείτε ιατρό ή παραδίδετε ασθενή', 'When you call a doctor or hand over a patient'),
    tables: [{ columns: [t('Βήμα', 'Step'), t('Τι λέτε', 'What you say')], rows: [
      ['I · Ταυτοποίηση|I · Identify', 'Ποιος είστε, από ποιο τμήμα, για ποιον ασθενή (όνομα, θάλαμος, κλίνη)|Who you are, which department, which patient (name, room, bed)'],
      ['S · Κατάσταση|S · Situation', 'Τι συμβαίνει τώρα και γιατί καλείτε· ζωτικά σημεία και NEWS2|What is happening now and why you call; vital signs and NEWS2'],
      ['B · Ιστορικό|B · Background', 'Διάγνωση εισαγωγής, σχετικό ιστορικό, φάρμακα, αλλεργίες, πρόσφατες αλλαγές|Admission diagnosis, relevant history, medicines, allergies, recent changes'],
      ['A · Εκτίμηση|A · Assessment', 'Τι πιστεύετε ότι συμβαίνει και πόσο ανησυχείτε|What you think is happening and how worried you are'],
      ['R · Αίτημα|R · Recommendation', 'Τι χρειάζεστε και πότε (π.χ. «να δείτε τον ασθενή μέσα σε 15 λεπτά»)· επαναλάβετε τις οδηγίες που πήρατε|What you need and when (e.g. “see the patient within 15 minutes”); read back the instructions you got'],
    ] }],
    notes: [t('Καταγράψτε την ώρα της κλήσης, ποιον ενημερώσατε και τι οδηγίες δόθηκαν.', 'Record the time of the call, whom you informed and what instructions were given.')],
  },
  {
    key: 'hand-hygiene', group: 'ipc', audience: 'all', ...DRAFT, source: t('ΠΟΥ, «Οι 5 στιγμές για την υγιεινή των χεριών»', 'WHO, “My 5 moments for hand hygiene”'),
    title: t('Οι 5 στιγμές υγιεινής χεριών', 'The 5 moments of hand hygiene'), subtitle: t('Πότε και πώς', 'When and how'),
    lists: [{ title: t('Πότε', 'When'), ordered: true, items: [
      t('Πριν αγγίξετε τον ασθενή.', 'Before touching a patient.'),
      t('Πριν από καθαρή ή άσηπτη διαδικασία.', 'Before a clean or aseptic procedure.'),
      t('Μετά από κίνδυνο έκθεσης σε βιολογικά υγρά.', 'After a risk of body-fluid exposure.'),
      t('Μετά την επαφή με τον ασθενή.', 'After touching a patient.'),
      t('Μετά την επαφή με το περιβάλλον του ασθενή.', 'After touching the patient’s surroundings.'),
    ] }],
    tables: [{ title: t('Πώς', 'How'), columns: [t('Τι', 'What'), t('Πότε / διάρκεια', 'When / how long')], rows: [
      ['Αλκοολούχο αντισηπτικό|Alcohol hand rub', 'Η πρώτη επιλογή· 20–30 δευτερόλεπτα|First choice; 20–30 seconds'],
      ['Νερό και σαπούνι|Soap and water', 'Χέρια εμφανώς λερωμένα, C. difficile, νοροϊός· 40–60 δευτερόλεπτα|Visibly soiled hands, C. difficile, norovirus; 40–60 seconds'],
      ['Γάντια|Gloves', 'Δεν αντικαθιστούν την υγιεινή χεριών· υγιεινή πριν και μετά|Do not replace hand hygiene; clean hands before and after'],
      ['Χέρια|Hands', 'Κοντά νύχια, χωρίς τεχνητά νύχια, δαχτυλίδια ή ρολόι|Short nails, no artificial nails, rings or watch'],
    ] }],
  },
  {
    key: 'isolation', group: 'ipc', audience: 'all', ...DRAFT, source: t('CDC, Οδηγία απομόνωσης 2007', 'CDC, Isolation guideline 2007'),
    title: t('Προφυλάξεις απομόνωσης', 'Isolation precautions'), subtitle: t('Πέρα από τις βασικές προφυλάξεις, που ισχύουν για όλους', 'On top of standard precautions, which apply to everyone'),
    tables: [{ columns: [t('Προφύλαξη', 'Precaution'), t('Μέσα ατομικής προστασίας', 'Protective equipment'), t('Θάλαμος', 'Room'), t('Παραδείγματα', 'Examples')], rows: [
      ['Επαφής|Contact', 'Γάντια και ποδιά σε κάθε επαφή με τον ασθενή ή το περιβάλλον του|Gloves and gown for any contact with the patient or their surroundings', 'Μονόκλινος ή κοινός με ίδιο μικρόβιο· δικός του εξοπλισμός (στηθοσκόπιο, πιεσόμετρο)|Single room or shared with the same organism; own equipment (stethoscope, BP cuff)', 'MRSA, VRE, KPC / CRE, Acinetobacter, C. difficile (νερό και σαπούνι), νοροϊός, ψώρα|MRSA, VRE, KPC / CRE, Acinetobacter, C. difficile (soap and water), norovirus, scabies'],
      ['Σταγονιδίων|Droplet', 'Χειρουργική μάσκα κατά την είσοδο στον θάλαμο|Surgical mask on entering the room', 'Μονόκλινος ή απόσταση πάνω από 1 m με κουρτίνα· ο ασθενής φορά μάσκα στη μεταφορά|Single room or more than 1 m apart with a curtain; the patient wears a mask when moved', 'Γρίπη, μηνιγγιτιδόκοκκος (τις πρώτες 24 ώρες θεραπείας), κοκκύτης, παρωτίτιδα, ερυθρά|Influenza, meningococcus (first 24 hours of treatment), pertussis, mumps, rubella'],
      ['Αερογενής|Airborne', 'Μάσκα FFP2 / FFP3 με έλεγχο εφαρμογής|FFP2 / FFP3 respirator with a fit check', 'Θάλαμος αρνητικής πίεσης, πόρτα κλειστή· μεταφορά μόνο αν χρειάζεται, ο ασθενής με χειρουργική μάσκα|Negative-pressure room, door shut; move only if needed, the patient in a surgical mask', 'Πνευμονική φυματίωση, ιλαρά, ανεμευλογιά και διάσπαρτος έρπης ζωστήρας (και επαφής)|Pulmonary TB, measles, chickenpox and disseminated zoster (and contact)'],
    ] }],
    notes: [t('Στην εφαρμογή: η απομόνωση του ασθενή φαίνεται στην καρτέλα του και στη λίστα ασθενών του τμήματος.', 'In the platform: the patient’s isolation shows on their record and in the department’s patient list.')],
  },
  {
    key: 'ppe', group: 'ipc', audience: 'all', ...DRAFT, source: t('CDC, σειρά ένδυσης και αφαίρεσης ΜΑΠ', 'CDC, PPE donning and doffing sequence'),
    title: t('Ένδυση και αφαίρεση ΜΑΠ', 'Putting on and taking off PPE'), subtitle: t('Η σειρά που προστατεύει από τη μόλυνση', 'The order that protects you from contamination'),
    lists: [
      { title: t('Ένδυση (έξω από τον θάλαμο)', 'Putting on (outside the room)'), ordered: true, items: [
        t('Υγιεινή χεριών.', 'Hand hygiene.'),
        t('Ποδιά ή μπλούζα.', 'Gown or apron.'),
        t('Μάσκα ή μάσκα FFP2 / FFP3, με έλεγχο εφαρμογής.', 'Mask or FFP2 / FFP3 respirator, with a fit check.'),
        t('Γυαλιά ή προσωπίδα.', 'Goggles or face shield.'),
        t('Γάντια, πάνω από τις μανσέτες της μπλούζας.', 'Gloves, over the gown cuffs.'),
      ] },
      { title: t('Αφαίρεση', 'Taking off'), ordered: true, items: [
        t('Γάντια (το εξωτερικό τους είναι μολυσμένο).', 'Gloves (their outside is contaminated).'),
        t('Γυαλιά ή προσωπίδα, από το πίσω μέρος.', 'Goggles or face shield, from the back.'),
        t('Ποδιά ή μπλούζα, τυλίγοντάς την προς τα μέσα.', 'Gown or apron, rolling it inside out.'),
        t('Μάσκα, από τα κορδόνια· τη μάσκα FFP2 / FFP3 έξω από τον θάλαμο, με την πόρτα κλειστή.', 'Mask, by the ties; the FFP2 / FFP3 respirator outside the room, door shut.'),
        t('Υγιεινή χεριών αμέσως.', 'Hand hygiene at once.'),
      ] },
    ],
    notes: [t('Αν τα χέρια λερωθούν σε οποιοδήποτε βήμα της αφαίρεσης, υγιεινή χεριών αμέσως και συνεχίστε.', 'If your hands get contaminated at any step of taking off, clean them at once and continue.')],
  },
]
