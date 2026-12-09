import { hospitalToday } from '../../core/dates/hospitalDate'
import { FOOD_LEGISLATION } from './foodLegislationCatalogue'
import type { ComplianceMark, LegislationCandidate, LegislationRow, LegislationSource, LegislationText, LegislationVersion } from './legislationModel'
// The demo's legislation: a few texts every hospital knows, with requirements
// written as a hospital would check them (a summary, not the text of the law),
// one of them updated after the hospital reviewed it. The candidates are marked
// as examples: the real ones come from the automatic check of the sources.

const day = (offset: number, from = hospitalToday()) => { const date = new Date(`${from}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10) }
interface Requirement { id: string, text: string }
const req = (id: string, text: string): Requirement => ({ id, text })
const food852 = () => FOOD_LEGISLATION.find(item => item.code === 'LEG-004')!

const WASTE_V1 = [
  req('w1', 'Εσωτερικό σχέδιο διαχείρισης αποβλήτων της μονάδας, εγκεκριμένο και επικαιροποιημένο.'),
  req('w2', 'Διαλογή των αποβλήτων στην πηγή, σε κατάλληλους και σημασμένους περιέκτες ανά κατηγορία.'),
  req('w3', 'Χώρος προσωρινής αποθήκευσης με τις προβλεπόμενες προδιαγραφές, τήρηση των χρόνων αποθήκευσης.'),
  req('w4', 'Μητρώο αποβλήτων και παραστατικά μεταφοράς και επεξεργασίας για κάθε παραλαβή.'),
  req('w5', 'Εκπαίδευση του προσωπικού στη διαχείριση των αποβλήτων, με αρχείο συμμετοχής.'),
]
const WASTE_V2 = WASTE_V1.map(item => (item.id === 'w4' ? req('w4', 'Μητρώο αποβλήτων, καταχωρίσεις στο Ηλεκτρονικό Μητρώο Αποβλήτων (ΗΜΑ) και παραστατικά μεταφοράς και επεξεργασίας για κάθε παραλαβή.') : item))

// (The first text's requirements change between its two versions: WASTE_V1, WASTE_V2.)
const TEXTS: (Omit<LegislationText, 'titleEn' | 'version' | 'publishedAt' | 'requirements'> & { requirements?: Requirement[] })[] = [
  { id: 'leg-demo-1', code: 'LEG-001', title: 'Μέτρα και όροι για τη διαχείριση αποβλήτων υγειονομικών μονάδων', kind: 'ministerial_decision', reference: 'ΚΥΑ 146163/2012 · ΦΕΚ Β΄ 1537/08.05.2012', issuer: 'Συναρμόδια Υπουργεία', issuedOn: '2012-05-08', topics: ['waste'], summary: 'Διαλογή, συσκευασία, αποθήκευση, μεταφορά και επεξεργασία των αποβλήτων υγειονομικών μονάδων, με εσωτερικό σχέδιο διαχείρισης και μητρώο.', url: '', status: 'in_force' },
  { id: 'leg-demo-2', code: 'LEG-002', title: 'Ποιότητα του νερού ανθρώπινης κατανάλωσης σε συμμόρφωση με την Οδηγία (ΕΕ) 2020/2184', kind: 'ministerial_decision', reference: 'ΚΥΑ Δ1(δ)/ΓΠ οικ. 27829/2023 · ΦΕΚ Β΄ 3525/2023 · τροποποίηση ΚΥΑ Δ1(δ)/ΓΠ οικ. 35986/2025 · ΦΕΚ Β΄ 4401/13.08.2025', issuer: 'Συναρμόδια Υπουργεία', issuedOn: '', topics: ['water', 'food'], summary: 'Τα νοσοκομεία είναι κτίρια προτεραιότητας για την εκτίμηση κινδύνου των εσωτερικών δικτύων και την παρακολούθηση της Legionella.', url: '', status: 'in_force',
    requirements: [req('n1', 'Εκτίμηση και διαχείριση κινδύνου του εσωτερικού δικτύου ύδρευσης, ιδίως για τη Legionella.'), req('n2', 'Παρακολούθηση της Legionella στα σημεία κινδύνου του δικτύου, με αρχείο αποτελεσμάτων.'), req('n3', 'Συντήρηση δεξαμενών, θερμαντήρων και δικτύου, με αρχείο εργασιών.')] },
  // 852/2004 as the platform's library has it (with Reg. 2021/382), and the other food texts of the catalogue below.
  { ...food852(), id: 'leg-demo-3', code: 'LEG-003', topics: ['food'], status: 'in_force' },
  { id: 'leg-demo-4', code: 'LEG-004', title: 'Συστήματα διαχείρισης της ποιότητας: απαιτήσεις', kind: 'standard', reference: 'ΕΛΟΤ EN ISO 9001:2015', issuer: 'ISO / ΕΛΟΤ', issuedOn: '2015-09-15', topics: ['quality'], summary: 'Οι απαιτήσεις για ένα σύστημα διαχείρισης της ποιότητας, όπου πιστοποιείται η μονάδα ή τμήμα της.', url: '', status: 'in_force',
    requirements: [req('q1', 'Πολιτική και στόχοι ποιότητας, γνωστοποιημένοι στο προσωπικό (§5.2, §6.2).'), req('q2', 'Πρόγραμμα εσωτερικών επιθεωρήσεων (§9.2).'), req('q3', 'Ανασκόπηση από τη Διοίκηση σε προγραμματισμένα διαστήματα (§9.3).'), req('q4', 'Αξιολόγηση και επαναξιολόγηση εξωτερικών παρόχων (§8.4).'), req('q5', 'Διορθωτικές ενέργειες με έλεγχο αποτελεσματικότητας (§10.2).')] },
  { id: 'leg-demo-5', code: 'LEG-005', title: 'Μέτρα εφαρμογής του Γενικού Κανονισμού για την Προστασία Δεδομένων', kind: 'law', reference: 'Ν. 4624/2019 · ΦΕΚ Α΄ 137/2019', issuer: 'Βουλή των Ελλήνων', issuedOn: '2019-08-29', topics: ['data'], summary: 'Η εφαρμογή του Κανονισμού (ΕΕ) 2016/679 στην Ελλάδα, με ειδικές διατάξεις για τα δεδομένα υγείας.', url: '', status: 'in_force',
    requirements: [req('d1', 'Ορισμός Υπεύθυνου Προστασίας Δεδομένων.'), req('d2', 'Αρχείο δραστηριοτήτων επεξεργασίας.'), req('d3', 'Διαδικασία για την παραβίαση δεδομένων και την ενημέρωση της Αρχής.')] },
  { id: 'leg-demo-6', code: 'LEG-101', title: 'Κύρωση του Κώδικα νόμων για την υγεία και την ασφάλεια των εργαζομένων', kind: 'law', reference: 'Ν. 3850/2010 · ΦΕΚ Α΄ 84/2010', issuer: 'Βουλή των Ελλήνων', issuedOn: '2010-06-02', topics: ['occupational'], summary: 'Οι υποχρεώσεις του εργοδότη για την υγεία και την ασφάλεια: γραπτή εκτίμηση του επαγγελματικού κινδύνου, τεχνικός ασφαλείας και ιατρός εργασίας, επιτροπή υγείας και ασφάλειας, αναγγελία των ατυχημάτων.', url: '', status: 'in_force',
    requirements: [req('o1', 'Γραπτή εκτίμηση του επαγγελματικού κινδύνου, επικαιροποιημένη.'), req('o2', 'Τεχνικός ασφαλείας και ιατρός εργασίας με τις προβλεπόμενες ώρες απασχόλησης.'), req('o3', 'Βιβλίο υποδείξεων τεχνικού ασφαλείας και ιατρού εργασίας.'), req('o4', 'Αναγγελία και αρχείο των εργατικών ατυχημάτων.')] },
  { id: 'leg-demo-7', code: 'LEG-102', title: 'Πρόληψη των τραυματισμών από αιχμηρά αντικείμενα στον τομέα των νοσοκομείων και της υγειονομικής περίθαλψης', kind: 'eu_directive', reference: 'Οδηγία 2010/32/ΕΕ του Συμβουλίου', issuer: 'Συμβούλιο της ΕΕ', issuedOn: '2010-05-10', topics: ['occupational', 'infection'], summary: 'Εκτίμηση του κινδύνου από τα αιχμηρά, ιατροτεχνολογικά προϊόντα με μηχανισμούς ασφαλείας, απαγόρευση του επανατοποθετημένου καλύμματος, εκπαίδευση, αναφορά και παρακολούθηση μετά την έκθεση.', url: '', status: 'in_force',
    requirements: [req('s1', 'Εκτίμηση του κινδύνου τραυματισμού από αιχμηρά ανά τμήμα.'), req('s2', 'Συσκευές ασφαλείας όπου ο κίνδυνος το απαιτεί.'), req('s3', 'Διαδικασία αναφοράς της έκθεσης και παρακολούθησης μετά την έκθεση.'), req('s4', 'Εκπαίδευση του νέου προσωπικού στα αιχμηρά.')] },
  { id: 'leg-demo-8', code: 'LEG-103', title: 'Ιατρικά εργαστήρια: απαιτήσεις για την ποιότητα και την επάρκεια', kind: 'standard', reference: 'EN ISO 15189:2022', issuer: 'ISO / ΕΛΟΤ', issuedOn: '2022-12-06', topics: ['quality'], summary: 'Οι απαιτήσεις ποιότητας και επάρκειας για τα ιατρικά εργαστήρια, βάση της διαπίστευσης από το ΕΣΥΔ.', url: '', status: 'in_force',
    requirements: [req('l1', 'Εσωτερικός έλεγχος ποιότητας και συμμετοχή σε εξωτερικά προγράμματα.'), req('l2', 'Κριτήρια αποδοχής και απόρριψης των δειγμάτων.'), req('l3', 'Διαδικασία για τα διορθωμένα αποτελέσματα.')] },
  { id: 'leg-demo-9', code: 'LEG-104', title: 'Ιατροτεχνολογικά προϊόντα', kind: 'eu_regulation', reference: 'Κανονισμός (ΕΕ) 2017/745', issuer: 'Ευρωπαϊκό Κοινοβούλιο και Συμβούλιο', issuedOn: '2017-04-05', topics: ['devices', 'patient_safety'], summary: 'Οι κανόνες για τα ιατροτεχνολογικά προϊόντα, με την ιχνηλασιμότητα των εμφυτευμάτων και την αναφορά των περιστατικών επαγρύπνησης.', url: '', status: 'in_force',
    requirements: [req('m1', 'Αρχείο των εμφυτευμάτων με τον μοναδικό κωδικό (UDI).'), req('m2', 'Αναφορά των σοβαρών περιστατικών στον ΕΟΦ.')] },
  ...FOOD_LEGISLATION.filter(item => item.code !== 'LEG-004').map(item => ({ ...item, id: `leg-demo-${item.code.toLowerCase()}`, topics: ['food'], status: 'in_force' })),
]

export interface LegislationState { library: LegislationText[], versions: LegislationVersion[], rows: LegislationRow[], candidates: LegislationCandidate[], sources: LegislationSource[] }
export function demoLegislation(): LegislationState {
  const snapshot = (text: (typeof TEXTS)[number], requirements: Requirement[]) => ({ code: text.code, title: text.title, titleEn: '', kind: text.kind, reference: text.reference, issuer: text.issuer, issuedOn: text.issuedOn, topics: text.topics, summary: text.summary, url: text.url, status: text.status, requirements })
  const versions: LegislationVersion[] = [
    { textId: 'leg-demo-1', version: 1, snapshot: snapshot(TEXTS[0], WASTE_V1), changeNote: '', changedRequirements: WASTE_V1.map(item => item.id), publishedAt: `${day(-320)}T09:00:00Z` },
    { textId: 'leg-demo-1', version: 2, snapshot: snapshot(TEXTS[0], WASTE_V2), changeNote: 'Η απαίτηση για το μητρώο περιλαμβάνει πλέον τις καταχωρίσεις στο Ηλεκτρονικό Μητρώο Αποβλήτων (ΗΜΑ).', changedRequirements: ['w4'], publishedAt: `${day(-6)}T09:00:00Z` },
    ...TEXTS.slice(1).map((text, index) => ({ textId: text.id, version: 1, snapshot: snapshot(text, text.requirements!), changeNote: '', changedRequirements: text.requirements!.map((item: Requirement) => item.id), publishedAt: `${day(index === 0 ? -3 : -300 + index * 10)}T09:00:00Z` })),
  ]
  const library = TEXTS.map((text, index) => ({ ...text, titleEn: '', requirements: index === 0 ? WASTE_V2 : text.requirements!, version: index === 0 ? 2 : 1, publishedAt: versions.filter(item => item.textId === text.id).at(-1)?.publishedAt as string }))
  const mark = (status: string, extra: ComplianceMark = {}) => ({ status, evidence: '', note: '', checkedOn: day(-40), ...extra })
  const rows: LegislationRow[] = [
    { id: 'ol-demo-1', textId: 'leg-demo-1', applicable: true, acceptedVersion: 1, responsible: 'Υπεύθυνη Ποιότητας', nextReviewOn: day(200), notes: '', compliance: { w1: mark('compliant', { evidence: 'Σχέδιο διαχείρισης αποβλήτων, έκδοση 3' }), w2: mark('compliant'), w3: mark('partial', { note: 'Ο χώρος δεν έχει ψύξη για αποθήκευση πέραν των 5 ημερών.' }), w4: mark('compliant', { evidence: 'Μητρώο αποβλήτων, παραστατικά αναδόχου' }), w5: mark('compliant') } },
    { id: 'ol-demo-3', textId: 'leg-demo-3', applicable: true, acceptedVersion: 1, responsible: 'Προϊστάμενος Διατροφής', nextReviewOn: day(120), notes: '', compliance: { 'leg-004-r1': mark('compliant', { evidence: 'Εγχειρίδιο HACCP' }), 'leg-004-r2': mark('compliant'), 'leg-004-r3': mark('compliant'), 'leg-004-r4': mark('compliant', { evidence: 'Πρόγραμμα καθαρισμού και απεντόμωσης' }), 'leg-004-r5': mark('partial', { note: 'Λείπει η σήμανση αλλεργιογόνων στη διανομή.' }) } },
    { id: 'ol-demo-food-1', textId: 'leg-demo-leg-009', applicable: true, acceptedVersion: 1, responsible: 'Προϊστάμενος Διατροφής', nextReviewOn: day(160), notes: '', compliance: { 'leg-009-r1': mark('compliant'), 'leg-009-r2': mark('compliant', { evidence: 'Παραλαβές με παρτίδα στην Κουζίνα' }), 'leg-009-r3': mark('compliant'), 'leg-009-r4': mark('compliant'), 'leg-009-r5': mark('compliant', { evidence: 'Ασκήσεις ανάκλησης' }) } },
    { id: 'ol-demo-food-2', textId: 'leg-demo-leg-018', applicable: true, acceptedVersion: 1, responsible: 'Προϊστάμενος Διατροφής', nextReviewOn: day(90), notes: '', compliance: { 'leg-018-r1': mark('compliant'), 'leg-018-r2': mark('non_compliant', { note: 'Δύο πιστοποιητικά έληξαν.' }) } },
    { id: 'ol-demo-4', textId: 'leg-demo-4', applicable: true, acceptedVersion: 1, responsible: 'Υπεύθυνη Ποιότητας', nextReviewOn: day(-12), notes: '', compliance: { q1: mark('compliant'), q2: mark('compliant', { evidence: 'Πρόγραμμα επιθεωρήσεων έτους' }), q3: mark('partial', { note: 'Η τελευταία ανασκόπηση έγινε πριν από 14 μήνες.' }), q4: mark('non_compliant', { note: 'Δεν έχουν αξιολογηθεί οι προμηθευτές καθαριότητας και σίτισης.' }), q5: mark('compliant') } },
    { id: 'ol-demo-6', textId: 'leg-demo-6', applicable: true, acceptedVersion: 1, responsible: 'Τεχνικός Ασφαλείας', nextReviewOn: day(240), notes: '', compliance: { o1: mark('compliant', { evidence: 'Μελέτη εκτίμησης κινδύνου' }), o2: mark('compliant'), o3: mark('compliant'), o4: mark('partial', { note: 'Δύο ατυχήματα αναγγέλθηκαν εκπρόθεσμα.' }) } },
    { id: 'ol-demo-7', textId: 'leg-demo-7', applicable: true, acceptedVersion: 1, responsible: 'Ιατρός Εργασίας', nextReviewOn: day(150), notes: '', compliance: { s1: mark('compliant'), s2: mark('partial', { note: 'Συσκευές ασφαλείας ακόμη όχι στο ΤΕΠ.' }), s3: mark('compliant', { evidence: 'Διαδικασία έκθεσης σε αίμα' }) } },
    { id: 'ol-demo-5', textId: 'leg-demo-5', applicable: true, acceptedVersion: 1, responsible: 'Υπεύθυνος Προστασίας Δεδομένων', nextReviewOn: day(300), notes: '', compliance: { d1: mark('compliant'), d2: mark('compliant') } },
  ]
  const candidates = [
    { id: 'lc-demo-1', sourceName: 'e-nomothesia.gr · νέα νομοθεσία', title: 'Παράδειγμα: Υπουργική Απόφαση για τα μέτρα πρόληψης των λοιμώξεων που συνδέονται με τη φροντίδα υγείας', url: '', excerpt: 'Παράδειγμα ευρήματος του αυτόματου ελέγχου. Τα πραγματικά έρχονται από τις πηγές που ελέγχονται κάθε 2 ώρες.', matchedKeywords: ['λοιμωξ', 'υγειας'], status: 'pending', detectedAt: `${day(-1)}T07:23:00Z` },
    { id: 'lc-demo-2', sourceName: 'Υπουργείο Υγείας · ανακοινώσεις', title: 'Παράδειγμα: Εγκύκλιος για τη διαχείριση των αποβλήτων υγειονομικών μονάδων', url: '', excerpt: '', matchedKeywords: ['εγκυκλι', 'αποβλητ'], status: 'pending', detectedAt: `${day(-2)}T11:23:00Z` },
  ]
  const sources = [
    { id: 'ls-demo-1', name: 'e-nomothesia.gr · νέα νομοθεσία', url: 'https://www.e-nomothesia.gr/rss.xml', kind: 'rss', keywords: ['λοιμωξ', 'νοσοκομει', 'αποβλητ', 'λεγιονελλ', 'αποστειρωσ'], active: true, lastCheckedAt: `${day(0)}T07:23:00Z`, lastStatus: 200, lastError: '', consecutiveFailures: 0 },
    { id: 'ls-demo-2', name: 'Υπουργείο Υγείας · ανακοινώσεις', url: 'https://www.moh.gov.gr/articles/news', kind: 'page', keywords: ['λοιμωξ', 'εγκυκλι', 'αποβλητ'], active: true, lastCheckedAt: `${day(0)}T07:23:00Z`, lastStatus: 200, lastError: '', consecutiveFailures: 0 },
    { id: 'ls-demo-3', name: 'ΕΟΔΥ · ανακοινώσεις', url: 'https://eody.gov.gr/', kind: 'page', keywords: ['λοιμωξ', 'εγκυκλι', 'οδηγι'], active: true, lastCheckedAt: `${day(0)}T07:23:00Z`, lastStatus: 200, lastError: '', consecutiveFailures: 0 },
    { id: 'ls-demo-4', name: 'WHO · news', url: 'https://www.who.int/rss-feeds/news-english.xml', kind: 'rss', keywords: ['infection prevention', 'antimicrobial resistance'], active: true, lastCheckedAt: `${day(0)}T07:23:00Z`, lastStatus: 200, lastError: '', consecutiveFailures: 0 },
  ]
  return { library, versions, rows, candidates, sources }
}
