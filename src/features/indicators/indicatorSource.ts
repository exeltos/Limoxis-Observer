// The source of an indicator («Φαρμακείο · ΕΟΔΥ / WHO ATC-DDD · ΥΑ …») is stored once, in Greek.
// In English the known words are translated; the official decree number stays as published.
const SOURCE_WORDS_EN: Array<[string, string]> = [
  ['Λειτουργική καταγραφή εφαρμογής', 'Application activity log'],
  ['Πρόγραμμα Προκρούστης', 'Procrustes programme'],
  ['μεθοδολογία ημερών συσκευής', 'device-day method'],
  ['κατηγορία βάρους γέννησης', 'birth-weight category'],
  ['κρίσιμα όρια παραλαβής', 'receiving critical limits'],
  ['επαλήθευση', 'verification'],
  ['Έρευνες ικανοποίησης', 'Satisfaction surveys'],
  ['Αξιολόγηση προμηθευτών', 'Supplier evaluation'],
  ['Εκτίμηση επικινδυνότητας', 'Risk assessment'],
  ['μήτρα', 'matrix'],
  ['Ευρήματα επιθεωρήσεων', 'Audit findings'],
  ['Πρόγραμμα επιθεωρήσεων', 'Audit programme'],
  ['Επιτήρηση ΜΕΝΝ', 'NICU surveillance'],
  ['Δέσμες μέτρων', 'Care bundles'],
  ['Αντισηπτικά', 'Antiseptics'],
  ['Φαρμακείο', 'Pharmacy'],
  ['Εργαστήριο', 'Laboratory'],
  ['Επιτήρηση', 'Surveillance'],
  ['Επιθεώρηση', 'Inspection'],
  ['Εργαζόμενοι', 'Employees'],
  ['Εκπαίδευση', 'Training'],
  ['Κουζίνα', 'Kitchen'],
  ['Ποιότητα', 'Quality'],
  ['Πρόληψη', 'Prevention'],
  ['ΕΟΔΥ', 'EODY'],
  ['ΕΝΛ', 'HAI'],
  ['ΦΕΚ Β', 'Gov. Gazette B'],
  ['ΥΑ ', 'Ministerial Decision '],
]

export function indicatorSourceLabel(source: string | null | undefined, en: boolean): string {
  const text = String(source || '').trim()
  if (!en || !text) return text
  return SOURCE_WORDS_EN.reduce((out, [el, enWord]) => out.split(el).join(enWord), text)
}
