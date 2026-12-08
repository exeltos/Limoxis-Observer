import type { HelpExtra } from './helpTypes'

export const helpExtras: Record<string, HelpExtra>={
 '/':{
  checks:{el:['Ελέγξτε αν οι επείγουσες εκκρεμότητες έχουν ανοίξει.','Επιβεβαιώστε ότι οι ειδοποιήσεις που διαβάσατε δεν μετρούν πια στις αδιάβαστες.'],en:['Confirm that urgent pending items have been opened.','Check that notifications you read are removed from the unread badge.']},
  tip:{el:'Χρησιμοποιήστε την Αρχική ως σημείο εκκίνησης, όχι ως δεύτερο μητρώο. Η πραγματική εργασία ολοκληρώνεται στις αντίστοιχες ενότητες.',en:'Use Home as a starting point, not as a second registry. Complete the actual work in the underlying modules.'},
  related:['/surveillance','/controls','/training']
 },
 '/my-department':{
  checks:{el:['Ελέγξτε ότι εργάζεστε στο σωστό τμήμα/εύρος.','Μην ολοκληρώνετε εργασία που έχει ανατεθεί σε άλλο εύρος.'],en:['Confirm that you are working in the correct department/scope.','Do not complete work assigned to another scope.']},
  tip:{el:'Η τμηματική εικόνα πρέπει να απαντά «τι χρειάζεται να κάνουμε τώρα;» χωρίς να εκθέτει πληροφορίες άλλων τμημάτων.',en:'The department view should answer “what do we need to do now?” without exposing information from other departments.'},
  related:['/controls','/training','/documents']
 },
 '/registers':{
  checks:{el:['Καταχωρίστε στο σωστό μητρώο του τμήματος.','Γράψτε 0 όταν δεν έγινε καμία πράξη· το κενό σημαίνει «δεν καταγράφηκε».','Πριν από την εισαγωγή από αρχείο, θυμηθείτε ότι οι υπάρχουσες καταχωρίσεις αντικαθίστανται.','Στα μητρώα θεραπείας συμπληρώστε τη «Λήξη θεραπείας» μόλις τελειώσει η θεραπεία.'],en:['Record in the right register of the department.','Write 0 when nothing was done; an empty box means “not recorded”.','Before importing from a file, remember that the existing entries are replaced.','In treatment registers fill in the “Treatment end” as soon as the treatment ends.']},
  tip:{el:'Ένα μητρώο που ενημερώνεται κάθε ημέρα δίνει δείκτες που μπορεί να εμπιστευτεί και το τμήμα και η Ποιότητα.',en:'A register updated every day gives indicators that both the department and Quality can trust.'},
  related:['/my-department','/quality','/indicators']
 },
 '/rosters':{
  checks:{el:['Ορίστε άτομα ανά βάρδια και κανόνες πριν από την αυτόματη δημιουργία.','Καταχωρίστε τις άδειες και τα «Όχι βάρδια (υποχρεωτικό)» πρώτα.','Μη δημοσιεύετε με υποχρεωτικές συγκρούσεις χωρίς λόγο.','Απαντήστε στα αιτήματα που περιμένουν.'],en:['Set people per shift and the rules before making it automatically.','Enter leave and “Not this shift (mandatory)” first.','Do not publish with binding conflicts without a reason.','Answer the requests that are waiting.']},
  tip:{el:'Ό,τι γράφετε με το χέρι μένει: η αυτόματη δημιουργία γεμίζει μόνο τα κενά, άρα μπορείτε να την ξανατρέξετε.',en:'What you enter by hand stays: automatic generation fills only the empty cells, so you can run it again.'},
  related:['/my-department','/employees','/calendar']
 },
 '/calendar':{
  checks:{el:['Ξεκινήστε από τα «Εκπρόθεσμα».','Ελέγξτε τις επόμενες 7 ημέρες.','Ανοίξτε την εγγραφή για να ολοκληρώσετε την εργασία στην ενότητά της.'],en:['Start from “Overdue”.','Check the next 7 days.','Open the record to complete the task in its module.']},
  tip:{el:'Το Ημερολόγιο δείχνει τι πρέπει να γίνει· η εργασία ολοκληρώνεται πάντα στην ενότητα της εγγραφής.',en:'The Calendar shows what has to be done; the work is always completed in the record’s module.'},
  related:['/','/controls','/training']
 },
 '/executive':{
  checks:{el:['Ελέγξτε την περίοδο και τη σύγκριση στον υπότιτλο.','Δείτε το «Δεν υπολογίζεται ακόμη» πριν βγάλετε συμπέρασμα.','Πριν από την αναφορά Δ.Σ. ελέγξτε ότι υπάρχουν οι κλινοημέρες της περιόδου.'],en:['Check the period and the comparison in the subtitle.','Read “Not calculated yet” before drawing a conclusion.','Before the report to the Board, check that the patient-days of the period exist.']},
  tip:{el:'Συγκρίνετε με την ίδια περίοδο πέρσι: οι λοιμώξεις έχουν εποχικότητα.',en:'Compare with the same period last year: infections are seasonal.'},
  related:['/indicators','/quality','/analysis']
 },
 '/analysis':{
  checks:{el:['Ελέγξτε έτος, περίοδο και τμήμα.','Για σύγκριση διαλέξτε την ίδια περίοδο άλλου έτους.','Ελέγξτε ότι υπάρχουν κλινοημέρες για τους δείκτες ανά 1.000 κλινοημέρες.'],en:['Check the year, period and department.','To compare, choose the same period of another year.','Check that patient-days exist for the rates per 1,000 patient-days.']},
  tip:{el:'Ένας αριθμός χωρίς παρονομαστή παραπλανά: διαβάστε πάντα τον δείκτη μαζί με τη βάση του.',en:'A count without a denominator misleads: always read a rate together with its base.'},
  related:['/indicators','/surveillance','/laboratory']
 },
 '/division':{
  checks:{el:['Ελέγξτε ποια τμήματα δεν έχουν δημοσιεύσει βάρδιες για τον επόμενο μήνα.','Δείτε τα αιτήματα που περιμένουν πάνω από 3 ημέρες.','Ελέγξτε τα τμήματα κάτω από τον στόχο εκπαίδευσης.'],en:['Check which departments have not published next month’s roster.','See the requests waiting over 3 days.','Check the departments below the training target.']},
  tip:{el:'Ξεκινήστε από τα «Χρειάζονται προσοχή» της Αρχικής· ο πίνακας είναι για τη σύγκριση των τμημάτων.',en:'Start from “Need attention” on Home; the table is for comparing the departments.'},
  related:['/','/rosters','/registers']
 },
 '/my-profile':{
  checks:{el:['Ελέγξτε τα διοικητικά στοιχεία που εμφανίζονται.','Για λάθος τμήμα ή ιδιότητα ζητήστε διόρθωση από εξουσιοδοτημένο χρήστη.'],en:['Review the administrative details displayed in your record.','For an incorrect department or position, request a correction from an authorized user.']},
  tip:{el:'Η προσωπική καρτέλα δεν δίνει αυτόματα πρόσβαση σε ευαίσθητα δεδομένα υγείας.',en:'Your personal record does not automatically grant access to sensitive health information.'},
  related:['/training','/documents']
 },
 '/patients':{
  checks:{el:['Αναζητήστε πρώτα τον ασθενή για αποφυγή διπλοεγγραφής.','Επιβεβαιώστε τα βασικά στοιχεία πριν ανοίξετε νέα επιτήρηση.'],en:['Search for the patient first to prevent duplicate records.','Verify the core details before starting a new surveillance episode.']},
  tip:{el:'Μία σωστή ταυτοποίηση στην αρχή μειώνει λάθη σε εργαστήριο, επιτήρηση και αναφορές.',en:'Correct identification at the start reduces errors across Laboratory, Surveillance and reporting.'},
  related:['/surveillance','/laboratory']
 },
 '/surveillance':{
  checks:{el:['Ελέγξτε τη χρονογραμμή πριν προσθέσετε νέα πληροφορία.','Επιβεβαιώστε αν υπάρχουν νέα εργαστηριακά αποτελέσματα.','Ελέγξτε αν απαιτείται επανεκτίμηση απομόνωσης ή αγωγής.'],en:['Review the timeline before adding new information.','Check for newly validated laboratory results.','Confirm whether isolation or therapy requires reassessment.']},
  tip:{el:'Κρατήστε το επεισόδιο ενιαίο. Η επανακαταχώριση των ίδιων δεδομένων σε διαφορετικά σημεία μειώνει την ιχνηλασιμότητα.',en:'Keep the episode as one continuous record. Re-entering the same information in multiple places reduces traceability.'},
  related:['/patients','/laboratory','/pharmacy']
 },
 '/laboratory':{
  checks:{el:['Παραλάβετε το δείγμα πριν την καταχώριση αποτελέσματος.','Οριστικοποιήστε AST όπου απαιτείται.','Για κρίσιμο αποτέλεσμα τεκμηριώστε επικοινωνία.'],en:['Receive the sample before recording a result.','Complete AST where required.','For a critical result, document the communication.']},
  tip:{el:'Το Εργαστήριο είναι η πηγή αλήθειας για δείγματα, μικροβιολογία και AST. Μην αντιγράφετε αποτελέσματα χειροκίνητα στην Επιτήρηση.',en:'Laboratory is the source of truth for samples, microbiology and AST. Do not manually duplicate results in Surveillance.'},
  related:['/surveillance','/indicators']
 },
 '/prevention':{
  checks:{el:['Επιβεβαιώστε τμήμα και ημερομηνία καταγραφής.','Χρησιμοποιήστε την κατάλληλη βιβλιοθήκη/έκδοση δέσμης.','Ελέγξτε το αποτέλεσμα πριν την οριστική αποθήκευση.'],en:['Confirm department and record date.','Use the correct library/bundle version.','Review the calculated result before final save.']},
  tip:{el:'Η απλή καταχώριση είναι σημαντικότερη από μια βαριά διαδικασία. Συμπληρώστε μόνο ό,τι χρειάζεται για αξιόπιστο δείκτη και τεκμηρίωση.',en:'Simple recording is more valuable than a heavy workflow. Capture only what is needed for reliable indicators and evidence.'},
  related:['/indicators','/controls','/training']
 },
 '/controls':{
  checks:{el:['Ελέγξτε ότι ο έλεγχος αφορά το δικό σας εύρος.','Συμπληρώστε όλα τα υποχρεωτικά κριτήρια.','Προσθέστε τεκμηρίωση όπου ζητείται πριν την ολοκλήρωση.'],en:['Confirm that the check belongs to your scope.','Complete all mandatory criteria.','Attach required evidence before completing the check.']},
  tip:{el:'Η ολοκλήρωση ενός τμήματος δεν πρέπει να κλείνει τις εκκρεμότητες άλλων τμημάτων.',en:'Completion by one department must not close outstanding work for other departments.'},
  related:['/quality','/my-department']
 },
 '/quality':{
  checks:{el:['Ελέγξτε υπεύθυνο, προθεσμία και κατάσταση κάθε διορθωτικής ενέργειας.','Συνδέστε εύρημα και διορθωτική ενέργεια όπου υπάρχει σχέση.','Τεκμηριώστε την αποτελεσματικότητα πριν το τελικό κλείσιμο.'],en:['Review owner, due date and status for every corrective action.','Link findings to corrective actions where relevant.','Document effectiveness before final closure.']},
  tip:{el:'Σε ελεγχόμενες εγγραφές προτιμάται διόρθωση/αρχειοθέτηση/ακύρωση αντί για φυσική διαγραφή ιστορικού.',en:'For governed records, prefer correction, archiving or voiding rather than physically deleting history.'},
  related:['/controls','/indicators','/documents']
 },
 '/quality/measures':{
  checks:{el:['Ορίστε τον στόχο κάθε δείκτη μητρώου στον «Ορισμό» του μητρώου: Καλύτερα όταν, Στόχος, Όριο.','Συνδέστε κάθε στόχο ποιότητας με μητρώο και δείκτη ώστε να υπολογίζεται μόνος του· χωρίς δική του τιμή παίρνει τον στόχο του δείκτη.','Ελέγξτε μία φορά τον μήνα τους στόχους που «δεν επιτυγχάνονται» και ανοίξτε διορθωτική ενέργεια όπου χρειάζεται.'],en:['Set each register indicator’s target in the register’s «Definition»: Better when, Target, Limit.','Link each quality objective to a register and indicator so it computes itself; without a value of its own it takes the indicator’s target.','Once a month, review the objectives that are «not met» and open a corrective action where needed.']},
  tip:{el:'Ένας στόχος ποιότητας χωρίς σύνδεση χρειάζεται τιμή από τον υπεύθυνο· με σύνδεση ενημερώνεται από τις καταχωρίσεις του μητρώου.',en:'An unlinked quality objective needs a value from its owner; a linked one is updated from the register’s entries.'},
  related:['/quality','/indicators','/registers']
 },
 '/my-department/meetings':{
  checks:{el:['Γράψτε κάθε θέμα χωριστά, με ό,τι συζητήθηκε και το συμπέρασμα.','Καταγράψτε στην «Εκπαίδευση» ό,τι εκπαίδευση προέκυψε, με το ποιοι τη χρειάζονται και έως πότε.','Οριστικοποιήστε το πρακτικό όταν συμφωνήσουν οι συμμετέχοντες.'],en:['Write each topic separately, with what was discussed and the conclusion.','Record under «Training» any training that came up, who needs it and by when.','Finalize the minutes once the participants agree.']},
  tip:{el:'Οι ανοιχτές αποφάσεις μιας συνάντησης μεταφέρονται αυτόματα στην επόμενη του τμήματος.',en:'The open decisions of a meeting are carried into the department’s next one automatically.'},
  related:['/my-department','/training','/registers']
 },
 '/indicators':{
  checks:{el:['Ελέγξτε περίοδο, εύρος και παρονομαστή.','Επιβεβαιώστε την πηγή του αριθμητή και του παρονομαστή.','Χρησιμοποιήστε την ανάλυση σε βάθος πριν ερμηνεύσετε ασυνήθιστη τιμή.'],en:['Check period, scope and denominator.','Verify the numerator and denominator data sources.','Use drill-down before interpreting an unusual value.']},
  tip:{el:'Ένας δείκτης πρέπει να είναι αναπαραγώγιμος: η ίδια πηγή και μέθοδος να δίνουν το ίδιο αποτέλεσμα.',en:'An indicator should be reproducible: the same source and method should produce the same result.'},
  related:['/prevention','/quality','/laboratory']
 },
 '/training':{
  checks:{el:['Ελέγξτε συμμετέχοντες και παρουσίες.','Ολοκληρώστε την αξιολόγηση όπου απαιτείται.','Επιβεβαιώστε ότι το πιστοποιητικό εκδίδεται μόνο μετά την πραγματική ολοκλήρωση.'],en:['Review participants and attendance.','Complete the assessment where required.','Ensure certificates are issued only after actual completion.']},
  tip:{el:'Ο εργαζόμενος πρέπει να βλέπει μόνο τις δικές του αναθέσεις και πιστοποιήσεις, ενώ ο διαχειριστής έχει συνολική εικόνα.',en:'Employees should see only their own assignments and certificates, while administrators have the broader programme view.'},
  related:['/employees','/my-profile']
 },
 '/meetings':{
  checks:{el:['Ελέγξτε απαρτία και συμμετέχοντες.','Καταγράψτε σαφείς αποφάσεις.','Κάθε ενέργεια παρακολούθησης πρέπει να έχει υπεύθυνο και προθεσμία.'],en:['Confirm quorum and participants.','Record clear decisions.','Every follow-up action should have an owner and deadline.']},
  tip:{el:'Το πρακτικό έχει αξία όταν οι αποφάσεις μετατρέπονται σε παρακολουθήσιμες ενέργειες.',en:'Minutes become operationally useful when decisions are converted into trackable actions.'},
  related:['/documents','/quality']
 },
 '/documents':{
  checks:{el:['Ανοίξτε την τρέχουσα δημοσιευμένη έκδοση.','Μην αλλάζετε σιωπηλά δημοσιευμένο περιεχόμενο.','Ελέγξτε εύρος/κοινοποίηση πριν τη δημοσίευση.'],en:['Open the current published version.','Do not silently overwrite published content.','Review scope/sharing before publication.']},
  tip:{el:'Η διαχείριση εγγράφων πρέπει να διαχωρίζει πρόχειρο, δημοσιευμένο και αρχειοθετημένο περιεχόμενο.',en:'Document control should clearly separate draft, published and archived content.'},
  related:['/quality','/meetings','/training']
 },
 '/library':{
  checks:{el:['Ανοίξτε πάντα την πηγή του φορέα για το πλήρες και τρέχον κείμενο.','Ελέγξτε το έτος: μια νεότερη οδηγία μπορεί να αντικαθιστά την παλαιότερη.','Ό,τι προσθέτετε για το νοσοκομείο το βλέπει μόνο το νοσοκομείο σας.'],en:['Always open the publisher page for the full, current text.','Check the year: a newer guideline may replace an older one.','Whatever you add for the hospital is seen only by your hospital.']},
  tip:{el:'Η Βιβλιοθήκη δείχνει τίτλο, πηγή και σύνδεσμο, όχι το κείμενο: η πηγή μένει η αυθεντική εκδοχή.',en:'The Library shows the title, source and link, not the text: the source stays the authoritative version.'},
  related:['/documents','/training','/surveillance']
 },
 '/employees':{
  checks:{el:['Ελέγξτε ότι τμήμα και ιδιότητα προέρχονται από τις κεντρικές βιβλιοθήκες.','Μην καταχωρίζετε ιατρικές σημειώσεις σε διοικητικά πεδία.'],en:['Ensure department and position come from central libraries.','Do not store medical notes in administrative fields.']},
  tip:{el:'Η πρόσβαση του Γραφείου Προσωπικού και η κλινική πρόσβαση Ιατρού Εργασίας πρέπει να παραμένουν διακριτές.',en:'HR Office access and occupational health clinical access should remain clearly separated.'},
  related:['/occupational-health','/training','/my-profile']
 },
 '/kitchen':{
  checks:{el:['Μετρήστε τη θερμοκρασία κάθε ψυχόμενου και κατεψυγμένου προϊόντος στην παραλαβή.','Πάρτε πρώτα την παλαιότερη παρτίδα και ποτέ παρτίδα που έληξε.','Γράψτε διορθωτική ενέργεια για κάθε μέτρηση εκτός ορίων.','Επαληθεύστε την ημέρα πριν κλείσει η βάρδια.','Δοκιμάστε τη διαδικασία ανάκλησης με άσκηση τουλάχιστον μία φορά τον χρόνο.'],en:['Measure the temperature of every chilled and frozen product at receipt.','Use the oldest batch first and never an expired one.','Record a corrective action for every measurement out of limits.','Sign off the day before the shift ends.','Test the recall procedure with a drill at least once a year.']},
  tip:{el:'Το HACCP στηρίζεται στις καταγραφές: μια μέτρηση που δεν γράφτηκε δεν έγινε. Γράψτε την την ώρα που γίνεται, όχι στο τέλος της ημέρας.',en:'HACCP rests on records: a measurement that was not written down was not made. Record it when it happens, not at the end of the day.'},
  related:['/quality','/controls','/documents']
 },
 '/dialysis':{
  checks:{el:['Σημειώστε κάθε συνεδρία την ίδια ημέρα.','Γράψτε νέα προσπέλαση μόλις αλλάξει· η προηγούμενη κλείνει μόνη της.','Ελέγξτε κάθε συμβάν «Προς έλεγχο» μέσα στην εβδομάδα.','Κάντε τη μηνιαία μέτρηση τις 2 πρώτες εργάσιμες του μήνα.'],en:['Mark each session the same day.','Record a new access as soon as it changes; the previous one closes by itself.','Review every “To review” event within the week.','Take the monthly census in the first 2 working days of the month.']},
  tip:{el:'Ο καθετήρας έχει πολύ περισσότερες λοιμώξεις από τη φίστουλα: όσο μικρότερο το ποσοστό με καθετήρα, τόσο λιγότερες λοιμώξεις.',en:'Catheters have far more infections than fistulas: the lower the catheter share, the fewer the infections.'},
  related:['/laboratory','/surveillance','/indicators']
 },
 '/interviews':{
  checks:{el:['Πάρτε τη συναίνεση του υποψηφίου πριν καταχωρίσετε την αίτηση.','Βαθμολογήστε κάθε κριτήριο αμέσως μετά τη συνέντευξη.','Γράψτε αιτιολογία σε κάθε απόρριψη.','Μην καταχωρίζετε στοιχεία υγείας στην αίτηση.','Για αίτηση από tablet δημιουργήστε νέο σύνδεσμο για κάθε υποψήφιο και πάρτε πίσω το tablet όταν καθαρίσει η οθόνη.'],en:['Get the candidate\'s consent before entering the application.','Score every criterion right after the interview.','Write a reason for every rejection.','Do not enter health details in the application.','For a tablet application create a new link for each candidate and take the tablet back once the screen has cleared.']},
  tip:{el:'Οι αιτήσεις είναι προσωπικά δεδομένα: κρατήστε μόνο όσα χρειάζεται η επιλογή και διαγράψτε όσες δεν χρειάζονται πια.',en:'Applications are personal data: keep only what the selection needs and delete those no longer needed.'},
  related:['/employees','/training']
 },
 '/pharmacy':{
  checks:{el:['Ελέγξτε ένδειξη και απαιτούμενη έγκριση.','Επιβεβαιώστε ότι η αγωγή συνδέεται με το σωστό επεισόδιο.','Αποφύγετε διπλή καταχώριση θεραπείας.'],en:['Review indication and required approval.','Confirm therapy is linked to the correct episode.','Avoid duplicate therapy recording.']},
  tip:{el:'Η ορθολογική χρήση αντιμικροβιακών σημαίνει ελεγχόμενη χρήση με τεκμηρίωση, όχι απλώς καταγραφή κατανάλωσης.',en:'Stewardship means controlled, documented use—not only consumption recording.'},
  related:['/surveillance','/indicators']
 },
 '/occupational-health':{
  checks:{el:['Επιβεβαιώστε την ταυτότητα εργαζομένου.','Ελέγξτε δόση, παρτίδα και ημερομηνίες εμβολιασμού.','Προγραμματίστε επανέλεγχο όπου απαιτείται.'],en:['Confirm employee identity.','Review vaccine dose, lot and dates.','Schedule follow-up where required.']},
  tip:{el:'Οι ιατρικές επισκέψεις είναι ευαίσθητες εγγραφές και δεν πρέπει να εμφανίζονται σε διοικητικούς ρόλους.',en:'Clinical visits are sensitive records and should not be exposed to administrative roles.'},
  related:['/employees','/my-profile']
 },
 '/lira':{
  checks:{el:['Διατυπώστε συγκεκριμένη ερώτηση.','Ελέγξτε τα υποκείμενα δεδομένα πριν από κρίσιμη απόφαση.','Μην θεωρείτε τη σύνοψη AI ως αυτόνομη κλινική απόφαση.'],en:['Ask a specific question.','Review the underlying records before a critical decision.','Do not treat an AI summary as an autonomous clinical decision.']},
  tip:{el:'Η LIRA πρέπει να εξηγεί και να κατευθύνει προς την πηγή, όχι να αντικαθιστά την τεκμηριωμένη ανθρώπινη απόφαση.',en:'LIRA should explain and guide users to the source, not replace documented human decision-making.'},
  related:['/surveillance','/quality','/indicators']
 },
 '/management':{
  checks:{el:['Ελέγξτε οργανισμό και εύρος πριν από αλλαγή.','Για βασικό περιεχόμενο χρησιμοποιήστε παράκαμψη/απόκρυψη όπου προβλέπεται.','Επιβεβαιώστε ότι ρόλοι και δικαιώματα συμφωνούν με την πραγματική λειτουργία.'],en:['Verify organization and scope before making a change.','Use override/hide patterns for core content where applicable.','Confirm roles and permissions match the intended operational workflow.']},
  tip:{el:'Οι κεντρικές ρυθμίσεις πρέπει να μειώνουν τις ασυνέπειες στην εφαρμογή, όχι να δημιουργούν διαφορετικούς κανόνες ανά οθόνη.',en:'Central configuration should reduce inconsistency across the application, not create different rules for each screen.'},
  related:['/employees','/documents','/indicators']
 }
}
