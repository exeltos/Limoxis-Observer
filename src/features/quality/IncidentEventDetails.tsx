import { useMemo } from 'react'
import { ChoiceField } from '../../design-system/ChoiceField'
import { Field } from '../../design-system/Field'
import { FormGrid } from '../../design-system/FormCard'
import { ManualDateField } from '../../design-system/ManualDateField'
import { MultiSelect } from '../../design-system/MultiSelect'
import { RecordDetailsGrid } from '../../design-system/RecordDetailsGrid'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { TimeField } from '../../design-system/TimeField'
import { useEmployeesData } from '../employees/useEmployeesData'
import { BED_RAILS, BLUE_CODE_INTERVENTIONS, BLUE_CODE_OUTCOMES, BODY_SITES, BURIALS, DEATH_STATUSES, EVENT_TYPES, FALL_TYPES, FLOOR_CONDITIONS, INJURED_PERSON_TYPES, INJURY_CATEGORIES, INJURY_SUBCATEGORIES, OBSTETRIC_SUBCATEGORIES, SEXES, SHARP_TOOLS, TOOL_STATES, TRANSFER_TARGETS, detailBlock, detailBlocks, detailOptions, employeeName, incidentDetailFacts } from './incidentDetails'
import type { IncidentBlockFields, IncidentDetailKey, LabelledOption, QualityDraft } from './qualityTypes'

// A text field of a block, and any field of one (the form reads them by name).
type TextField = { [K in keyof IncidentBlockFields]-?: NonNullable<IncidentBlockFields[K]> extends string ? K : never }[keyof IncidentBlockFields]

// The event type of an incident and the details it records (incidentDetails.js):
// the form's fields, and what the record shows.

const selectText = (en: boolean) => ({ emptyLabel: en ? 'No match' : 'Δεν βρέθηκε', clearLabel: en ? 'Clear' : 'Καθαρισμός' })
const yesNoOptions = (en: boolean) => [{ value: 'yes', label: en ? 'Yes' : 'Ναι' }, { value: 'no', label: en ? 'No' : 'Όχι' }]
const toYesNo = (value: unknown) => (value === true ? 'yes' : value === false ? 'no' : '')
// A death in the neonatal unit is a neonate's until someone says otherwise.
const NEONATAL_UNIT = /ΜΕΝΝ|ΜΟΝΑΔΑ ΝΕΟΓΝ|ΝΕΟΓΝΩΝ|NICU|NEONAT/i

export function IncidentEventTypeField({ value, onChange, language }: { value: string, onChange: (value: string) => void, language: string }) {
  const en = language === 'en'
  return <SearchableSelect label={en ? 'Incident type' : 'Είδος συμβάντος'} value={value || ''} options={detailOptions(EVENT_TYPES, language)} onChange={next => onChange(next || '')} placeholder={en ? 'Optional' : 'Προαιρετικό'} {...selectText(en)} />
}

// The fields of the blocks the record's event type records; `onChange` gets the changed record.
export function IncidentEventFields({ record, onChange, language }: { record: QualityDraft, onChange: (record: QualityDraft) => void, language: string }) {
  const en = language === 'en'
  const { data: employeeRows } = useEmployeesData()
  const employees = useMemo(() => (employeeRows || []).filter(item => item.employmentStatus !== 'inactive').map(item => ({ value: item.id, label: employeeName(item, language) })).filter(item => item.label), [employeeRows, language])
  const blocks = detailBlocks(record)
  if (!blocks.length) return null
  const block = (key: IncidentDetailKey): IncidentBlockFields => detailBlock(record, key)
  const death = block('death')
  const neonate = death.isNeonate ?? NEONATAL_UNIT.test(`${record.department || ''} ${record.departmentEn || ''}`)
  // A death keeps the neonate answer the form shows, even when only another field was touched.
  const set = (key: IncidentDetailKey, patch: IncidentBlockFields) => onChange({ ...record, [key]: { ...block(key), ...(key === 'death' ? { isNeonate: neonate } : {}), ...patch } })
  const choice = (key: IncidentDetailKey, field: TextField, label: string, list: LabelledOption[]) => <ChoiceField label={label} value={block(key)[field]} options={detailOptions(list, language)} onChange={value => set(key, { [field]: value })} />
  const select = (key: IncidentDetailKey, field: TextField, label: string, list: LabelledOption[]) => <SearchableSelect label={label} value={block(key)[field] || ''} options={detailOptions(list, language)} onChange={value => set(key, { [field]: value || '' })} {...selectText(en)} />
  const input = (key: IncidentDetailKey, field: TextField, label: string) => <Field label={label}><input value={block(key)[field] || ''} onChange={event => set(key, { [field]: event.target.value })} /></Field>
  const area = (key: IncidentDetailKey, field: TextField, label: string) => <Field label={label}><textarea rows={2} value={block(key)[field] || ''} onChange={event => set(key, { [field]: event.target.value })} /></Field>
  const yesNo = (key: IncidentDetailKey, field: keyof IncidentBlockFields, label: string) => <ChoiceField label={label} value={toYesNo(block(key)[field])} options={yesNoOptions(en)} onChange={value => set(key, { [field]: value === 'yes' })} />
  const fall = block('fall')
  const person = (idField: 'doctorEmployeeId' | 'evaluatorEmployeeId', labelField: 'doctorLabel' | 'evaluatorLabel', label: string) => <SearchableSelect label={label} value={death[idField] || ''} options={employees} onChange={value => set('death', { [idField]: value || '', [labelField]: employees.find(item => item.value === value)?.label || '' })} placeholder={death[labelField] || (en ? 'Choose from the staff list' : 'Επιλογή από το προσωπικό')} {...selectText(en)} />
  return <div className="quality-event-details">
    {blocks.includes('fall') && <>
      <FormGrid columns={3}>
        {choice('fall', 'injuryCategory', en ? 'Injury category' : 'Κατηγορία τραυματισμού', INJURY_CATEGORIES)}
        {select('fall', 'injurySubcategory', en ? 'Subcategory' : 'Υποκατηγορία', INJURY_SUBCATEGORIES)}
        <ChoiceField label={en ? 'Who was injured' : 'Ποιος τραυματίστηκε'} value={fall.injuredPersonType} options={detailOptions(INJURED_PERSON_TYPES, language)} onChange={value => set('fall', { injuredPersonType: value, injuredEmployeeId: value === 'employee' ? fall.injuredEmployeeId : '' })} />
        {fall.injuredPersonType === 'employee' && <SearchableSelect label={en ? 'Employee' : 'Εργαζόμενος'} value={fall.injuredEmployeeId || ''} options={employees} onChange={value => set('fall', { injuredEmployeeId: value || '' })} placeholder={en ? 'Choose from the staff list' : 'Επιλογή από το προσωπικό'} {...selectText(en)} />}
        {choice('fall', 'fallType', en ? 'Type of fall' : 'Είδος πτώσης', FALL_TYPES)}
        {choice('fall', 'floorCondition', en ? 'Floor' : 'Δάπεδο', FLOOR_CONDITIONS)}
        {choice('fall', 'bedRails', en ? 'Bed rails' : 'Προστατευτικά κλίνης', BED_RAILS)}
        {input('fall', 'location', en ? 'Location' : 'Σημείο')}
        {yesNo('fall', 'examinedByDoctor', en ? 'Examined by a doctor' : 'Εξετάστηκε από ιατρό')}
      </FormGrid>
      {fall.examinedByDoctor === true && area('fall', 'doctorInstructions', en ? 'Doctor’s instructions' : 'Οδηγίες ιατρού')}
      {area('fall', 'injuryDescription', en ? 'The injury' : 'Περιγραφή τραυματισμού')}
    </>}
    {blocks.includes('sharp') && <>
      <FormGrid columns={2}>
        {select('sharp', 'tool', en ? 'Sharp' : 'Αιχμηρό', SHARP_TOOLS)}
        {choice('sharp', 'toolState', en ? 'It was' : 'Ήταν', TOOL_STATES)}
        {choice('sharp', 'bodySite', en ? 'Injury site' : 'Σημείο τραυματισμού', BODY_SITES)}
        {block('sharp').bodySite === 'other' && input('sharp', 'bodySiteOther', en ? 'Where' : 'Πού')}
        {input('sharp', 'firstUser', en ? 'First user of the sharp' : 'Πρώτος χρήστης του αιχμηρού')}
        {input('sharp', 'contactDuration', en ? 'Contact duration' : 'Διάρκεια επαφής')}
        {input('sharp', 'exposedBodyPart', en ? 'Exposed part' : 'Εκτεθειμένο μέρος')}
        {input('sharp', 'substance', en ? 'Substance' : 'Ουσία')}
      </FormGrid>
    </>}
    {blocks.includes('blueCode') && <>
      <FormGrid columns={2}>
        <MultiSelect label={en ? 'Interventions' : 'Παρεμβάσεις'} options={detailOptions(BLUE_CODE_INTERVENTIONS, language)} selected={block('blueCode').interventions} onChange={value => set('blueCode', { interventions: value })} placeholder={en ? 'Choose…' : 'Επιλέξτε…'} searchPlaceholder={en ? 'Search…' : 'Αναζήτηση…'} emptyLabel={en ? 'No match' : 'Δεν βρέθηκε'} selectAllLabel={en ? 'All' : 'Όλες'} clearAllLabel={en ? 'None' : 'Καμία'} countLabel={count => (en ? `${count} interventions` : `${count} παρεμβάσεις`)} />
        {choice('blueCode', 'outcome', en ? 'Outcome' : 'Έκβαση', BLUE_CODE_OUTCOMES)}
        {select('blueCode', 'transferTo', en ? 'Transfer to' : 'Μεταφορά σε', TRANSFER_TARGETS)}
        {input('blueCode', 'patientStatus', en ? 'Patient status' : 'Κατάσταση ασθενούς')}
        {input('blueCode', 'doctor', en ? 'Doctor' : 'Ιατρός')}
        {input('blueCode', 'nurse', en ? 'Nurse' : 'Νοσηλευτής/τρια')}
        {yesNo('blueCode', 'gloves', en ? 'Gloves worn' : 'Χρήση γαντιών')}
      </FormGrid>
      {area('blueCode', 'staffInvolved', en ? 'Staff involved' : 'Εμπλεκόμενο προσωπικό')}
    </>}
    {blocks.includes('death') && <>
      <FormGrid columns={3}>
        <ManualDateField label={en ? 'Date of death' : 'Ημερομηνία θανάτου'} value={death.deathDate} onChange={value => set('death', { deathDate: value })} />
        <TimeField label={en ? 'Time of death' : 'Ώρα θανάτου'} value={death.deathTime} onChange={value => set('death', { deathTime: value })} />
        <ManualDateField label={en ? 'Admission date' : 'Ημερομηνία εισαγωγής'} value={death.admissionDate} onChange={value => set('death', { admissionDate: value })} />
        {input('death', 'caseNumber', en ? 'Case number' : 'Αριθμός περιστατικού')}
        {input('death', 'registryNumber', en ? 'Registry number' : 'Αριθμός μητρώου')}
        {choice('death', 'sex', en ? 'Sex' : 'Φύλο', SEXES)}
        {yesNo('death', 'autopsyReferral', en ? 'Referred for autopsy' : 'Παραπομπή νεκροψίας')}
        <ChoiceField label={en ? 'Neonate' : 'Νεογνό'} value={toYesNo(neonate)} options={yesNoOptions(en)} onChange={value => set('death', { isNeonate: value === 'yes' })} />
        {!neonate && yesNo('death', 'kya', en ? 'Joint ministerial decision' : 'Κ.Υ.Α.')}
        {neonate && input('death', 'newbornSurname', en ? 'Newborn surname' : 'Επώνυμο νεογνού')}
        {neonate && input('death', 'motherName', en ? 'Mother (full name)' : 'Ονοματεπώνυμο μητέρας')}
        {neonate && choice('death', 'burial', en ? 'Burial by' : 'Ταφή', BURIALS)}
        {person('doctorEmployeeId', 'doctorLabel', en ? 'Treating doctor' : 'Θεράπων ιατρός')}
        {person('evaluatorEmployeeId', 'evaluatorLabel', en ? 'Evaluator' : 'Αξιολογητής')}
        {choice('death', 'deathStatus', en ? 'Status' : 'Κατάσταση', DEATH_STATUSES)}
      </FormGrid>
    </>}
    {blocks.includes('obstetric') && select('obstetric', 'subcategory', en ? 'Obstetric subcategory' : 'Υποκατηγορία μαιευτικού συμβάντος', OBSTETRIC_SUBCATEGORIES)}
  </div>
}

// What the record shows: the event type and the details filled in.
export function IncidentEventSummary({ record, language }: { record: QualityDraft, language: string }) {
  const { data: employeeRows } = useEmployeesData()
  const facts = incidentDetailFacts(record, language, employeeRows || [])
  return <RecordDetailsGrid className="quality-event-summary" fields={facts.map(([label, value]) => ({ label, value }))} />
}
