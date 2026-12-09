import { hospitalToday } from '../../core/dates/hospitalDate'
import { seededRandom } from '../../core/data/demoSeed'
import { isEmptyPreview } from '../../core/preview/emptyPreview'
import type { PocketQuizAttempt, PocketQuizCertificate, PocketQuizResult, PocketQuizStart } from './pocketQuizService'

// The browser-only sample hospital's pocket-card quiz: the same questions as the database catalogue
// (20261231648500_pocket_card_quizzes.sql), scored here in memory. Each question: [Greek, English, options];
// the first option is the correct one and the order is shuffled before it is shown. Never used in production.
type DemoQuestion = [string, string, Array<[string, string]>]
const CATALOGUE: Record<string, DemoQuestion[]> = {
  "ews-adult": [
    ["Αναπνοές 26/λεπτό. Πόσους βαθμούς παίρνει η παράμετρος;", "Respiratory rate 26/min. How many points does it score?", [["3", "3"], ["2", "2"], ["1", "1"], ["0", "0"]]],
    ["Σύνολο EWS 3, χωρίς 3 σε καμία παράμετρο. Τι κάνετε;", "EWS total 3, no parameter scoring 3. What do you do?", [["Ζωτικά σημεία τουλάχιστον ανά 4–6 ώρες και ενημέρωση του Υπεύθυνου Νοσηλευτή", "Vital signs at least every 4–6 hours and inform the nurse in charge"], ["Ζωτικά σημεία ανά 12 ώρες, καμία άλλη ενέργεια", "Vital signs every 12 hours, nothing else"], ["Ζωτικά σημεία ανά 1 ώρα και ενημέρωση του ιατρού", "Vital signs every hour and inform the doctor"], ["Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση ιατρού", "Continuous monitoring and call the doctor at once"]]],
    ["Σύνολο EWS 4, αλλά οι αναπνοές βαθμολογούνται με 3. Τι ισχύει;", "EWS total 4, but the respiratory rate scores 3. What applies?", [["Ζωτικά σημεία ανά 1 ώρα και ο Υπεύθυνος Νοσηλευτής ενημερώνει τον ιατρό", "Vital signs every hour and the nurse in charge informs the doctor"], ["Μετρά μόνο το σύνολο: ζωτικά σημεία ανά 4–6 ώρες", "Only the total counts: vital signs every 4–6 hours"], ["Ζωτικά σημεία ανά 12 ώρες", "Vital signs every 12 hours"], ["Καμία αλλαγή μέχρι το σύνολο να φτάσει το 7", "No change until the total reaches 7"]]],
    ["Σύνολο EWS 7. Ποια είναι η κλινική ανταπόκριση;", "EWS total 7. What is the clinical response?", [["Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση του θεράποντος ή εφημερεύοντος ιατρού", "Continuous monitoring and call the attending or on-call doctor at once"], ["Ζωτικά σημεία ανά 1 ώρα", "Vital signs every hour"], ["Ζωτικά σημεία ανά 4–6 ώρες και ενημέρωση του Υπεύθυνου Νοσηλευτή", "Vital signs every 4–6 hours and inform the nurse in charge"], ["Επανεκτίμηση σε 12 ώρες", "Reassess in 12 hours"]]],
  ],
  "pews": [
    ["Τι επισημαίνει η κάρτα PEWS για το σκορ 0;", "What does the PEWS card warn about a score of 0?", [["Ένα παιδί μπορεί να έχει σκορ 0 και να είναι άρρωστο", "A child can score 0 and still be ill"], ["Με σκορ 0 δεν χρειάζονται άλλα ζωτικά σημεία", "With a score of 0 no more vital signs are needed"], ["Το σκορ 0 ισχύει μόνο για βρέφη", "A score of 0 applies to infants only"], ["Σκορ 0 σημαίνει ότι το παιδί μπορεί να πάρει εξιτήριο", "A score of 0 means the child can be discharged"]]],
    ["Παιδί 3 ετών με σφύξεις 155/λεπτό. Πόσους βαθμούς παίρνει;", "A 3-year-old with a heart rate of 155/min. How many points?", [["3", "3"], ["1", "1"], ["0", "0"], ["2", "2"]]],
    ["Το παιδί λαμβάνει οξυγόνο. Πόσους βαθμούς παίρνει η παράμετρος;", "The child is on oxygen. How many points does that score?", [["1", "1"], ["0", "0"], ["2", "2"], ["3", "3"]]],
    ["Σύνολο PEWS 3. Τι κάνετε;", "PEWS total 3. What do you do?", [["Ζωτικά σημεία ανά 1 ώρα (με σύμφωνη γνώμη ιατρού) και ο Υπεύθυνος Νοσηλευτής ενημερώνει τον ιατρό", "Vital signs every hour (with the doctor’s agreement) and the nurse in charge informs the doctor"], ["Ζωτικά σημεία ανά 4–6 ώρες και ενημέρωση του Υπεύθυνου Νοσηλευτή", "Vital signs every 4–6 hours and inform the nurse in charge"], ["Ζωτικά σημεία ανά 12 ώρες", "Vital signs every 12 hours"], ["Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση ιατρού", "Continuous monitoring and call the doctor at once"]]],
  ],
  "mews": [
    ["Έγκυος με θερμοκρασία 38,2 °C. Πόσους βαθμούς παίρνει;", "A pregnant woman with a temperature of 38.2 °C. How many points?", [["3", "3"], ["2", "2"], ["1", "1"], ["0", "0"]]],
    ["Σύνολο MEWS 2. Τι κάνετε;", "MEWS total 2. What do you do?", [["Ζωτικά σημεία και επαναξιολόγηση σε 30 λεπτά, ενημέρωση της Υπεύθυνης Μαίας", "Vital signs and reassessment in 30 minutes, inform the midwife in charge"], ["Ζωτικά σημεία ανά 12 ώρες", "Vital signs every 12 hours"], ["Ζωτικά σημεία ανά 4–6 ώρες", "Vital signs every 4–6 hours"], ["Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση ιατρού", "Continuous monitoring and call the doctor at once"]]],
    ["Διούρηση κάτω από 30 ml/ώρα. Πόσους βαθμούς παίρνει;", "Urine output below 30 ml/h. How many points?", [["2", "2"], ["0", "0"], ["1", "1"], ["3", "3"]]],
    ["Σύνολο MEWS 5 ή περισσότερο. Ποια είναι η ανταπόκριση;", "MEWS total 5 or more. What is the response?", [["Συνεχής παρακολούθηση (monitor) και άμεση ειδοποίηση ιατρού", "Continuous monitoring and call the doctor at once"], ["Επαναξιολόγηση σε 30 λεπτά και ενημέρωση της Υπεύθυνης Μαίας", "Reassess in 30 minutes and inform the midwife in charge"], ["Ζωτικά σημεία ανά 4–6 ώρες", "Vital signs every 4–6 hours"], ["Ζωτικά σημεία ανά 12 ώρες", "Vital signs every 12 hours"]]],
  ],
  "blood-gases": [
    ["pH 7,30 · pCO₂ 50 mmHg · HCO₃⁻ 24 mmol/L. Τι δείχνουν;", "pH 7.30 · pCO₂ 50 mmHg · HCO₃⁻ 24 mmol/L. What do they show?", [["Αναπνευστική οξέωση", "Respiratory acidosis"], ["Μεταβολική οξέωση", "Metabolic acidosis"], ["Αναπνευστική αλκάλωση", "Respiratory alkalosis"], ["Μεταβολική αλκάλωση", "Metabolic alkalosis"]]],
    ["pH 7,50 · pCO₂ 40 mmHg · HCO₃⁻ 30 mmol/L. Τι δείχνουν;", "pH 7.50 · pCO₂ 40 mmHg · HCO₃⁻ 30 mmol/L. What do they show?", [["Μεταβολική αλκάλωση", "Metabolic alkalosis"], ["Αναπνευστική αλκάλωση", "Respiratory alkalosis"], ["Αναπνευστική οξέωση", "Respiratory acidosis"], ["Μεταβολική οξέωση", "Metabolic acidosis"]]],
    ["pH 7,31 · pCO₂ 30 mmHg · HCO₃⁻ 16 mmol/L. Τι δείχνουν;", "pH 7.31 · pCO₂ 30 mmHg · HCO₃⁻ 16 mmol/L. What do they show?", [["Μεταβολική οξέωση με αναπνευστική αντιρρόπηση", "Metabolic acidosis with respiratory compensation"], ["Μικτή μεταβολική και αναπνευστική οξέωση", "Mixed metabolic and respiratory acidosis"], ["Αναπνευστική οξέωση με μεταβολική αντιρρόπηση", "Respiratory acidosis with metabolic compensation"], ["Αναπνευστική αλκάλωση", "Respiratory alkalosis"]]],
    ["Ποιο είναι το φυσιολογικό εύρος του pH;", "What is the normal range of pH?", [["7,35–7,45", "7.35–7.45"], ["7,25–7,35", "7.25–7.35"], ["7,45–7,55", "7.45–7.55"], ["7,30–7,50", "7.30–7.50"]]],
  ],
  "bls-adult": [
    ["Πόσο βάθος έχουν οι θωρακικές συμπιέσεις σε ενήλικα;", "How deep are chest compressions in an adult?", [["Τουλάχιστον 5 cm, όχι πάνω από 6 cm", "At least 5 cm, not more than 6 cm"], ["3–4 cm", "3–4 cm"], ["6–8 cm", "6–8 cm"], ["Όσο πιο βαθιά γίνεται", "As deep as possible"]]],
    ["Με ποιον ρυθμό γίνονται οι συμπιέσεις;", "At what rate are compressions given?", [["100–120 / λεπτό", "100–120 / min"], ["60–80 / λεπτό", "60–80 / min"], ["80–100 / λεπτό", "80–100 / min"], ["120–150 / λεπτό", "120–150 / min"]]],
    ["Ποια είναι η αναλογία συμπιέσεων και εμφυσήσεων σε ενήλικα;", "What is the compression-to-breath ratio in an adult?", [["30 : 2", "30 : 2"], ["15 : 2", "15 : 2"], ["5 : 1", "5 : 1"], ["3 : 1", "3 : 1"]]],
    ["Ο ασθενής δεν ανταποκρίνεται και αναπνέει αργά και αγωνιωδώς. Τι κάνετε;", "The patient is unresponsive with slow, agonal breathing. What do you do?", [["Θεωρείτε ανακοπή, καλείτε την ομάδα και ξεκινάτε συμπιέσεις", "Assume cardiac arrest, call the team and start compressions"], ["Πλάγια θέση ασφαλείας και αναμονή", "Recovery position and wait"], ["Ψηλαφάτε σφυγμό για 1 λεπτό πριν κάνετε οτιδήποτε", "Feel for a pulse for 1 minute before doing anything"], ["Περιμένετε τον ιατρό πριν ξεκινήσετε", "Wait for the doctor before starting"]]],
  ],
  "als-adult": [
    ["Σε απινιδώσιμο ρυθμό, πότε δίνεται η αδρεναλίνη 1 mg;", "In a shockable rhythm, when is adrenaline 1 mg given?", [["Μετά την 3η απινίδωση, μετά κάθε 3–5 λεπτά", "After the 3rd shock, then every 3–5 minutes"], ["Πριν από την 1η απινίδωση", "Before the 1st shock"], ["Μετά την 1η απινίδωση", "After the 1st shock"], ["Μόνο αν αποτύχουν 5 απινιδώσεις", "Only if 5 shocks fail"]]],
    ["Ασυστολία. Πότε δίνεται η αδρεναλίνη 1 mg IV/IO;", "Asystole. When is adrenaline 1 mg IV/IO given?", [["Το συντομότερο δυνατό", "As soon as possible"], ["Μετά την 3η απινίδωση", "After the 3rd shock"], ["Μετά από 10 λεπτά ΚΑΡΠΑ", "After 10 minutes of CPR"], ["Δεν δίνεται αδρεναλίνη", "No adrenaline is given"]]],
    ["Πώς δίνεται η αμιωδαρόνη σε κοιλιακή μαρμαρυγή;", "How is amiodarone given in VF?", [["300 mg μετά την 3η απινίδωση και 150 mg μετά την 5η", "300 mg after the 3rd shock and 150 mg after the 5th"], ["150 mg μετά την 1η απινίδωση", "150 mg after the 1st shock"], ["300 mg πριν από την 1η απινίδωση", "300 mg before the 1st shock"], ["1 mg κάθε 3–5 λεπτά", "1 mg every 3–5 minutes"]]],
    ["Ποιο είναι αναστρέψιμη αιτία ανακοπής (4 Η – 4 Τ);", "Which is a reversible cause of cardiac arrest (4 Hs – 4 Ts)?", [["Πνευμοθώρακας υπό τάση", "Tension pneumothorax"], ["Αρτηριακή υπέρταση", "Hypertension"], ["Κολπική μαρμαρυγή με σφυγμό", "Atrial fibrillation with a pulse"], ["Χρόνια αναιμία", "Chronic anaemia"]]],
  ],
  "defibrillation": [
    ["Ποια είναι η 1η ενέργεια απινίδωσης ενηλίκου με διφασικό απινιδωτή;", "What is the first adult shock energy with a biphasic defibrillator?", [["Τουλάχιστον 150 J", "At least 150 J"], ["50 J", "50 J"], ["70 J", "70 J"], ["100 J", "100 J"]]],
    ["Πού μπαίνει το πλάγιο ηλεκτρόδιο;", "Where does the lateral pad go?", [["Ακριβώς κάτω από την αριστερή μασχάλη, στη μέση μασχαλιαία γραμμή", "Just below the left armpit, in the mid-axillary line"], ["Πάνω στο στέρνο", "On the sternum"], ["Κάτω από την αριστερή κλείδα", "Below the left clavicle"], ["Στον αριστερό ώμο", "On the left shoulder"]]],
    ["Τι κάνετε αμέσως μετά την απινίδωση;", "What do you do straight after the shock?", [["Συμπιέσεις για 2 λεπτά, χωρίς έλεγχο σφυγμού", "Compressions for 2 minutes, no pulse check"], ["Έλεγχο σφυγμού για 10 δευτερόλεπτα", "Check the pulse for 10 seconds"], ["Νέα ανάλυση ρυθμού", "Analyse the rhythm again"], ["Αναμονή 1 λεπτού", "Wait 1 minute"]]],
    ["Ο ασθενής έχει εμφυτευμένο βηματοδότη. Πού μπαίνει το ηλεκτρόδιο;", "The patient has a pacemaker. Where does the pad go?", [["Πάνω από 8 cm μακριά από τη συσκευή", "More than 8 cm from the device"], ["Πάνω στη συσκευή", "On the device"], ["2 cm από τη συσκευή", "2 cm from the device"], ["Δεν γίνεται απινίδωση", "No shock is given"]]],
  ],
  "paediatric-ls": [
    ["Πόσες αρχικές εμφυσήσεις δίνονται στο παιδί;", "How many initial rescue breaths does a child get?", [["5", "5"], ["2", "2"], ["1", "1"], ["10", "10"]]],
    ["Ποια αναλογία χρησιμοποιεί ο εκπαιδευμένος στην αναζωογόνηση παίδων;", "What ratio does someone trained in paediatric life support use?", [["15 : 2", "15 : 2"], ["30 : 2", "30 : 2"], ["3 : 1", "3 : 1"], ["5 : 1", "5 : 1"]]],
    ["Ποια είναι η δόση αδρεναλίνης IV/IO στο παιδί;", "What is the IV/IO adrenaline dose in a child?", [["10 mcg/kg (μέγιστο 1 mg)", "10 mcg/kg (max 1 mg)"], ["1 mg/kg", "1 mg/kg"], ["100 mcg/kg", "100 mcg/kg"], ["1 mg σε κάθε ηλικία", "1 mg at any age"]]],
    ["Με ποια ενέργεια γίνεται η απινίδωση στο παιδί;", "What energy is used to defibrillate a child?", [["4 J/kg", "4 J/kg"], ["0,5 J/kg", "0.5 J/kg"], ["10 J/kg", "10 J/kg"], ["150 J σε κάθε ηλικία", "150 J at any age"]]],
  ],
  "nls": [
    ["Πώς δίνονται οι εμφυσήσεις διάτασης στο νεογνό;", "How are inflation breaths given to a newborn?", [["5 εμφυσήσεις διάρκειας 2–3 δευτερολέπτων", "5 breaths of 2–3 seconds each"], ["2 εμφυσήσεις του 1 δευτερολέπτου", "2 breaths of 1 second"], ["10 εμφυσήσεις του 1 δευτερολέπτου", "10 breaths of 1 second"], ["3 εμφυσήσεις των 5 δευτερολέπτων", "3 breaths of 5 seconds"]]],
    ["Πότε ξεκινούν οι θωρακικές συμπιέσεις στο νεογνό;", "When do chest compressions start in a newborn?", [["ΚΣ κάτω από 60 μετά από 30 δευτ. αποτελεσματικού αερισμού", "HR below 60 after 30 s of effective ventilation"], ["ΚΣ κάτω από 100 αμέσως μετά τη γέννηση", "HR below 100 straight after birth"], ["ΚΣ κάτω από 80 πριν από τον αερισμό", "HR below 80 before ventilation"], ["Μόνο αν το νεογνό είναι κυανό", "Only if the newborn is blue"]]],
    ["Ποια αναλογία συμπιέσεων και αερισμού χρησιμοποιείται στο νεογνό;", "What compression-to-ventilation ratio is used in a newborn?", [["3 : 1, με οξυγόνο 100%", "3 : 1, with 100% oxygen"], ["15 : 2", "15 : 2"], ["30 : 2", "30 : 2"], ["5 : 1", "5 : 1"]]],
    ["Ποιος είναι ο αποδεκτός κορεσμός (δεξί χέρι) στα 5 λεπτά ζωής;", "What is the acceptable saturation (right hand) at 5 minutes of age?", [["80–85%", "80–85%"], ["60–65%", "60–65%"], ["95–100%", "95–100%"], ["70–75%", "70–75%"]]],
  ],
  "anaphylaxis": [
    ["Ποια είναι η δόση αδρεναλίνης στην αναφυλαξία ενηλίκου;", "What is the adrenaline dose in adult anaphylaxis?", [["500 mcg (0,5 ml του 1 mg/ml) ενδομυϊκά", "500 mcg (0.5 ml of 1 mg/ml) IM"], ["1 mg ενδοφλέβια", "1 mg IV"], ["100 mcg υποδόρια", "100 mcg subcutaneously"], ["50 mcg ενδοφλέβια από τον νοσηλευτή", "50 mcg IV by the nurse"]]],
    ["Παιδί 8 ετών με αναφυλαξία. Πόση αδρεναλίνη ενδομυϊκά;", "An 8-year-old with anaphylaxis. How much IM adrenaline?", [["300 mcg (0,3 ml)", "300 mcg (0.3 ml)"], ["500 mcg (0,5 ml)", "500 mcg (0.5 ml)"], ["150 mcg (0,15 ml)", "150 mcg (0.15 ml)"], ["100 mcg (0,1 ml)", "100 mcg (0.1 ml)"]]],
    ["Πού γίνεται η ενδομυϊκή ένεση αδρεναλίνης;", "Where is the IM adrenaline injected?", [["Στην πρόσθια-έξω πλευρά του μέσου τρίτου του μηρού", "Into the anterolateral middle third of the thigh"], ["Στον δελτοειδή", "Into the deltoid"], ["Στον γλουτό", "Into the buttock"], ["Υποδόρια στην κοιλιά", "Subcutaneously in the abdomen"]]],
    ["Δεν υπάρχει βελτίωση μετά την 1η δόση. Τι κάνετε;", "No improvement after the 1st dose. What do you do?", [["Νέα δόση μετά από 5 λεπτά και ενδοφλέβια υγρά", "Repeat after 5 minutes and give IV fluid"], ["Περιμένετε 30 λεπτά", "Wait 30 minutes"], ["Δίνετε μόνο αντιισταμινικό", "Give an antihistamine only"], ["Δίνετε τη διπλή δόση ενδοφλέβια", "Give double the dose IV"]]],
  ],
  "sepsis": [
    ["Τι γίνεται πριν από το αντιβιοτικό στη σήψη;", "What is done before the antibiotic in sepsis?", [["Αιμοκαλλιέργειες", "Blood cultures"], ["Αξονική τομογραφία", "A CT scan"], ["Αναμονή για το αποτέλεσμα του γαλακτικού", "Waiting for the lactate result"], ["Καλλιέργεια ούρων 24ώρου", "24-hour urine culture"]]],
    ["Πόσα υγρά δίνονται σε υπόταση ή γαλακτικό ≥ 4 mmol/L;", "How much fluid is given for hypotension or lactate ≥ 4 mmol/L?", [["30 ml/kg κρυσταλλοειδή", "30 ml/kg crystalloid"], ["10 ml/kg κρυσταλλοειδή", "10 ml/kg crystalloid"], ["500 ml σε όλους", "500 ml for everyone"], ["1 L κολλοειδή", "1 L colloid"]]],
    ["Ποια είναι τα κριτήρια του qSOFA;", "What are the qSOFA criteria?", [["Αναπνοές ≥ 22, μεταβολή συνείδησης, συστολική ΑΠ ≤ 100", "Breaths ≥ 22, altered mentation, systolic BP ≤ 100"], ["Πυρετός > 38 °C, σφύξεις > 90, λευκά > 12.000", "Fever > 38 °C, pulse > 90, white cells > 12,000"], ["Γαλακτικό > 2, κρεατινίνη > 2, αιμοπετάλια < 100.000", "Lactate > 2, creatinine > 2, platelets < 100,000"], ["SpO₂ < 90%, θερμοκρασία < 36 °C, διούρηση < 30 ml/ώρα", "SpO₂ < 90%, temperature < 36 °C, urine < 30 ml/h"]]],
    ["Ποιος είναι ο στόχος της μέσης ΑΠ με τα αγγειοσυσπαστικά;", "What is the mean BP target with vasopressors?", [["≥ 65 mmHg", "≥ 65 mmHg"], ["≥ 50 mmHg", "≥ 50 mmHg"], ["≥ 90 mmHg", "≥ 90 mmHg"], ["≥ 110 mmHg", "≥ 110 mmHg"]]],
  ],
  "isbar": [
    ["Τι λέτε στο «S · Κατάσταση»;", "What do you say under “S · Situation”?", [["Τι συμβαίνει τώρα και γιατί καλείτε, με τα ζωτικά σημεία και το NEWS2", "What is happening now and why you call, with vital signs and NEWS2"], ["Τη διάγνωση εισαγωγής και τα φάρμακα", "The admission diagnosis and the medicines"], ["Τι χρειάζεστε από τον ιατρό", "What you need from the doctor"], ["Το όνομά σας και το τμήμα", "Your name and department"]]],
    ["Πού αναφέρετε διάγνωση εισαγωγής, φάρμακα και αλλεργίες;", "Where do you give the admission diagnosis, medicines and allergies?", [["B · Ιστορικό", "B · Background"], ["S · Κατάσταση", "S · Situation"], ["A · Εκτίμηση", "A · Assessment"], ["R · Αίτημα", "R · Recommendation"]]],
    ["Τι κάνετε στο «R · Αίτημα»;", "What do you do under “R · Recommendation”?", [["Λέτε τι χρειάζεστε και πότε και επαναλαμβάνετε τις οδηγίες που πήρατε", "Say what you need and when, and read back the instructions you got"], ["Λέτε ποιος είστε", "Say who you are"], ["Διαβάζετε τα ζωτικά σημεία", "Read out the vital signs"], ["Λέτε τη διάγνωση εισαγωγής", "Give the admission diagnosis"]]],
    ["Τι καταγράφετε μετά την κλήση;", "What do you record after the call?", [["Την ώρα, ποιον ενημερώσατε και ποιες οδηγίες δόθηκαν", "The time, whom you informed and what instructions were given"], ["Τίποτα, αν οι οδηγίες δόθηκαν προφορικά", "Nothing, if the instructions were given verbally"], ["Μόνο το NEWS2", "Only the NEWS2"], ["Μόνο το όνομα του ιατρού", "Only the doctor’s name"]]],
  ],
  "hand-hygiene": [
    ["Ποια είναι μία από τις 5 στιγμές υγιεινής χεριών;", "Which is one of the 5 moments of hand hygiene?", [["Μετά την επαφή με το περιβάλλον του ασθενή", "After touching the patient’s surroundings"], ["Μόνο όταν τα χέρια είναι εμφανώς λερωμένα", "Only when hands are visibly soiled"], ["Μόνο στην αρχή της βάρδιας", "Only at the start of the shift"], ["Μόνο πριν από το φαγητό", "Only before eating"]]],
    ["Πόση ώρα κρατά η αντισηψία με αλκοολούχο διάλυμα;", "How long does an alcohol hand rub take?", [["20–30 δευτερόλεπτα", "20–30 seconds"], ["5 δευτερόλεπτα", "5 seconds"], ["10 δευτερόλεπτα", "10 seconds"], ["2 λεπτά", "2 minutes"]]],
    ["Πότε προτιμάτε νερό και σαπούνι αντί για αλκοολούχο;", "When do you use soap and water instead of alcohol rub?", [["Χέρια εμφανώς λερωμένα, C. difficile ή νοροϊός", "Visibly soiled hands, C. difficile or norovirus"], ["Πριν από κάθε επαφή με ασθενή", "Before every patient contact"], ["Μόνο σε ασθενή με MRSA", "Only for a patient with MRSA"], ["Ποτέ", "Never"]]],
    ["Τι ισχύει για τα γάντια;", "What is true about gloves?", [["Δεν αντικαθιστούν την υγιεινή χεριών", "They do not replace hand hygiene"], ["Με γάντια δεν χρειάζεται υγιεινή χεριών", "With gloves no hand hygiene is needed"], ["Αλλάζουν μόνο στο τέλος της βάρδιας", "They are changed only at the end of the shift"], ["Αντισηψία πάνω στα γάντια αντί για αλλαγή", "Rub alcohol on the gloves instead of changing them"]]],
  ],
  "isolation": [
    ["Ασθενής με πνευμονική φυματίωση. Ποιες προφυλάξεις;", "A patient with pulmonary TB. Which precautions?", [["Αερογενείς: μάσκα FFP2/FFP3 και θάλαμος αρνητικής πίεσης", "Airborne: FFP2/FFP3 respirator and a negative-pressure room"], ["Σταγονιδίων: χειρουργική μάσκα", "Droplet: surgical mask"], ["Επαφής: γάντια και ποδιά", "Contact: gloves and gown"], ["Μόνο βασικές προφυλάξεις", "Standard precautions only"]]],
    ["Ασθενής με KPC. Ποιες προφυλάξεις;", "A patient with KPC. Which precautions?", [["Επαφής: γάντια και ποδιά σε κάθε επαφή", "Contact: gloves and gown for any contact"], ["Αερογενείς", "Airborne"], ["Σταγονιδίων", "Droplet"], ["Καμία, αρκεί η υγιεινή χεριών", "None, hand hygiene is enough"]]],
    ["Ασθενής με γρίπη. Ποιες προφυλάξεις;", "A patient with influenza. Which precautions?", [["Σταγονιδίων: χειρουργική μάσκα κατά την είσοδο στον θάλαμο", "Droplet: surgical mask on entering the room"], ["Αερογενείς: FFP3 και αρνητική πίεση", "Airborne: FFP3 and negative pressure"], ["Μόνο γάντια", "Gloves only"], ["Καμία", "None"]]],
    ["Ασθενής με C. difficile. Πώς γίνεται η υγιεινή χεριών;", "A patient with C. difficile. How is hand hygiene done?", [["Με νερό και σαπούνι", "With soap and water"], ["Μόνο με αλκοολούχο διάλυμα", "With alcohol rub only"], ["Αρκούν τα γάντια", "Gloves are enough"], ["Δεν χρειάζεται", "It is not needed"]]],
  ],
  "ppe": [
    ["Τι φοράτε τελευταίο;", "What do you put on last?", [["Γάντια", "Gloves"], ["Ποδιά ή μπλούζα", "Gown or apron"], ["Μάσκα", "Mask"], ["Γυαλιά ή προσωπίδα", "Goggles or face shield"]]],
    ["Τι αφαιρείτε πρώτο;", "What do you take off first?", [["Γάντια", "Gloves"], ["Μάσκα", "Mask"], ["Ποδιά ή μπλούζα", "Gown or apron"], ["Γυαλιά ή προσωπίδα", "Goggles or face shield"]]],
    ["Πού αφαιρείτε τη μάσκα FFP2/FFP3;", "Where do you take off the FFP2/FFP3 respirator?", [["Έξω από τον θάλαμο, με την πόρτα κλειστή", "Outside the room, with the door shut"], ["Μέσα στον θάλαμο, δίπλα στον ασθενή", "In the room, beside the patient"], ["Στον σταθμό νοσηλευτών", "At the nurses’ station"], ["Μόνο στο τέλος της βάρδιας", "Only at the end of the shift"]]],
    ["Τα χέρια λερώθηκαν κατά την αφαίρεση. Τι κάνετε;", "Your hands got contaminated while taking off. What do you do?", [["Υγιεινή χεριών αμέσως και συνεχίζετε", "Clean your hands at once and continue"], ["Συνεχίζετε και πλένετε στο τέλος", "Continue and wash at the end"], ["Φοράτε νέα γάντια από πάνω", "Put new gloves on top"], ["Σκουπίζετε τα χέρια στην ποδιά", "Wipe your hands on the gown"]]],
  ],
}

const PASS_SCORE = 75
const dayOffset = (offset: number) => { const date = new Date(`${hospitalToday()}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10) }
const yearLater = (day: string) => `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`

interface DemoCardState { attempts: PocketQuizAttempt[], certificate: PocketQuizCertificate | null }
// Seeded history: a few cards already passed (one certificate close to expiry), one failed then passed.
const SEEDED: Array<[string, number[]]> = [['hand-hygiene', [-40]], ['ppe', [-120]], ['isolation', [-75, -74]], ['bls-adult', [-350]], ['sepsis', [-9]]]
let state: Record<string, DemoCardState> | null = null
function demoState() {
  if (state) return state
  state = {}
  for (const [cardKey, days] of isEmptyPreview() ? [] : SEEDED) {
    const attempts = days.map((offset, index): PocketQuizAttempt => {
      const day = dayOffset(offset)
      const score = cardKey === 'sepsis' || (cardKey === 'isolation' && index === 0) ? 50 : index === days.length - 1 && cardKey !== 'ppe' ? 100 : 75
      return { key: `demo-${cardKey}-${index + 1}`, date: day, submittedAt: `${day}T09:${String(10 + index * 7).padStart(2, '0')}:00.000Z`, score, passed: score >= PASS_SCORE }
    }).reverse()
    const passed = attempts.find(attempt => attempt.passed)
    state[cardKey] = { attempts, certificate: passed?.date ? { key: `demo-cert-${cardKey}`, issuedDate: passed.date, validUntil: yearLater(passed.date) } : null }
  }
  return state
}
const cardState = (cardKey: string) => { const all = demoState(); return all[cardKey] || (all[cardKey] = { attempts: [], certificate: null }) }

export function startDemoPocketQuiz(cardKey: string): PocketQuizStart {
  const questions = CATALOGUE[cardKey]
  if (!questions) throw new Error('POCKET_QUIZ_NOT_AVAILABLE')
  const current = cardState(cardKey)
  const random = seededRandom(`pocket-quiz|${cardKey}|${current.attempts.length}`)
  const shuffle = <T,>(items: T[]) => items.map(item => ({ item, order: random() })).sort((a, b) => a.order - b.order).map(entry => entry.item)
  return {
    programKey: `demo-pocket-${cardKey}`, passScore: PASS_SCORE, attempts: [...current.attempts], certificate: current.certificate,
    questions: shuffle(questions.map(([text, textEn, options], index) => ({
      key: `${cardKey}-q${index + 1}`, text, textEn,
      options: shuffle(options.map(([optionText, optionTextEn], position) => ({ id: `${cardKey}-q${index + 1}-o${position + 1}`, text: optionText, textEn: optionTextEn })))
    })))
  }
}

export function submitDemoPocketQuiz(cardKey: string, answers: Record<string, string>): PocketQuizResult {
  const questions = CATALOGUE[cardKey]
  if (!questions) throw new Error('POCKET_QUIZ_NOT_AVAILABLE')
  const keys = questions.map((_, index) => `${cardKey}-q${index + 1}`)
  if (keys.some(key => !answers[key])) throw new Error('POCKET_QUIZ_INCOMPLETE')
  const results = Object.fromEntries(keys.map(key => [key, answers[key] === `${key}-o1`]))
  const correct = Object.values(results).filter(Boolean).length
  const score = Math.round(correct / keys.length * 100)
  const passed = score >= PASS_SCORE
  const current = cardState(cardKey)
  const day = hospitalToday()
  current.attempts = [{ key: `demo-${cardKey}-${current.attempts.length + 1}`, date: day, submittedAt: new Date().toISOString(), score, passed }, ...current.attempts]
  if (passed) current.certificate = { key: `demo-cert-${cardKey}`, issuedDate: day, validUntil: yearLater(day) }
  return { score, passed, correct, total: keys.length, results, attempts: [...current.attempts], certificate: current.certificate }
}
