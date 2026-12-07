import { useMemo, useState } from 'react'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { Button } from '../../design-system/Button'
import { Field } from '../../design-system/Field'
import { ChoiceField } from '../../design-system/ChoiceField'
import { YesNoField } from '../../design-system/YesNoField'
import { FormGrid } from '../../design-system/FormCard'
import { SectionHeader } from '../../design-system/SectionHeader'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { creatinineClearance, euroscoreII, renalCategory, type EuroscoreInput } from './euroscoreII'

interface EuroscoreCalculatorDialogProps { age?: unknown, sex?: unknown, onUse: (value: number) => void, onClose: () => void }

const FLAGS: [keyof EuroscoreInput, string, string][] = [
  ['extracardiacArteriopathy', 'Εξωκαρδιακή αρτηριοπάθεια', 'Extracardiac arteriopathy'],
  ['poorMobility', 'Περιορισμένη κινητικότητα', 'Poor mobility'],
  ['previousCardiacSurgery', 'Προηγούμενη καρδιοχειρουργική επέμβαση', 'Previous cardiac surgery'],
  ['chronicLungDisease', 'Χρόνια πνευμονοπάθεια', 'Chronic lung disease'],
  ['activeEndocarditis', 'Ενεργός ενδοκαρδίτιδα', 'Active endocarditis'],
  ['criticalPreoperativeState', 'Κρίσιμη προεγχειρητική κατάσταση', 'Critical preoperative state'],
  ['diabetesOnInsulin', 'Σακχαρώδης διαβήτης με ινσουλίνη', 'Diabetes on insulin'],
  ['ccs4', 'Στηθάγχη CCS 4', 'CCS class 4 angina'],
  ['recentMi', 'Πρόσφατο έμφραγμα (≤ 90 ημέρες)', 'Recent MI (≤ 90 days)'],
  ['thoracicAorta', 'Επέμβαση θωρακικής αορτής', 'Surgery on thoracic aorta'],
]

// The EuroSCORE II calculator inside an ICU register entry (owner 01/12/2026): the predicted mortality as %, from the
// official factors; age and sex come from the entry. The result fills the EuroSCORE II field.
export function EuroscoreCalculatorDialog({ age, sex, onUse, onClose }: EuroscoreCalculatorDialogProps) {
  const { language } = useLanguage()
  const en = language === 'en'
  const tr = (el: string, enText: string) => (en ? enText : el)
  const [form, setForm] = useState<Record<string, string | boolean>>({ age: age == null ? '' : String(age), female: sex === 'female', weight: '', creatinine: '', creatinineUnit: 'umol', dialysis: false,
    nyha: '1', lv: 'good', pa: 'normal', urgency: 'elective', intervention: 'isolatedCabg' })
  const set = (key: string, value: string | boolean) => setForm(current => ({ ...current, [key]: value }))
  const clearance = creatinineClearance(Number(form.age), Number(String(form.weight).replace(',', '.')), Number(String(form.creatinine).replace(',', '.')), form.creatinineUnit as 'umol' | 'mgdl', Boolean(form.female))
  const result = useMemo(() => euroscoreII({
    age: Number(form.age), female: Boolean(form.female), renal: renalCategory(clearance, Boolean(form.dialysis)),
    ...Object.fromEntries(FLAGS.map(([key]) => [key, Boolean(form[key])])),
    nyha: Number(form.nyha) as 1 | 2 | 3 | 4, lv: form.lv as EuroscoreInput['lv'], pa: form.pa as EuroscoreInput['pa'], urgency: form.urgency as EuroscoreInput['urgency'], weight: form.intervention as EuroscoreInput['weight'],
  }), [form, clearance])
  const fmt = (value: number) => value.toLocaleString(en ? 'en-GB' : 'el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return <ObserverDialog width="wide" title={tr('Υπολογισμός EuroSCORE II', 'EuroSCORE II calculator')} subtitle={tr('Προβλεπόμενη θνητότητα της καρδιοχειρουργικής επέμβασης (Nashef 2012).', 'Predicted mortality of the cardiac operation (Nashef 2012).')} onClose={onClose}
    footer={<DialogActions><span className="register-score-result">{result == null ? tr('Συμπληρώστε την ηλικία.', 'Fill in the age.') : <>{tr('EuroSCORE II', 'EuroSCORE II')}: <strong>{fmt(result)}%</strong></>}</span>
      <Button variant="secondary" onClick={onClose}>{tr('Ακύρωση', 'Cancel')}</Button><Button disabled={result == null} onClick={() => result != null && onUse(result)}>{tr('Χρήση του ποσοστού', 'Use this %')}</Button></DialogActions>}>
    <SectionHeader title={tr('Ασθενής', 'Patient')} />
    <FormGrid columns={3}>
      <Field label={tr('Ηλικία (έτη)', 'Age (years)')}><input inputMode="numeric" value={String(form.age)} onChange={e => set('age', e.target.value)} /></Field>
      <Field label={tr('Βάρος (kg)', 'Weight (kg)')} hint={tr('Για την κάθαρση κρεατινίνης.', 'For the creatinine clearance.')}><input inputMode="decimal" value={String(form.weight)} onChange={e => set('weight', e.target.value)} /></Field>
      <YesNoField label={tr('Γυναίκα', 'Female')} value={form.female} onChange={value => set('female', value)} />
      <Field label={tr('Κρεατινίνη ορού', 'Serum creatinine')} hint={clearance == null ? '' : `${tr('Κάθαρση', 'Clearance')} ${Math.round(clearance)} ml/min`}><input inputMode="decimal" value={String(form.creatinine)} onChange={e => set('creatinine', e.target.value)} /></Field>
      <ChoiceField label={tr('Μονάδα κρεατινίνης', 'Creatinine unit')} value={String(form.creatinineUnit)} options={[{ value: 'umol', label: 'µmol/l' }, { value: 'mgdl', label: 'mg/dl' }]} onChange={value => set('creatinineUnit', String(value))} />
      <YesNoField label={tr('Σε αιμοκάθαρση', 'On dialysis')} value={form.dialysis} onChange={value => set('dialysis', value)} />
    </FormGrid>
    <SectionHeader title={tr('Καρδιακή κατάσταση', 'Cardiac status')} />
    <FormGrid columns={3}>
      <ChoiceField label="NYHA" value={String(form.nyha)} options={['1', '2', '3', '4'].map(value => ({ value, label: ['I', 'II', 'III', 'IV'][Number(value) - 1] }))} onChange={value => set('nyha', String(value))} />
      <ChoiceField label={tr('Λειτουργία αριστερής κοιλίας (LVEF)', 'Left ventricular function (LVEF)')} value={String(form.lv)} options={[{ value: 'good', label: tr('Καλή (> 50%)', 'Good (> 50%)') }, { value: 'moderate', label: tr('Μέτρια (31–50%)', 'Moderate (31–50%)') }, { value: 'poor', label: tr('Κακή (21–30%)', 'Poor (21–30%)') }, { value: 'veryPoor', label: tr('Πολύ κακή (≤ 20%)', 'Very poor (≤ 20%)') }]} onChange={value => set('lv', String(value))} />
      <ChoiceField label={tr('Πίεση πνευμονικής αρτηρίας (συστολική)', 'Pulmonary artery pressure (systolic)')} value={String(form.pa)} options={[{ value: 'normal', label: '< 31 mmHg' }, { value: 'moderate', label: '31–55 mmHg' }, { value: 'severe', label: '> 55 mmHg' }]} onChange={value => set('pa', String(value))} />
    </FormGrid>
    <SectionHeader title={tr('Επέμβαση', 'Operation')} />
    <FormGrid columns={3}>
      <ChoiceField label={tr('Επείγον', 'Urgency')} value={String(form.urgency)} options={[{ value: 'elective', label: tr('Προγραμματισμένη', 'Elective') }, { value: 'urgent', label: tr('Επείγουσα', 'Urgent') }, { value: 'emergency', label: tr('Κατεπείγουσα', 'Emergency') }, { value: 'salvage', label: tr('Διάσωσης', 'Salvage') }]} onChange={value => set('urgency', String(value))} />
      <ChoiceField label={tr('Είδος επέμβασης', 'Weight of the intervention')} value={String(form.intervention)} options={[{ value: 'isolatedCabg', label: tr('Μόνο αορτοστεφανιαία παράκαμψη', 'Isolated CABG') }, { value: 'single', label: tr('Μία μείζων επέμβαση (όχι CABG)', 'Single non-CABG') }, { value: 'two', label: tr('Δύο μείζονες επεμβάσεις', 'Two major procedures') }, { value: 'three', label: tr('Τρεις ή περισσότερες', 'Three or more') }]} onChange={value => set('intervention', String(value))} />
    </FormGrid>
    <SectionHeader title={tr('Παράγοντες κινδύνου', 'Risk factors')} />
    <FormGrid columns={3}>
      {FLAGS.map(([key, el, enText]) => <YesNoField key={key} label={tr(el, enText)} value={form[key]} onChange={value => set(key, value)} />)}
    </FormGrid>
  </ObserverDialog>
}
