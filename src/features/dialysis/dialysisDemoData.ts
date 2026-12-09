// Δεδομένα επίδειξης της Αιμοκάθαρσης (μόνο στο demo του φυλλομετρητή· η παραγωγή διαβάζει τους πίνακες dialysis_*).
// 24 ενεργοί ασθενείς σε 3 βάρδιες και δύο προγράμματα και 3 που έφυγαν (μεταφορά, μεταμόσχευση, θάνατος), οι
// προσπελάσεις τους, οι συνεδρίες των τελευταίων 8 εβδομάδων, τα συμβάντα του έτους (και ένα που απορρίφθηκε, μία
// επιμόλυνση) και οι μηνιαίες μετρήσεις των 12 προηγούμενων μηνών. Οι ημερομηνίες υπολογίζονται από τη σημερινή.
// Οι ασθενείς φαίνονται με τον κωδικό τους («Ασθενής ΑΙΜ-0001»), όχι με ονόματα.
import { hospitalToday } from '../../core/dates/hospitalDate'
import { accessOn, censusCounts, dayRows, firstWorkingDays, monthOf, type DialysisAccessType, type DialysisEvent, type DialysisState } from './dialysisModel'

const ACTIVE = 24
// Όσοι έφυγαν από το πρόγραμμα: [ημέρες από την έναρξη, ημέρες από τη λήξη, λόγος, προσπέλαση].
const ENDED: Array<[number, number, string, DialysisAccessType]> = [[900, 150, 'transplant', 'avf'], [500, 75, 'transfer', 'tunneled_cvc'], [700, 210, 'death', 'avg']]

// Τύπος προσπέλασης ανά ενεργό ασθενή: 17 φίστουλες, 3 μοσχεύματα, 3 καθετήρες με σήραγγα, 1 χωρίς σήραγγα.
const ACCESS: DialysisAccessType[] = ['avf', 'tunneled_cvc', 'avf', 'avg', 'nontunneled_cvc', 'avf', 'avf', 'tunneled_cvc', 'avf', 'avf', 'avg', 'avf', 'avf', 'avf', 'tunneled_cvc', 'avf', 'avf', 'avg', 'avf', 'avf', 'avf', 'avf', 'avf', 'avf']
const SITES: Record<DialysisAccessType, string> = { avf: 'Αριστερό αντιβράχιο', avg: 'Δεξιός βραχίονας', tunneled_cvc: 'Δεξιά έσω σφαγίτιδα', nontunneled_cvc: 'Δεξιά μηριαία', other: '' }

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}
function addMonths(month: string, months: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 10)
}

export function dialysisDemoState(today = hospitalToday()): DialysisState {
  const state: DialysisState = { patients: [], accesses: [], sessions: [], events: [], census: [] }
  for (let index = 0; index < ACTIVE + ENDED.length; index += 1) {
    const id = `dp-${index + 1}`
    const code = `ΑΙΜ-${String(index + 1).padStart(4, '0')}`
    const ended = ENDED[index - ACTIVE]
    const shift = (index % 3) + 1
    const schedule = index % 2 === 0 ? 'mwf' : 'tts'
    const startedOn = addDays(today, -(ended ? ended[0] : 200 + index * 37))
    const accessType = ended ? ended[3] : ACCESS[index]
    state.patients.push({
      id, patientId: `dpat-${index + 1}`, code, firstName: code, lastName: 'Ασθενής',
      dateOfBirth: `${1944 + (index * 3) % 35}-0${(index % 9) + 1}-1${index % 9}`, departmentId: 'dialysis-unit',
      startedOn, schedule, scheduleDays: schedule === 'mwf' ? [1, 3, 5] : [2, 4, 6], shift,
      station: String(Math.floor(index / 6) + 1 + (index % 2) * 4), machine: `Μ-${String((index % 12) + 1).padStart(2, '0')}`,
      dedicatedMachine: index === 3, hbsagPositive: index === 3, status: ended ? 'ended' : 'active',
      ...(ended ? { endedOn: addDays(today, -ended[1]), endReason: ended[2] } : {}),
      // Ο πέμπτος ασθενής νοσηλεύεται τώρα στη ΜΕΘ και κάνει τις συνεδρίες του στη μονάδα.
      inpatient: index === 4 ? { department: 'ΜΕΘ', since: addDays(today, -3) } : null,
    })
    // Ο δεύτερος ασθενής είχε φίστουλα που θρομβώθηκε: τώρα έχει καθετήρα με σήραγγα.
    if (index === 1) {
      state.accesses.push({ id: `da-${index + 1}-old`, dialysisPatientId: id, accessType: 'avf', site: 'Αριστερό αντιβράχιο', placedOn: startedOn, endedOn: addDays(today, -56), endReason: 'thrombosis' })
      state.accesses.push({ id: `da-${index + 1}`, dialysisPatientId: id, accessType, site: SITES[accessType], placedOn: addDays(today, -54) })
    } else {
      state.accesses.push({ id: `da-${index + 1}`, dialysisPatientId: id, accessType, site: SITES[accessType], placedOn: accessType === 'nontunneled_cvc' ? addDays(today, -9) : startedOn, ...(ended ? { endedOn: addDays(today, -ended[1]), endReason: 'other' } : {}) })
    }
  }
  // Οι συνεδρίες των τελευταίων 8 εβδομάδων: σχεδόν όλες έγιναν, με λίγες απουσίες· σήμερα η 1η βάρδια έχει τελειώσει.
  for (let back = 55; back >= 0; back -= 1) {
    const date = addDays(today, -back)
    for (const row of dayRows(state, date)) {
      if (back === 0 && row.patient.shift > 1) continue
      const number = Number(row.patient.id.slice(3))
      const missed = (back === 0 && row.patient.id === 'dp-4') || (back === 3 && row.patient.id === 'dp-10') || (back > 6 && (number * 7 + back * 3) % 61 === 0)
      state.sessions.push({ id: `ds-${row.patient.id}-${date}`, dialysisPatientId: row.patient.id, sessionDate: date, shift: row.patient.shift, station: row.patient.station, machine: row.patient.machine, status: missed ? 'missed' : 'done' })
    }
  }
  // Συμβάντα: μια θετική αιμοκαλλιέργεια από το Εργαστήριο με έναρξη βανκομυκίνης την ίδια ημέρα (ίδιο συμβάν),
  // σημεία λοίμωξης σε φίστουλα, μια έναρξη αντιβιοτικού σε μόσχευμα, δύο νέες αιμοκαλλιέργειες προς έλεγχο και,
  // στους προηγούμενους μήνες, θετικές αιμοκαλλιέργειες σε καθετήρες και μοσχεύματα, μία επιμόλυνση και μία που
  // απορρίφθηκε (ώστε οι δείκτες του έτους να έχουν διακύμανση). Η προσπέλαση είναι αυτή που είχε ο ασθενής εκείνη την ημέρα.
  const event = (id: string, dialysisPatientId: string, back: number, kind: DialysisEvent['kind'], extra: Partial<DialysisEvent> = {}): DialysisEvent => ({
    id, dialysisPatientId, eventDate: addDays(today, -back), kind, accessType: accessOn(state.accesses, dialysisPatientId, addDays(today, -back))?.accessType || 'other', accessSigns: [], status: 'confirmed', ...extra,
  })
  state.events.push(
    event('de-1', 'dp-2', 5, 'positive_blood_culture', { organism: 'Staphylococcus aureus', bsiSource: 'access', microbiologyResultId: 'demo-result' }),
    event('de-2', 'dp-2', 5, 'iv_antimicrobial', { antimicrobial: 'Βανκομυκίνη' }),
    event('de-3', 'dp-2', 12 + 5, 'iv_antimicrobial', { antimicrobial: 'Κεφαζολίνη', status: 'confirmed' }),
    event('de-4', 'dp-7', 40, 'access_signs', { accessSigns: ['redness', 'swelling'] }),
    event('de-5', 'dp-7', 40, 'iv_antimicrobial', { antimicrobial: 'Κεφαζολίνη' }),
    event('de-6', 'dp-11', 63, 'iv_antimicrobial', { antimicrobial: 'Κεφτριαξόνη' }),
    event('de-7', 'dp-8', 1, 'positive_blood_culture', { organism: 'Klebsiella pneumoniae', status: 'suggested', microbiologyResultId: 'demo-result-2' }),
    event('de-8', 'dp-16', 2, 'positive_blood_culture', { organism: 'Staphylococcus aureus', status: 'suggested', microbiologyResultId: 'demo-result-4' }),
    event('de-9', 'dp-15', 30, 'positive_blood_culture', { organism: 'Staphylococcus epidermidis', bsiSource: 'access', microbiologyResultId: 'demo-result-5' }),
    event('de-10', 'dp-15', 30, 'iv_antimicrobial', { antimicrobial: 'Βανκομυκίνη' }),
    event('de-11', 'dp-6', 45, 'positive_blood_culture', { organism: 'Corynebacterium spp.', status: 'dismissed', microbiologyResultId: 'demo-result-6' }),
    event('de-12', 'dp-26', 95, 'positive_blood_culture', { organism: 'Staphylococcus aureus (MRSA)', bsiSource: 'access', microbiologyResultId: 'demo-result-7' }),
    event('de-13', 'dp-26', 95, 'iv_antimicrobial', { antimicrobial: 'Βανκομυκίνη' }),
    event('de-14', 'dp-9', 120, 'positive_blood_culture', { organism: 'Staphylococcus epidermidis', bsiSource: 'contamination', microbiologyResultId: 'demo-result-8' }),
    event('de-15', 'dp-8', 150, 'positive_blood_culture', { organism: 'Enterococcus faecalis', bsiSource: 'access', microbiologyResultId: 'demo-result-9' }),
    event('de-16', 'dp-8', 150, 'iv_antimicrobial', { antimicrobial: 'Αμπικιλλίνη' }),
    event('de-17', 'dp-12', 180, 'access_signs', { accessSigns: ['pus'] }),
    event('de-18', 'dp-12', 180, 'iv_antimicrobial', { antimicrobial: 'Κεφαζολίνη' }),
    event('de-19', 'dp-2', 210, 'positive_blood_culture', { organism: 'Escherichia coli', bsiSource: 'other_site', microbiologyResultId: 'demo-result-10' }),
    event('de-20', 'dp-4', 240, 'positive_blood_culture', { organism: 'Staphylococcus aureus', bsiSource: 'access', microbiologyResultId: 'demo-result-11' }),
    event('de-21', 'dp-4', 240, 'iv_antimicrobial', { antimicrobial: 'Βανκομυκίνη' }),
    event('de-22', 'dp-11', 270, 'access_signs', { accessSigns: ['redness'] }),
    event('de-23', 'dp-15', 300, 'positive_blood_culture', { organism: 'Pseudomonas aeruginosa', bsiSource: 'uncertain', microbiologyResultId: 'demo-result-12' }),
    event('de-24', 'dp-15', 300, 'iv_antimicrobial', { antimicrobial: 'Κεφταζιδίμη' }),
    event('de-25', 'dp-20', 330, 'iv_antimicrobial', { antimicrobial: 'Κεφτριαξόνη' }),
  )
  // Οι μηνιαίες μετρήσεις των 12 προηγούμενων μηνών (στη 2η εργάσιμη). Του τρέχοντος μήνα μένει για τον χρήστη
  // (σενάριο «Αιμοκάθαρση: αιμοκαλλιέργεια και μηνιαία απογραφή»).
  const thisMonth = monthOf(today)
  for (let back = 12; back >= 1; back -= 1) {
    const month = addMonths(thisMonth, -back)
    const day = firstWorkingDays(month)[1]
    if (day > today) continue
    state.census.push({ id: `dc-${month}`, month, censusDate: day, ...censusCounts(state, day) })
  }
  return state
}

// «Προσθήκη από το τμήμα» στο demo: ασθενείς με καταγραφή στη μονάδα τους τελευταίους 3 μήνες που δεν είναι στο
// πρόγραμμα (στην παραγωγή τους δίνει η public.dialysis_unit_candidates).
export function dialysisDemoCandidates(today = hospitalToday()) {
  return [[31, 64, 6, true], [32, 41, 4, false], [33, 12, 2, true]].map(([number, firstSeen, visits, openNow]) => {
    const code = `ΑΙΜ-${String(number).padStart(4, '0')}`
    return { patientId: `dpat-cand-${number}`, code, firstName: code, lastName: 'Ασθενής', firstSeen: addDays(today, -Number(firstSeen)), lastSeen: addDays(today, openNow ? 0 : -3), visits: Number(visits), openNow: Boolean(openNow) }
  })
}
