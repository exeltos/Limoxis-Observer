// The sample Demo's departments for a role preview, by the name its records
// carry (the label key names them in the interface language). A department-
// scoped role without a chosen department is in the ICU, as the database
// places a Demo evaluator (demo_switch_my_role).
export const SAMPLE_PREVIEW_DEPARTMENTS = Object.freeze([['', 'previewAllHospital'], ['ΜΕΘ', 'previewIcu'], ['Χειρουργική', 'previewSurgery'], ['Παθολογική', 'previewInternalMedicine']])
export const SAMPLE_DEFAULT_DEPARTMENT = 'ΜΕΘ'
// The Laboratory head's own department in the sample data (its staff, «Εργαζόμενοι»).
export const SAMPLE_LABORATORY_DEPARTMENT = 'Εργαστήριο'
// The sample Demo's clinical departments: one list for Prevention, Pharmacy and the
// Division Director's figures, so the same ward has the same name everywhere. The
// dialysis unit is the department of Αιμοκάθαρση (dialysisService: 'dialysis-unit').
export const SAMPLE_DEPARTMENTS: ReadonlyArray<{ readonly id: string, readonly el: string, readonly en: string }> = Object.freeze([
  { id: 'dep-icu', el: 'ΜΕΘ', en: 'ICU' },
  { id: 'dep-internal', el: 'Παθολογική', en: 'Internal Medicine' },
  { id: 'dep-surgery', el: 'Χειρουργική', en: 'Surgery' },
  { id: 'dep-ed', el: 'ΤΕΠ', en: 'ED' },
  { id: 'dep-cardio', el: 'Καρδιολογική', en: 'Cardiology' },
  { id: 'dep-nicu', el: 'Νεογνολογική / ΜΕΝΝ', en: 'Neonatal / NICU' },
  { id: 'dep-ortho', el: 'Ορθοπαιδική', en: 'Orthopedics' },
  { id: 'dep-paeds', el: 'Παιδιατρική', en: 'Paediatrics' },
  { id: 'dep-obstetrics', el: 'Μαιευτική', en: 'Obstetrics' },
  { id: 'dialysis-unit', el: 'Μονάδα αιμοκάθαρσης', en: 'Dialysis unit' },
].map(item => Object.freeze(item)))
export const SAMPLE_DIALYSIS_UNIT = 'Μονάδα αιμοκάθαρσης'
// The sample Demo's divisions (the interviews' sample divisions) and the departments
// each covers, by name: a previewed Division Director oversees these. Without a
// chosen division the preview is in the first one (every clinical department).
export const SAMPLE_DIVISION_DEPARTMENTS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'demo-div-1': Object.freeze(SAMPLE_DEPARTMENTS.map(item => item.el)),
  'demo-div-2': Object.freeze(['Κουζίνα', 'Αποστείρωση', 'Τεχνική Υπηρεσία']),
  // The Medical Service: the same clinical departments, for their doctors.
  'demo-div-3': Object.freeze(SAMPLE_DEPARTMENTS.map(item => item.el)),
})
export const SAMPLE_DEFAULT_DIVISION = 'demo-div-1'
// The professional categories each sample division covers (hr_division_categories in a hospital).
export const SAMPLE_DIVISION_CATEGORIES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'demo-div-1': Object.freeze(['nursing']),
  'demo-div-2': Object.freeze(['technical', 'support', 'administrative']),
  'demo-div-3': Object.freeze(['medical']),
})
