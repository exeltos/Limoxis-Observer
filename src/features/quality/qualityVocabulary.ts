import { findLibraryItem, libraryLabel } from '../management/useLibraries'
import { demoLibrarySeed } from '../management/managementData'
import { isOdipyCategory, odipyGroupOf, odipyLabel } from './odipyCategories'
import { hospitalToday } from '../../core/dates/hospitalDate'
import type { CategoryItem, QualityDraft, VocabularyEntry } from './qualityTypes'

// The closed vocabularies of the Quality Center, written once: the create
// form, the report form, the record sheet, the registry and the exports read
// them from here. Incident categories are a library (Management > Libraries >
// incidentCategories); the rest drive rules (harm, CAPA closure) and stay fixed.

const pick = (pair: string[], language: string) => (language === 'en' ? pair[1] : pair[0])

export const INCIDENT_CLASSES = [
  { value: 'nearMiss', label: ['Παρ’ ολίγον συμβάν', 'Near miss'], hint: ['Δεν έφτασε στον ασθενή', 'Did not reach the patient'] },
  { value: 'noHarm', label: ['Χωρίς βλάβη', 'No harm'], hint: ['Έφτασε στον ασθενή χωρίς βλάβη', 'Reached the patient, no harm'] },
  { value: 'harmful', label: ['Με βλάβη', 'Harmful'], hint: ['Προκάλεσε βλάβη', 'Caused harm'] },
]

export const SEVERITIES = ['low', 'medium', 'high', 'critical']

// A member of staff submits a neutral report. Quality then classifies it as a
// clinical/non-clinical incident, complaint or suggestion. A deviation is a
// linked quality_finding, not a choice the reporter has to understand.
export const REPORT_KINDS = [
  { value: 'report', label: ['Αναφορά προς αξιολόγηση', 'Report to assess'], hint: ['Η Ποιότητα θα αξιολογήσει και θα ταξινομήσει την αναφορά.', 'Quality will assess and classify the report.'] },
  { value: 'clinical', label: ['Κλινικό συμβάν', 'Clinical incident'], hint: ['Ασφάλεια ασθενούς: φάρμακο, πτώση, λοίμωξη, ταυτοποίηση…', 'Patient safety: medication, fall, infection, identification…'] },
  { value: 'nonClinical', label: ['Μη κλινικό συμβάν', 'Non-clinical incident'], hint: ['Εξοπλισμός, εγκαταστάσεις, ασφάλεια προσωπικού, προμηθευτής…', 'Equipment, facility, staff safety, supplier…'] },
  { value: 'complaint', label: ['Παράπονο', 'Complaint'], hint: ['Ασθενούς ή συνοδού: φροντίδα, επικοινωνία, αναμονή, καθαριότητα', 'From a patient or relative: care, communication, waiting, cleanliness'] },
  { value: 'suggestion', label: ['Πρόταση βελτίωσης', 'Improvement idea'], hint: ['Μια ιδέα για να γίνει κάτι καλύτερα ή πιο ασφαλές', 'An idea to make something better or safer'] },
]

// The harm to the patient, WHO patient-safety classification. Records written
// before used minor / major, read here as mild / severe.
export const IMPACTS = [
  { value: 'none', label: ['Χωρίς βλάβη', 'No harm'] },
  // In plain words, as the EN 15224 seminar's «severity of medical errors» (owner, 02/12/2026); the values stay the WHO levels.
  { value: 'mild', label: ['Προσωρινή βλάβη: χρειάστηκε ιατρική παρέμβαση', 'Temporary harm: medical intervention needed'] },
  { value: 'moderate', label: ['Προσωρινή βλάβη: χρειάστηκε νοσηλεία ή παράτασή της', 'Temporary harm: hospital stay or a longer one needed'] },
  { value: 'severe', label: ['Παρέμβαση για να διατηρηθεί στη ζωή ή μόνιμη αναπηρία', 'Intervention to sustain life, or permanent disability'] },
  { value: 'death', label: ['Θάνατος', 'Death'] },
]
const LEGACY_IMPACT: Record<string, string> = { minor: 'mild', major: 'severe' }
export const harmLevel = (value: string | undefined) => LEGACY_IMPACT[value as string] || value || 'none'

// «Never events» (απευκταία συμβάντα): the list of the EN 15224 seminar (TÜV HELLAS), 7 groups, 1a–7d.
// A serious adverse event can say which one it is.
export const NEVER_EVENT_GROUPS = [
  { value: '1', label: ['Χειρουργικά / επεμβατικά', 'Surgical or invasive'] },
  { value: '2', label: ['Προϊόν ή συσκευή', 'Product or device'] },
  { value: '3', label: ['Προστασία ασθενών', 'Patient protection'] },
  { value: '4', label: ['Φροντίδα ασθενών', 'Care management'] },
  { value: '5', label: ['Περιβάλλον', 'Environment'] },
  { value: '6', label: ['Ακτινολογικά', 'Radiological'] },
  { value: '7', label: ['Πιθανά εγκληματικά', 'Potentially criminal'] },
]
export const NEVER_EVENTS = [
  { value: '1a', label: ['Επέμβαση σε λάθος σημείο', 'Procedure on the wrong site'] },
  { value: '1b', label: ['Επέμβαση σε λάθος ασθενή', 'Procedure on the wrong patient'] },
  { value: '1c', label: ['Λάθος επέμβαση', 'Wrong procedure'] },
  { value: '1d', label: ['Ξένο σώμα που έμεινε μετά την επέμβαση', 'Foreign object left after a procedure'] },
  { value: '1e', label: ['Θάνατος κατά ή αμέσως μετά την επέμβαση', 'Death during or right after a procedure'] },
  { value: '2a', label: ['Μολυσμένο φάρμακο, συσκευή ή βιολογικό προϊόν', 'Contaminated drug, device or biologic'] },
  { value: '2b', label: ['Συσκευή εκτός της προβλεπόμενης χρήσης', 'Device used or working outside its intended use'] },
  { value: '2c', label: ['Ενδοαγγειακή εμβολή αέρα', 'Intravascular air embolism'] },
  { value: '3a', label: ['Έξοδος ασθενή χωρίς ικανότητα απόφασης σε μη εξουσιοδοτημένο', 'Patient unable to decide discharged to an unauthorised person'] },
  { value: '3b', label: ['Εξαφάνιση ασθενή', 'Patient disappearance'] },
  { value: '3c', label: ['Αυτοκτονία, απόπειρα ή αυτοτραυματισμός', 'Suicide, attempt or self-harm'] },
  { value: '4a', label: ['Σφάλμα φαρμακευτικής αγωγής', 'Medication error'] },
  { value: '4b', label: ['Σφάλμα χορήγησης αίματος', 'Blood transfusion error'] },
  { value: '4c', label: ['Μητέρα: θάνατος ή βλάβη στον τοκετό (χαμηλός κίνδυνος)', 'Mother: death or harm in a low-risk delivery'] },
  { value: '4d', label: ['Νεογνό: θάνατος ή βλάβη (χαμηλός κίνδυνος)', 'Newborn: death or harm (low-risk pregnancy)'] },
  { value: '4e', label: ['Πτώση στον χώρο του νοσοκομείου', 'Fall in the hospital'] },
  { value: '4f', label: ['Έλκος πίεσης σταδίου 3, 4 ή μη σταδιοποιήσιμο', 'Pressure ulcer stage 3, 4 or unstageable'] },
  { value: '4g', label: ['Τεχνητή γονιμοποίηση με λάθος δότη ή ωάριο', 'Artificial insemination with the wrong donor or egg'] },
  { value: '4h', label: ['Οριστική απώλεια αναντικατάστατου δείγματος', 'Irreplaceable specimen permanently lost'] },
  { value: '4i', label: ['Αποτελέσματα εξετάσεων που δεν παρακολουθήθηκαν ή δεν ανακοινώθηκαν', 'Test results not followed up or not communicated'] },
  { value: '5a', label: ['Ηλεκτροπληξία', 'Electric shock'] },
  { value: '5b', label: ['Οξυγόνο ή άλλο αέριο: λείπει, λάθος ή μολυσμένο', 'Oxygen or other gas missing, wrong or contaminated'] },
  { value: '5c', label: ['Έγκαυμα', 'Burn'] },
  { value: '5d', label: ['Περιορισμοί ή κιγκλιδώματα κρεβατιού', 'Restraints or bed rails'] },
  { value: '6', label: ['Μεταλλικό αντικείμενο στον μαγνητικό τομογράφο', 'Metallic object in the MRI area'] },
  { value: '7a', label: ['Φροντίδα από κάποιον που υποδύεται επαγγελματία υγείας', 'Care by someone impersonating a health professional'] },
  { value: '7b', label: ['Απαγωγή ασθενή', 'Abduction of a patient'] },
  { value: '7c', label: ['Σεξουαλική κακοποίηση ή επίθεση', 'Sexual abuse or assault'] },
  { value: '7d', label: ['Σωματική επίθεση', 'Physical assault'] },
]
export const neverEventGroupOf = (value: string | undefined) => NEVER_EVENT_GROUPS.find(group => group.value === String(value || '').charAt(0))
// «Ενημερώθηκε ο ασθενής ή η οικογένεια;» (EN 15224).
export const PATIENT_INFORMED = [
  { value: 'yes', label: ['Ναι', 'Yes'] },
  { value: 'no', label: ['Όχι ακόμη', 'Not yet'] },
  { value: 'notApplicable', label: ['Δεν χρειάζεται', 'Not needed'] },
]

// A sentinel event (JCI): death or severe harm. It needs a root cause analysis
// within 45 days of being known.
export const SENTINEL_RCA_DAYS = 45
export const isSentinelHarm = (impact: string | undefined) => ['severe', 'death'].includes(harmLevel(impact))
export function rcaDueDate(date: string) {
  const day = new Date(`${String(date || '').slice(0, 10) || hospitalToday()}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + SENTINEL_RCA_DAYS)
  return day.toISOString().slice(0, 10)
}

export const FINDING_SOURCES = [
  { value: 'manual', label: ['Χειροκίνητη καταχώριση', 'Manual entry'] },
  { value: 'audit', label: ['Επιθεώρηση', 'Audit'] },
  { value: 'incident', label: ['Αναφορά / συμβάν', 'Report / incident'] },
  { value: 'control', label: ['Έλεγχος', 'Check'] },
]

// What a deviation was (the hospital's own list, kept from its earlier register).
export const DEVIATION_KINDS = [
  { value: 'breakdown', label: ['Βλάβη', 'Breakdown'] },
  { value: 'procedure', label: ['Μη τήρηση διαδικασίας', 'Procedure not followed'] },
  { value: 'material', label: ['Ακατάλληλο υλικό', 'Unsuitable material'] },
  { value: 'staff_behaviour', label: ['Συμπεριφορά προσωπικού', 'Staff behaviour'] },
  { value: 'dispute', label: ['Διαπληκτισμός', 'Altercation'] },
  { value: 'loss', label: ['Απώλεια αντικειμένων', 'Lost items'] },
  { value: 'external_audit', label: ['Εξωτερική επιθεώρηση', 'External audit'] },
  { value: 'risk_assessment', label: ['Αξιολόγηση κινδύνων', 'Risk assessment'] },
  { value: 'satisfaction', label: ['Μέτρηση ικανοποίησης', 'Satisfaction survey'] },
  { value: 'inspection', label: ['Επιθεώρηση / έλεγχος', 'Inspection / check'] },
  { value: 'hotel_equipment', label: ['Ξενοδοχειακός εξοπλισμός', 'Hotel equipment'] },
  { value: 'quality_control', label: ['Ποιοτικός έλεγχος', 'Quality control'] },
  { value: 'training_evaluation', label: ['Αξιολόγηση εκπαίδευσης', 'Training evaluation'] },
  { value: 'other', label: ['Άλλο', 'Other'] },
]

// The categories of a deviation's causes (one or more).
export const CAUSE_CATEGORIES = [
  { value: 'human_error', label: ['Ανθρώπινο λάθος', 'Human error'] },
  { value: 'procedure', label: ['Μη τήρηση διαδικασίας', 'Procedure not followed'] },
  { value: 'material', label: ['Αστοχία υλικού', 'Material failure'] },
  { value: 'equipment', label: ['Αστοχία εξοπλισμού', 'Equipment failure'] },
  { value: 'method', label: ['Λάθος μέθοδος', 'Wrong method'] },
  { value: 'measurement', label: ['Λάθος μέτρηση', 'Wrong measurement'] },
  { value: 'environment', label: ['Περιβαλλοντικές συνθήκες', 'Environmental conditions'] },
  { value: 'supplier', label: ['Αστοχία προμηθευτή', 'Supplier failure'] },
  { value: 'other', label: ['Άλλο', 'Other'] },
]
export const causeCategoriesText = (values: string[] = [], language = 'el') => values.map(value => vocabularyLabel(CAUSE_CATEGORIES, value, language)).join(', ')

export const CAPA_TYPES = [
  { value: 'corrective', label: ['Διορθωτική', 'Corrective'] },
  { value: 'preventive', label: ['Προληπτική', 'Preventive'] },
  { value: 'continuous_improvement', label: ['Συνεχής βελτίωση', 'Continuous improvement'] },
  { value: 'innovation', label: ['Καινοτομία', 'Innovation'] },
  { value: 'risk_management', label: ['Διαχείριση κινδύνου', 'Risk management'] },
  { value: 'objective_achievement', label: ['Επίτευξη στόχου', 'Objective achievement'] },
]

// Internal, external, certification and supplier audits (audits/auditStandards.js).
export { AUDIT_KINDS as AUDIT_TYPES } from './audits/auditStandards'

export const EFFECTIVENESS = [
  { value: 'pending', label: ['Εκκρεμεί', 'Pending'] },
  { value: 'effective', label: ['Αποτελεσματική', 'Effective'] },
  { value: 'notEffective', label: ['Μη αποτελεσματική', 'Not effective'] },
]

// The incident categories every hospital starts with (the library baseline,
// Management > Libraries). Records keep the short key (clinical, medication…);
// the library row carries it as code INC-<KEY>.
export const DEFAULT_INCIDENT_CATEGORIES = (demoLibrarySeed.incidentCategories || []).map(([el, en, meta]) => [String(meta.code).slice(4).toLowerCase(), el, en] as string[])

// Which kind of report each baseline category belongs to. A category a
// hospital adds itself is offered under every kind.
const CATEGORY_KIND: Record<string, string> = {
  clinical: 'clinical', medication: 'clinical', fall: 'clinical', pressureinjury: 'clinical', infection: 'clinical', identification: 'clinical', surgery: 'clinical', transfusion: 'clinical', diagnosis: 'clinical',
  equipment: 'nonClinical', process: 'nonClinical', staff: 'nonClinical', facility: 'nonClinical', security: 'nonClinical', supplier: 'nonClinical', it: 'nonClinical', other: 'nonClinical',
  complaint: 'complaint', complaintcare: 'complaint', complaintcommunication: 'complaint', complaintwaiting: 'complaint', complainthygiene: 'complaint',
  suggestion: 'suggestion',
}
// A category of the ΟΔΙΠΥ form: patient care, patient safety and clinical outcomes are clinical, the rest are not.
const odipyKind = (key: string | undefined) => { const group = odipyGroupOf(key); return !group || !isOdipyCategory(key) ? null : ['care', 'safety', 'outcome'].includes(group.key) ? 'clinical' : 'nonClinical' }
export const categoryKind = (key: string | undefined) => odipyKind(key) || CATEGORY_KIND[String(key || '').toLowerCase()] || null
// The kind an older record has, from its category (records before kinds existed).
export const reportKindOf = (record: QualityDraft | null | undefined) => record?.reportKind || categoryKind(record?.category) || 'clinical'
// The kind the system gives a new report (owner, 12/12/2026): from what the reporter chose («Παράπονο», «Πρόταση
// βελτίωσης») or from the ΟΔΙΠΥ category group (patient care and safety are clinical, the rest are not). Quality
// sees the report already classified and confirms or changes it.
export const suggestedReportKind = (record: QualityDraft | null | undefined) => (record?.suggestedKind as string) || categoryKind(record?.category) || 'nonClinical'
// A deviation is suggested for a report on a procedure (it was not followed) or one that harmed (owner, 12/12/2026).
export const deviationSuggested = (record: QualityDraft | null | undefined) => Boolean(record) && ((isOdipyCategory(record?.category) && odipyGroupOf(record?.category)?.key === 'process') || record?.incidentClass === 'harmful' || Boolean(record?.harmOccurred))

export const incidentCategoryCode = (key: string) => `INC-${String(key || '').toUpperCase()}`

// What a record stores for a chosen library item: the short key of a baseline
// category, or the name of a category the hospital added.
export function incidentCategoryValue(item: CategoryItem | null | undefined) {
  const code = String(item?.code || '')
  return code.startsWith('INC-') ? code.slice(4).toLowerCase() : item?.value || ''
}

// The library's categories as SearchableSelect options; the built-in list
// stands in until the library has loaded (or when it is empty).
export function incidentCategoryOptions(items: CategoryItem[] = [], language = 'el', kind: string | null = null) {
  const source = items.length ? items : DEFAULT_INCIDENT_CATEGORIES.map(([key, el, en]) => ({ value: el, code: incidentCategoryCode(key), el, en }))
  return source
    .map(item => ({ value: incidentCategoryValue(item), label: libraryLabel(item, language), keywords: `${item.el} ${item.en}` }))
    .filter(option => !kind || kind === 'report' || !categoryKind(option.value) || categoryKind(option.value) === kind)
}

export function incidentCategoryLabel(value: string | undefined, items: CategoryItem[] = [], language = 'el') {
  if (!value) return ''
  if (isOdipyCategory(value)) return odipyLabel(value, language)
  const item = findLibraryItem(items, incidentCategoryCode(value)) || findLibraryItem(items, value)
  if (item) return libraryLabel(item, language)
  const builtIn = DEFAULT_INCIDENT_CATEGORIES.find(([key]) => key === value)
  if (builtIn) return language === 'en' ? builtIn[2] : builtIn[1]
  // «Παράπονο» and «Πρόταση βελτίωσης» of the report form are their own category.
  const subject = value === 'complaint' || value === 'suggestion' ? REPORT_KINDS.find(kind => kind.value === value) : null
  return subject ? pick(subject.label, language) : value
}

// [{value,label}] for ModeSwitch / SearchableSelect from one of the lists above.
export const vocabularyOptions = (list: VocabularyEntry[], language = 'el') => list.map((item: VocabularyEntry) => ({ value: item.value, label: pick(item.label, language) }))
export const vocabularyLabel = (list: VocabularyEntry[], value: string | undefined, language = 'el') => {
  const item = list.find((entry: VocabularyEntry) => entry.value === value) || (list === IMPACTS ? list.find((entry: VocabularyEntry) => entry.value === harmLevel(value)) : null)
  return item ? pick(item.label, language) : value || ''
}
export const severityOptions = (t: (value: string) => string) => SEVERITIES.map(value => ({ value, label: t(value) }))

// The badge tone of a status in every Quality list and header.
export function qualityStatusTone(status: string) {
  if (['closed', 'completed', 'effective'].includes(status)) return 'success'
  if (['cancelled'].includes(status)) return 'neutral'
  if (['verification'].includes(status)) return 'warning'
  if (['notEffective'].includes(status)) return 'danger'
  return 'info'
}
export const severityTone = (value: string) => (value === 'critical' ? 'danger' : value === 'high' ? 'warning' : 'neutral')

// A record's code as the screen shows it. A corrective action is stored as
// CAPA-…; in Greek it reads ΔΕ-… (Διορθωτική Ενέργεια). The stored code, the
// links and the search stay the same.
export function qualityCode(record: QualityDraft | null | undefined, language = 'el') {
  const code = String(record?.displayId || record?.id || record?.code || '')
  return language === 'en' ? code : code.replace(/^CAPA-/, 'ΔΕ-')
}

// The bare number of a record brought over from FileMaker: it is kept in the data and the history, not shown.
export const isLegacyRecordNumber = (id: string | undefined) => /^\d+$/.test(String(id ?? '').trim())
export const visibleSourceId = (id: string | undefined) => (isLegacyRecordNumber(id) ? '' : id)

// A finding or deviation about a person (staff behaviour, an altercation): its printout gets the «Έλαβε γνώση» box.
export const concernsPerson = (record: QualityDraft | null | undefined) => ['staff_behaviour', 'dispute'].includes(record?.deviationKind as string)

// Who a report says it came from: the name, or the kind of private report.
export function reporterText(record: QualityDraft | null | undefined, en: boolean) {
  if (record?.privacy === 'confidential') return en ? 'Confidential report' : 'Εμπιστευτική αναφορά'
  if (record?.anonymous) return en ? 'Anonymous report' : 'Ανώνυμη αναφορά'
  return record?.reportedBy || ''
}
