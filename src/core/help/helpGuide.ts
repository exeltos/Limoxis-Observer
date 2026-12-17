// Setup and user guide: ONE source for the in-app "Getting started" help.
// Every text is a {el,en} pair so the two languages cannot drift.
// Module and add-on names/contents come from core/organization/operatingProfile.js at render time.
// Ένα κείμενο στις δύο γλώσσες.
export interface Bilingual {
  el: string
  en: string
}
const l = (el: string, en: string): Bilingual => ({ el, en })

export const guideContent = {
  title: l('Limoxis Observer — Οδηγός εγκατάστασης και χρήσης', 'Limoxis Observer — Setup and user guide'),
  subtitle: l('Από την πρώτη ημέρα μέχρι την καθημερινή λειτουργία', 'From day one to everyday operation'),

  intro: {
    purpose: l(
      'Το Limoxis Observer οργανώνει σε ένα περιβάλλον την καθημερινή εργασία πρόληψης και ελέγχου λοιμώξεων ενός νοσοκομείου: ασθενείς, εργαστήριο, επιτήρηση, πρόληψη, έλεγχοι, ποιότητα, εκπαίδευση, επιτροπές και έγγραφα. Κάθε νοσοκομείο χρησιμοποιεί μόνο τις ενότητες που του έχουν δοθεί και κάθε χρήστης βλέπει μόνο όσα επιτρέπει ο ρόλος του.',
      'Limoxis Observer brings a hospital’s day-to-day infection prevention and control work into one environment: patients, laboratory, surveillance, prevention, checks, quality, training, committees and documents. Each hospital uses only the modules it has been given and each user sees only what their role allows.'
    ),
    audience: l(
      'Ο οδηγός απευθύνεται σε τρεις ανθρώπους: τον Ιδιοκτήτη πλατφόρμας, που δημιουργεί το νοσοκομείο και επιλέγει τι θα βλέπει· τον Διαχειριστή Νοσοκομείου, που το στήνει· και τους χρήστες του νοσοκομείου, που το χρησιμοποιούν καθημερινά.',
      'The guide is for three people: the Platform Owner, who creates the hospital and chooses what it sees; the Hospital Admin, who sets it up; and the hospital users, who use it every day.'
    ),
    howToRead: l(
      'Αν ξεκινάτε από το μηδέν, διαβάστε με τη σειρά τα Κεφάλαια 1 έως 4. Αν ήδη δουλεύετε, ανοίξτε το Κεφάλαιο 2 («Πού βρίσκομαι;») και πηγαίνετε κατευθείαν στο επόμενο βήμα σας.',
      'If you start from zero, read Chapters 1 to 4 in order. If you are already working, open Chapter 2 (“Where am I?”) and go straight to your next step.'
    ),
  },

  // Chapter 2: situation -> what to do now.
  whereAmI: [
    [l('Δεν έχει δημιουργηθεί ακόμη το νοσοκομείο στην πλατφόρμα.', 'The hospital does not exist on the platform yet.'), l('Στάδιο 2: δημιουργήστε τον οργανισμό (Ιδιοκτήτης πλατφόρμας).', 'Stage 2: create the organization (Platform Owner).')],
    [l('Ο οργανισμός υπάρχει αλλά δεν έχει επιλεγεί πακέτο ή ενότητες.', 'The organization exists but no package or modules have been chosen.'), l('Στάδιο 3: ορίστε το Προφίλ λειτουργίας (Ιδιοκτήτης πλατφόρμας).', 'Stage 3: set the Operating profile (Platform Owner).')],
    [l('Ο Διαχειριστής Νοσοκομείου δεν έχει μπει ποτέ.', 'The Hospital Admin has never signed in.'), l('Στάδιο 4: ενεργοποίηση λογαριασμού· αν δεν ήρθε email, επαναποστολή πρόσκλησης.', 'Stage 4: account activation; if no email arrived, resend the invitation.')],
    [l('Ο Διαχειριστής μπήκε αλλά δεν υπάρχουν τμήματα ή χρήστες.', 'The admin is in, but there are no departments or users.'), l('Στάδιο 5: στήσιμο νοσοκομείου (τμήματα → χρήστες → βιβλιοθήκες).', 'Stage 5: set up the hospital (departments → users → libraries).')],
    [l('Όλα είναι έτοιμα και ξεκινά η πραγματική χρήση.', 'Everything is ready and real use starts.'), l('Στάδιο 6: ακολουθήστε τα βήματα του πακέτου σας (Κεφάλαιο 4).', 'Stage 6: follow the steps of your package (Chapter 4).')],
    [l('Δεν βλέπω μια ενότητα ή μια ενέργεια που περίμενα.', 'I cannot see a module or action I expected.'), l('Κεφάλαιο 8, «Δεν βλέπω μια ενότητα».', 'Chapter 8, “I cannot see a module”.')],
    [l('Θέλω να προσθέσω ή να αφαιρέσω ενότητα αργότερα.', 'I want to add or remove a module later.'), l('Στάδιο 9: αλλαγή πακέτου ή ενοτήτων (Ιδιοκτήτης πλατφόρμας).', 'Stage 9: change the package or modules (Platform Owner).')],
    [l('Χρειάζομαι αναφορά για τη διοίκηση ή τον ΕΟΔΥ.', 'I need a report for management or EODY.'), l('Στάδιο 8: Αναλύσεις και εκτύπωση/PDF.', 'Stage 8: Analysis and print/PDF.')],
  ],

  // Chapter 1: the nine stages, in order.
  journey: [
    {
      id: 'prepare', who: l('Υπεύθυνος έργου / Ιδιοκτήτης πλατφόρμας', 'Project lead / Platform Owner'), where: l('Εκτός εφαρμογής', 'Outside the application'),
      title: l('Προετοιμασία', 'Preparation'),
      steps: [
        l('Συγκεντρώστε τα στοιχεία του νοσοκομείου: ονομασία, κωδικό, πόλη και περιφέρεια, αριθμό κλινών, email επικοινωνίας.', 'Gather the hospital’s details: name, code, city and region, bed count, contact email.'),
        l('Αποφασίστε ποιος θα είναι ο Διαχειριστής Νοσοκομείου και σημειώστε ονοματεπώνυμο και ένα email που διαβάζει πραγματικά. Εκεί θα σταλεί η πρόσκληση.', 'Decide who will be the Hospital Admin and note their full name and an email they actually read. The invitation is sent there.'),
        l('Διαλέξτε πακέτο (Κεφάλαιο 4). Αν διστάζετε, ξεκινήστε με το μικρότερο: μπορείτε να ξεκλειδώσετε ενότητες αργότερα και τίποτα δεν χάνεται.', 'Choose a package (Chapter 4). If unsure, start with the smaller one: you can unlock modules later and nothing is lost.'),
        l('Ετοιμάστε τη λίστα τμημάτων και τη λίστα χρηστών με τον ρόλο του καθενός.', 'Prepare the list of departments and the list of users with each one’s role.'),
      ],
      done: l('Έχετε πακέτο, email διαχειριστή, λίστα τμημάτων και λίστα χρηστών.', 'You have a package, the admin’s email, a department list and a user list.'),
    },
    {
      id: 'organization', who: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), where: l('Κέντρο Πλατφόρμας › Οργανισμοί › Νέος οργανισμός', 'Platform Centre › Organizations › New organization'),
      title: l('Δημιουργία οργανισμού', 'Create the organization'),
      steps: [
        l('Ανοίξτε το Κέντρο Πλατφόρμας και μπείτε στους Οργανισμούς.', 'Open the Platform Centre and go to Organizations.'),
        l('Πατήστε «Νέος οργανισμός» και συμπληρώστε ταυτότητα και τοποθεσία.', 'Select “New organization” and fill in identity and location.'),
        l('Συμπληρώστε τον αρχικό Διαχειριστή Νοσοκομείου (όνομα και email). Του στέλνεται πρόσκληση.', 'Fill in the initial Hospital Admin (name and email). An invitation is sent to them.'),
        l('Αποθηκεύστε. Ο οργανισμός εμφανίζεται στο μητρώο.', 'Save. The organization appears in the registry.'),
      ],
      done: l('Ο οργανισμός φαίνεται στο μητρώο και ο διαχειριστής έχει κατάσταση «Εκκρεμής».', 'The organization is in the registry and the admin shows as “Pending”.'),
    },
    {
      id: 'profile', who: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), where: l('Οργανισμοί › καρτέλα οργανισμού › Προφίλ λειτουργίας', 'Organizations › organization record › Operating profile'),
      title: l('Επιλογή πακέτου και ενοτήτων', 'Choose the package and modules'),
      steps: [
        l('Στην καρτέλα του οργανισμού βρείτε την ενότητα «Προφίλ λειτουργίας».', 'In the organization record find the “Operating profile” section.'),
        l('Βήμα 1: επιλέξτε το πακέτο. Η λίστα κάθε πακέτου δείχνει με τικ τι περιλαμβάνει και με κλειδί τι όχι.', 'Step 1: choose the package. Each package’s list shows with a tick what it includes and with a lock what it does not.'),
        l('Στο επιλεγμένο πακέτο, πατήστε το κλειδί μιας ενότητας για να την ξεκλειδώσετε (πορτοκαλί, έντονη γραφή) ή το τικ για να την κλειδώσετε. Το ίδιο ισχύει για τα πρόσθετα (Υγεία εργαζομένων, Φαρμακείο, Μελέτη επιπολασμού, LIRA & τεχνητή νοημοσύνη).', 'In the chosen package, click a module’s lock to unlock it (orange, bold) or its tick to lock it. The same applies to add-ons (Occupational health, Pharmacy, Prevalence survey, LIRA & AI).'),
        l('Αν εμφανιστεί πορτοκαλί προειδοποίηση («Χρειάζεται και: …»), ξεκλειδώστε και την ενότητα που λείπει. Είναι προειδοποίηση, δεν μπλοκάρει την αποθήκευση.', 'If an orange warning appears (“Also needs: …”), unlock the missing module too. It is a warning; it does not block saving.'),
        l('Βήμα 2: διαβάστε τη «Σύνοψη αλλαγών» και πατήστε «Αποθήκευση». Αν κλείνετε ενότητες, ζητείται επιβεβαίωση.', 'Step 2: read the “Summary of changes” and select “Save”. If you are switching modules off, confirmation is requested.'),
      ],
      done: l('Μετά την αποθήκευση η Σύνοψη γράφει «Καμία αλλαγή σε σχέση με το αποθηκευμένο προφίλ».', 'After saving, the Summary reads “No change from the saved profile”.'),
    },
    {
      id: 'activate', who: l('Διαχειριστής Νοσοκομείου', 'Hospital Admin'), where: l('Email πρόσκλησης › σελίδα ενεργοποίησης', 'Invitation email › activation page'),
      title: l('Ενεργοποίηση του λογαριασμού του διαχειριστή', 'Activate the admin’s account'),
      steps: [
        l('Ανοίξτε το email πρόσκλησης και πατήστε τον σύνδεσμο.', 'Open the invitation email and follow the link.'),
        l('Ορίστε προσωπικό κωδικό πρόσβασης. Τον κωδικό τον ορίζετε μόνο εσείς: ούτε ο Ιδιοκτήτης πλατφόρμας ούτε άλλος διαχειριστής τον βλέπει.', 'Set a personal password. Only you set it: neither the Platform Owner nor another admin can see it.'),
        l('Πατήστε «Μετάβαση στη σύνδεση» και συνδεθείτε με το όνομα χρήστη που εμφανίζεται.', 'Select “Go to sign in” and sign in with the username shown.'),
        l('Αν δεν ήρθε email: ο Ιδιοκτήτης πλατφόρμας ανοίγει την καρτέλα του οργανισμού, βρίσκει τον Διαχειριστή Νοσοκομείου και πατά «Επαναποστολή πρόσκλησης».', 'If no email arrived: the Platform Owner opens the organization record, finds the Hospital Admin and selects “Resend invitation”.'),
      ],
      done: l('Ο Διαχειριστής συνδέεται και στην καρτέλα του οργανισμού φαίνεται «Ενεργός».', 'The admin signs in and the organization record shows “Active”.'),
    },
    {
      id: 'setup', who: l('Διαχειριστής Νοσοκομείου', 'Hospital Admin'), where: l('Κέντρο Διαχείρισης', 'Management Centre'),
      title: l('Στήσιμο του νοσοκομείου', 'Set up the hospital'),
      steps: [
        l('Λίστες & ρυθμίσεις › Τμήματα: δημιουργήστε πρώτα όλα τα τμήματα. Οι χρήστες συνδέονται με τμήμα.', 'Lists & settings › Departments: create all departments first. Users are linked to a department.'),
        l('Χρήστες & ρόλοι: δημιουργήστε τους χρήστες, δώστε ρόλο και τμήμα. Κάθε χρήστης παίρνει πρόσκληση και ορίζει μόνος τον κωδικό του.', 'Users & roles: create the users, give each a role and department. Each user receives an invitation and sets their own password.'),
        l('Λίστες & ρυθμίσεις: ελέγξτε τα μικρόβια, τα αντιβιοτικά και τις λοιπές κοινές τιμές. Τα βασικά στοιχεία δεν διαγράφονται· κρύβονται ή παρακάμπτονται.', 'Lists & settings: review microorganisms, antibiotics and other shared values. Core items are not deleted; they are hidden or overridden.'),
        l('Κλινοημέρες: καταχωρίστε τις (αν υπάρχουν Δείκτες ή Επιτήρηση). Είναι ο παρονομαστής των δεικτών.', 'Patient-days: enter them (if Indicators or Surveillance exist). They are the denominator of the indicators.'),
        l('Δομικοί δείκτες: συμπληρώστε τα δομικά στοιχεία του νοσοκομείου όπου ζητούνται.', 'Structural indicators: fill in the hospital’s structural items where requested.'),
      ],
      done: l('Υπάρχουν τμήματα και οι βασικοί χρήστες έχουν μπει τουλάχιστον μία φορά.', 'Departments exist and the key users have signed in at least once.'),
    },
    {
      id: 'golive', who: l('Όλοι οι χρήστες', 'All users'), where: l('Ανά πακέτο — Κεφάλαιο 4', 'Per package — Chapter 4'),
      title: l('Εκκίνηση λειτουργίας', 'Go live'),
      steps: [
        l('Ακολουθήστε τα βήματα του πακέτου σας, με τη σειρά, από το Κεφάλαιο 4.', 'Follow the steps of your package, in order, from Chapter 4.'),
        l('Πρώτη εβδομάδα: χρησιμοποιήστε πραγματικά δεδομένα μόνο όταν οι ρόλοι και τα τμήματα έχουν ελεγχθεί.', 'First week: use real data only once roles and departments have been checked.'),
      ],
      done: l('Η πρώτη πραγματική εγγραφή έχει καταχωριστεί και φαίνεται στις Αναλύσεις.', 'The first real record has been entered and shows in Analysis.'),
    },
    {
      id: 'daily', who: l('Όλοι οι χρήστες', 'All users'), where: l('Αρχική και οι ενότητες του ρόλου σας', 'Home and your role’s modules'),
      title: l('Καθημερινή χρήση', 'Daily use'),
      steps: [
        l('Ξεκινήστε από την Αρχική: δείχνει μόνο όσα χρειάζονται προσοχή και όσα δικαιούστε να γνωρίζετε. Η διοίκηση βλέπει τους δείκτες του νοσοκομείου στο «Δείκτες».', 'Start from Home: it shows only what needs attention and what you are entitled to know. Management sees the hospital’s indicators under “Indicators”.'),
        l('Ένα συμβάν αναφέρεται από το κουμπί «+ Αναφορά συμβάντος» στο κάτω μέρος του μενού: «Νέα αναφορά» ή «Οι αναφορές μου».', 'Report an incident with the “+ Incident report” button at the foot of the menu: “New report” or “My reports”.'),
        l('Ανοίξτε την εργασία που περιμένει και ολοκληρώστε την. Μην ξαναγράφετε δεδομένα που υπάρχουν ήδη: το Εργαστήριο, η Επιτήρηση και οι Δείκτες μοιράζονται τα ίδια στοιχεία.', 'Open the task that is waiting and complete it. Do not re-enter data that already exists: Laboratory, Surveillance and Indicators share the same data.'),
        l('Στο τέλος της εβδομάδας δείτε τις εκκρεμότητες του τμήματος και τα καθυστερημένα: στο «Ημερολόγιο», καρτέλα «Εκκρεμότητες», τα «Εκπρόθεσμα» και οι «Επόμενες 30 ημέρες», με την ίδια εκκρεμότητα πολλών εργαζομένων σε μία γραμμή.', 'At the end of the week check the department’s pending and overdue items: in «Calendar», «To do» tab, «Overdue» and «Next 30 days», with the same item of many employees in one row.'),
        l('Ο Προϊστάμενος Τμήματος ξεκινά από το «Το τμήμα μου»: για τον μήνα, το τρίμηνο, το εξάμηνο ή το έτος που διαλέγει, σε σύγκριση με την προηγούμενη περίοδο ή την ίδια περίοδο πέρσι, θετικά δείγματα, νέα επεισόδια και απομονώσεις, υγιεινή χεριών και καθυστερημένες καταχωρίσεις ελέγχων του τμήματος, τα θετικά ανά εβδομάδα ή μήνα, τα μικρόβια του τμήματος (μόνο αριθμοί) και οι δείκτες του μητρώου του τμήματος (ή, χωρίς μητρώο, η υγιεινή χεριών ανά μήνα) σε μία οθόνη.', 'The Department Manager starts from “My department”: for the month, quarter, half-year or year they choose, compared with the previous period or the same period last year, the department’s positive samples, new episodes and isolations, hand hygiene and late check entries, the positives per week or month, the department’s organisms (numbers only) and the indicators of the department’s register (or, without one, hand hygiene per month) on one screen.'),
        l('Ο Διαχειριστής Νοσοκομείου (και οι ρόλοι λοιμώξεων και ποιότητας) ξεκινά από την Αρχική σε μία οθόνη, για όλο το νοσοκομείο και για την περίοδο που διαλέγει, σε σύγκριση με την προηγούμενη ή την ίδια πέρσι: πέντε αριθμοί (θετικά δείγματα, νέα επεισόδια και απομονώσεις, υγιεινή χεριών, καθυστερημένες καταχωρίσεις ελέγχων, εκπρόθεσμες διορθωτικές), ο «Χάρτης τμημάτων» (κάθε τμήμα σε πράσινο, πορτοκαλί ή κόκκινο ανά θέμα, με βελάκι μεταβολής) με τις «Επισημάνσεις» δίπλα (πιθανές συρροές, υγιεινή χεριών κάτω από τον στόχο, αποφάσεις), και κάτω τα θετικά ανά εβδομάδα, τα «Μικρόβια του νοσοκομείου» και «Η εβδομάδα» με τις ανακοινώσεις.', 'The Hospital Administrator (and the infection control and quality roles) starts from the Home on one screen, for the whole hospital and the period they choose, compared with the previous one or the same one last year: five figures (positive samples, new episodes and isolations, hand hygiene, late check entries, overdue corrective actions), the “Department map” (each department green, amber or red per subject, with a change arrow) with “Alerts” beside it (possible clusters, hand hygiene below target, decisions), and below the positives per week, “Hospital organisms” and “The week” with the announcements.'),
        l('Ο Χρήστης Τμήματος και ο Νοσηλευτής Σύνδεσμος ξεκινούν από τη δική τους αρχική στο «Το τμήμα μου»: εκπρόθεσμα του τμήματος, τα σημερινά, τα δικά τους πιστοποιητικά που λήγουν σε 90 ημέρες και πόσοι ασθενείς του τμήματος είναι σε απομόνωση (μόνο ο αριθμός)· από κάτω «Για μένα σήμερα», «Οι εκπαιδεύσεις μου» και οι «Επόμενες 7 ημέρες στο τμήμα», με «δικό μου» σε ό,τι τους αφορά.', 'The Department User and the Link Nurse start from their own home in “My department”: the department’s overdue items, today’s tasks, their own certificates expiring within 90 days and how many of the department’s patients are in isolation (the number only); below, “For me today”, “My trainings” and “Next 7 days in the department”, with “mine” on what concerns them.'),
      ],
      done: l('Δεν υπάρχουν εκπρόθεσμες εργασίες χωρίς λόγο.', 'There are no overdue tasks without a reason.'),
    },
    {
      id: 'reports', who: l('Ομάδα Ελέγχου Λοιμώξεων, Διοίκηση', 'Infection Control team, management'), where: l('Αναλύσεις', 'Analysis'),
      title: l('Αναλύσεις και αναφορές', 'Analysis and reports'),
      steps: [
        l('Ανοίξτε τις Αναλύσεις και διαλέξτε έτος και περίοδο (έτος, εξάμηνο, τρίμηνο ή μήνα).', 'Open Analysis and choose year and period (year, half-year, quarter or month).'),
        l('Διαλέξτε την καρτέλα της ενότητας. Κάθε ενότητα που έχει ανοιχτεί έχει δική της καρτέλα· οι κλειδωμένες δεν εμφανίζονται.', 'Choose the module’s tab. Every unlocked module has its own tab; locked ones do not appear.'),
        l('Προαιρετικά, επιλέξτε έτος σύγκρισης ή τμήμα.', 'Optionally choose a comparison year or a department.'),
        l('Χρησιμοποιήστε την εκτύπωση ή την εξαγωγή PDF για να αποθηκεύσετε ή να στείλετε την αναφορά της καρτέλας.', 'Use print or PDF export to save or send the tab’s report.'),
      ],
      done: l('Έχετε PDF ή εκτύπωση της αναφοράς για την περίοδο.', 'You have a PDF or printout of the report for the period.'),
    },
    {
      id: 'change', who: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), where: l('Οργανισμοί › καρτέλα › Προφίλ λειτουργίας', 'Organizations › record › Operating profile'),
      title: l('Αλλαγή πακέτου ή ενοτήτων αργότερα', 'Change the package or modules later'),
      steps: [
        l('Ανοίξτε ξανά το Προφίλ λειτουργίας του νοσοκομείου και ξεκλειδώστε ή κλειδώστε ό,τι χρειάζεται.', 'Reopen the hospital’s Operating profile and unlock or lock whatever is needed.'),
        l('Ό,τι κλειδώνεται κρύβεται από όλους τους χρήστες: μενού, ενέργειες, καρτέλες Αναλύσεων. Δεν διαγράφεται τίποτα· αν ξεκλειδωθεί ξανά, επανέρχεται όπως ήταν.', 'Whatever is locked is hidden from every user: menu, actions, Analysis tabs. Nothing is deleted; if unlocked again it comes back as it was.'),
        l('Οι αλλαγές ισχύουν για όλο το νοσοκομείο. Αν κάποιος δεν τις δει αμέσως, ζητήστε του να ανανεώσει τη σελίδα.', 'Changes apply to the whole hospital. If someone does not see them at once, ask them to refresh the page.'),
      ],
      done: l('Οι χρήστες βλέπουν τις νέες ενότητες ή δεν βλέπουν πια τις κλειδωμένες.', 'Users see the new modules, or no longer see the locked ones.'),
    },
  ],

  // Chapter 4: the three packages with ordered go-live steps.
  packages: [
    {
      id: 'basic',
      forWhom: l('Νοσοκομείο ή μονάδα που ξεκινά μόνο με το μητρώο ασθενών ή θέλει να προσθέτει ενότητες σταδιακά.', 'A hospital or unit that starts with the patient registry only, or wants to add modules gradually.'),
      goal: l('Να υπάρχει σωστό, χωρίς διπλοεγγραφές μητρώο ασθενών, πάνω στο οποίο θα προστεθούν οι υπόλοιπες ενότητες.', 'A correct registry of patients without duplicates, on which the other modules are added later.'),
      steps: [
        { title: l('Επιλογή πακέτου', 'Choose the package'), who: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), text: l('Στο Προφίλ λειτουργίας επιλέξτε «Βασική καταγραφή» και αποθηκεύστε.', 'In the Operating profile choose “Basic records” and save.') },
        { title: l('Τμήματα', 'Departments'), who: l('Διαχειριστής Νοσοκομείου', 'Hospital Admin'), text: l('Κέντρο Διαχείρισης › Λίστες & ρυθμίσεις › Τμήματα: δημιουργήστε όλα τα τμήματα.', 'Management Centre › Lists & settings › Departments: create all departments.') },
        { title: l('Χρήστες', 'Users'), who: l('Διαχειριστής Νοσοκομείου', 'Hospital Admin'), text: l('Χρήστες & ρόλοι: δημιουργήστε τον Υπεύθυνο Ελέγχου Λοιμώξεων και όσους θα καταχωρίζουν ασθενείς. Δώστε τον κατάλληλο ρόλο και τμήμα.', 'Users & roles: create the Infection Control Lead and those who will register patients. Give the right role and department.') },
        { title: l('Πρώτος ασθενής', 'First patient'), who: l('Εξουσιοδοτημένος χρήστης', 'Authorized user'), text: l('Ασθενείς: αναζητήστε πρώτα τον ασθενή. Μόνο αν δεν υπάρχει, δημιουργήστε νέα καρτέλα με τα ελάχιστα απαραίτητα στοιχεία.', 'Patients: search for the patient first. Only if not found, create a new record with the minimum required details.') },
        { title: l('Επέκταση', 'Expand'), who: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), text: l('Όταν χρειαστεί εργαστήριο ή αναφορές ΕΟΔΥ/EARS-Net, ξεκλειδώστε τις ενότητες στο Προφίλ λειτουργίας (βλ. «Εργαστηριακή καταγραφή» παρακάτω).', 'When you need laboratory or EODY/EARS-Net reports, unlock the modules in the Operating profile (see “Laboratory records” below).') },
      ],
      firstWeek: [
        l('Όλοι οι χρήστες έχουν ενεργοποιήσει λογαριασμό και βλέπουν τα σωστά τμήματα.', 'All users have activated their account and see the right departments.'),
        l('Η αναζήτηση πριν από κάθε νέα καρτέλα έχει γίνει συνήθεια: δεν υπάρχουν διπλοεγγραφές.', 'Searching before every new record is a habit: there are no duplicates.'),
        l('Έχετε αποφασίσει ποια ενότητα προστίθεται επόμενη και πότε.', 'You have decided which module is added next and when.'),
      ],
      success: l('Κάθε ασθενής υπάρχει μία φορά και μπορεί να βρεθεί αμέσως.', 'Every patient exists once and can be found at once.'),
    },
    {
      id: 'surveillance',
      forWhom: l('Νοσοκομείο που θέλει εργαστηριακή καταγραφή, αναφορές ΕΟΔΥ/EARS-Net και επιτήρηση λοιμώξεων με δείκτες, χωρίς το πλήρες πρόγραμμα ελέγχου.', 'A hospital that wants laboratory records, EODY/EARS-Net reports and infection surveillance with indicators, without the full control programme.'),
      goal: l('Κάθε θετική καλλιέργεια να καταλήγει σε επεισόδιο επιτήρησης με ταξινόμηση ΛΣΦΥ, αγωγή, απομόνωση και έκβαση, και οι δείκτες να βγαίνουν αυτόματα.', 'Every positive culture ends up in a surveillance episode with HAI classification, therapy, isolation and outcome, and indicators are produced automatically.'),
      steps: [
        { title: l('Επιλογή πακέτου', 'Choose the package'), who: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), text: l('Επιλέξτε «Εργαστήριο & Επιτήρηση λοιμώξεων» και αποθηκεύστε.', 'Choose “Laboratory & infection surveillance” and save.') },
        { title: l('Τμήματα και χρήστες', 'Departments and users'), who: l('Διαχειριστής Νοσοκομείου', 'Hospital Admin'), text: l('Δημιουργήστε τα τμήματα και μετά τους χρήστες: Εργαστήριο (για δείγματα και αποτελέσματα), Υπεύθυνο και Μέλη Ελέγχου Λοιμώξεων (για επιτήρηση).', 'Create the departments and then the users: Laboratory (samples and results), Infection Control Lead and Members (surveillance).') },
        { title: l('Κλινοημέρες', 'Patient-days'), who: l('Διαχειριστής Νοσοκομείου', 'Hospital Admin'), text: l('Κέντρο Διαχείρισης › Κλινοημέρες: καταχωρίστε τις ανά τμήμα και περίοδο. Χωρίς αυτές οι δείκτες δεν έχουν παρονομαστή.', 'Management Centre › Patient-days: enter them per department and period. Without them, indicators have no denominator.') },
        { title: l('Δείγμα και αποτέλεσμα', 'Sample and result'), who: l('Εργαστήριο', 'Laboratory'), text: l('Εργαστήριο: ανοίξτε την ουρά εκκρεμών, επιλέξτε δείγμα, καταχωρίστε και επικυρώστε αποτέλεσμα και AST. Το δείγμα συνδέεται με τον ασθενή, χωρίς δεύτερη εγγραφή.', 'Laboratory: open the pending queue, choose a sample, enter and validate the result and AST. The sample is linked to the patient with no second entry.') },
        { title: l('Κρίσιμα αποτελέσματα', 'Critical results'), who: l('Εργαστήριο', 'Laboratory'), text: l('Για κρίσιμο αποτέλεσμα, τεκμηριώστε την επικοινωνία: ποιος ενημερώθηκε και πότε.', 'For a critical result, document the communication: who was informed and when.') },
        { title: l('Επεισόδιο επιτήρησης', 'Surveillance episode'), who: l('Ομάδα Ελέγχου Λοιμώξεων', 'Infection Control team'), text: l('Επιτήρηση: ανοίξτε το ενεργό επεισόδιο του ασθενή. Συμπληρώστε κλινική αξιολόγηση και ταξινόμηση ΛΣΦΥ. Η μικροβιολογία έρχεται από το Εργαστήριο.', 'Surveillance: open the patient’s active episode. Fill in the clinical assessment and HAI classification. Microbiology comes from the Laboratory.') },
        { title: l('Αγωγή, απομόνωση, έκβαση', 'Therapy, isolation, outcome'), who: l('Ομάδα Ελέγχου Λοιμώξεων', 'Infection Control team'), text: l('Στο ίδιο επεισόδιο καταχωρίστε αγωγή, μέτρα απομόνωσης και επανεκτιμήσεις. Κλείστε το με έκβαση μόνο όταν ολοκληρωθεί.', 'In the same episode record therapy, isolation measures and reassessments. Close it with an outcome only when complete.') },
        { title: l('Δείκτες και Αναλύσεις', 'Indicators and Analysis'), who: l('Ομάδα Ελέγχου Λοιμώξεων', 'Infection Control team'), text: l('Δείκτες: ελέγξτε αριθμητή και παρονομαστή. Αναλύσεις: δείτε Επιτήρηση & ΛΣΦΥ, Μικροβιολογία, AMR και Εθνική Επιτήρηση.', 'Indicators: check numerator and denominator. Analysis: see Surveillance & HAI, Microbiology, AMR and National surveillance.') },
      ],
      firstWeek: [
        l('Υπάρχουν κλινοημέρες για την τρέχουσα περίοδο.', 'Patient-days exist for the current period.'),
        l('Τουλάχιστον ένα δείγμα έχει φτάσει από το Εργαστήριο στην Επιτήρηση χωρίς διπλοκαταχώριση.', 'At least one sample has gone from the Laboratory to Surveillance without double entry.'),
        l('Τα ενεργά επεισόδια έχουν επανεκτίμηση απομόνωσης που δεν έχει λήξει.', 'Active episodes have an isolation review that is not overdue.'),
      ],
      success: l('Ο Υπεύθυνος βλέπει στις Αναλύσεις τα ΛΣΦΥ και την αντοχή της περιόδου χωρίς χειροκίνητη επεξεργασία.', 'The Lead sees the period’s HAI and resistance in Analysis without manual processing.'),
    },
    {
      id: 'full',
      forWhom: l('Νοσοκομείο που θέλει ολόκληρο το πρόγραμμα ελέγχου λοιμώξεων: επιτήρηση και, επιπλέον, πρόληψη, ελέγχους, ποιότητα, εκπαίδευση, επιτροπές και έγγραφα.', 'A hospital that wants the whole infection control programme: surveillance plus prevention, checks, quality, training, committees and documents.'),
      goal: l('Να λειτουργεί ένας πλήρης κύκλος: καταγραφή, έλεγχος, διορθωτική ενέργεια, εκπαίδευση και τεκμηρίωση.', 'A complete cycle works: recording, checking, corrective action, training and documentation.'),
      steps: [
        { title: l('Επιλογή πακέτου', 'Choose the package'), who: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), text: l('Επιλέξτε «Πλήρες πρόγραμμα Ελέγχου Λοιμώξεων» και αποθηκεύστε.', 'Choose “Full infection control programme” and save.') },
        { title: l('Βασική λειτουργία', 'Core operation'), who: l('Όλοι', 'Everyone'), text: l('Κάντε πρώτα τα βήματα του πακέτου «Εργαστήριο & Επιτήρηση» (προηγούμενη ενότητα). Το πλήρες πρόγραμμα τα περιλαμβάνει.', 'First do the steps of the “Laboratory & surveillance” package (previous section). The full programme includes them.') },
        { title: l('Πρόληψη', 'Prevention'), who: l('Ομάδα Ελέγχου Λοιμώξεων', 'Infection Control team'), text: l('Πρόληψη: καταγράψτε παρατηρήσεις Υγιεινής Χεριών (ΠΟΥ), αξιολογήσεις δεσμών μέτρων (CLABSI, CAUTI, VAP/VAE, SSI), αντισηπτικά και απόβλητα.', 'Prevention: record WHO hand hygiene observations, bundle assessments (CLABSI, CAUTI, VAP/VAE, SSI), antiseptics and waste.') },
        { title: l('Έλεγχοι', 'Checks'), who: l('Υπεύθυνος και Προϊστάμενοι', 'Lead and Department Managers'), text: l('Έλεγχοι: ορίστε τους ελέγχους και αναθέστε τους σε τμήματα. Οι χρήστες τους εκτελούν με αποτέλεσμα και τεκμηρίωση.', 'Checks: define the checks and assign them to departments. Users perform them with a result and documentation.') },
        { title: l('Ποιότητα', 'Quality'), who: l('Υπεύθυνος Ποιότητας', 'Quality Manager'), text: l('Κέντρο Ποιότητας: καταγράψτε συμβάντα, επιθεωρήσεις και ευρήματα. Για κάθε εύρημα ανοίξτε διορθωτική ενέργεια με υπεύθυνο και προθεσμία.', 'Quality Centre: record incidents, audits and findings. For each finding open a corrective action with an owner and due date.') },
        { title: l('Εκπαίδευση', 'Training'), who: l('Διαχειριστές εκπαίδευσης', 'Training managers'), text: l('Εκπαίδευση: φτιάξτε πρόγραμμα, προσθέστε συμμετέχοντες και καταγράψτε ολοκληρώσεις και βαθμολογίες.', 'Training: create a programme, add participants and record completions and scores.') },
        { title: l('Επιτροπές και Έγγραφα', 'Committees and Documents'), who: l('Γραμματεία Επιτροπής', 'Committee Secretariat'), text: l('Επιτροπές: προγραμματίστε συνεδριάσεις, γράψτε πρακτικά και αποφάσεις. Έγγραφα: οδηγήστε κάθε ελεγχόμενο έγγραφο από προσχέδιο σε έγκριση και δημοσίευση.', 'Committees: schedule meetings, write minutes and decisions. Documents: take each controlled document from draft to approval and publication.') },
        { title: l('Αναθεώρηση', 'Review'), who: l('Ομάδα Ελέγχου Λοιμώξεων', 'Infection Control team'), text: l('Στις Αναλύσεις δείτε Πρόληψη, Υγιεινή χεριών, Έλεγχοι, Ποιότητα, Εκπαίδευση και Διακυβέρνηση και αποφασίστε διορθωτικές ενέργειες.', 'In Analysis review Prevention, Hand hygiene, Checks, Quality, Training and Governance and decide corrective actions.') },
      ],
      firstWeek: [
        l('Έχει οριστεί ο πρώτος κύκλος ελέγχων και ανατεθεί σε τμήματα.', 'The first cycle of checks has been defined and assigned to departments.'),
        l('Η πρώτη παρατήρηση Υγιεινής Χεριών και η πρώτη αξιολόγηση δέσμης έχουν καταχωριστεί.', 'The first hand hygiene observation and first bundle assessment have been recorded.'),
        l('Υπάρχει προγραμματισμένη συνεδρίαση επιτροπής και τουλάχιστον ένα ελεγχόμενο έγγραφο σε εξέλιξη.', 'A committee meeting is scheduled and at least one controlled document is in progress.'),
      ],
      success: l('Κάθε εύρημα έχει διορθωτική ενέργεια με υπεύθυνο, κάθε έλεγχος έχει αποτέλεσμα και τίποτα δεν είναι εκπρόθεσμο χωρίς λόγο.', 'Every finding has a corrective action with an owner, every check has a result and nothing is overdue without a reason.'),
    },
    {
      id: 'dialysis',
      forWhom: l('Κέντρο ή μονάδα αιμοκάθαρσης που θέλει επιτήρηση λοιμώξεων κατά NHSN (συμβάντα αιμοκάθαρσης): πρόγραμμα συνεδριών, αγγειακές προσπελάσεις, συμβάντα και δείκτες ανά 100 μήνες-ασθενή. Σε νοσοκομείο η ενότητα ξεκλειδώνει χωριστά στο «Πακέτο και ενότητες».', 'A dialysis centre or unit that wants infection surveillance as NHSN defines it (Dialysis Event): session schedule, vascular access, events and rates per 100 patient-months. In a hospital the module is unlocked separately under “Package and modules”.'),
      goal: l('Να φαίνεται κάθε μήνα πόσες λοιμώξεις αίματος έγιναν ανά τύπο προσπέλασης και πόσοι ασθενείς έχουν ακόμη καθετήρα.', 'Each month shows how many bloodstream infections occurred per access type and how many patients still have a catheter.'),
      steps: [
        { title: l('Επιλογή πακέτου', 'Choose the package'), who: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), text: l('Επιλέξτε «Κέντρο αιμοκάθαρσης» και αποθηκεύστε. Εισαγωγές, ΜΕΘ και κουζίνα δεν εμφανίζονται.', 'Choose “Dialysis centre” and save. Admissions, ICU and kitchen are hidden.') },
        { title: l('Ασθενείς', 'Patients'), who: l('Ομάδα Ελέγχου Λοιμώξεων', 'Infection Control team'), text: l('Αιμοκάθαρση › Ασθενείς & προσπελάσεις › «Ασθενής»: πρόγραμμα (Δευτέρα–Τετάρτη–Παρασκευή ή Τρίτη–Πέμπτη–Σάββατο), βάρδια, θέση και η τωρινή προσπέλαση. Ο ασθενής παίρνει κωδικό ΑΙΜ-0001, ΑΙΜ-0002…', 'Dialysis › Patients & accesses › “Patient”: schedule (Monday–Wednesday–Friday or Tuesday–Thursday–Saturday), shift, station and the current access. The patient gets a code AIM-0001, AIM-0002…') },
        { title: l('Συνεδρίες', 'Sessions'), who: l('Νοσηλευτές μονάδας', 'Unit nurses'), text: l('Καρτέλα «Σήμερα»: «Έγινε» ή «Απουσία» για κάθε ασθενή της βάρδιας.', '“Today” tab: “Done” or “Absent” for each patient of the shift.') },
        { title: l('Συμβάντα', 'Events'), who: l('Ομάδα Ελέγχου Λοιμώξεων', 'Infection Control team'), text: l('Οι θετικές αιμοκαλλιέργειες από το Εργαστήριο έρχονται ως «Προς έλεγχο» στα «Συμβάντα αιμοκάθαρσης». «Επιβεβαίωση» με την πηγή ή «Απόρριψη».', 'Positive blood cultures from the Laboratory arrive as “To review” in “Dialysis events”. “Confirm” with the source, or “Dismiss”.') },
        { title: l('Μηνιαία μέτρηση', 'Monthly census'), who: l('Ομάδα Ελέγχου Λοιμώξεων', 'Infection Control team'), text: l('Τις 2 πρώτες εργάσιμες του μήνα μετρήστε τους ασθενείς ανά τύπο προσπέλασης (Δείκτες › «Μηνιαία μέτρηση»).', 'In the first 2 working days of the month count the patients per access type (Indicators › “Monthly census”).') },
      ],
      firstWeek: [
        l('Όλοι οι ασθενείς της μονάδας έχουν καταχωριστεί με πρόγραμμα και προσπέλαση.', 'All the unit’s patients are registered with a schedule and an access.'),
        l('Οι συνεδρίες της εβδομάδας έχουν σημειωθεί.', 'The week’s sessions have been marked.'),
        l('Κάθε συμβάν «Προς έλεγχο» από το Εργαστήριο έχει επιβεβαιωθεί ή απορριφθεί.', 'Every “To review” event from the Laboratory has been confirmed or dismissed.'),
      ],
      success: l('Κάθε μήνα υπάρχει μηνιαία μέτρηση και οι δείκτες βγαίνουν χωρίς χειροκίνητη μέτρηση.', 'Every month has a census and the rates come out without manual counting.'),
    },
  ],

  // The most common custom combination.
  recipes: [
    {
      id: 'laboratory',
      title: l('Εργαστηριακή καταγραφή (Βασική + Εργαστήριο + ΕΟΔΥ/EARS-Net)', 'Laboratory records (Basic + Laboratory + EODY/EARS-Net)'),
      when: l('Όταν το νοσοκομείο θέλει εργαστήριο, μικροβιολογία/AMR και αναφορές ΕΟΔΥ & EARS-Net, αλλά όχι επιτήρηση λοιμώξεων.', 'When the hospital wants the laboratory, microbiology/AMR and EODY & EARS-Net reports, but not infection surveillance.'),
      steps: [
        l('Ιδιοκτήτης πλατφόρμας: επιλέξτε «Βασική καταγραφή» και ξεκλειδώστε «Εργαστήριο & μικροβιολογία/AMR» και «Αναφορές ΕΟΔΥ & EARS-Net». Η κάρτα εμφανίζει «Προσαρμοσμένο». Αποθηκεύστε.', 'Platform Owner: choose “Basic records” and unlock “Laboratory & microbiology/AMR” and “EODY notifications & EARS-Net”. The card shows “Custom”. Save.'),
        l('Διαχειριστής: σημειώστε το τμήμα του εργαστηρίου με τύπο «Εργαστήριο» (Κέντρο Διαχείρισης › Νοσοκομείο › Τμήματα) και δώστε στο προσωπικό «Προϊστάμενος Τμήματος» (επικύρωση) ή «Χρήστης Τμήματος» με αυτό το τμήμα.', 'Admin: mark the laboratory’s department with type “Laboratory” (Management Centre › Hospital › Departments) and give the staff “Department Manager” (validation) or “Department User” with that department.'),
        l('Εργαστήριο: ουρά εκκρεμών → δείγμα → αποτέλεσμα και AST → κρίσιμη επικοινωνία όπου χρειάζεται.', 'Laboratory: pending queue → sample → result and AST → critical communication where needed.'),
        l('Αναλύσεις: Μικροβιολογία & AMR και Αναφορές & ποιότητα δεδομένων (ποιότητα δεδομένων, ειδοποιήσεις ΕΟΔΥ, εξαγωγή EARS-Net).', 'Analysis: Microbiology & AMR and Reporting & data quality (data quality, EODY notifications, EARS-Net export).'),
      ],
    },
  ],

  // Chapter 5: every module and add-on, keyed like MODULES / ADDONS in operatingProfile.js.
  modules: {
    patients: {
      what: l('Το μητρώο ασθενών και το σημείο εισόδου στον φάκελο επιτήρησης. Είναι πάντα ανοιχτό.', 'The patient registry and the entry point to the surveillance record. Always on.'),
      users: l('Ομάδα Ελέγχου Λοιμώξεων και εξουσιοδοτημένοι κλινικοί ρόλοι.', 'Infection Control team and authorized clinical roles.'),
      needs: null,
      analysis: l('Δεν έχει δική του καρτέλα: τα στοιχεία των ασθενών δεν εμφανίζονται στις Αναλύσεις.', 'No tab of its own: patient details never appear in Analysis.'),
      start: l('Επιτήρηση › Ασθενείς: αναζητήστε πρώτα τον ασθενή, δημιουργήστε μόνο αν δεν υπάρχει.', 'Surveillance › Patients: search for the patient first; create only if not found.'),
    },
    laboratory: {
      what: l('Δείγματα, καλλιέργειες, ευαισθησία (AST) και επικοινωνία κρίσιμων αποτελεσμάτων. Είναι η πηγή αλήθειας για τη μικροβιολογία. Το εργαστήριο καταχωρίζει δείγμα, αποτέλεσμα και AST· η λοίμωξη του ασθενή ανήκει στην Επιτήρηση. Τα αιτήματα δείγματος από ένα επεισόδιο εμφανίζονται εδώ ως εκκρεμή προς παραλαβή. Η καρτέλα «Δηλωτέα νοσήματα» συγκεντρώνει τις δηλώσεις προς τον ΕΟΔΥ (εργαστηριακά ευρήματα και κλινικές δηλώσεις)· η «Νέα δήλωση» γίνεται απευθείας από εκεί, σε υπάρχοντα ή σε νέο ασθενή· από το «⋯» της ίδιας καρτέλας γίνονται ο έλεγχος ποιότητας δεδομένων και η εξαγωγή για το EARS-Net. Η καρτέλα «Τρυβλία» ομαδοποιεί τα σημεία της περιβαλλοντικής δειγματοληψίας ανά τρυβλίο: «Παραλαβή τρυβλίου» παραλαμβάνει όλες τις θέσεις μαζί και η οθόνη του τρυβλίου δείχνει τα αποτελέσματα και τις αποικίες (CFU) κάθε θέσης. Το εργαστήριο δεν καταχωρίζει ασθενείς: για ένα θετικό δείγμα στέλνει «Πρόταση θετικού» στο τμήμα (μόνο θετικά, με μικροοργανισμό) και η καρτέλα «Προτάσεις θετικών» δείχνει την κατάσταση κάθε πρότασης (Εκκρεμεί στο τμήμα, Ολοκληρώθηκε, Δεν αφορά το τμήμα). Το τμήμα βλέπει παράθυρο που μένει μέχρι να απαντήσει: «Ολοκλήρωση καταχώρησης» (υπάρχων ή νέος ασθενής, νοσηλεία) ή «Δεν αφορά το τμήμα» με αιτιολογία, οπότε την αναλαμβάνει ο Έλεγχος Λοιμώξεων· όσες μένουν πάνω από 24 ώρες εμφανίζονται στις Επισημάνσεις και στο καμπανάκι του Ελέγχου Λοιμώξεων.', 'Samples, cultures, susceptibility (AST) and communication of critical results. It is the source of truth for microbiology. The laboratory enters sample, result and AST; a patient’s infection belongs to Surveillance. Sample requests made from an episode appear here as pending, waiting to be received. The “Notifiable diseases” tab gathers the notifications to EODY (laboratory findings and clinical notifications); a “New notification” is made right there, for an existing or a new patient; its «⋯» holds the data quality checks and the export for EARS-Net. The “Plates” tab groups the points of the environmental sampling by culture plate: “Receive plate” receives every position at once and the plate screen shows each position’s result and colony count (CFU). The laboratory does not register patients: for a positive sample it sends a “Propose a positive” to the department (positives only, with the microorganism), and the “Positive proposals” tab shows each proposal’s status (Pending in the department, Completed, Not for this department). The department sees a window that stays until it answers: “Complete the registration” (existing or new patient, admission) or “Not for this department” with a reason, which hands it to Infection Control; those left for more than 24 hours appear in Infection Control’s Alerts and bell.'),
      users: l('Προϊστάμενος και εργαζόμενοι εργαστηρίου, Ομάδα Ελέγχου Λοιμώξεων· τα τμήματα για τις προτάσεις θετικών.', 'Laboratory head and staff, Infection Control team; the departments for the positive proposals.'),
      needs: null,
      analysis: l('Καρτέλα «Μικροβιολογία & AMR»: θετικές καλλιέργειες, MDR/XDR/PDR, κρίσιμα αποτελέσματα, συρροές, αντοχή ανά μικροοργανισμό και αναλυτική λίστα.', 'Tab “Microbiology & AMR”: positive cultures, MDR/XDR/PDR, critical results, clusters, resistance per organism and the detailed line list.'),
      start: l('Ανοίξτε την ουρά εκκρεμών δειγμάτων και καταχωρίστε το πρώτο αποτέλεσμα. Ο Έλεγχος Λοιμώξεων βλέπει από προεπιλογή «Μόνο θετικά»· τα αρνητικά δεν διαγράφονται ποτέ, γιατί είναι παρονομαστές των δεικτών.', 'Open the pending sample queue and enter the first result. Infection Control sees “Positive only” by default; negatives are never deleted because they are the denominators of the indicators.'),
    },
    national: {
      what: l('Αναφορές προς τον ΕΟΔΥ και το EARS-Net, με έλεγχο ποιότητας δεδομένων πριν την αποστολή. Τα νοσήματα υποχρεωτικής δήλωσης και οι χρόνοι δήλωσης (αμέσως, 24 ώρες, εβδομάδα) είναι ο επίσημος κατάλογος του ΕΟΔΥ, 57 νοσήματα.', 'Reports to EODY and EARS-Net, with a data quality check before submission. The notifiable diseases and their deadlines (immediately, 24 hours, one week) follow the official EODY catalogue of 57 diseases.'),
      users: l('Υπεύθυνος και Μέλη Ελέγχου Λοιμώξεων.', 'Infection Control Lead and Members.'),
      needs: ['laboratory'],
      analysis: l('Καρτέλες «Μικροβιολογία & AMR» και «Αναφορές & ποιότητα δεδομένων»: ειδοποιήσεις ΕΟΔΥ με τον χρόνο δήλωσης κάθε νοσήματος, εξαγωγή EARS-Net και ελλείψεις δεδομένων. Στον φάκελο του ασθενούς, στις «Φόρμες & ερωτηματολόγια», το «Νέα δήλωση» ανοίγει τον κατάλογο των 57 νοσημάτων. Το κουμπί «Υποχρεωτικώς δηλούμενα» (εκεί, στην καρτέλα «Δηλωτέα νοσήματα» του Εργαστηρίου και στις ειδοποιήσεις ΕΟΔΥ) δείχνει όλο τον κατάλογο ανά χρόνο δήλωσης, μόνο για ανάγνωση.', 'Tabs “Microbiology & AMR” and “Reporting & data quality”: EODY notifications with the deadline of each disease, EARS-Net export and data gaps. In the patient record, under “Forms & questionnaires”, “New notification” opens the catalogue of 57 diseases. The “Notifiable diseases” button (there, in the Laboratory’s “Notifiable diseases” tab and in the EODY notifications) shows the whole catalogue by deadline, read-only.'),
      start: l('Ανοίξτε «Αναφορές & ποιότητα δεδομένων» και διορθώστε πρώτα τις ελλείψεις.', 'Open “Reporting & data quality” and fix the gaps first.'),
    },
    surveillance: {
      what: l('Ο φάκελος επιτήρησης λοίμωξης (ένα επεισόδιο έχει πολλά δείγματα· τα περισσότερα δείγματα δεν γίνονται ποτέ επεισόδιο): το «Προς έλεγχο» δείχνει τα νέα θετικά δείγματα χωρίς επεισόδιο, για άνοιγμα επεισοδίου ή «Δεν χρειάζεται επιτήρηση». Κλινική αξιολόγηση, ταξινόμηση ΛΣΦΥ, μικροβιολογία, αγωγή, απομόνωση, συσκευές, επανεκτιμήσεις και έκβαση, σε ενιαίο χρονολόγιο. Οι «Καλλιέργειες», κάτω από τους Ελέγχους στο μενού (Υπεύθυνος Ελέγχου Λοιμώξεων, Διαχειριστής), δείχνει ανά τμήμα και μήνα ποιες περιβαλλοντικές καλλιέργειες έγιναν (από τα δείγματα του Εργαστηρίου), ποιες χάθηκαν και ποιες ακολουθούν· πατώντας μια καλλιέργεια ανοίγουν τα αποτελέσματά της.', 'The infection surveillance record (one episode has many samples; most samples never become an episode): “To review” shows new positive samples with no episode, to open an episode or mark “No surveillance needed”. Clinical assessment, HAI classification, microbiology, therapy, isolation, devices, reassessments and outcome, in one timeline. «Cultures», under Checks in the menu (Infection Control Lead, Hospital Admin), shows by department and month which environmental cultures were done (from the Laboratory’s samples), missed or come next; pressing one opens its results.'),
      users: l('Ομάδα Ελέγχου Λοιμώξεων, Ιατρός Αξιολογητής, Νοσηλευτής Σύνδεσμος.', 'Infection Control team, Doctor Reviewer, Link Nurse.'),
      needs: ['laboratory'],
      analysis: l('Καρτέλες «Επιτήρηση & ΛΣΦΥ» και «Αντιμικροβιακά»: επεισόδια, επιβεβαιωμένα και πιθανά ΛΣΦΥ, ενεργές απομονώσεις, επεμβατικές συσκευές, έκβαση, χρήση αντιμικροβιακών.', 'Tabs “Surveillance & HAI” and “Antimicrobials”: episodes, confirmed and probable HAI, active isolations, invasive devices, outcome, antimicrobial use.'),
      start: l('Ανοίξτε το ενεργό επεισόδιο ενός ασθενή και συμπληρώστε την κλινική αξιολόγηση.', 'Open a patient’s active episode and fill in the clinical assessment.'),
    },
    indicators: {
      what: l('Δείκτες με ορισμό, αριθμητή, παρονομαστή και περίοδο, που υπολογίζονται από τα δεδομένα της επιτήρησης, του εργαστηρίου και τις κλινοημέρες. Χωρίς την ενότητα Επιτήρηση εμφανίζονται μόνο οι δείκτες από το εργαστήριο και τις υπόλοιπες ενότητες.', 'Indicators with a definition, numerator, denominator and period, computed from surveillance and laboratory data and patient-days. Without the Surveillance module only indicators from the laboratory and the other modules are shown.'),
      users: l('Ομάδα Ελέγχου Λοιμώξεων, Διοίκηση.', 'Infection Control team, management.'),
      needs: ['surveillance'],
      analysis: l('Δεν έχει δική του καρτέλα: οι δείκτες φαίνονται στην οθόνη «Δείκτες» και τροφοδοτούν την Επισκόπηση.', 'No tab of its own: indicators appear on the “Indicators” screen and feed the Overview.'),
      start: l('Καταχωρίστε πρώτα τις κλινοημέρες, μετά ανοίξτε τους Δείκτες.', 'Enter patient-days first, then open Indicators.'),
    },
    prevention: {
      what: l('Υγιεινή χεριών (ΠΟΥ), δέσμες μέτρων πρόληψης, αντισηπτικά και απόβλητα.', 'Hand hygiene (WHO), prevention bundles, antiseptics and waste.'),
      users: l('Ομάδα Ελέγχου Λοιμώξεων και χρήστες με αντίστοιχη αρμοδιότητα.', 'Infection Control team and users with the matching responsibility.'),
      needs: null,
      analysis: l('Καρτέλες «Πρόληψη» και «Υγιεινή χεριών»: συμμόρφωση δεσμών μέτρων, συμμόρφωση υγιεινής χεριών (στόχος ≥ 80% ΠΟΥ), απόβλητα ανά τμήμα.', 'Tabs “Prevention” and “Hand hygiene”: bundle compliance, hand hygiene compliance (WHO target ≥ 80%), waste per department.'),
      start: l('Καταχωρίστε την πρώτη παρατήρηση Υγιεινής Χεριών.', 'Enter the first hand hygiene observation.'),
    },
    controls: {
      what: l('Έλεγχοι που ανατίθενται σε τμήματα και εκτελούνται με αποτέλεσμα και τεκμηρίωση.', 'Checks assigned to departments and performed with a result and documentation.'),
      users: l('Υπεύθυνος, Προϊστάμενοι και Χρήστες Τμήματος.', 'Lead, Department Managers and Department Users.'),
      needs: null,
      analysis: l('Καρτέλα «Έλεγχοι»: εκτελέσεις, ποσοστό με εύρημα, εκπρόθεσμοι έλεγχοι, εκτελέσεις και ευρήματα ανά τμήμα. Στους Ελέγχους: «Τμήματα» (μία κάρτα ανά τμήμα, η πρώτη οθόνη), «Πρόγραμμα» και «Τήρηση» για όλους· «Ώρες εκτέλεσης» (μόνο Διαχειριστής νοσοκομείου και Ιδιοκτήτης πλατφόρμας) δείχνει ανά τμήμα πότε γίνεται στην πράξη κάθε καθημερινός έλεγχος και ποιες ώρες θα ταίριαζαν. Οι λήξεις φαρμάκων και υλικών είναι στον έλεγχο λήξεων, καρτέλα «Υλικά & λήξεις».', 'Tab “Checks”: executions, share with findings, overdue checks, executions and findings per department. In Checks: “Departments” (one card per department, the first screen), “Programme” and “Adherence” for everyone; “Execution times” (Hospital Administrator and Platform Owner only) shows per department when each daily check is really done and which times would fit. Medicine and supply expiry is in the expiry check, tab “Items & expiry”.'),
      start: l('Ορίστε έναν έλεγχο και αναθέστε τον σε ένα τμήμα. Οι προγραμματισμένες και οι εκτελεσμένες εκτελέσεις φαίνονται στο Ημερολόγιο του μενού, φίλτρο «Έλεγχοι».', 'Define a check and assign it to a department. Planned and performed executions are in the Calendar in the menu, filter “Checks”.'),
    },
    quality: {
      what: l('Συμβάντα, επιθεωρήσεις, αυτοαξιολογήσεις τμημάτων, ευρήματα και διορθωτικές και προληπτικές ενέργειες σε ελεγχόμενη ροή.', 'Incidents, audits, department self-assessments, findings and corrective actions (CAPA) in a controlled flow.'),
      users: l('Υπεύθυνος Ποιότητας, Ομάδα Ελέγχου Λοιμώξεων, κάθε εργαζόμενος για αναφορά συμβάντος.', 'Quality Manager, Infection Control team, any employee to report an incident.'),
      needs: null,
      analysis: l('Καρτέλα «Ποιότητα»: συμβάντα, συμβάντα με βλάβη, ανοιχτές και εκπρόθεσμες διορθωτικές ενέργειες, σοβαρότητα και κατάσταση.', 'Tab “Quality”: incidents, incidents with harm, open and overdue CAPA, severity and status.'),
      start: l('Αναφέρετε ένα συμβάν και ανοίξτε διορθωτική ενέργεια με υπεύθυνο και προθεσμία. Για την προετοιμασία επιθεώρησης: Επιθεωρήσεις › Αυτοαξιολόγηση, επιλέξτε ερωτηματολόγιο και τμήματα και ενεργοποιήστε την για να τη δουν τα τμήματα· η λίστα δείχνει πρώτα τον τρέχοντα γύρο (τις ανοιχτές, με την πιο πρόσφατη προθεσμία).', 'Report an incident and open a corrective action with an owner and due date. To prepare for an audit: Audits › Self-assessment, choose a questionnaire and departments and release it for the departments to see; the list shows the current round first (the open ones, latest due date first).'),
    },
    training: {
      what: l('Εκπαιδευτικά προγράμματα, συμμετέχοντες, ολοκληρώσεις, αξιολογήσεις, πιστοποιητικά και οι κλινικές «Κάρτες τσέπης» (σκορ, αναζωογόνηση, επείγοντα, πρόληψη λοιμώξεων).', 'Training programmes, participants, completions, assessments, certificates and the clinical “Pocket cards” (scores, resuscitation, emergencies, infection prevention).'),
      users: l('Διαχειριστές εκπαίδευσης, που δέχονται ή απορρίπτουν τις «Αιτήσεις συμμετοχής»· τα τμήματα βλέπουν «Οι δικές μου | Του τμήματός μου | Όλο το νοσοκομείο»: στις δικές τους ανοίγουν την εκπαίδευση με «Έναρξη» / «Συνέχεια» (Υλικό, Ερωτήσεις, Αξιολόγηση, Υποβολή, και μετά το αποτέλεσμα με το πιστοποιητικό)· στα άλλα δύο βλέπουν μόνο προγράμματα, με τη συμμετοχή του τμήματος σε αριθμούς και «Αίτηση συμμετοχής» όπου δεν συμμετέχουν (ακυρώνεται όσο περιμένει· η απάντηση έρχεται στις ειδοποιήσεις). Κάθε γραμμή ανοίγει τη σελίδα του προγράμματος μόνο για ανάγνωση (στοιχεία, υλικό, η συμμετοχή μου, συμμετοχή τμήματος). Οι Προϊστάμενοι τμημάτων (και του Εργαστηρίου) φτιάχνουν «Νέα εκπαίδευση τμήματος» (Ενδοτμηματική) για το τμήμα τους (με δύο τμήματα διαλέγουν ποιο), προσθέτουν υλικό ήδη στη φόρμα και επιλέγουν συμμετέχοντες από το προσωπικό· μια ολοκληρωμένη ή ακυρωμένη αλλάζει μόνο με «Αιτιολογία τροποποίησης», που φαίνεται στο «Ιστορικό τροποποιήσεων». Όλοι ανοίγουν τα αρχεία κάθε προγράμματος με το «Άνοιγμα»· οι άλλοι ρόλοι μόνο διαβάζουν.', 'Training managers, who accept or reject the “Participation requests”; the departments see “Mine | My department | Whole hospital”: in their own they open the training with “Start” / “Continue” (Material, Questions, Evaluation, Submit, then the result with the certificate); the other two list programmes only, with the department’s participation in numbers and “Request to attend” where they do not take part (it can be cancelled while it waits; the answer arrives in the notifications). Each line opens the programme’s read-only page (details, material, my participation, department participation). The department heads (the laboratory’s too) create a “New department training” (Intra-departmental) for their department (with two departments they choose which), add material already in the form and choose participants from its staff; a completed or cancelled one changes only with a “Reason for the amendment”, shown in the “Amendment history”. Everyone opens every programme’s files with “Open”; the other roles only read.'),
      needs: null,
      analysis: l('Καρτέλα «Εκπαίδευση»: ποσοστό ολοκλήρωσης, εκπρόθεσμες αναθέσεις, μέση βαθμολογία, ανά τμήμα.', 'Tab “Training”: completion rate, overdue assignments, average score, per department.'),
      start: l('Δημιουργήστε ένα πρόγραμμα και, στους «Συμμετέχοντες», «Ανάθεση σε τμήματα»: όλοι οι ενεργοί εργαζόμενοι των τμημάτων, και αν θέλετε όσοι προστεθούν αργότερα.', 'Create a programme and, in “Participants”, “Assign to departments”: all active employees of the departments, and if you wish people added later.'),
    },
    governance: {
      what: l('Επιτροπές (συνεδριάσεις, θέματα, πρακτικά, αποφάσεις) και ελεγχόμενα Έγγραφα με κύκλο ζωής από προσχέδιο έως δημοσίευση και αρχειοθέτηση.', 'Committees (meetings, agenda, minutes, decisions) and controlled Documents with a lifecycle from draft to publication and archiving.'),
      users: l('Γραμματεία Επιτροπής, Υπεύθυνος, εξουσιοδοτημένοι χρήστες.', 'Committee Secretariat, Lead, authorized users.'),
      needs: null,
      analysis: l('Καρτέλα «Διακυβέρνηση»: ελεγχόμενα έγγραφα και έγγραφα προς αναθεώρηση, συνεδριάσεις επιτροπών και εκκρεμή πρακτικά.', 'Tab “Governance”: controlled documents and documents due for review, committee meetings and pending minutes.'),
      start: l('Συνεδριάσεις & αποφάσεις › Επιτροπές: προγραμματίστε την πρώτη συνεδρίαση· Έγγραφα & κανονισμοί › Έγγραφα: δημιουργήστε το πρώτο έγγραφο.', 'Meetings & decisions › Committees: schedule the first meeting; Documents & regulations › Documents: create the first document.'),
    },
    kitchen: {
      what: l('Κουζίνα κατά HACCP σε έξι καρτέλες (Σήμερα, Παραγγελίες & Παραλαβές, Αποθήκη, Παραγωγή, Επαλήθευση & Ανάκληση, Σχέδιο HACCP): παραγγελίες και παραλαβές και απόθεμα ανά παρτίδα, ημέρα παραγωγής με τις καταγραφές της, κρίσιμα όρια, επαλήθευση, ιχνηλασιμότητα, σχέδιο ανάκλησης, πραγματική ανάκληση με δέσμευση παρτίδων και άσκηση ανάκλησης.', 'Kitchen under HACCP in six tabs (Today, Orders & receipts, Storage, Production, Verification & recall, HACCP plan): orders and receipts and stock by batch, the production day with its records, critical limits, verification, traceability, the recall plan, real recalls that hold their batches and the recall drill.'),
      users: l('Υπεύθυνος κουζίνας, Υπεύθυνος Ποιότητας. Ο Διαχειριστής Νοσοκομείου βλέπει μόνο.', 'Kitchen lead, Quality Manager. The Hospital Admin only reads.'),
      needs: null,
      analysis: l('Καρτέλα «Ποιότητα & ασφάλεια τροφίμων».', 'Tab “Food quality & safety”.'),
      start: l('Σχέδιο HACCP › ορίστε τα κρίσιμα όρια· Παραγγελίες & Παραλαβές › Παραλαβές: καταχωρίστε την πρώτη παραλαβή με «Παραλαβή»· Σήμερα: ανοίξτε την ημέρα με «Άνοιγμα ημέρας».', 'HACCP plan › set the critical limits; Orders & receipts › Receipts: record the first receipt with “Receipt”; Today: open the day with “Open today”.'),
    },
    dialysis: {
      what: l('Αιμοκάθαρση σε τέσσερις καρτέλες (Σήμερα, Ασθενείς & προσπελάσεις, Συμβάντα αιμοκάθαρσης, Δείκτες): πρόγραμμα και βάρδιες, συνεδρίες, αγγειακές προσπελάσεις, συμβάντα NHSN (θετική αιμοκαλλιέργεια, έναρξη ενδοφλέβιου αντιβιοτικού, σημεία λοίμωξης στην προσπέλαση) με τον κανόνα των 21 ημερών και δείκτες ανά 100 μήνες-ασθενή.', 'Dialysis in four tabs (Today, Patients & accesses, Dialysis events, Indicators): schedule and shifts, sessions, vascular access, NHSN events (positive blood culture, IV antimicrobial start, signs of access infection) with the 21-day rule and rates per 100 patient-months.'),
      users: l('Ομάδα Ελέγχου Λοιμώξεων, Διαχειριστής Νοσοκομείου, προσωπικό τμήματος «Μονάδα αιμοκάθαρσης».', 'Infection Control team, Hospital Admin, staff of a “Dialysis unit” department.'),
      needs: null,
      analysis: l('Δεν έχει καρτέλα στις Αναλύσεις: οι δείκτες είναι στην καρτέλα «Δείκτες» της ενότητας.', 'No tab in Analysis: the rates are in the module’s “Indicators” tab.'),
      start: l('Ασθενείς & προσπελάσεις › «Ασθενής»: καταχωρίστε τους ασθενείς με πρόγραμμα και προσπέλαση· Δείκτες › «Μηνιαία μέτρηση»: την πρώτη μηνιαία μέτρηση.', 'Patients & accesses › “Patient”: register the patients with schedule and access; Indicators › “Monthly census”: the first monthly census.'),
    },
    suppliers: {
      what: l('Μητρώο προμηθευτών με αξιολογήσεις και πιστοποιητικά, ειδοποίηση για ληγμένα πιστοποιητικά και φόρμα αντικατάστασης για τον προμηθευτή· τα πιστοποιητικά που αντικαταστάθηκαν πηγαίνουν στα «Παλαιότερα».', 'Supplier register with evaluations and certificates, expired-certificate notices and a replacement form for the supplier; replaced certificates go to «Older».'),
      users: l('Υπεύθυνος Ποιότητας, Διαχειριστής Νοσοκομείου.', 'Quality Manager, Hospital Admin.'),
      needs: null,
      analysis: l('Καρτέλα «Ποιότητα & ασφάλεια τροφίμων»: πιστοποιητικά που λήγουν ή έληξαν.', 'Tab “Food quality & safety”: certificates expiring or expired.'),
      start: l('Καταχωρίστε τους προμηθευτές με το «Νέος προμηθευτής», με το email τους και τα πιστοποιητικά τους. Τα «Πρότυπα αξιολόγησης» έχουν δικό τους κουμπί δίπλα στην Εξαγωγή· τα «Πιστοποιητικά προς ανανέωση» ανοίγουν από τον μετρητή τους στη λίστα.', 'Enter the suppliers with «New supplier», with their email and certificates. The «Evaluation templates» have their own button beside Export; the «Certificates to renew» open from their count in the list.'),
    },
    interviews: {
      what: l('Αιτήσεις και συνεντεύξεις υποψηφίων: θέση, εκπαίδευση, γλώσσες, προηγούμενοι εργοδότες, αξιολογητές και απόφαση.', 'Candidate applications and interviews: position, education, languages, previous employers, evaluators and decision.'),
      users: l('Γραφείο Προσωπικού, Διαχειριστής Νοσοκομείου.', 'HR office, Hospital Admin.'),
      needs: null,
      analysis: l('Δεν έχει καρτέλα Ανάλυσης· ο κατάλογος δείχνει υποψηφίους ανά θέση και απόφαση.', 'No Analysis tab; the list shows candidates by position and decision.'),
      start: l('Καταχωρίστε τον πρώτο υποψήφιο.', 'Enter the first candidate.'),
    },
    analysis: {
      what: l('Αναλύσεις ανά περίοδο και τμήμα για κάθε ενότητα, με σύγκριση ετών και εκτύπωση.', 'Analyses by period and department for every module, with year comparison and printing.'),
      users: l('Διαχειριστής Νοσοκομείου, Υπεύθυνος Ελέγχου Λοιμώξεων, Διευθυντής.', 'Hospital Admin, Infection Control Lead, Director.'),
      needs: null,
      analysis: l('Είναι η ίδια η οθόνη Ανάλυση.', 'It is the Analysis screen itself.'),
      start: l('Επιλέξτε έτος και τμήμα στην οθόνη Ανάλυση.', 'Choose a year and a department on the Analysis screen.'),
    },
    executive: {
      what: l('Μία οθόνη για τον Διευθυντή: όλοι οι κρίσιμοι δείκτες του νοσοκομείου με φίλτρα περιόδου και τμήματος, τάσεις, σύγκριση και αναφορά σε PDF.', 'One screen for the Director: every key measure of the hospital with period and department filters, trends, comparison and a PDF report.'),
      users: l('Διοικητής / Γενικός Διευθυντής, Διαχειριστής Νοσοκομείου.', 'Hospital Director (CEO), Hospital Admin.'),
      needs: ['analysis'],
      analysis: l('Διαβάζει τα ίδια μεγέθη με την Ανάλυση, συνοπτικά.', 'Reads the same measures as Analysis, in summary.'),
      start: l('Δώστε σε έναν χρήστη τον ρόλο «Διοικητής / Γενικός Διευθυντής».', 'Give a user the “Hospital Director (CEO)” role.'),
    },
    occupational_health: {
      what: l('Επισκέψεις Ιατρικής της Εργασίας, εμβολιασμοί και επανέλεγχοι εργαζομένων. Τα ιατρικά στοιχεία μένουν χωριστά από το Γραφείο Προσωπικού.', 'Occupational physician visits, vaccinations and employee follow-ups. Medical data stays separate from the HR Office.'),
      users: l('Ιατρός Εργασίας (το Γραφείο Προσωπικού δεν βλέπει ιατρικά στοιχεία).', 'Occupational Physician (HR does not see medical data).'),
      needs: null,
      analysis: l('Καρτέλα «Εργαζόμενοι»: εμβολιαστική κάλυψη, επισκέψεις, εκπρόθεσμοι επανέλεγχοι. Μόνο συγκεντρωτικά και μόνο με το κατάλληλο δικαίωμα.', 'Tab “Employees”: vaccination coverage, visits, overdue follow-ups. Aggregated only, and only with the right permission.'),
      start: l('Καταχωρίστε την πρώτη επίσκεψη ή τον πρώτο εμβολιασμό.', 'Enter the first visit or vaccination.'),
    },
    pharmacy: {
      what: l('Κατανάλωση και χορηγήσεις αντιμικροβιακών, εγκρίσεις περιορισμένης χρήσης, σύνδεση με την αγωγή της επιτήρησης.', 'Antimicrobial consumption and dispensing, restricted-use approvals, link with surveillance therapy.'),
      users: l('Φαρμακείο, Ομάδα Ελέγχου Λοιμώξεων.', 'Pharmacy, Infection Control team.'),
      needs: null,
      analysis: l('Καρτέλα «Αντιμικροβιακά»: αγωγές, σε αναμονή έγκρισης, συχνότερες ουσίες. Εμφανίζεται αν είναι ανοιχτή η Επιτήρηση ή το Φαρμακείο.', 'Tab “Antimicrobials”: therapies, pending approval, most used agents. Shown if Surveillance or Pharmacy is on.'),
      start: l('Δείτε τις εκκρεμείς εγκρίσεις αντιβιοτικών.', 'Review the pending antibiotic approvals.'),
    },
    prevalence_survey: {
      what: l('Περιοδικές μελέτες επιπολασμού (PPS): πόσοι ασθενείς έχουν ΛΣΦΥ και πόσοι λαμβάνουν αντιβιοτικά σε μία ημέρα.', 'Periodic point prevalence surveys (PPS): how many patients have HAI and how many receive antibiotics on a given day.'),
      users: l('Ομάδα Ελέγχου Λοιμώξεων.', 'Infection Control team.'),
      needs: null,
      analysis: l('Καρτέλα «Μελέτη επιπολασμού»: επιπολασμός ΛΣΦΥ, χρήση αντιβιοτικών και σύγκριση με την προηγούμενη μέτρηση, τάση ανά μέτρηση.', 'Tab “Prevalence survey”: HAI prevalence, antibiotic use and comparison with the previous survey, trend per survey.'),
      start: l('Κέντρο Διαχείρισης › Επιπολασμός λοιμώξεων (PPS): καταχωρίστε την πρώτη μέτρηση.', 'Management Centre › Prevalence survey (PPS): enter the first survey.'),
    },
    lira: {
      what: l('Ο βοηθός LIRA και οι διερευνήσεις εξάρσεων. Χωρίς πάροχο AI, η LIRA λειτουργεί με τους ενσωματωμένους κανόνες της. Λειτουργεί μόνο πάνω σε δεδομένα που ο χρήστης δικαιούται ήδη να δει.', 'The LIRA assistant and outbreak investigations. Without an AI provider, LIRA works with its built-in rules. It works only on data the user is already entitled to see.'),
      users: l('Ομάδα Ελέγχου Λοιμώξεων, Διαχειριστής Νοσοκομείου (σύνδεση παρόχου).', 'Infection Control team, Hospital Admin (provider connection).'),
      needs: null,
      analysis: l('Καρτέλα «Διερευνήσεις εξάρσεων»: διερευνήσεις (ενεργές, κλειστές, μέσος χρόνος ολοκλήρωσης), ενεργές συρροές, κατανομή ανά μικροοργανισμό και μήνα.', 'Tab “Outbreak investigations”: investigations (active, closed, average time to close), active clusters, distribution per organism and month.'),
      start: l('Κέντρο Διαχείρισης › LIRA & τεχνητή νοημοσύνη: συνδέστε πάροχο (προαιρετικά). Οι διερευνήσεις γίνονται από Επιτήρηση › Εξάρσεις.', 'Management Centre › LIRA & AI: connect a provider (optional). Investigations are run from Surveillance › Outbreaks.'),
    },
  },

  // Chapter 6: roles.
  roles: [
    ['platform_owner', l('Δημιουργεί νοσοκομεία, ορίζει πακέτο και ενότητες, διαχειρίζεται Demo, κεντρικές βιβλιοθήκες και ρυθμίσεις πλατφόρμας. Δεν βλέπει κλινικά στοιχεία ασθενών.', 'Creates hospitals, sets package and modules, manages demos, central libraries and platform settings. Does not see patient clinical data.')],
    ['hospital_admin', l('Στήνει το νοσοκομείο: τμήματα, χρήστες και ρόλοι, βιβλιοθήκες, κλινοημέρες, δείκτες και ρυθμίσεις του Κέντρου Διαχείρισης.', 'Sets up the hospital: departments, users and roles, libraries, patient-days, indicators and Management Centre settings.')],
    ['infection_control_lead', l('Ηγείται του προγράμματος ελέγχου λοιμώξεων: επιτήρηση, πρόληψη, έλεγχοι, αναλύσεις. Παίρνει άμεση κάρτα για κάθε νέα αναφορά λοίμωξης, νόσημα υποχρεωτικής δήλωσης, ατύχημα έκθεσης εργαζομένου και δείκτη που βγήκε εκτός στόχου ή επανήλθε.', 'Leads the infection control programme: surveillance, prevention, checks, analysis. Gets a live card for every new infection report, notifiable disease, employee exposure incident and indicator that went off target or came back.')],
    ['infection_control_member', l('Εκτελεί την καθημερινή επιτήρηση και πρόληψη υπό τον Υπεύθυνο και διαχειρίζεται την εκπαίδευση: προγράμματα, συμμετέχοντες και «Ανάθεση σε τμήματα». Παίρνει άμεση κάρτα για κάθε νέα αναφορά λοίμωξης, νόσημα υποχρεωτικής δήλωσης, ατύχημα έκθεσης εργαζομένου και δείκτη που βγήκε εκτός στόχου ή επανήλθε.', 'Performs daily surveillance and prevention under the Lead and manages training: programmes, participants and “Assign to departments”. Gets a live card for every new infection report, notifiable disease, employee exposure incident and indicator that went off target or came back.')],
    ['department_manager', l('Βλέπει την εικόνα του τμήματός του και τις εκκρεμότητές του, ολοκληρώνει ό,τι του ανατίθεται, φτιάχνει το μηνιαίο πρόγραμμα βαρδιών (Πρόγραμμα βαρδιών › Αυτόματη δημιουργία) και εκπαιδεύσεις του τμήματός του (Εκπαίδευση › Νέα εκπαίδευση τμήματος). Παίρνει άμεση κάρτα όταν ένας δείκτης του τμήματος βγει εκτός στόχου ή επανέλθει.', 'Sees their department’s picture and pending items and completes what is assigned, makes the monthly shift roster (Shift roster › Make automatically) and their department’s trainings (Training › New department training). Gets a live card when one of the department’s indicators goes off target or comes back.')],
    ['department_user', l('Εκτελεί τις εργασίες που ανατίθενται στο τμήμα του, με τις ελάχιστες απαραίτητες πληροφορίες.', 'Performs the tasks assigned to their department, with the minimum necessary information.')],
    ['link_nurse', l('Συνδετικός κρίκος του τμήματος με την ομάδα ελέγχου λοιμώξεων.', 'The department’s link to the infection control team.')],
    ['laboratory_head', l('Προϊστάμενος εργαστηρίου: ό,τι ο εργαζόμενος, και επιπλέον επικυρώνει αποτελέσματα, επικοινωνεί τα κρίσιμα, ταξινομεί την αντοχή, επανανοίγει εγγραφές και εξάγει λίστες, βλέπει τα «Δηλωτέα νοσήματα» και αλλάζει επικυρωμένο αποτέλεσμα· βλέπει τους «Εργαζόμενους» του τμήματός του και έχει τον «Κάδο». Στην «Εκπαίδευση» δημιουργεί και διορθώνει τις εκπαιδεύσεις του εργαστηρίου (και του δεύτερου τμήματός του), όπως ο Προϊστάμενος τμήματος.', 'Laboratory head: everything the staff do, and also validates results, communicates critical results, classifies resistance, reopens records and exports lists, sees “Notifiable diseases” and changes a validated result; sees the “Employees” of the own department and has the “Recycle bin”. In “Training” they create and correct the laboratory’s trainings (and those of their second department), like a Department Manager.')],
    ['laboratory', l('Εργαζόμενος εργαστηρίου: καταχωρίζει δείγματα, τρυβλία και αποτελέσματα και στέλνει «Πρόταση θετικού» στο τμήμα· δεν καταχωρίζει ασθενείς, δεν επικυρώνει, δεν επανανοίγει, δεν αλλάζει επικυρωμένο αποτέλεσμα και δεν έχει «Εξαγωγή», «Δηλωτέα νοσήματα», «Εργαζόμενους» ούτε «Κάδο». Βλέπει την «Εκπαίδευση» και ανοίγει το υλικό των προγραμμάτων.', 'Laboratory staff: enter samples, plates and results and send a “Propose a positive” to the department; they do not register patients, validate, reopen or change a validated result, and have no “Export”, “Notifiable diseases”, “Employees” or “Recycle bin”. They see “Training” and open the programmes’ material.')],
    ['doctor_reviewer', l('Αξιολογεί κλινικά τα επεισόδια επιτήρησης.', 'Clinically reviews surveillance episodes.')],
    ['quality_manager', l('Διαχειρίζεται συμβάντα, επιθεωρήσεις, ευρήματα και διορθωτικές ενέργειες, την κουζίνα (HACCP): όρια, σχέδιο HACCP και επαλήθευση, και την εκπαίδευση: προγράμματα, συμμετέχοντες και «Ανάθεση σε τμήματα». Παίρνει άμεση κάρτα όταν ένας δείκτης βγει εκτός στόχου ή επανέλθει, και όταν μια διορθωτική ενέργεια που άνοιξε περάσει σε επαλήθευση ή κλείσει.', 'Manages incidents, audits, findings and corrective actions, the kitchen (HACCP): limits, HACCP plan and verification, and training: programmes, participants and “Assign to departments”. Gets a live card when an indicator goes off target or comes back, and when a corrective action they opened is ready for verification or closed.')],
    ['committee_secretariat', l('Οργανώνει συνεδριάσεις, πρακτικά και αποφάσεις επιτροπών.', 'Organizes committee meetings, minutes and decisions.')],
    ['pharmacy', l('Παρακολουθεί κατανάλωση και εγκρίσεις αντιμικροβιακών και παραδίδει τα εγκεκριμένα φάρμακα των αιτημάτων αντικατάστασης ληγμένων.', 'Tracks antimicrobial consumption and approvals and delivers the approved medicines of the expired items replacement requests.')],
    ['occupational_physician', l('Διαχειρίζεται επισκέψεις και εμβολιασμούς εργαζομένων. Έχει πρόσβαση στα ιατρικά στοιχεία.', 'Manages employee visits and vaccinations. Has access to the medical data.')],
    ['hospital_director', l('Βλέπει τους Δείκτες: Επισκόπηση και μία καρτέλα ανά περιοχή (Λοιμώξεις & μικροβιολογία, Αντιμικροβιακά, Πρόληψη & έλεγχοι, Οργανισμός), με μία γραμμή φίλτρων (περίοδος, τμήμα, σύγκριση) και εξαγωγή. Δεν καταχωρίζει.', 'Sees Indicators: an overview and one tab per area (Infections & microbiology, Antimicrobials, Prevention & checks, Organization), with one filter row (period, department, comparison) and export. Records nothing.')],
    ['division_director', l('Εποπτεύει τα τμήματα της διεύθυνσής του από την Αρχική (προσωπικό, βάρδιες, αιτήματα, εκπαίδευση, γρίπη, υγιεινή χεριών, πτώσεις και κατακλίσεις) και βλέπει μόνο για ανάγνωση βάρδιες, προσωπικό, ελέγχους, μητρώα και αναφορές συμβάντων τους. Στην Εκπαίδευση έχει την καρτέλα «Της διεύθυνσής μου» και δημιουργεί εκπαίδευση για τα τμήματα της διεύθυνσής του. Βλέπει τους υποψηφίους της διεύθυνσής του (επαγγελματικά στοιχεία και βιογραφικό) και δίνει τη γνώμη του: Προτείνω, Επιφύλαξη, Απορρίπτω ή Εγκρίνω. Οι γνώμες των άλλων φαίνονται αφού υποβάλει τη δική του. Στο Ημερολόγιο, στον «Μήνα», βλέπει από τους ελέγχους μόνο όσους δεν έγιναν στην ώρα τους· στα «Μητρώα τμημάτων» διαβάζει τους δείκτες των μητρώων χωρίς ονόματα. Εγκρίνει ή απορρίπτει τα αιτήματα αντικατάστασης ληγμένων των τμημάτων του («Αντικαταστάσεις»).', 'Oversees the departments of their division from Home (staff, rosters, requests, training, flu, hand hygiene, falls and pressure ulcers) and reads their rosters, staff, checks, registers and incident reports. In Training they have the “My division” tab and create trainings for the departments of their division. Sees the candidates of their own division (professional data and CV) and gives an opinion: Propose, Reserve, Reject or Approve. Other opinions show once their own is submitted. In the Calendar’s “Month” they see only the checks not done on time; in “Department registers” they read the registers’ indicators without names. Approves or rejects the expired items replacement requests of their departments (“Replacements”).')],
    ['hr_office', l('Διοικητικό μητρώο εργαζομένων, χωρίς πρόσβαση σε ιατρικά στοιχεία.', 'Administrative employee registry, without access to medical data.')],
    ['staff_user', l('Βλέπει την Αρχική, την «Η εκπαίδευσή μου» (μόνο τις δικές του εκπαιδεύσεις και πιστοποιητικά) και τη Βιβλιοθήκη και αναφέρει συμβάντα· βλέπει μόνο τις δικές του αναφορές. Δεν βλέπει δεδομένα του τμήματός του (ασθενείς, ελέγχους, συναντήσεις, μητρώα) και δεν έχει Κάδο.', 'Sees the Home page, “My training” (only their own trainings and certificates) and the Library and reports incidents; sees only their own reports. They do not see their department’s data (patients, controls, meetings, registers) and have no recycle bin.')],
  ],
  rolesNote: l(
    'Τα ακριβή δικαιώματα κάθε ρόλου φαίνονται στο Κέντρο Διαχείρισης › Χρήστες & ρόλοι. Ένας ρόλος δεν μπορεί να χρησιμοποιήσει ενότητα που είναι κλειδωμένη για το νοσοκομείο.',
    'The exact permissions of each role are shown in Management Centre › Users & roles. A role cannot use a module that is locked for the hospital.'
  ),

  // Chapter 7: terminology of the platform and of the modules (the Help Centre glossary reads it).
  terms: [
    { term: l('Οργανισμός', 'Organization'), def: l('Ένα νοσοκομείο ή μια κλινική στην πλατφόρμα, με δικούς του χρήστες και δεδομένα.', 'A hospital or clinic on the platform, with its own users and data.') },
    { term: l('Ιδιοκτήτης πλατφόρμας', 'Platform Owner'), def: l('Ο ιδιοκτήτης της πλατφόρμας. Δημιουργεί οργανισμούς και ορίζει τι βλέπει ο καθένας, χωρίς πρόσβαση σε κλινικά δεδομένα.', 'The platform owner. Creates organizations and sets what each one sees, without access to clinical data.') },
    { term: l('Διαχειριστής Νοσοκομείου', 'Hospital Admin'), def: l('Ο υπεύθυνος που στήνει και διαχειρίζεται έναν οργανισμό.', 'The person who sets up and manages one organization.') },
    { term: l('Προφίλ λειτουργίας', 'Operating profile'), def: l('Η επιλογή του Ιδιοκτήτη πλατφόρμας για το τι χρησιμοποιεί ένα νοσοκομείο: πακέτο, ενότητες και πρόσθετα.', 'The Platform Owner’s choice of what a hospital uses: package, modules and add-ons.') },
    { term: l('Πακέτο', 'Package'), def: l('Έτοιμος συνδυασμός ενοτήτων: Βασική καταγραφή, Εργαστήριο & Επιτήρηση, Πλήρες πρόγραμμα. Είναι συντόμευση, όχι περιορισμός.', 'A ready-made combination of modules: Basic records, Laboratory & surveillance, Full programme. It is a shortcut, not a limit.') },
    { term: l('Ενότητα', 'Module'), def: l('Ένα τμήμα της πλατφόρμας, π.χ. Εργαστήριο ή Έλεγχοι, που ανοίγει ή κλείνει ανεξάρτητα.', 'A part of the platform, e.g. Laboratory or Checks, switched on or off independently.') },
    { term: l('Πρόσθετο', 'Add-on'), def: l('Ενότητα εκτός πακέτου: Υγεία εργαζομένων, Φαρμακείο, Μελέτη επιπολασμού, LIRA & τεχνητή νοημοσύνη.', 'A module outside the packages: Occupational health, Pharmacy, Prevalence survey, LIRA & AI.') },
    { term: l('Κλείδωμα / Ξεκλείδωμα', 'Lock / Unlock'), def: l('Κλειδωμένη ενότητα κρύβεται από όλους τους χρήστες του νοσοκομείου. Τα δεδομένα της διατηρούνται.', 'A locked module is hidden from every user of the hospital. Its data is kept.') },
    { term: l('Προσαρμοσμένο', 'Custom'), def: l('Συνδυασμός ενοτήτων που δεν ταυτίζεται με κανένα πακέτο.', 'A combination of modules that matches no package.') },
    { term: l('Προαπαιτούμενο', 'Prerequisite'), def: l('Ενότητα που χρειάζεται μια άλλη για να έχει νόημα, π.χ. οι Δείκτες χρειάζονται την Επιτήρηση. Η πλατφόρμα προειδοποιεί, δεν μπλοκάρει.', 'A module that needs another to make sense, e.g. Indicators need Surveillance. The platform warns; it does not block.') },
    { term: l('Demo', 'Demo'), def: l('Χρονικά περιορισμένη πρόσβαση με αποκλειστικά συνθετικά δεδομένα, χωρίς πραγματικούς ασθενείς.', 'Time-limited access with synthetic data only, without real patients.') },
    { term: l('Εύρος', 'Scope'), def: l('Το σύνολο των δεδομένων που ένας χρήστης δικαιούται να δει: ο οργανισμός και τα τμήματά του.', 'The set of data a user is entitled to see: the organization and its departments.') },
    { term: l('Δικαίωμα', 'Capability'), def: l('Μία συγκεκριμένη ενέργεια που επιτρέπεται, π.χ. «δημιουργία επιτήρησης». Οι ρόλοι είναι σύνολα δικαιωμάτων.', 'One specific permitted action, e.g. “create surveillance”. Roles are sets of capabilities.') },
    { term: l('Επεισόδιο επιτήρησης', 'Surveillance episode'), def: l('Ο ενιαίος φάκελος μιας πιθανής λοίμωξης, από την αξιολόγηση έως την έκβαση.', 'The single record of a possible infection, from assessment to outcome.') },
    { term: l('Δέσμη μέτρων', 'Bundle'), def: l('Ομάδα πρακτικών πρόληψης που αξιολογείται με Ναι/Όχι/Δ/Ε, π.χ. CLABSI, CAUTI.', 'A group of prevention practices assessed Yes/No/N/A, e.g. CLABSI, CAUTI.') },
    { term: l('Διορθωτική / προληπτική ενέργεια', 'Corrective / preventive action (CAPA)'), def: l('Διορθωτική και προληπτική ενέργεια, με υπεύθυνο και προθεσμία, που ανοίγει από ένα εύρημα ή συμβάν.', 'Corrective and preventive action, with an owner and due date, opened from a finding or incident.') },
    { term: l('Κλινοημέρες', 'Patient-days'), def: l('Ο αριθμός ημερών νοσηλείας. Είναι ο παρονομαστής των περισσότερων δεικτών.', 'The number of days of hospital stay. The denominator of most indicators.') },
    { term: l('Κρίσιμο αποτέλεσμα', 'Critical result'), def: l('Εργαστηριακό αποτέλεσμα που απαιτεί άμεση ενημέρωση. Η ενημέρωση καταγράφεται με χρόνο και υπεύθυνο.', 'A laboratory result that requires immediate notification. The notification is recorded with time and person.') },
    { term: l('ΕΟΔΥ / EARS-Net', 'EODY / EARS-Net'), def: l('Εθνικός Οργανισμός Δημόσιας Υγείας και ευρωπαϊκό δίκτυο επιτήρησης αντιμικροβιακής αντοχής, προς τα οποία γίνονται οι αναφορές.', 'EODY, the Greek National Public Health Organization, and EARS-Net, the European antimicrobial resistance surveillance network, to which reports are made.') },
    { term: l('Συρροή / έξαρση', 'Cluster / outbreak'), def: l('Ομάδα σχετιζόμενων περιστατικών που απαιτεί διερεύνηση.', 'A group of related cases that requires investigation.') },
    { term: l('Ιστορικό', 'Audit trail'), def: l('Το αμετάβλητο αρχείο των σημαντικών ενεργειών: ποιος, τι, πότε.', 'The immutable record of significant actions: who, what, when.') },
    // Clinical and operational terms of the modules.
    { term: l('ΛΣΦΥ', 'HAI'), def: l('Λοίμωξη σχετιζόμενη με τη φροντίδα υγείας: λοίμωξη που εμφανίζεται κατά τη νοσηλεία ή εξαιτίας της φροντίδας και δεν υπήρχε ούτε επωαζόταν κατά την εισαγωγή.', 'Healthcare-associated infection: an infection that appears during the stay or because of care and was neither present nor incubating on admission.') },
    { term: l('Πρόληψη και έλεγχος λοιμώξεων', 'IPC'), def: l('Τα μέτρα και η οργάνωση που εμποδίζουν τη μετάδοση λοιμώξεων σε ασθενείς και προσωπικό.', 'Infection prevention and control: the measures and organization that stop infections spreading to patients and staff.') },
    { term: l('Αντιμικροβιακή αντοχή (AMR)', 'AMR'), def: l('Η ικανότητα ενός μικροοργανισμού να επιβιώνει παρά τα αντιμικροβιακά φάρμακα που κάποτε τον σκότωναν.', 'Antimicrobial resistance: the ability of an organism to survive antimicrobials that once killed it.') },
    { term: l('Αντιβιόγραμμα (AST)', 'AST'), def: l('Έλεγχος ευαισθησίας ενός μικροοργανισμού σε αντιμικροβιακούς παράγοντες.', 'Antimicrobial susceptibility testing of an organism.') },
    { term: l('MDR', 'MDR'), def: l('Πολυανθεκτικός μικροοργανισμός, σύμφωνα με τον ενεργό ορισμό και την έκδοσή του.', 'Multidrug-resistant organism, according to the active definition and its version.') },
    { term: l('XDR', 'XDR'), def: l('Μικροοργανισμός με εκτεταμένη αντοχή, σύμφωνα με τον ενεργό ορισμό και την έκδοσή του.', 'Extensively drug-resistant organism, according to the active definition and its version.') },
    { term: l('PDR', 'PDR'), def: l('Μικροοργανισμός ανθεκτικός σε όλους τους αντιμικροβιακούς παράγοντες, σύμφωνα με τον ενεργό ορισμό και την έκδοσή του.', 'Pandrug-resistant organism, according to the active definition and its version.') },
    { term: l('MRSA / VRE / CPE / ESBL', 'MRSA / VRE / CPE / ESBL'), def: l('Ανθεκτικά μικρόβια που παρακολουθούνται ιδιαίτερα: MRSA, χρυσίζων σταφυλόκοκκος ανθεκτικός στη μεθικιλλίνη· VRE, εντερόκοκκος ανθεκτικός στη βανκομυκίνη· CPE, εντεροβακτηριακά που παράγουν καρβαπενεμάση· ESBL, β-λακταμάσες ευρέος φάσματος.', 'Resistant organisms followed closely: MRSA, methicillin-resistant Staphylococcus aureus; VRE, vancomycin-resistant enterococcus; CPE, carbapenemase-producing Enterobacterales; ESBL, extended-spectrum beta-lactamases.') },
    { term: l('Καθορισμένη ημερήσια δόση (DDD)', 'DDD'), def: l('Η μέση ημερήσια δόση συντήρησης ενός φαρμάκου για ενήλικα· μονάδα μέτρησης της κατανάλωσης αντιμικροβιακών.', 'Defined daily dose: the average adult maintenance dose a day; the unit of antimicrobial consumption.') },
    { term: l('Μελέτη επιπολασμού', 'Point prevalence survey'), def: l('Καταγραφή σε μία ημέρα όλων των νοσηλευόμενων με λοίμωξη ή με αντιμικροβιακή αγωγή.', 'A count, on a single day, of every inpatient with an infection or on antimicrobial therapy.') },
    { term: l('Λοίμωξη αιματικής ροής', 'Bloodstream infection (BSI)'), def: l('Λοίμωξη με θετική αιμοκαλλιέργεια, σύμφωνα με τον ορισμό που εφαρμόζεται.', 'An infection with a positive blood culture, according to the applicable definition.') },
    { term: l('CLABSI', 'CLABSI'), def: l('Λοίμωξη αιματικής ροής σχετιζόμενη με κεντρικό φλεβικό καθετήρα.', 'Central line-associated bloodstream infection.') },
    { term: l('CAUTI', 'CAUTI'), def: l('Λοίμωξη ουροποιητικού σχετιζόμενη με ουροκαθετήρα.', 'Catheter-associated urinary tract infection.') },
    { term: l('VAP', 'VAP'), def: l('Πνευμονία σχετιζόμενη με μηχανικό αερισμό.', 'Ventilator-associated pneumonia.') },
    { term: l('Ημέρες συσκευής', 'Device days'), def: l('Το άθροισμα των ημερών που οι ασθενείς είχαν μια συσκευή (κεντρικό φλεβικό καθετήρα, ουροκαθετήρα, αναπνευστήρα). Είναι ο παρονομαστής των δεικτών συσκευών, π.χ. CLABSI ανά 1.000 ημέρες καθετήρα.', 'The total days patients had a device (central line, urinary catheter, ventilator). The denominator of device indicators, e.g. CLABSI per 1,000 line days.') },
    { term: l('ΜΕΘ / ΜΕΝΝ', 'ICU / NICU'), def: l('Μονάδα Εντατικής Θεραπείας / Μονάδα Εντατικής Νοσηλείας Νεογνών.', 'Intensive care unit / neonatal intensive care unit.') },
    { term: l('APACHE II', 'APACHE II'), def: l('Κλίμακα βαρύτητας ασθενή της ΜΕΘ από τις χειρότερες τιμές του πρώτου 24ώρου· όσο μεγαλύτερη, τόσο βαρύτερη η κατάσταση.', 'An ICU severity score from the worst values of the first 24 hours; the higher it is, the more severe the illness.') },
    { term: l('EuroSCORE II', 'EuroSCORE II'), def: l('Κλίμακα που εκτιμά την πιθανότητα θανάτου μετά από καρδιοχειρουργική επέμβαση, ως ποσοστό προβλεπόμενης θνητότητας.', 'A score that estimates the risk of death after cardiac surgery, as a percentage of predicted mortality.') },
    { term: l('ICD-10', 'ICD-10'), def: l('Η Διεθνής Ταξινόμηση Νόσων (10η αναθεώρηση). Π.χ. C50 είναι το νεόπλασμα του μαστού· στα μητρώα θεραπείας ο κωδικός φαίνεται με την ονομασία του.', 'The International Classification of Diseases (10th revision). E.g. C50 is a neoplasm of the breast; in treatment registers the code shows with its name.') },
    { term: l('Μητρώο', 'Register'), def: l('Η καταγραφή που κρατά ένα τμήμα για τη δουλειά του, ανά περιστατικό ή σε ημερήσιο φύλλο, από την οποία βγαίνουν οι δείκτες του. Τα ονόματα μένουν στο τμήμα.', 'What a department records for its own work, per case or in a daily sheet, from which its indicators are computed. Names stay in the department.') },
    { term: l('Νοσηλευτής Σύνδεσμος', 'Link Nurse'), def: l('Νοσηλευτής του τμήματος που είναι ο σύνδεσμος με την Ομάδα Ελέγχου Λοιμώξεων: μεταφέρει οδηγίες και κάνει ελέγχους και παρατηρήσεις στο τμήμα του.', 'A nurse of the department who is the link with the Infection Control team: passes on guidance and carries out checks and observations in their department.') },
    { term: l('Επιθεώρηση', 'Audit'), def: l('Προγραμματισμένος έλεγχος ενός τμήματος ή μιας διαδικασίας με ερωτηματολόγιο· τα ευρήματά της ανοίγουν διορθωτικές ενέργειες.', 'A planned check of a department or a process with a questionnaire; its findings open corrective actions.') },
    { term: l('Αυτοαξιολόγηση', 'Self-assessment'), def: l('Ερωτηματολόγιο που ενεργοποιεί η Ποιότητα για να το απαντήσουν οι Προϊστάμενοι των τμημάτων, συνήθως για την προετοιμασία μιας επιθεώρησης.', 'A questionnaire that Quality releases for the heads of the departments to answer, usually to prepare for an audit.') },
    { term: l('HACCP', 'HACCP'), def: l('Ανάλυση κινδύνων και κρίσιμα σημεία ελέγχου: το σύστημα ασφάλειας τροφίμων της κουζίνας, με κρίσιμα όρια, καταγραφές, επαλήθευση και ιχνηλασιμότητα.', 'Hazard analysis and critical control points: the kitchen’s food safety system, with critical limits, records, verification and traceability.') },
    { term: l('Κρίσιμο όριο', 'Critical limit'), def: l('Η τιμή (π.χ. θερμοκρασία ή χρόνος) που χωρίζει το ασφαλές από το μη ασφαλές. Κάθε μέτρηση χαρακτηρίζεται αυτόματα «Εντός ορίων» ή «Εκτός ορίων»· το «Εκτός ορίων» θέλει διορθωτική ενέργεια.', 'The value (e.g. a temperature or a time) that separates safe from unsafe. Each measurement is marked “Within limits” or “Out of limits” automatically; “Out of limits” needs a corrective action.') },
    { term: l('Ιχνηλασιμότητα', 'Traceability'), def: l('Η δυνατότητα να βρεθεί από μια παρτίδα πού χρησιμοποιήθηκε (ημέρα, πιάτο) και, αντίστροφα, από ένα πιάτο ποιες παρτίδες περιείχε.', 'Being able to find, from a batch, where it was used (day, dish) and, the other way round, which batches a dish contained.') },
    { term: l('Ανάκληση / απόσυρση', 'Recall / withdrawal'), def: l('Ανάκληση: ένα τρόφιμο που μπορεί να μην είναι ασφαλές βγαίνει από τη χρήση και οι παρτίδες του δεσμεύονται· η «Άσκηση ανάκλησης» τη δοκιμάζει χωρίς πραγματικό πρόβλημα. Απόσυρση: μια παρτίδα βγαίνει από την αποθήκη και δεν χρησιμοποιείται.', 'Recall: a food that may be unsafe is taken out of use and its batches are held; the “Recall drill” tests it without a real problem. Withdrawal: a batch is taken out of storage and not used.') },
    { term: l('Αγγειακή προσπέλαση', 'Vascular access'), def: l('Η οδός από την οποία γίνεται η αιμοκάθαρση: φίστουλα (αρτηριοφλεβική επικοινωνία με τα αγγεία του ίδιου του ασθενή), μόσχευμα (συνθετικό αγγείο) ή καθετήρας με ή χωρίς σήραγγα. Ο καθετήρας έχει πολύ περισσότερες λοιμώξεις.', 'The route through which dialysis is done: a fistula (an arteriovenous connection of the patient’s own vessels), a graft (a synthetic vessel) or a tunneled or non-tunneled catheter. Catheters carry far more infections.') },
    { term: l('Μήνες-ασθενή', 'Patient-months'), def: l('Ο παρονομαστής των δεικτών αιμοκάθαρσης: το άθροισμα των ασθενών της μηνιαίας μέτρησης κάθε μήνα της περιόδου. Οι δείκτες είναι συμβάντα ανά 100 μήνες-ασθενή.', 'The denominator of the dialysis rates: the patients of each month’s census added up over the period. Rates are events per 100 patient-months.') },
    { term: l('Συμβάν αιμοκάθαρσης', 'Dialysis event'), def: l('Κατά NHSN, ένα από τρία: θετική αιμοκαλλιέργεια, έναρξη ενδοφλέβιου αντιβιοτικού ή σημεία λοίμωξης στην προσπέλαση (πύον, ερυθρότητα, οίδημα). Κανόνας 21 ημερών: θετική αιμοκαλλιέργεια ή έναρξη ενδοφλέβιου αντιβιοτικού στον ίδιο ασθενή μέσα σε 21 ημέρες από την προηγούμενη είναι το ίδιο συμβάν και δεν μετρά ξανά.', 'As NHSN defines it, one of three: a positive blood culture, an IV antimicrobial start or signs of access infection (pus, redness, swelling). 21-day rule: a positive blood culture or an IV antimicrobial start in the same patient within 21 days of the previous one is the same event and does not count again.') },
  ],

  // Chapter 8: common problems.
  faq: [
    {
      q: l('Δεν βλέπω μια ενότητα ή μια ενέργεια.', 'I cannot see a module or action.'),
      a: [
        l('Ελέγξτε πρώτα αν η ενότητα είναι ξεκλείδωτη για το νοσοκομείο (ρωτήστε τον Ιδιοκτήτη πλατφόρμας): αν είναι κλειδωμένη δεν τη βλέπει κανείς.', 'First check whether the module is unlocked for the hospital (ask the Platform Owner): if locked, nobody sees it.'),
        l('Αν είναι ξεκλείδωτη, ελέγξτε τον ρόλο και τα δικαιώματά σας στο Κέντρο Διαχείρισης › Χρήστες & ρόλοι.', 'If unlocked, check your role and permissions in Management Centre › Users & roles.'),
        l('Τα «Μητρώα» και οι «Προμηθευτές» του τμήματος εμφανίζονται μόνο όταν το τμήμα σας έχει τουλάχιστον ένα ενεργό μητρώο ή έναν ενεργό προμηθευτή (τα ορίζει η Ποιότητα). Οι «Βάρδιες» εμφανίζονται μόνο όταν το νοσοκομείο τις έχει ανοίξει: Κέντρο Διαχείρισης › Νοσοκομείο › Ασφάλεια › «Βάρδιες τμημάτων».', 'A department’s “Registers” and “Suppliers” appear only when your department has at least one active register or active supplier (Quality sets them up). “Shifts” appear only when the hospital has turned them on: Management Centre › Hospital › Security › “Department shift rosters”.'),
        l('Ανανεώστε τη σελίδα αν η αλλαγή έγινε μόλις τώρα.', 'Refresh the page if the change was made just now.'),
      ],
    },
    {
      q: l('Ο χρήστης δεν έλαβε την πρόσκληση.', 'The user did not receive the invitation.'),
      a: [
        l('Ελέγξτε τον φάκελο ανεπιθύμητων και ότι το email είναι σωστό.', 'Check the spam folder and that the email address is correct.'),
        l('Κέντρο Διαχείρισης › Χρήστες: πατήστε τον χρήστη και ανοίγει η εγγραφή του με την καρτέλα «Πρόσβαση». Από το «⋯» πάνω δεξιά, το «Σύνδεσμος πρόσκλησης» δίνει νέο σύνδεσμο ενεργοποίησης που του στέλνετε εσείς. Για τον ίδιο τον Διαχειριστή Νοσοκομείου, το κάνει ο Ιδιοκτήτης πλατφόρμας από την καρτέλα του οργανισμού.', 'Management Centre › Users: click the user and their record opens with the “Access” tab. From the «⋯» at the top right, “Invitation link” gives a new activation link that you send to them yourself. For the Hospital Admin themselves, the Platform Owner does it from the organization record.'),
      ],
    },
    {
      q: l('Μου δόθηκε προσωρινός κωδικός.', 'I was given a temporary password.'),
      a: [
        l('Ο Ιδιοκτήτης πλατφόρμας μπορεί να δημιουργήσει ενεργούς λογαριασμούς («Ενεργοί με προσωρινό κωδικό»: ένας χρήστης, από τη λίστα εργαζομένων ή από Excel) με προσωρινό κωδικό, που σας δίνεται προσωπικά και ποτέ με email. Μπορεί επίσης να σας σταλεί μήνυμα καλωσορίσματος με email, χωρίς τον κωδικό.', 'The Platform Owner can create active accounts (“Active with a temporary password”: one user, from the employee list or from Excel) with a temporary password, handed to you in person and never by email. You may also receive a welcome email, without the password.'),
        l('Συνδεθείτε με το όνομα χρήστη και τον προσωρινό κωδικό: πριν ανοίξει οτιδήποτε, ορίζετε δικό σας κωδικό (τουλάχιστον 10 χαρακτήρες, με ένα γράμμα και έναν αριθμό· οι κανόνες τσεκάρονται καθώς γράφετε).', 'Sign in with your username and the temporary password: before anything opens, you set your own password (at least 10 characters, with a letter and a number; the rules are ticked off as you type).'),
      ],
    },
    {
      q: l('Τι είναι η σελίδα που ανοίγει πριν τη σύνδεση;', 'What is the page that opens before signing in?'),
      a: [
        l('Είναι η Σελίδα παρουσίασης: όποιος ανοίγει την εφαρμογή χωρίς να έχει συνδεθεί βλέπει τι κάνει το Limoxis Observer (Λειτουργίες, Πώς δουλεύει) και τα στοιχεία επικοινωνίας της εταιρείας, σε ελληνικά ή αγγλικά (κουμπί EN/EL). Το κουμπί «Ζητήστε παρουσίαση» ανοίγει σύντομη φόρμα (ονοματεπώνυμο, νοσοκομείο, ιδιότητα, email) και το αίτημα φτάνει στην εταιρεία· το «Στείλτε email» της ενότητας Επικοινωνία ανοίγει απλό email.', 'It is the Presentation page: anyone opening the app without signing in sees what Limoxis Observer does (Features, How it works) and the company’s contact details, in Greek or English (EN/EL button). The “Request a demo” button opens a short form (name, hospital, position, email) and the request reaches the company; “Send an email” in the Contact section opens a plain email.'),
        l('Το «Σύνδεση» πάνω δεξιά ανοίγει τη σελίδα σύνδεσης· από εκεί, το λογότυπο σας επιστρέφει στη Σελίδα παρουσίασης. Όποιος έχει ήδη συνδεθεί πηγαίνει κατευθείαν στην εφαρμογή. Τα στοιχεία επικοινωνίας τα αλλάζει ο Ιδιοκτήτης πλατφόρμας.', '“Sign in” at the top right opens the sign-in page; from there the logo takes you back to the Presentation page. Anyone already signed in goes straight into the app. The contact details are changed by the Platform Owner.'),
      ],
    },
    {
      q: l('Ξέχασα τον κωδικό μου.', 'I forgot my password.'),
      a: [
        l('Από τη σελίδα σύνδεσης χρησιμοποιήστε τον σύνδεσμο ανάκτησης πρόσβασης: οι οδηγίες στέλνονται μόνο στο email που είναι δηλωμένο στον λογαριασμό σας.', 'On the sign-in page use the account recovery link: instructions are sent only to the email registered to your account.'),
        l('Εναλλακτικά, ο Διαχειριστής Νοσοκομείου ανοίγει την εγγραφή σας στο Κέντρο Διαχείρισης › Χρήστες και πατά «Επαναφορά κωδικού» από το «⋯» πάνω δεξιά. Για τον διαχειριστή, το κάνει ο Ιδιοκτήτης πλατφόρμας.', 'Alternatively, the Hospital Admin opens your record in Management Centre › Users and presses “Reset password” from the «⋯» at the top right. For the admin, the Platform Owner does it.'),
      ],
    },
    {
      q: l('Αν κλειδώσω μια ενότητα, χάνονται τα δεδομένα;', 'If I lock a module, is data lost?'),
      a: [
        l('Όχι. Τα δεδομένα κρύβονται και δεν διαγράφονται. Αν ξεκλειδώσετε ξανά την ενότητα, επανέρχονται όπως ήταν.', 'No. Data is hidden, not deleted. If you unlock the module again, it comes back as it was.'),
      ],
    },
    {
      q: l('Η πλατφόρμα με προειδοποιεί: «Χρειάζεται και: …».', 'The platform warns me: “Also needs: …”.'),
      a: [
        l('Η ενότητα που ξεκλειδώσατε χρειάζεται μια άλλη, που είναι ακόμη κλειδωμένη. Ξεκλειδώστε και αυτήν. Μπορείτε να αποθηκεύσετε και χωρίς, αλλά η ενότητα θα έχει λίγα ή καθόλου δεδομένα.', 'The module you unlocked needs another one that is still locked. Unlock that too. You can save without it, but the module will have little or no data.'),
      ],
    },
    {
      q: l('Μια καρτέλα Αναλύσεων είναι άδεια.', 'An Analysis tab is empty.'),
      a: [
        l('Ελέγξτε την περίοδο και το τμήμα που έχετε επιλέξει.', 'Check the period and department you selected.'),
        l('Ελέγξτε ότι έχουν καταχωριστεί δεδομένα στην αντίστοιχη ενότητα για αυτή την περίοδο. Για δείκτες χρειάζονται και κλινοημέρες.', 'Check that data has been entered in the matching module for that period. Indicators also need patient-days.'),
      ],
    },
    {
      q: l('Θέλω να δοκιμάσω την πλατφόρμα χωρίς πραγματικούς ασθενείς.', 'I want to try the platform without real patients.'),
      a: [
        l('Ζητήστε από τον Ιδιοκτήτη πλατφόρμας ένα Demo: έχει αποκλειστικά συνθετικά δεδομένα και λήγει αυτόματα. Η προεπισκόπηση στο Κέντρο Βοήθειας δείχνει επίσης τις πραγματικές οθόνες με δεδομένα demo.', 'Ask the Platform Owner for a Demo: it has synthetic data only and expires automatically. The preview in the Help Centre also shows the real screens with demo data.'),
      ],
    },
  ],
}

// Ο οδηγός σε μία γλώσσα (pickGuide(guideContent, γλώσσα)), όπως τον διαβάζει η οθόνη.
export interface GuideText {
  title: string
  subtitle: string
  intro: { purpose: string; audience: string; howToRead: string }
  whereAmI: Array<[string, string]>
  journey: Array<{ id: string; title: string; who: string; where: string; steps: string[]; done: string }>
  packages: Array<{ id: string; forWhom: string; goal: string; steps: Array<{ title: string; who: string; text: string }>; firstWeek: string[]; success: string }>
  recipes: Array<{ id: string; title: string; when: string; steps: string[] }>
  modules: Record<string, { what: string; users: string; needs?: string[]; analysis: string; start: string }>
  roles: Array<[string, string]>
  rolesNote: string
  faq: Array<{ q: string; a: string[] }>
}

// {el,en} pairs -> one language, recursively.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the guide tree, picked into one language
export function pickGuide(value: any, language = 'el'): any {
  const lang = language === 'en' ? 'en' : 'el'
  if (Array.isArray(value)) return value.map(item => pickGuide(item, lang))
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
    if (keys.length === 2 && keys.includes('el') && keys.includes('en')) return value[lang]
    return Object.fromEntries(keys.map(key => [key, pickGuide(value[key], lang)]))
  }
  return value
}
