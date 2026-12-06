// «Κάρτες τσέπης» of the Training (owner, 06/12/2026): the short clinical cards the nurses carry (early-warning
// scores and their clinical response, blood gases). Kept as tables, not photos, so they read on a phone or a tablet.
// The first four are the hospital's cards (Nursing Directorate), transcribed and checked by the owner: the gaps of the
// printed cards were closed (PEWS SpO₂ ≥94 and temperature ≥38.1, MEWS consciousness «Ε», MEWS score 1 with 2, the
// blood-gas signs «>» beside ↑).

import { MORE_POCKET_CARDS } from './pocketCardsMore'

export interface PocketText { el: string, en: string }
// One parameter of a score card: its seven cells under 3 · 2 · 1 · 0 · 1 · 2 · 3.
export interface PocketScoreRow { param: PocketText, age?: PocketText, cells: [string, string, string, string, string, string, string] }
// One band of the clinical response: from `min` to `max` points (null: and above); `anyThree` also catches a single
// parameter scoring 3.
export interface PocketResponseRow { band: PocketText, tone: 0 | 1 | 2 | 3, min: number, max: number | null, anyThree?: boolean, frequency: PocketText, action: PocketText }
export interface PocketTable { title?: PocketText, columns: PocketText[], rows: string[][] }
export interface PocketList { title?: PocketText, ordered?: boolean, items: PocketText[] }
export type PocketAudience = 'adult' | 'paediatric' | 'maternity' | 'all'
// The cards are shown in four groups, so the choice stays one short row.
export type PocketGroup = 'scores' | 'resus' | 'emergency' | 'ipc'
export const POCKET_GROUPS: readonly { value: PocketGroup, label: PocketText }[] = [
  { value: 'scores', label: { el: 'Σκορ και τιμές', en: 'Scores and values' } },
  { value: 'resus', label: { el: 'Αναζωογόνηση', en: 'Resuscitation' } },
  { value: 'emergency', label: { el: 'Επείγοντα', en: 'Emergencies' } },
  { value: 'ipc', label: { el: 'Πρόληψη λοιμώξεων', en: 'Infection prevention' } },
]
export interface PocketCard {
  key: string
  group: PocketGroup
  title: PocketText
  subtitle: PocketText
  audience: PocketAudience
  // The clinical scale it belongs to, when the platform scores it (NEWS2, PEWS, MEWS).
  scale?: string
  warning?: PocketText
  score?: PocketScoreRow[]
  notes?: PocketText[]
  responseTitle?: PocketText
  responseWarning?: PocketText
  response?: PocketResponseRow[]
  tables?: PocketTable[]
  lists?: PocketList[]
  // The tables before the lists (ALS: the rhythms first).
  tablesFirst?: boolean
  issuer: PocketText
  version: string
  // Where the content comes from, and whether the Nursing Directorate has still to approve it.
  source?: PocketText
  draft?: boolean
}

export const SCORE_COLUMNS = ['3', '2', '1', '0', '1', '2', '3'] as const
export const SCORE_TONES = [3, 2, 1, 0, 1, 2, 3] as const

const t = (el: string, en: string): PocketText => ({ el, en })
const NURSING = t('Νοσηλευτική Διεύθυνση', 'Nursing Directorate')
const ELPA = t('ΕΛΠΑ: Εγρήγορση · αντιδρά στα Λεκτικά · αντιδρά στον Πόνο · δεν Αντιδρά.', 'AVPU: Alert · responds to Voice · responds to Pain · Unresponsive.')
const LOOK = {
  rr: t('Αναπνοές', 'Respiratory rate'), spo2: t('Κορεσμός οξυγόνου', 'Oxygen saturation'), temp: t('Θερμοκρασία', 'Temperature'),
  hr: t('Σφύξεις', 'Heart rate'), sbp: t('Συστολική ΑΠ', 'Systolic BP'), dbp: t('Διαστολική ΑΠ', 'Diastolic BP'),
  avpu: t('Επίπεδο συνείδησης (ΕΛΠΑ)', 'Level of consciousness (AVPU)'), o2: t('Λαμβάνει οξυγόνο', 'On oxygen'),
  urine: t('Διούρηση (ml/ώρα)', 'Urine output (ml/h)'), looks: t('Όψη καλή', 'Looks well'),
}
const AGES = [t('0–11 μηνών', '0–11 months'), t('12–23 μηνών', '12–23 months'), t('2–4 ετών', '2–4 years'), t('5–11 ετών', '5–11 years'), t('12–14 ετών', '12–14 years')]
const byAge = (param: PocketText, rows: [string, string, string, string, string][]): PocketScoreRow[] =>
  rows.map(([low3, low1, normal, high1, high3], i) => ({ param, age: AGES[i], cells: [low3, '', low1, normal, high1, '', high3] }))

const twelveHours = t('Λήψη ζωτικών σημείων τουλάχιστον ανά 12 ώρες (σύμφωνα με την ιατρική οδηγία)', 'Vital signs at least every 12 hours (as the medical order says)')
const fourToSix = t('Λήψη ζωτικών σημείων τουλάχιστον ανά 4–6 ώρες (σύμφωνα με την ιατρική οδηγία)', 'Vital signs at least every 4–6 hours (as the medical order says)')
const hourly = t('Λήψη ζωτικών σημείων τουλάχιστον ανά 1 ώρα (μετά από σύμφωνη γνώμη του θεράποντος ιατρού)', 'Vital signs at least every hour (with the attending doctor’s agreement)')
const monitor = t('Συνεχής παρακολούθηση ζωτικών σημείων (monitor)', 'Continuous monitoring of vital signs (monitor)')
const none = t('Καμία', 'None')
const tellNurse = t('Ενημέρωση του Υπεύθυνου Νοσηλευτή', 'Inform the nurse in charge')
const tellDoctor = t('Ενημέρωση του θεράποντος ή εφημερεύοντος ιατρού από τον Υπεύθυνο Νοσηλευτή', 'The nurse in charge informs the attending or on-call doctor')
const callDoctor = t('Άμεση ειδοποίηση θεράποντος / εφημερεύοντος ιατρού', 'Call the attending / on-call doctor at once')
const orThree = (el: string, en: string) => t(`${el} ή 3 σε μία παράμετρο`, `${en} or 3 in one parameter`)

const SCORE_CARDS: PocketCard[] = [
  {
    key: 'ews-adult', group: 'scores', audience: 'adult', scale: 'news2', issuer: NURSING, version: '1',
    title: t('EWS ενηλίκων', 'Adult EWS'), subtitle: t('Σκορ άμεσης ανταπόκρισης ενηλίκων (NHS)', 'Early warning score for adults (NHS)'),
    warning: t('Δεν χρησιμοποιείται σε ασθενείς με ΧΑΠ.', 'Not used in patients with COPD.'),
    score: [
      { param: LOOK.rr, cells: ['≤8', '', '9–11', '12–20', '', '21–24', '≥25'] },
      { param: LOOK.spo2, cells: ['≤91', '92–93', '94–95', '≥96', '', '', ''] },
      { param: LOOK.temp, cells: ['≤35', '', '35,1–36', '36,1–38', '38,1–39', '≥39,1', ''] },
      { param: LOOK.hr, cells: ['≤40', '', '41–50', '51–90', '91–110', '111–130', '≥131'] },
      { param: LOOK.sbp, cells: ['≤90', '91–100', '101–110', '111–219', '', '', '≥220'] },
      { param: LOOK.avpu, cells: ['', '', '', 'Ε', '', '', 'Λ, Π, Α'] },
      { param: LOOK.o2, cells: ['', 'ΝΑΙ', '', 'ΟΧΙ', '', '', ''] },
    ],
    notes: [ELPA],
    responseTitle: t('Κλινική ανταπόκριση στο EWS', 'Clinical response to the EWS'),
    response: [
      { band: t('0', '0'), tone: 0, min: 0, max: 0, frequency: twelveHours, action: none },
      { band: t('Σύνολο 1–4', 'Total 1–4'), tone: 1, min: 1, max: 4, frequency: fourToSix, action: tellNurse },
      { band: orThree('Σύνολο ≥5', 'Total ≥5'), tone: 2, min: 5, max: 6, anyThree: true, frequency: hourly, action: tellDoctor },
      { band: t('Σύνολο ≥7', 'Total ≥7'), tone: 3, min: 7, max: null, frequency: monitor, action: callDoctor },
    ],
  },
  {
    key: 'pews', group: 'scores', audience: 'paediatric', scale: 'pews', issuer: NURSING, version: '1',
    title: t('PEWS παίδων', 'Paediatric PEWS'), subtitle: t('Σκορ άμεσης ανταπόκρισης παιδιών (NHS)', 'Paediatric early warning score (NHS)'),
    score: [
      ...byAge(LOOK.rr, [['≤20', '21–30', '31–50', '51–70', '≥71'], ['≤20', '21–24', '25–40', '41–60', '≥61'], ['≤14', '15–19', '20–35', '36–50', '≥51'], ['≤14', '15–19', '20–30', '31–40', '≥41'], ['≤9', '10–14', '15–25', '26–35', '≥36']]),
      ...byAge(LOOK.sbp, [['≤59', '60–69', '70–100', '101–110', '≥111'], ['≤59', '60–69', '70–100', '101–110', '≥111'], ['≤69', '70–79', '80–100', '101–120', '≥121'], ['≤79', '80–89', '90–110', '111–130', '≥131'], ['≤89', '90–98', '99–120', '121–140', '≥141']]),
      ...byAge(LOOK.hr, [['≤99', '100–110', '111–160', '161–170', '≥171'], ['≤79', '80–100', '101–150', '151–160', '≥161'], ['≤69', '70–89', '90–140', '141–150', '≥151'], ['≤59', '60–89', '90–130', '131–140', '≥141'], ['≤49', '50–69', '70–110', '111–130', '≥131']]),
      { param: LOOK.temp, cells: ['≤34,9', '35–35,9', '', '36–38', '≥38,1', '', ''] },
      { param: LOOK.spo2, cells: ['≤91', '', '92–93', '≥94', '', '', ''] },
      { param: LOOK.o2, cells: ['', '', 'ΝΑΙ', 'ΟΧΙ', '', '', ''] },
      { param: LOOK.avpu, cells: ['', '', '', 'Ε', '', '', 'Λ, Π, Α'] },
    ],
    notes: [ELPA],
    responseTitle: t('Κλινική ανταπόκριση στο PEWS', 'Clinical response to the PEWS'),
    responseWarning: t('Τα παιδιά μπορεί να έχουν σκορ 0 ακόμα και όταν είναι άρρωστα.', 'Children can score 0 even when they are ill.'),
    response: [
      { band: t('0', '0'), tone: 0, min: 0, max: 0, frequency: twelveHours, action: none },
      { band: t('Σύνολο 1–2', 'Total 1–2'), tone: 1, min: 1, max: 2, frequency: fourToSix, action: tellNurse },
      { band: orThree('Σύνολο 3–4', 'Total 3–4'), tone: 2, min: 3, max: 4, anyThree: true, frequency: hourly, action: tellDoctor },
      { band: t('Σύνολο ≥5', 'Total ≥5'), tone: 3, min: 5, max: null, frequency: monitor, action: callDoctor },
    ],
  },
  {
    key: 'mews', group: 'scores', audience: 'maternity', scale: 'mews', issuer: NURSING, version: '1',
    title: t('MEWS εγκύων', 'Maternal MEWS'), subtitle: t('Σκορ άμεσης ανταπόκρισης σε εγκύους (NHS)', 'Maternal early warning score (NHS)'),
    score: [
      { param: LOOK.rr, cells: ['≤9', '', '', '10–20', '', '21–24', '≥25'] },
      { param: LOOK.spo2, cells: ['≤94', '', '', '95–100', '', '', ''] },
      { param: LOOK.temp, cells: ['≤35,9', '', '', '36–37,4', '', '37,5–37,9', '≥38'] },
      { param: LOOK.hr, cells: ['≤50', '51–60', '', '61–99', '', '100–109', '≥110'] },
      { param: LOOK.sbp, cells: ['≤90', '91–99', '', '100–139', '', '140–149', '≥150'] },
      { param: LOOK.dbp, cells: ['', '', '', '40–89', '', '90–99', '≥100'] },
      { param: LOOK.avpu, cells: ['', '', '', 'Ε', '', '', 'Λ, Π, Α'] },
      { param: LOOK.urine, cells: ['', '<30', '', '>30', '', '', ''] },
      { param: LOOK.looks, cells: ['', '', '', 'ΝΑΙ', '', '', 'ΟΧΙ'] },
    ],
    notes: [ELPA],
    responseTitle: t('Κλινική ανταπόκριση στο MEWS', 'Clinical response to the MEWS'),
    response: [
      { band: t('0', '0'), tone: 0, min: 0, max: 0, frequency: twelveHours, action: none },
      { band: t('Σύνολο 1–2', 'Total 1–2'), tone: 1, min: 1, max: 2, frequency: t('Λήψη ζωτικών σημείων και επαναξιολόγηση σε 30 λεπτά', 'Vital signs and reassessment in 30 minutes'), action: t('Ενημέρωση της Υπεύθυνης Μαίας', 'Inform the midwife in charge') },
      { band: orThree('Σύνολο 3–4', 'Total 3–4'), tone: 2, min: 3, max: 4, anyThree: true, frequency: t('Λήψη ζωτικών σημείων και επαναξιολόγηση σε 30 λεπτά (μετά από σύμφωνη γνώμη του θεράποντος ιατρού)', 'Vital signs and reassessment in 30 minutes (with the attending doctor’s agreement)'), action: t('Ενημέρωση του θεράποντος ή εφημερεύοντος ιατρού από την Υπεύθυνη Μαία', 'The midwife in charge informs the attending or on-call doctor') },
      { band: t('Σύνολο ≥5', 'Total ≥5'), tone: 3, min: 5, max: null, frequency: monitor, action: callDoctor },
    ],
  },
  {
    key: 'blood-gases', group: 'scores', audience: 'all', issuer: NURSING, version: '1',
    title: t('Αέρια αίματος', 'Blood gases'), subtitle: t('Ανάγνωση αερίων αίματος και φυσιολογικές τιμές', 'Reading blood gases, and normal values'),
    warning: t('Δεν αφορά ασθενείς με ΧΑΠ και ΧΝΑ.', 'Not for patients with COPD or chronic kidney disease.'),
    tables: [
      { columns: [t('Ανάγνωση αερίων αίματος', 'Blood gas reading'), t('pH', 'pH'), t('pCO₂', 'pCO₂'), t('HCO₃⁻', 'HCO₃⁻')], rows: [
        ['Αναπνευστική οξέωση|Respiratory acidosis', '↓ <7,35', '↑ >44', ''],
        ['Μεταβολική οξέωση|Metabolic acidosis', '↓ <7,35', '', '↓ <22'],
        ['Αναπνευστική αλκάλωση|Respiratory alkalosis', '↑ >7,45', '↓ <36', ''],
        ['Μεταβολική αλκάλωση|Metabolic alkalosis', '↑ >7,45', '', '↑ >26'],
        ['Αναπνευστική οξέωση με μεταβολική αντιρρόπηση|Respiratory acidosis with metabolic compensation', '↓ <7,35', '↑ >44', '↑ >26'],
        ['Μεταβολική οξέωση με αναπνευστική αντιρρόπηση|Metabolic acidosis with respiratory compensation', '↓ <7,35', '↓ <36', '↓ <22'],
        ['Αναπνευστική αλκάλωση με μεταβολική αντιρρόπηση|Respiratory alkalosis with metabolic compensation', '↑ >7,45', '↓ <36', '↓ <22'],
        ['Μεταβολική αλκάλωση με αναπνευστική αντιρρόπηση|Metabolic alkalosis with respiratory compensation', '↑ >7,45', '↑ >44', '↑ >26'],
        ['Μικτή μεταβολική και αναπνευστική οξέωση|Mixed metabolic and respiratory acidosis', '↓ <7,35', '↑ >44', '↓ <22'],
        ['Μικτή μεταβολική και αναπνευστική αλκάλωση|Mixed metabolic and respiratory alkalosis', '↑ >7,45', '↓ <36', '↑ >26'],
      ] },
      { title: t('Φυσιολογικές τιμές', 'Normal values'), columns: [t('Εξέταση', 'Test'), t('Τιμή', 'Value')], rows: [
        ['pO₂', '80–110 mmHg'], ['pCO₂', '36–44 mmHg'], ['pH', '7,35–7,45'], ['HCO₃⁻', '22–26 mmol/L'],
        ['K⁺', '3,5–4,5 mEq/l'], ['Na⁺', '135–145 mEq/l'], ['Hb', '>7,5 g/dl'], ['Lac', 'κάτω από 1|below 1'],
      ] },
    ],
  },
]
export const POCKET_CARDS: readonly PocketCard[] = Object.freeze([...SCORE_CARDS, ...MORE_POCKET_CARDS])

// A cell in the user's language: «el|en» pairs, and the few words of the score cards.
const WORDS: Record<string, string> = { 'ΝΑΙ': 'YES', 'ΟΧΙ': 'NO', 'Ε': 'A', 'Λ, Π, Α': 'V, P, U' }
export function pocketCell(value: string, en: boolean): string {
  if (value.includes('|')) { const [el, english] = value.split('|'); return en ? english : el }
  if (!en) return value
  return WORDS[value] ?? value.replace(/(\d),(\d)/g, '$1.$2')
}
export const pocketText = (value: PocketText | undefined, en: boolean) => value ? (en ? value.en : value.el) : ''

// The clinical response for a score: the band of the total, or the «3 in one parameter» band when that is higher.
export function pocketResponse(card: PocketCard | undefined, total: number, anyThree = false): PocketResponseRow | null {
  const rows = card?.response || []
  const byTotal = rows.find(row => total >= row.min && (row.max == null || total <= row.max)) || null
  const byThree = anyThree ? rows.find(row => row.anyThree) || null : null
  if (byThree && (!byTotal || byThree.tone > byTotal.tone)) return byThree
  return byTotal
}

export const pocketCard = (key: string) => POCKET_CARDS.find(card => card.key === key)
export const pocketCardForScale = (scale: string) => POCKET_CARDS.find(card => card.scale === scale)

// The cards of a department (owner, 06/12/2026), read from its name: paediatrics → PEWS and paediatric life support;
// maternity and the delivery room → MEWS and newborn resuscitation; the neonatal units → newborn resuscitation; every
// other department → EWS and adult BLS. «Ορθοπαιδική» is not paediatrics: the word must start with «παιδ».
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function departmentPocketCardKeys(names: readonly (string | null | undefined)[]): string[] {
  const keys = new Set<string>()
  for (const raw of names) {
    const name = fold(String(raw || '').trim())
    if (!name) continue
    if (/(^|[\s/(-])(νεογν|μενν)|neonat|nicu/.test(name)) keys.add('nls')
    else if (/(^|[\s/(-])(μαιευτ|τοκετ)|matern|obstet|deliver/.test(name)) { keys.add('mews'); keys.add('nls') }
    else if (/(^|[\s/(-])(παιδ|παιδων)|paediat|pediat|picu/.test(name)) { keys.add('pews'); keys.add('paediatric-ls') }
    else { keys.add('ews-adult'); keys.add('bls-adult') }
  }
  return POCKET_CARDS.filter(card => keys.has(card.key)).map(card => card.key)
}
