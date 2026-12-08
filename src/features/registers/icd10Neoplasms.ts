// ICD-10 (WHO), chapter II: the malignant neoplasms C00–C97 by their three-character category, so a register that
// keeps only the code (Χημειοθεραπεία ΙΑΣΩ, owner 8/12/2026) reads «C50 · Μαστός». The code written stays as it is;
// the name is only for reading. A sub-code (C18.7) takes the name of its category (C18).
const NAMES: Record<string, [string, string]> = {
  C00: ['Χείλος', 'Lip'],
  C01: ['Βάση γλώσσας', 'Base of tongue'],
  C02: ['Γλώσσα (άλλα μέρη)', 'Tongue (other parts)'],
  C03: ['Ούλα', 'Gum'],
  C04: ['Έδαφος στόματος', 'Floor of mouth'],
  C05: ['Υπερώα', 'Palate'],
  C06: ['Στόμα (άλλα μέρη)', 'Mouth (other parts)'],
  C07: ['Παρωτίδα', 'Parotid gland'],
  C08: ['Σιελογόνοι αδένες (άλλοι)', 'Salivary glands (other)'],
  C09: ['Αμυγδαλή', 'Tonsil'],
  C10: ['Στοματοφάρυγγας', 'Oropharynx'],
  C11: ['Ρινοφάρυγγας', 'Nasopharynx'],
  C12: ['Απιοειδής βόθρος', 'Pyriform sinus'],
  C13: ['Υποφάρυγγας', 'Hypopharynx'],
  C14: ['Χείλος, στόμα και φάρυγγας (άλλα)', 'Lip, oral cavity and pharynx (other)'],
  C15: ['Οισοφάγος', 'Oesophagus'],
  C16: ['Στόμαχος', 'Stomach'],
  C17: ['Λεπτό έντερο', 'Small intestine'],
  C18: ['Παχύ έντερο', 'Colon'],
  C19: ['Ορθοσιγμοειδική συμβολή', 'Rectosigmoid junction'],
  C20: ['Ορθό', 'Rectum'],
  C21: ['Πρωκτός', 'Anus'],
  C22: ['Ήπαρ και ενδοηπατικά χοληφόρα', 'Liver and intrahepatic bile ducts'],
  C23: ['Χοληδόχος κύστη', 'Gallbladder'],
  C24: ['Χοληφόρα (άλλα)', 'Biliary tract (other)'],
  C25: ['Πάγκρεας', 'Pancreas'],
  C26: ['Πεπτικά όργανα (άλλα)', 'Digestive organs (other)'],
  C30: ['Ρινική κοιλότητα και μέσο ους', 'Nasal cavity and middle ear'],
  C31: ['Παραρρίνιοι κόλποι', 'Accessory sinuses'],
  C32: ['Λάρυγγας', 'Larynx'],
  C33: ['Τραχεία', 'Trachea'],
  C34: ['Βρόγχοι και πνεύμονας', 'Bronchus and lung'],
  C37: ['Θύμος', 'Thymus'],
  C38: ['Καρδιά, μεσοθωράκιο και υπεζωκότας', 'Heart, mediastinum and pleura'],
  C39: ['Αναπνευστικό (άλλα)', 'Respiratory system (other)'],
  C40: ['Οστά και χόνδροι άκρων', 'Bone and cartilage of limbs'],
  C41: ['Οστά και χόνδροι (άλλα)', 'Bone and cartilage (other)'],
  C43: ['Μελάνωμα δέρματος', 'Melanoma of skin'],
  C44: ['Δέρμα (άλλα νεοπλάσματα)', 'Skin (other neoplasms)'],
  C45: ['Μεσοθηλίωμα', 'Mesothelioma'],
  C46: ['Σάρκωμα Kaposi', 'Kaposi sarcoma'],
  C47: ['Περιφερικά νεύρα', 'Peripheral nerves'],
  C48: ['Οπισθοπεριτόναιο και περιτόναιο', 'Retroperitoneum and peritoneum'],
  C49: ['Μαλακά μόρια', 'Soft tissue'],
  C50: ['Μαστός', 'Breast'],
  C51: ['Αιδοίο', 'Vulva'],
  C52: ['Κόλπος', 'Vagina'],
  C53: ['Τράχηλος μήτρας', 'Cervix uteri'],
  C54: ['Σώμα μήτρας', 'Corpus uteri'],
  C55: ['Μήτρα (χωρίς προσδιορισμό)', 'Uterus (unspecified)'],
  C56: ['Ωοθήκη', 'Ovary'],
  C57: ['Γυναικεία γεννητικά όργανα (άλλα)', 'Female genital organs (other)'],
  C58: ['Πλακούντας', 'Placenta'],
  C60: ['Πέος', 'Penis'],
  C61: ['Προστάτης', 'Prostate'],
  C62: ['Όρχις', 'Testis'],
  C63: ['Ανδρικά γεννητικά όργανα (άλλα)', 'Male genital organs (other)'],
  C64: ['Νεφρός', 'Kidney'],
  C65: ['Νεφρική πύελος', 'Renal pelvis'],
  C66: ['Ουρητήρας', 'Ureter'],
  C67: ['Ουροδόχος κύστη', 'Bladder'],
  C68: ['Ουροποιητικό (άλλα)', 'Urinary organs (other)'],
  C69: ['Οφθαλμός', 'Eye'],
  C70: ['Μήνιγγες', 'Meninges'],
  C71: ['Εγκέφαλος', 'Brain'],
  C72: ['Νωτιαίος μυελός και ΚΝΣ (άλλα)', 'Spinal cord and CNS (other)'],
  C73: ['Θυρεοειδής', 'Thyroid gland'],
  C74: ['Επινεφρίδια', 'Adrenal gland'],
  C75: ['Ενδοκρινείς αδένες (άλλοι)', 'Endocrine glands (other)'],
  C76: ['Ασαφείς εντοπίσεις', 'Ill-defined sites'],
  C77: ['Λεμφαδένες (δευτεροπαθές)', 'Lymph nodes (secondary)'],
  C78: ['Αναπνευστικά και πεπτικά (δευτεροπαθές)', 'Respiratory and digestive organs (secondary)'],
  C79: ['Άλλες εντοπίσεις (δευτεροπαθές)', 'Other sites (secondary)'],
  C80: ['Χωρίς καθορισμό εντόπισης', 'Site unspecified'],
  C81: ['Λέμφωμα Hodgkin', 'Hodgkin lymphoma'],
  C82: ['Οζώδες λέμφωμα', 'Follicular lymphoma'],
  C83: ['Μη οζώδες λέμφωμα', 'Non-follicular lymphoma'],
  C84: ['Λεμφώματα Τ/ΝΚ κυττάρων', 'Mature T/NK-cell lymphomas'],
  C85: ['Μη Hodgkin λέμφωμα (άλλο)', 'Non-Hodgkin lymphoma (other)'],
  C86: ['Λεμφώματα Τ/ΝΚ (άλλοι τύποι)', 'T/NK-cell lymphoma (other types)'],
  C88: ['Κακοήθεις ανοσοϋπερπλαστικές νόσοι', 'Malignant immunoproliferative diseases'],
  C90: ['Πολλαπλούν μυέλωμα', 'Multiple myeloma'],
  C91: ['Λεμφογενής λευχαιμία', 'Lymphoid leukaemia'],
  C92: ['Μυελογενής λευχαιμία', 'Myeloid leukaemia'],
  C93: ['Μονοκυτταρική λευχαιμία', 'Monocytic leukaemia'],
  C94: ['Λευχαιμίες (άλλες)', 'Other leukaemias'],
  C95: ['Λευχαιμία (χωρίς προσδιορισμό)', 'Leukaemia (unspecified)'],
  C96: ['Λεμφικός και αιμοποιητικός ιστός (άλλα)', 'Lymphoid and haematopoietic tissue (other)'],
  C97: ['Πολλαπλές πρωτοπαθείς εντοπίσεις', 'Multiple independent primary sites'],
}

// The three-character category of a code as written («C 50», «c18.7» → «C50», «C18»), or null when it is not one we name.
export function icdCategory(value: unknown): string | null {
  const match = /^\s*([Cc])\s*(\d)\s*(\d)/.exec(String(value ?? ''))
  const code = match ? `C${match[2]}${match[3]}` : null
  return code && NAMES[code] ? code : null
}

// The name of the category in the language of the screen, or '' for a value that is not a named code.
export function icdName(value: unknown, language = 'el'): string {
  const code = icdCategory(value)
  return code ? NAMES[code][language === 'en' ? 1 : 0] : ''
}

// «C50 · Μαστός»: the value as written, then the name of its category.
export function icdLabel(value: unknown, language = 'el'): string {
  const name = icdName(value, language)
  const text = String(value ?? '').trim()
  return name ? `${text} · ${name}` : text
}
