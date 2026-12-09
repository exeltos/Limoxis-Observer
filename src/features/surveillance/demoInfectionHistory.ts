// The Demo hospital's infections (authored from the first history month to 2026-08), shared by
// Surveillance (episodes), Laboratory (the cultures behind them) and Patients, so
// every screen tells the same story. Each module builds its own records from these
// definitions and moves their dates forward itself (src/core/data/demoClock.js).
import { DEMO_HISTORY_MONTHS, addDays, between, dayInMonth, pick, seededRandom } from '../../core/data/demoSeed'

export const WARD_EN: Record<string, string> = {
  ΜΕΘ: 'ICU',
  Παθολογική: 'Internal Medicine',
  Χειρουργική: 'Surgery',
  ΤΕΠ: 'ED',
  Καρδιολογική: 'Cardiology',
  'Νεογνολογική / ΜΕΝΝ': 'Neonatal / NICU',
  Ορθοπαιδική: 'Orthopedics',
  Παιδιατρική: 'Paediatrics',
  Μαιευτική: 'Obstetrics',
  'Μονάδα αιμοκάθαρσης': 'Dialysis unit',
}
const ROOM_PREFIX: Record<string, string> = {
  ΜΕΘ: 'ICU',
  Παθολογική: 'IM',
  Χειρουργική: 'SU',
  ΤΕΠ: 'ED',
  Καρδιολογική: 'CA',
  'Νεογνολογική / ΜΕΝΝ': 'ΜΕΝΝ',
  Ορθοπαιδική: 'OR',
  Παιδιατρική: 'PE',
  Μαιευτική: 'OB',
  'Μονάδα αιμοκάθαρσης': 'HD',
}

// Where each culture comes from: sample type, the laboratory source and the
// clinical site shown on the surveillance episode.
export const SAMPLE_SITES: Record<string, string[]> = {
  centralLine: ['bloodCulture', 'Κεντρική φλεβική γραμμή', 'Central line', 'Αίμα', 'Blood'],
  peripheral: ['bloodCulture', 'Περιφερική αιμοληψία', 'Peripheral draw', 'Αίμα', 'Blood'],
  urinaryCatheter: ['urineCulture', 'Ουροκαθετήρας', 'Urinary catheter', 'Ούρα', 'Urine'],
  midstream: ['urineCulture', 'Μέσο ρεύμα ούρων', 'Midstream urine', 'Ούρα', 'Urine'],
  trachealAspirate: [
    'respiratorySample',
    'Τραχειακό αναρρόφημα',
    'Tracheal aspirate',
    'Αναπνευστικό',
    'Respiratory',
  ],
  bal: ['respiratorySample', 'BAL', 'BAL', 'Αναπνευστικό', 'Respiratory'],
  sputum: ['respiratorySample', 'Πτύελα', 'Sputum', 'Αναπνευστικό', 'Respiratory'],
  woundSwab: [
    'woundCulture',
    'Επίχρισμα τραύματος',
    'Wound swab',
    'Χειρουργικό τραύμα',
    'Surgical wound',
  ],
  deepTissue: [
    'woundCulture',
    'Βαθύς ιστός',
    'Deep tissue',
    'Χειρουργικό τραύμα',
    'Surgical wound',
  ],
  drainage: [
    'woundCulture',
    'Παροχέτευση / έκκριμα',
    'Drainage',
    'Χειρουργικό τραύμα',
    'Surgical wound',
  ],
  stool: ['other', 'Κόπρανα (τοξίνη)', 'Stool (toxin)', 'Κόπρανα', 'Stool'],
}

// EUCAST-style susceptibility of each organism/resistance profile; the first
// row is the reference agent the AMR indicators read.
const AST_PROFILES: Record<string, (string | number)[][]> = {
  'Klebsiella pneumoniae|MDR': [
    ['Meropenem', 'R', '≥16'],
    ['Ceftazidime/avibactam', 'S', '2'],
    ['Colistin', 'S', '≤0.5'],
    ['Amikacin', 'I', '16'],
  ],
  // Pan-drug-resistant: resistant to every agent tested, colistin too.
  'Klebsiella pneumoniae|PDR': [
    ['Meropenem', 'R', '>16'],
    ['Ceftazidime/avibactam', 'R', '>8'],
    ['Colistin', 'R', '>4'],
    ['Amikacin', 'R', '>32'],
    ['Tigecycline', 'R', '>2'],
  ],
  'Klebsiella pneumoniae|ESBL': [
    ['Meropenem', 'S', '≤0.25'],
    ['Ceftriaxone', 'R', '>4'],
    ['Piperacillin/tazobactam', 'I', '16'],
  ],
  'Acinetobacter baumannii|XDR': [
    ['Meropenem', 'R', '>16'],
    ['Amikacin', 'R', '>32'],
    ['Colistin', 'S', '≤0.5'],
  ],
  'Pseudomonas aeruginosa|MDR': [
    ['Meropenem', 'R', '>8'],
    ['Piperacillin/tazobactam', 'R', '>16'],
    ['Ceftolozane/tazobactam', 'S', '2'],
  ],
  'Pseudomonas aeruginosa|': [
    ['Meropenem', 'S', '1'],
    ['Piperacillin/tazobactam', 'S', '8'],
    ['Ceftazidime', 'S', '4'],
  ],
  'Escherichia coli|ESBL': [
    ['Ceftriaxone', 'R', '>4'],
    ['Meropenem', 'S', '≤0.125'],
    ['Ciprofloxacin', 'R', '>1'],
  ],
  'Escherichia coli|': [
    ['Ceftriaxone', 'S', '≤1'],
    ['Amoxicillin/clavulanic acid', 'S', '4'],
    ['Ciprofloxacin', 'S', '≤0.25'],
  ],
  'Staphylococcus aureus|MRSA': [
    ['Oxacillin', 'R', '>2'],
    ['Vancomycin', 'S', '1'],
    ['Linezolid', 'S', '2'],
  ],
  'Staphylococcus aureus|': [
    ['Oxacillin', 'S', '0.5'],
    ['Vancomycin', 'S', '1'],
    ['Clindamycin', 'S', '≤0.25'],
  ],
  'Enterococcus faecium|VRE': [
    ['Vancomycin', 'R', '>32'],
    ['Linezolid', 'S', '2'],
    ['Ampicillin', 'R', '>8'],
  ],
  'Enterococcus faecalis|': [
    ['Vancomycin', 'S', '2'],
    ['Ampicillin', 'S', '2'],
  ],
  'Proteus mirabilis|': [
    ['Ceftriaxone', 'S', '≤1'],
    ['Amoxicillin/clavulanic acid', 'S', '4'],
  ],
}
export function astFor(organism: string, resistance: string | null | undefined) {
  const rows = AST_PROFILES[`${organism}|${resistance || ''}`] || []
  return rows.map(([drug, sir, mic]) => ({
    drug,
    sir,
    mic,
    method: 'MIC',
    standard: 'EUCAST',
    version: '16.0',
  }))
}
export const susceptibilitySummary = (organism: string, resistance: string | null | undefined) =>
  astFor(organism, resistance)
    .map(row => `${row.drug} ${row.sir}`)
    .join(' · ') || null

const DEVICES: Record<string, (string | null)[]> = {
  cvc: ['Κεντρικός φλεβικός καθετήρας', 'Central venous catheter', 'clabsi'],
  umbilical: [
    'Κεντρικός φλεβικός καθετήρας (ομφαλικός)',
    'Central venous catheter (umbilical)',
    'clabsi',
  ],
  foley: ['Ουροκαθετήρας', 'Urinary catheter', 'cauti'],
  ett: ['Ενδοτραχειακός σωλήνας', 'Endotracheal tube', 'vap'],
  pvc: ['Περιφερικός φλεβικός καθετήρας', 'Peripheral venous catheter', null],
}

// Summary, summary (English), symptoms, symptoms (English).
const HAI_TEXT: Record<string, [string, string, string[], string[]]> = {
  bloodstreamInfection: [
    'Πυρετός με θετική αιμοκαλλιέργεια.',
    'Fever with a positive blood culture.',
    ['Πυρετός >38°C', 'Ρίγος'],
    ['Fever >38°C', 'Rigors'],
  ],
  urinaryTractInfection: [
    'Συμπτωματική λοίμωξη ουροποιητικού.',
    'Symptomatic urinary tract infection.',
    ['Πυρετός', 'Ευαισθησία υπερηβικής χώρας'],
    ['Fever', 'Suprapubic tenderness'],
  ],
  ventilatorAssociatedPneumonia: [
    'Νέα διηθήματα και πυώδεις εκκρίσεις σε μηχανικό αερισμό.',
    'New infiltrates and purulent secretions on mechanical ventilation.',
    ['Πυρετός', 'Πυώδεις εκκρίσεις'],
    ['Fever', 'Purulent secretions'],
  ],
  surgicalSiteInfection: [
    'Λοίμωξη χειρουργικού πεδίου.',
    'Surgical site infection.',
    ['Ερυθρότητα', 'Πυώδης έκκριση'],
    ['Redness', 'Purulent discharge'],
  ],
  cdi: [
    'Διάρροια με θετική τοξίνη C. difficile μετά από αντιβιοτική αγωγή.',
    'Diarrhoea with a positive C. difficile toxin after antibiotic treatment.',
    ['Διάρροια ≥3 κενώσεις/24ω', 'Πυρετός'],
    ['Diarrhoea ≥3 stools/24h', 'Fever'],
  ],
}

// [id, sampleId, patientId, name, nameEn, birthDate, ward, bed, admitted (days
//  before start), started, organism, resistance, site, hai [status, type] or null,
//  device, therapy [agent, dose, route, days, approval], outcome, critical]
// prettier-ignore
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a row of mixed columns, named by the destructuring of historyCases
const CASES: any[][] = [
  ['SUR-250121', 'LAB-250908-021', 'PT-252001', 'Γεώργιος Μπέλλος', 'Georgios Bellos', '1951-03-14', 'ΜΕΘ', 4, 6, '2025-09-08', 'Klebsiella pneumoniae', 'MDR', 'centralLine', ['confirmed', 'bloodstreamInfection'], 'cvc', ['Ceftazidime/avibactam', '2.5 g', 'IV', 10, 'approved'], 'resolved', true],
  ['SUR-250124', 'LAB-250922-007', 'PT-252002', 'Σταυρούλα Καρρά', 'Stavroula Karra', '1962-07-30', 'Χειρουργική', 12, 5, '2025-09-22', 'Escherichia coli', 'ESBL', 'woundSwab', ['confirmed', 'surgicalSiteInfection'], null, ['Ertapenem', '1 g', 'IV', 7, 'not_required'], 'resolved', false],
  ['SUR-250127', 'LAB-251006-014', 'PT-252003', 'Χαράλαμπος Βλάχος', 'Charalampos Vlachos', '1947-11-02', 'ΜΕΘ', 2, 9, '2025-10-06', 'Acinetobacter baumannii', 'XDR', 'trachealAspirate', ['confirmed', 'ventilatorAssociatedPneumonia'], 'ett', ['Colistin', '9 MU', 'IV', 9, 'approved'], 'deceased', false],
  ['SUR-250130', 'LAB-251020-009', 'PT-252004', 'Αγγελική Σαββίδου', 'Angeliki Savvidou', '1939-05-21', 'Παθολογική', 8, 12, '2025-10-20', 'Clostridioides difficile', null, 'stool', null, null, ['Vancomycin', '125 mg', 'PO', 10, 'not_required'], 'resolved', false],
  ['SUR-250133', 'LAB-251103-016', 'PT-252005', 'Ιωάννης Τσακίρης', 'Ioannis Tsakiris', '1958-01-17', 'ΜΕΘ', 6, 8, '2025-11-03', 'Klebsiella pneumoniae', 'MDR', 'urinaryCatheter', ['confirmed', 'urinaryTractInfection'], 'foley', ['Ceftazidime/avibactam', '2.5 g', 'IV', 7, 'approved'], 'resolved', false],
  ['SUR-250136', 'LAB-251117-004', 'PT-252006', 'Ευάγγελος Ρούσσος', 'Evangelos Roussos', '1955-09-08', 'Καρδιολογική', 7, 6, '2025-11-17', 'Staphylococcus aureus', 'MRSA', 'peripheral', ['confirmed', 'bloodstreamInfection'], 'pvc', ['Vancomycin', '1 g', 'IV', 14, 'approved'], 'resolved', false],
  ['SUR-250139', 'LAB-251216-003', 'PT-252007', 'Νεογέννητο Παπαδάκη', 'Neonate Papadaki', '2025-11-28', 'Νεογνολογική / ΜΕΝΝ', 3, 18, '2025-12-16', 'Klebsiella pneumoniae', 'ESBL', 'centralLine', ['confirmed', 'bloodstreamInfection'], 'umbilical', ['Meropenem', '20 mg/kg', 'IV', 10, 'approved'], 'resolved', false],
  ['SUR-250142', 'LAB-251229-011', 'PT-252008', 'Δέσποινα Κυριακίδου', 'Despoina Kyriakidou', '1944-12-05', 'Παθολογική', 15, 4, '2025-12-29', 'Escherichia coli', null, 'midstream', ['probable', 'urinaryTractInfection'], null, ['Ceftriaxone', '2 g', 'IV', 5, 'not_required'], 'discharged', false],
  ['SUR-260002', 'LAB-260108-006', 'PT-252009', 'Αντώνιος Λαζαρίδης', 'Antonios Lazaridis', '1960-04-26', 'ΜΕΘ', 5, 11, '2026-01-08', 'Pseudomonas aeruginosa', 'MDR', 'bal', ['confirmed', 'ventilatorAssociatedPneumonia'], 'ett', ['Ceftolozane/tazobactam', '3 g', 'IV', 8, 'approved'], 'transferred', false],
  ['SUR-260004', 'LAB-260122-012', 'PT-252010', 'Ελένη Χριστοδούλου', 'Eleni Christodoulou', '1949-08-13', 'Ορθοπαιδική', 9, 10, '2026-01-22', 'Staphylococcus aureus', null, 'deepTissue', ['confirmed', 'surgicalSiteInfection'], null, ['Cefazolin', '2 g', 'IV', 14, 'not_required'], 'resolved', false],
  ['SUR-260006', 'LAB-260205-008', 'PT-252011', 'Σωκράτης Μηλιώτης', 'Sokratis Miliotis', '1953-02-19', 'Χειρουργική', 6, 7, '2026-02-05', 'Enterococcus faecalis', null, 'urinaryCatheter', ['confirmed', 'urinaryTractInfection'], 'foley', ['Ampicillin', '2 g', 'IV', 7, 'not_required'], 'resolved', false],
  ['SUR-260010', 'LAB-260219-015', 'PT-252012', 'Φωτεινή Γιαννακοπούλου', 'Foteini Giannakopoulou', '1936-10-30', 'Παθολογική', 11, 9, '2026-02-19', 'Clostridioides difficile', null, 'stool', null, null, ['Fidaxomicin', '200 mg', 'PO', 10, 'approved'], 'resolved', false],
  ['SUR-260011', 'LAB-260302-002', 'PT-252013', 'Παύλος Δεληγιάννης', 'Pavlos Deligiannis', '1945-06-11', 'ΜΕΘ', 8, 14, '2026-03-02', 'Klebsiella pneumoniae', 'MDR', 'centralLine', ['confirmed', 'bloodstreamInfection'], 'cvc', ['Ceftazidime/avibactam', '2.5 g', 'IV', 6, 'approved'], 'deceased', true],
  ['SUR-260015', 'LAB-260326-010', 'PT-252014', 'Ολυμπία Σιμιτζή', 'Olympia Simitzi', '1950-03-03', 'Καρδιολογική', 4, 8, '2026-03-26', 'Escherichia coli', 'ESBL', 'urinaryCatheter', ['confirmed', 'urinaryTractInfection'], 'foley', ['Ertapenem', '1 g', 'IV', 7, 'not_required'], 'resolved', false],
  ['SUR-260016', 'LAB-260414-005', 'PT-252015', 'Κυριάκος Αλεξανδρόπουλος', 'Kyriakos Alexandropoulos', '1957-12-22', 'ΜΕΘ', 1, 10, '2026-04-14', 'Acinetobacter baumannii', 'XDR', 'centralLine', ['confirmed', 'bloodstreamInfection'], 'cvc', ['Colistin', '9 MU', 'IV', 12, 'approved'], 'resolved', false],
  ['SUR-260020', 'LAB-260504-013', 'PT-252016', 'Μαρίνα Πετροπούλου', 'Marina Petropoulou', '1968-05-09', 'Χειρουργική', 14, 6, '2026-05-04', 'Pseudomonas aeruginosa', null, 'drainage', ['probable', 'surgicalSiteInfection'], null, ['Piperacillin/tazobactam', '4.5 g', 'IV', 8, 'not_required'], 'resolved', false],
  ['SUR-260021', 'LAB-260527-001', 'PT-252017', 'Νεογέννητο Ζαφειρίου', 'Neonate Zafeiriou', '2026-05-09', 'Νεογνολογική / ΜΕΝΝ', 5, 18, '2026-05-27', 'Staphylococcus aureus', null, 'centralLine', ['confirmed', 'bloodstreamInfection'], 'umbilical', ['Oxacillin', '50 mg/kg', 'IV', 10, 'not_required'], 'resolved', false],
  ['SUR-260025', 'LAB-260616-007', 'PT-252018', 'Θεοφάνης Κουκουλάκης', 'Theofanis Koukoulakis', '1959-09-25', 'Χειρουργική', 3, 7, '2026-06-16', 'Escherichia coli', 'ESBL', 'urinaryCatheter', ['confirmed', 'urinaryTractInfection'], 'foley', ['Ertapenem', '1 g', 'IV', 7, 'not_required'], 'resolved', false],
  ['SUR-260026', 'LAB-260701-004', 'PT-252019', 'Βασιλεία Ντόκου', 'Vasileia Ntokou', '1941-04-02', 'Παθολογική', 6, 1, '2026-07-01', 'Klebsiella pneumoniae', 'ESBL', 'midstream', ['notHai', 'urinaryTractInfection'], null, ['Meropenem', '1 g', 'IV', 7, 'approved'], 'discharged', false],
  ['SUR-260030', 'LAB-260727-009', 'PT-252020', 'Λεωνίδας Φραγκιαδάκης', 'Leonidas Fragkiadakis', '1956-11-15', 'Ορθοπαιδική', 2, 8, '2026-07-27', 'Proteus mirabilis', null, 'woundSwab', ['probable', 'surgicalSiteInfection'], null, ['Ceftriaxone', '2 g', 'IV', 7, 'not_required'], 'resolved', false],
  ['SUR-260034', 'LAB-260819-012', 'PT-252021', 'Χρυσάνθη Μανουσάκη', 'Chrysanthi Manousaki', '1948-07-07', 'Καρδιολογική', 10, 5, '2026-08-19', 'Staphylococcus aureus', 'MRSA', 'peripheral', ['confirmed', 'bloodstreamInfection'], 'pvc', ['Vancomycin', '1 g', 'IV', 14, 'approved'], null, true],
  // Paediatrics, Obstetrics and the dialysis unit, and the episodes still open. The patients are named by a code.
  ['SUR-260861', 'LAB-251110-601', 'PT-252061', 'Ασθενής ΠΑΙ-861', 'Patient PAE-861', '2019-04-12', 'Παιδιατρική', 5, 3, '2025-11-10', 'Escherichia coli', null, 'midstream', ['notHai', 'urinaryTractInfection'], null, ['Ceftriaxone', '50 mg/kg', 'IV', 5, 'not_required'], 'discharged', false],
  ['SUR-260862', 'LAB-260212-602', 'PT-252062', 'Ασθενής ΜΑΙ-862', 'Patient OBS-862', '1991-06-03', 'Μαιευτική', 4, 5, '2026-02-12', 'Staphylococcus aureus', null, 'woundSwab', ['confirmed', 'surgicalSiteInfection'], null, ['Cefazolin', '2 g', 'IV', 7, 'not_required'], 'resolved', false],
  ['SUR-260863', 'LAB-260408-603', 'PT-252063', 'Ασθενής ΜΤΝ-863', 'Patient HD-863', '1952-02-14', 'Μονάδα αιμοκάθαρσης', 2, 0, '2026-04-08', 'Staphylococcus aureus', 'MRSA', 'centralLine', ['confirmed', 'bloodstreamInfection'], 'cvc', ['Vancomycin', '1 g', 'IV', 14, 'approved'], 'resolved', true],
  ['SUR-260864', 'LAB-260610-604', 'PT-252064', 'Ασθενής ΠΑΙ-864', 'Patient PAE-864', '2021-09-30', 'Παιδιατρική', 3, 4, '2026-06-10', 'Klebsiella pneumoniae', 'ESBL', 'peripheral', ['probable', 'bloodstreamInfection'], 'pvc', ['Ertapenem', '15 mg/kg', 'IV', 10, 'not_required'], 'resolved', false],
  ['SUR-260865', 'LAB-260822-605', 'PT-252065', 'Ασθενής ΜΕΘ-865', 'Patient ICU-865', '1954-10-21', 'ΜΕΘ', 6, 12, '2026-08-22', 'Klebsiella pneumoniae', 'PDR', 'centralLine', ['confirmed', 'bloodstreamInfection'], 'cvc', ['Ceftazidime/avibactam + Aztreonam', '2.5 g + 2 g', 'IV', 14, 'approved'], null, true],
  ['SUR-260866', 'LAB-260824-606', 'PT-252066', 'Ασθενής ΠΑΙ-866', 'Patient PAE-866', '2023-02-17', 'Παιδιατρική', 7, 2, '2026-08-24', 'Escherichia coli', 'ESBL', 'midstream', ['notHai', 'urinaryTractInfection'], null, ['Ertapenem', '15 mg/kg', 'IV', 7, 'not_required'], null, false],
  ['SUR-260867', 'LAB-260825-607', 'PT-252067', 'Ασθενής ΜΑΙ-867', 'Patient OBS-867', '1988-12-05', 'Μαιευτική', 2, 6, '2026-08-25', 'Escherichia coli', null, 'woundSwab', ['probable', 'surgicalSiteInfection'], null, ['Amoxicillin/clavulanic acid', '1.2 g', 'IV', 7, 'not_required'], null, false],
  ['SUR-260868', 'LAB-260826-608', 'PT-252068', 'Ασθενής ΜΤΝ-868', 'Patient HD-868', '1949-07-19', 'Μονάδα αιμοκάθαρσης', 4, 0, '2026-08-26', 'Staphylococcus aureus', null, 'centralLine', ['confirmed', 'bloodstreamInfection'], 'cvc', ['Cefazolin', '2 g', 'IV', 14, 'not_required'], null, true],
  ['SUR-260869', 'LAB-260823-609', 'PT-252069', 'Ασθενής ΠΑΘ-869', 'Patient IM-869', '1940-01-08', 'Παθολογική', 9, 8, '2026-08-23', 'Clostridioides difficile', null, 'stool', null, null, ['Fidaxomicin', '200 mg', 'PO', 10, 'approved'], null, false],
]

const FEMALE = new Set([
  'PT-252002',
  'PT-252004',
  'PT-252007',
  'PT-252008',
  'PT-252010',
  'PT-252012',
  'PT-252014',
  'PT-252016',
  'PT-252019',
  'PT-252021',
  'PT-252062',
  'PT-252064',
  'PT-252067',
])

// The months before 2025-09 (back to the first history month, so the Demo shows the whole
// of 2025): two or three episodes a month, generated from the same kinds of cases as above.
// Seeded by month, so a month always has the same episodes; the 3-digit end of each id is
// unique (the clinical record numbers its therapy, device and isolation by it).
// prettier-ignore
const EARLIER_KINDS = [
  ['ΜΕΘ', 'Klebsiella pneumoniae', 'MDR', 'centralLine', ['confirmed', 'bloodstreamInfection'], 'cvc', ['Ceftazidime/avibactam', '2.5 g', 'IV', 10, 'approved'], true],
  ['ΜΕΘ', 'Acinetobacter baumannii', 'XDR', 'trachealAspirate', ['confirmed', 'ventilatorAssociatedPneumonia'], 'ett', ['Colistin', '9 MU', 'IV', 9, 'approved'], false],
  ['ΜΕΘ', 'Pseudomonas aeruginosa', 'MDR', 'bal', ['confirmed', 'ventilatorAssociatedPneumonia'], 'ett', ['Ceftolozane/tazobactam', '3 g', 'IV', 8, 'approved'], false],
  ['ΜΕΘ', 'Enterococcus faecium', 'VRE', 'centralLine', ['confirmed', 'bloodstreamInfection'], 'cvc', ['Linezolid', '600 mg', 'IV', 10, 'approved'], false],
  ['Παθολογική', 'Escherichia coli', 'ESBL', 'urinaryCatheter', ['confirmed', 'urinaryTractInfection'], 'foley', ['Ertapenem', '1 g', 'IV', 7, 'not_required'], false],
  ['Παθολογική', 'Clostridioides difficile', null, 'stool', null, null, ['Vancomycin', '125 mg', 'PO', 10, 'not_required'], false],
  ['Παθολογική', 'Escherichia coli', null, 'midstream', ['probable', 'urinaryTractInfection'], null, ['Ceftriaxone', '2 g', 'IV', 5, 'not_required'], false],
  ['Παθολογική', 'Klebsiella pneumoniae', 'ESBL', 'midstream', ['notHai', 'urinaryTractInfection'], null, ['Meropenem', '1 g', 'IV', 7, 'approved'], false],
  ['Χειρουργική', 'Staphylococcus aureus', null, 'woundSwab', ['confirmed', 'surgicalSiteInfection'], null, ['Cefazolin', '2 g', 'IV', 10, 'not_required'], false],
  ['Χειρουργική', 'Escherichia coli', 'ESBL', 'drainage', ['probable', 'surgicalSiteInfection'], null, ['Ertapenem', '1 g', 'IV', 7, 'not_required'], false],
  ['Καρδιολογική', 'Staphylococcus aureus', 'MRSA', 'peripheral', ['confirmed', 'bloodstreamInfection'], 'pvc', ['Vancomycin', '1 g', 'IV', 14, 'approved'], false],
  ['Ορθοπαιδική', 'Staphylococcus aureus', 'MRSA', 'deepTissue', ['confirmed', 'surgicalSiteInfection'], null, ['Vancomycin', '1 g', 'IV', 14, 'approved'], false],
  ['ΤΕΠ', 'Klebsiella pneumoniae', 'MDR', 'peripheral', ['notHai', 'bloodstreamInfection'], null, ['Ceftazidime/avibactam', '2.5 g', 'IV', 10, 'approved'], true],
  ['Ορθοπαιδική', 'Proteus mirabilis', null, 'woundSwab', ['probable', 'surgicalSiteInfection'], null, ['Ceftriaxone', '2 g', 'IV', 7, 'not_required'], false],
]
const EARLIER_NAMES = {
  male: [['Αριστείδης', 'Aristeidis'], ['Θεόδωρος', 'Theodoros'], ['Ευστάθιος', 'Efstathios'], ['Μιχαήλ', 'Michail'], ['Σπυρίδων', 'Spyridon'], ['Ηλίας', 'Ilias'], ['Κωνσταντίνος', 'Konstantinos'], ['Απόστολος', 'Apostolos'], ['Πέτρος', 'Petros'], ['Λάμπρος', 'Lampros']],
  female: [['Αικατερίνη', 'Aikaterini'], ['Σταματία', 'Stamatia'], ['Ευδοκία', 'Evdokia'], ['Γεωργία', 'Georgia'], ['Παναγιώτα', 'Panagiota'], ['Βαρβάρα', 'Varvara'], ['Ζωή', 'Zoi'], ['Χαρίκλεια', 'Charikleia'], ['Ειρήνη', 'Eirini'], ['Δήμητρα', 'Dimitra']],
}
// Surnames as [male, female, male (Latin), female (Latin)].
const EARLIER_SURNAMES = [
  ['Καραγιάννης', 'Καραγιάννη', 'Karagiannis', 'Karagianni'], ['Μουρατίδης', 'Μουρατίδου', 'Mouratidis', 'Mouratidou'], ['Τζαννής', 'Τζαννή', 'Tzannis', 'Tzanni'],
  ['Παπαθανασίου', 'Παπαθανασίου', 'Papathanasiou', 'Papathanasiou'], ['Ξενάκης', 'Ξενάκη', 'Xenakis', 'Xenaki'], ['Γαλανόπουλος', 'Γαλανοπούλου', 'Galanopoulos', 'Galanopoulou'],
  ['Σαρρής', 'Σαρρή', 'Sarris', 'Sarri'], ['Κοντογιάννης', 'Κοντογιάννη', 'Kontogiannis', 'Kontogianni'], ['Ραπτόπουλος', 'Ραπτοπούλου', 'Raptopoulos', 'Raptopoulou'],
  ['Βλαχάκης', 'Βλαχάκη', 'Vlachakis', 'Vlachaki'], ['Μαργαρίτης', 'Μαργαρίτη', 'Margaritis', 'Margariti'], ['Δούκας', 'Δούκα', 'Doukas', 'Douka'],
  ['Χατζηδάκης', 'Χατζηδάκη', 'Chatzidakis', 'Chatzidaki'], ['Φιλιππίδης', 'Φιλιππίδου', 'Filippidis', 'Filippidou'], ['Κουτσογιάννης', 'Κουτσογιάννη', 'Koutsogiannis', 'Koutsogianni'],
]
const EARLIER_OUTCOMES = ['resolved', 'resolved', 'resolved', 'resolved', 'discharged', 'discharged', 'transferred', 'deceased']
for (const month of DEMO_HISTORY_MONTHS.filter(value => value < '2025-09').reverse()) {
  const rand = seededRandom(`infection-history|${month}`)
  const [year, value] = month.split('-').map(Number)
  const count = between(rand, 2, 3)
  for (let index = count - 1; index >= 0; index--) {
    const seq = 400 + ((year - 2024) * 12 + value) * 4 + index
    const [ward, organism, resistance, site, hai, device, therapy, critical] = pick(rand, EARLIER_KINDS)
    const sex = rand() < 0.45 ? 'female' : 'male'
    const [first, firstEn] = pick(rand, EARLIER_NAMES[sex])
    const surname = pick(rand, EARLIER_SURNAMES)
    const started = dayInMonth(month, 2 + index * 8 + between(rand, 0, 5))
    const birth = `${between(rand, 1936, 1972)}-${String(between(rand, 1, 12)).padStart(2, '0')}-${String(between(rand, 1, 28)).padStart(2, '0')}`
    const patientId = `PT-254${seq}`
    if (sex === 'female') FEMALE.add(patientId)
    CASES.unshift([
      `SUR-${month.slice(2).replace('-', '')}${seq}`, `LAB-${started.replace(/-/g, '').slice(2)}-3${String(index).padStart(2, '0')}`, patientId,
      `${first} ${surname[sex === 'female' ? 1 : 0]}`, `${firstEn} ${surname[sex === 'female' ? 3 : 2]}`, birth,
      ward, between(rand, 1, ward === 'ΜΕΘ' ? 8 : 16), between(rand, 3, 14), started, organism, resistance, site, hai, device,
      therapy, pick(rand, EARLIER_OUTCOMES), critical,
    ])
  }
}

export const historyCases = CASES.map(
  ([
    id,
    sampleId,
    patientId,
    patient,
    patientEn,
    dateOfBirth,
    department,
    bed,
    admittedBefore,
    startedAt,
    organism,
    resistance,
    site,
    hai,
    device,
    therapy,
    outcome,
    critical,
  ]) => {
    const neonate = department === 'Νεογνολογική / ΜΕΝΝ'
    const days = therapy[3]
    const completedAt = outcome ? addDays(startedAt, days + 1) : null
    return {
      id,
      sampleId,
      patientId,
      patient,
      patientEn,
      sex: FEMALE.has(patientId) ? 'female' : 'male',
      dateOfBirth,
      ...(neonate
        ? { birthWeightGrams: bed % 2 ? 1180 : 1420, gestationalAgeWeeks: bed % 2 ? 29 : 31 }
        : {}),
      department,
      departmentEn: WARD_EN[department],
      room: `${ROOM_PREFIX[department]}-${String(bed).padStart(2, '0')}`,
      admissionDate: addDays(startedAt, -admittedBefore),
      startedAt,
      organism,
      resistance,
      site,
      hai,
      device,
      therapy,
      outcome,
      completedAt,
      critical,
      status: outcome ? 'completed' : 'active',
    }
  },
)

// Contact precautions for multidrug-resistant organisms and C. difficile.
export const needsIsolation = (item: { resistance?: string | null, organism?: string | null }) =>
  (['MDR', 'XDR', 'PDR', 'ESBL', 'MRSA', 'VRE'] as (string | null | undefined)[]).includes(item.resistance) ||
  /difficile/.test(String(item.organism))

export const deviceFor = (key: string) => DEVICES[key] || null
export const haiTextFor = (hai: string[] | null | undefined, organism: string) =>
  HAI_TEXT[hai?.[1] || (/difficile/.test(organism) ? 'cdi' : 'bloodstreamInfection')]
