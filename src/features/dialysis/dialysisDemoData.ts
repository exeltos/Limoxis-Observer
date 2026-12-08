// Δεδομένα επίδειξης της Αιμοκάθαρσης (μόνο στο demo του φυλλομετρητή· η παραγωγή διαβάζει τους πίνακες dialysis_*).
// 24 ασθενείς σε 3 βάρδιες και δύο προγράμματα, οι προσπελάσεις τους, οι συνεδρίες των τελευταίων ημερών, μερικά
// συμβάντα και οι μηνιαίες μετρήσεις των 3 προηγούμενων μηνών. Οι ημερομηνίες υπολογίζονται από τη σημερινή.
import { hospitalToday } from '../../core/dates/hospitalDate'
import { censusCounts, dayRows, firstWorkingDays, monthOf, type DialysisAccessType, type DialysisEvent, type DialysisState } from './dialysisModel'

const NAMES: Array<[string, string]> = [
  ['Αντώνιος', 'Παπαδάκης'], ['Γεωργία', 'Κωνσταντίνου'], ['Μιχαήλ', 'Δημητρίου'], ['Σοφία', 'Λαμπράκη'], ['Ευάγγελος', 'Βασιλείου'],
  ['Ιωάννης', 'Νικολάου'], ['Ελένη', 'Καραγιάννη'], ['Δημήτριος', 'Οικονόμου'], ['Μαρία', 'Ζαχαρίου'], ['Κωνσταντίνος', 'Αλεξίου'],
  ['Αικατερίνη', 'Μαυρίδου'], ['Νικόλαος', 'Τσακίρης'], ['Παναγιώτα', 'Σταύρου'], ['Χρήστος', 'Φωτίου'], ['Βασιλική', 'Ηλιοπούλου'],
  ['Θεόδωρος', 'Μανωλάκης'], ['Αναστασία', 'Ρήγα'], ['Σπυρίδων', 'Γκίκας'], ['Ειρήνη', 'Πετρίδου'], ['Αθανάσιος', 'Χατζής'],
  ['Δέσποινα', 'Κυριακίδου'], ['Λεωνίδας', 'Μπακάλης'], ['Ζωή', 'Αναγνώστου'], ['Στέλιος', 'Ξανθόπουλος'],
]
// Τύπος προσπέλασης ανά ασθενή: 17 φίστουλες, 3 μοσχεύματα, 3 καθετήρες με σήραγγα, 1 χωρίς σήραγγα.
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
  NAMES.forEach(([firstName, lastName], index) => {
    const id = `dp-${index + 1}`
    const shift = (index % 3) + 1
    const schedule = index % 2 === 0 ? 'mwf' : 'tts'
    const startedOn = addDays(today, -(200 + index * 37))
    const accessType = ACCESS[index]
    state.patients.push({
      id, patientId: `dpat-${index + 1}`, code: `ΑΙΜ-${String(index + 1).padStart(4, '0')}`, firstName, lastName,
      dateOfBirth: `${1944 + (index * 3) % 35}-0${(index % 9) + 1}-1${index % 9}`, departmentId: 'dialysis-unit',
      startedOn, schedule, scheduleDays: schedule === 'mwf' ? [1, 3, 5] : [2, 4, 6], shift,
      station: String(Math.floor(index / 6) + 1 + (index % 2) * 4), machine: `Μ-${String((index % 12) + 1).padStart(2, '0')}`,
      dedicatedMachine: index === 3, hbsagPositive: index === 3, status: 'active',
      // Ο πέμπτος ασθενής νοσηλεύεται τώρα στη ΜΕΘ και κάνει τις συνεδρίες του στη μονάδα.
      inpatient: index === 4 ? { department: 'ΜΕΘ', since: addDays(today, -3) } : null,
    })
    // Ο δεύτερος ασθενής είχε φίστουλα που θρομβώθηκε: τώρα έχει καθετήρα με σήραγγα.
    if (index === 1) {
      state.accesses.push({ id: `da-${index + 1}-old`, dialysisPatientId: id, accessType: 'avf', site: 'Αριστερό αντιβράχιο', placedOn: startedOn, endedOn: addDays(today, -56), endReason: 'thrombosis' })
      state.accesses.push({ id: `da-${index + 1}`, dialysisPatientId: id, accessType, site: SITES[accessType], placedOn: addDays(today, -54) })
    } else {
      state.accesses.push({ id: `da-${index + 1}`, dialysisPatientId: id, accessType, site: SITES[accessType], placedOn: accessType === 'nontunneled_cvc' ? addDays(today, -9) : startedOn })
    }
  })
  // Οι συνεδρίες των τελευταίων 6 ημερών: όλες έγιναν, εκτός από μία απουσία· σήμερα η 1η βάρδια έχει τελειώσει.
  for (let back = 6; back >= 0; back -= 1) {
    const date = addDays(today, -back)
    for (const row of dayRows(state, date)) {
      if (back === 0 && row.patient.shift > 1) continue
      const missed = (back === 0 && row.patient.id === 'dp-4') || (back === 3 && row.patient.id === 'dp-10')
      state.sessions.push({ id: `ds-${row.patient.id}-${date}`, dialysisPatientId: row.patient.id, sessionDate: date, shift: row.patient.shift, station: row.patient.station, machine: row.patient.machine, status: missed ? 'missed' : 'done' })
    }
  }
  // Συμβάντα: μια θετική αιμοκαλλιέργεια από το Εργαστήριο με έναρξη βανκομυκίνης την ίδια ημέρα (ίδιο συμβάν),
  // σημεία λοίμωξης σε φίστουλα, μια έναρξη αντιβιοτικού σε μόσχευμα, και μία νέα αιμοκαλλιέργεια προς έλεγχο.
  const event = (id: string, dialysisPatientId: string, back: number, kind: DialysisEvent['kind'], extra: Partial<DialysisEvent> = {}): DialysisEvent => ({
    id, dialysisPatientId, eventDate: addDays(today, -back), kind, accessType: state.accesses.find(row => row.dialysisPatientId === dialysisPatientId && !row.endedOn)?.accessType || 'other', accessSigns: [], status: 'confirmed', ...extra,
  })
  state.events.push(
    event('de-1', 'dp-2', 5, 'positive_blood_culture', { organism: 'Staphylococcus aureus', bsiSource: 'access', microbiologyResultId: 'demo-result' }),
    event('de-2', 'dp-2', 5, 'iv_antimicrobial', { antimicrobial: 'Βανκομυκίνη' }),
    event('de-3', 'dp-2', 12 + 5, 'iv_antimicrobial', { antimicrobial: 'Κεφαζολίνη', status: 'confirmed' }),
    event('de-4', 'dp-7', 40, 'access_signs', { accessSigns: ['redness', 'swelling'] }),
    event('de-5', 'dp-7', 40, 'iv_antimicrobial', { antimicrobial: 'Κεφαζολίνη' }),
    event('de-6', 'dp-11', 63, 'iv_antimicrobial', { antimicrobial: 'Κεφτριαξόνη' }),
    event('de-7', 'dp-8', 1, 'positive_blood_culture', { organism: 'Klebsiella pneumoniae', status: 'suggested', microbiologyResultId: 'demo-result-2' }),
  )
  // Οι μηνιαίες μετρήσεις των 3 προηγούμενων μηνών (στη 2η εργάσιμη) και, αν έχει έρθει, του τρέχοντος.
  const thisMonth = monthOf(today)
  for (let back = 3; back >= 0; back -= 1) {
    const month = addMonths(thisMonth, -back)
    const day = firstWorkingDays(month)[1]
    if (day > today) continue
    state.census.push({ id: `dc-${month}`, month, censusDate: day, ...censusCounts(state, day) })
  }
  return state
}
