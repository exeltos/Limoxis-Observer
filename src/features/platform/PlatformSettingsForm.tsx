import './platformScreens.css'
import type { Dispatch,SetStateAction } from 'react'
import { FormCard,FormGrid } from '../../design-system/FormCard'
import type { PlatformSettings } from './platformSettingsService'
import './platformSettings.css'

// The platform settings, one form per tab of «Ρυθμίσεις πλατφόρμας» (owner, 21/11/2026): Οργανισμοί (deletion grace
// period, support email), Demo (new Demo duration, users per Demo) and Σελίδα παρουσίασης (the contact details of the
// public page before sign-in). The same platform_settings row, saved by the page's one «Αποθήκευση» (owner, 09/12/2026).
// A hint stays under a field only where it states a rule or a limit.
type Pair = [string,string]
export type PlatformSettingsKind = 'organizations'|'demo'|'presentation'
// The settings these forms change; a number field holds the text typed in it until saved.
type SettingKey = 'defaultDemoDurationDays'|'maxDemoUsers'|'organizationDeletionGraceDays'|'supportEmail'
type PublicKey = 'publicName'|'publicEmail'|'publicPhone'|'publicWebsite'
export type SettingsForm = Omit<PlatformSettings,SettingKey> & { [K in SettingKey]: PlatformSettings[K]|string }
type SettingField = { key: SettingKey, min?: number, max?: number, email?: boolean, unit?: Pair, label: Pair, hint?: Pair }
type PublicField = { key: PublicKey, type: 'text'|'email'|'tel'|'url', placeholder: string, label: Pair, hint?: Pair }
const PUBLIC_FIELDS: PublicField[]=[
  {key:'publicName',type:'text',placeholder:'Exeltos',label:['Εταιρεία','Company']},
  {key:'publicEmail',type:'email',placeholder:'info@exeltos.com',label:['Διεύθυνση email επικοινωνίας','Contact email address'],hint:['Εδώ φτάνουν τα αιτήματα παρουσίασης και στέλνει το «Στείλτε email».','Where demo requests arrive and “Send an email” writes to.']},
  {key:'publicPhone',type:'tel',placeholder:'694 247 1022',label:['Τηλέφωνο','Phone'],hint:['Όπως θα εμφανίζεται· χωρίς κωδικό χώρας μπαίνει το +30.','As it will be shown; without a country code +30 is added.']},
  {key:'publicWebsite',type:'url',placeholder:'https://exeltos.com/',label:['Ιστοσελίδα','Website']},
]
const validEmail=(value: unknown)=>!value||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())
const KINDS: Record<string,SettingField[]>={
  demo:[
    {key:'defaultDemoDurationDays',min:1,max:365,unit:['ημέρες','days'],label:['Διάρκεια νέου Demo','New Demo duration']},
    {key:'maxDemoUsers',min:1,max:20,unit:['χρήστες','users'],label:['Χρήστες ανά Demo','Users per Demo'],hint:['Το πολύ τόσοι λογαριασμοί σε κάθε Demo, μαζί με όσους προσθέτει ο Διαχειριστής του.','At most this many accounts in each Demo, including those its Administrator adds.']},
  ],
  organizations:[
    {key:'organizationDeletionGraceDays',min:1,max:365,unit:['ημέρες','days'],label:['Περίοδος χάριτος διαγραφής','Deletion grace period'],hint:['Ημέρες από τον προγραμματισμό έως την οριστική διαγραφή ενός οργανισμού.','Days from scheduling until an organization is deleted for good.']},
    {key:'supportEmail',email:true,label:['Διεύθυνση email υποστήριξης','Support email address']},
  ],
}
const TITLES: Record<PlatformSettingsKind,[Pair,Pair?]>={
  organizations:[['Οργανισμοί','Organizations']],
  demo:[['Demo','Demo']],
  presentation:[['Σελίδα παρουσίασης','Presentation page'],['Η δημόσια σελίδα πριν τη σύνδεση· ένα κενό πεδίο δείχνει την αρχική τιμή.','The public page before sign-in; an empty field shows the built-in value.']],
}

const validNumber=(field: SettingField,value: unknown)=>{const number=Number(value);return number>=field.min!&&number<=field.max!}
const fieldValid=(field: SettingField,draft: SettingsForm)=>field.email?validEmail(draft[field.key]):validNumber(field,draft[field.key])
const publicValid=(field: PublicField,draft: SettingsForm)=>field.type!=='email'||validEmail(draft[field.key])
// Every value of every group is valid: the page's «Αποθήκευση» may save.
export const platformSettingsValid=(draft: SettingsForm)=>Object.values(KINDS).flat().every(field=>fieldValid(field,draft))&&PUBLIC_FIELDS.every(field=>publicValid(field,draft))
// The keys the groups change, to tell whether something changed.
export const PLATFORM_SETTINGS_KEYS=[...Object.values(KINDS).flat().map(field=>field.key),...PUBLIC_FIELDS.map(field=>field.key)]

// One group of the page: its fields over the page's draft.
export function PlatformSettingsForm({kind,draft,setDraft,language='el'}: {kind: PlatformSettingsKind,draft: SettingsForm,setDraft: Dispatch<SetStateAction<SettingsForm>>,language?: string}){
  const en=language==='en'
  const tx=(elText: string,enText: string)=>en?enText:elText
  const fields=KINDS[kind]||[]
  const publicFields=kind==='presentation'?PUBLIC_FIELDS:[]
  const valid=(field: SettingField)=>fieldValid(field,draft)
  const [title,hint]=TITLES[kind]
  return <FormCard className="platform-settings-form" title={tx(...title)} hint={hint?tx(...hint):undefined}>
    {/* The presentation page spans the screen: its four fields side by side (two per row on a tablet). */}
    <FormGrid columns={kind==='presentation'?undefined:2} className={kind==='presentation'?'platform-settings-public-grid':''}>
      {fields.map(field=><label key={field.key} className="field">
        <span className="lo-field-label">{tx(...field.label)}</span>
        {field.email
          ?<input type="email" value={draft[field.key]||''} placeholder="support@example.org" onChange={event=>setDraft(current=>({...current,[field.key]:event.target.value}))}/>
          :<div className="platform-settings-duration-control"><input type="number" min={field.min} max={field.max} value={draft[field.key]} onChange={event=>setDraft(current=>({...current,[field.key]:event.target.value}))}/><span>{tx(...field.unit!)}</span></div>}
        {!valid(field)?<small className="field-error">{field.email?tx('Μη έγκυρο email.','Invalid email.'):tx(`Επιτρέπονται ${field.min}–${field.max}.`,`Allowed range is ${field.min}–${field.max}.`)}</small>:field.hint&&<small className="field-hint">{tx(...field.hint)}</small>}
      </label>)}
      {publicFields.map(field=><label key={field.key} className="field">
        <span className="lo-field-label">{tx(...field.label)}</span>
        <input type={field.type} value={draft[field.key]||''} placeholder={field.placeholder} onChange={event=>setDraft(current=>({...current,[field.key]:event.target.value}))}/>
        {!publicValid(field,draft)?<small className="field-error">{tx('Μη έγκυρο email.','Invalid email.')}</small>:field.hint&&<small className="field-hint">{tx(...field.hint)}</small>}
      </label>)}
    </FormGrid>
  </FormCard>
}
