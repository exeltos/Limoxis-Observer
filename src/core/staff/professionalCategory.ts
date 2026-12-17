// The professional category of an employee (nursing, medical, paramedical, technical, administrative, support),
// the same rule as the database's private.employee_professional_category: a Division Director sees the staff of
// the division's categories. The sample data uses it so a previewed director sees what a hospital would show.
const FOLD: Record<string, string> = { ά: 'α', έ: 'ε', ή: 'η', ί: 'ι', ό: 'ο', ύ: 'υ', ώ: 'ω', ϊ: 'ι', ϋ: 'υ', ΐ: 'ι', ΰ: 'υ' }
const RULES: Array<[string, RegExp]> = [
  ['nursing', /(ΝΟΣΗΛΕΥ|ΜΑΙΑ|ΜΑΙΕΥΤ|ΒΟΗΘ.*ΝΟΣΗΛ|NURS|MIDWI)/],
  ['medical', /((^|[^Α-ΩA-Z])ΙΑΤΡ(ΟΣ|ΟΙ|ΟΥ|ΩΝ|ΙΝΑ|ΕΣ)|ΙΑΤΡΙΚΟ ΠΡΟΣΩΠ|ΟΔΟΝΤΙΑΤΡ|ΕΠΙΜΕΛΗΤ|ΕΙΔΙΚΕΥΟΜΕΝ|PHYSICIAN|DOCTOR|MEDICAL STAFF)/],
  ['paramedical', /(ΤΕΧΝΟΛΟΓ|ΕΡΓΑΣΤΗΡ|ΦΥΣΙΚΟΘΕΡΑΠ|ΕΡΓΟΘΕΡΑΠ|ΛΟΓΟΘΕΡΑΠ|ΨΥΧΟΛΟΓ|ΚΟΙΝΩΝΙΚ|ΔΙΑΙΤΟΛΟΓ|ΔΙΑΤΡΟΦΟΛΟΓ|ΦΑΡΜΑΚ|ΧΗΜΙΚ|ΒΙΟΛΟΓ|ΑΚΤΙΝΟΛΟΓ|ΡΑΔΙΟΛΟΓ|ΕΠΙΣΚΕΠΤ|ΦΥΣΙΚΟΣ|ΟΠΤΙΚ|ΑΚΟΥΟΛΟΓ|THERAPIST|PHARMAC|TECHNOLOGIST)/],
  ['technical', /(ΤΕΧΝΙΚ|ΗΛΕΚΤΡΟΛΟΓ|ΗΛΕΚΤΡΟΝΙΚ|ΜΗΧΑΝΙΚ|ΜΗΧΑΝΟΤΕΧΝ|ΜΗΧΑΝΟΔΗΓ|ΥΔΡΑΥΛΙΚ|ΨΥΚΤΙΚ|ΘΕΡΜΑΣΤ|ΣΥΝΤΗΡΗΤ|ΠΛΗΡΟΦΟΡΙΚ|ΤΕΧΝΙΤ|ΞΥΛΟΥΡΓ|ΕΛΑΙΟΧΡΩΜΑΤ|ΚΑΥΣΤΗΡ|ENGINEER|TECHNICIAN|MAINTENANCE)/],
  ['administrative', /(ΔΙΟΙΚΗΤ|ΔΙΟΙΚΗΣ|ΓΡΑΜΜΑΤ|ΛΟΓΙΣΤ|ΟΙΚΟΝΟΜ|ΥΠΑΛΛΗΛ|ΝΟΜΙΚ|ΔΙΚΗΓΟΡ|ΓΡΑΦΕΙ|ΑΡΧΕΙΟΘΕΤ|ΑΡΧΕΙΟΥ|ΤΗΛΕΦΩΝ|ΠΡΟΣΩΠΙΚΟΥ|ΔΙΑΧΕΙΡΙΣ|ΠΡΟΜΗΘ|ΜΙΣΘΟΔΟΣ|ΚΙΝΗΣΗΣ|ΓΡΑΦΕΑΣ|ADMIN|SECRETAR|CLERK|ACCOUNT)/],
  ['support', /(ΒΟΗΘ|ΚΑΘΑΡΙ|ΤΡΑΥΜΑΤΙΟΦΟΡ|ΦΥΛΑΚ|ΦΥΛΑΞ|ΜΑΓΕΙΡ|ΤΡΑΠΕΖΟΚΟΜ|ΙΜΑΤΙΟΘΗΚ|ΙΜΑΤΙΣΜ|ΠΛΥΝΤ|ΑΠΟΘΗΚ|ΘΥΡΩΡ|ΚΛΗΤΗΡ|ΣΙΤΙΣ|ΕΣΤΙΑΣ|ΒΑΡΔΙΑΝ|ΥΠΟΣΤΗΡΙΚ|ΟΔΗΓ|ΤΑΧΥΜΕΤΑΦ|ΕΡΓΑΤ|ΚΗΠΟΥΡ|PORTER|CLEAN|SECURITY|DRIVER|COOK|KITCHEN|LAUNDRY)/],
]
export function professionalCategoryOf(professionName: string | null | undefined, staffCategory?: string | null): string | null {
  if (staffCategory === 'physician') return 'medical'
  const folded = String(professionName || '').toLowerCase().normalize('NFD').replace(/[́̈]/g, '').normalize('NFC').replace(/[άέήίόύώϊϋΐΰ]/g, letter => FOLD[letter] || letter).toUpperCase()
  return RULES.find(([, pattern]) => pattern.test(folded))?.[0] ?? null
}
