// What a control's fields mean, independent of the screen's language: control
// types (library controlTypes) and the result format each one starts with,
// status answers (library controlAnswers) and which of them count as a finding,
// and the findings of an expiry check. Records store the Greek library name (or
// a code), never the label the screen happened to show.
import { DEFAULT_EXPIRY_AFTER_DAYS,DEFAULT_EXPIRY_BEFORE_DAYS } from './controlExpiry'
import type { ControlResponseConfig } from './controlTypes'
import type { LibraryOptionSource } from '../management/useLibraries'

// An item of a library list (control types, answers): its code, value and names.
type LibraryItem = LibraryOptionSource

const COMPLIANT='Συμμορφώνεται',NON_COMPLIANT='Μη συμμόρφωση'

// The result format a control type starts with. Keyed by library code; the
// names cover control types typed before the library existed.
const PRESET_BY_CODE:Record<string,ControlResponseConfig>={
 'CTRL-TEMP':{mode:'numeric',label:'Θερμοκρασία',unit:'°C',min:'',max:''},
 'CTRL-EXPIRY':{mode:'list',label:'Ευρήματα',template:'medication_expiry',expiryBeforeDays:DEFAULT_EXPIRY_BEFORE_DAYS,expiryAfterDays:DEFAULT_EXPIRY_AFTER_DAYS},
 'CTRL-ENV':{mode:'list',label:'Δείγματα / ευρήματα',template:'generic_findings'},
 'CTRL-EQUIP':{mode:'choice',label:'Κατάσταση',options:['Λειτουργικό','Εκτός λειτουργίας'],reportOn:['Εκτός λειτουργίας']},
 'CTRL-HYGIENE':{mode:'choice',label:'Κατάσταση',options:[COMPLIANT,NON_COMPLIANT],reportOn:[NON_COMPLIANT]},
 'CTRL-DISINF':{mode:'choice',label:'Κατάσταση',options:[COMPLIANT,NON_COMPLIANT],reportOn:[NON_COMPLIANT]},
 'CTRL-AUDIT':{mode:'checklist',label:'Λίστα ελέγχου',checklist:[]},
}
const CODE_BY_NAME:Record<string,string>={
 'θερμοκρασίες':'CTRL-TEMP','έλεγχος θερμοκρασίας':'CTRL-TEMP',
 'φάρμακα / υλικά':'CTRL-EXPIRY','λήξεις':'CTRL-EXPIRY','έλεγχος ημερομηνιών λήξης':'CTRL-EXPIRY',
 'καλλιέργειες':'CTRL-ENV','περιβαλλοντικός μικροβιολογικός έλεγχος':'CTRL-ENV',
 'εξοπλισμός':'CTRL-EQUIP','έλεγχος εξοπλισμού':'CTRL-EQUIP',
 'καθαριότητα / απολύμανση':'CTRL-HYGIENE','έλεγχος υγιεινής / καθαριότητας':'CTRL-HYGIENE',
 'έλεγχος απολύμανσης / αποστείρωσης':'CTRL-DISINF','επιθεώρηση με λίστα ελέγχου':'CTRL-AUDIT',
}
export function controlTypeCode(category:unknown,typeItems:LibraryItem[]=[]){
 const text=String(category||'').trim().toLocaleLowerCase('el')
 if(!text)return null
 const item=typeItems.find(x=>[x.el,x.en,x.value].some(name=>String(name||'').trim().toLocaleLowerCase('el')===text))
 return item?.code||CODE_BY_NAME[text]||null
}
// A control type in the screen's language: the library's name (its English one on the English screen);
// the names typed before the library existed («Θερμοκρασίες», «Λήξεις») have their own English.
const LEGACY_TYPE_EN:Record<string,string>={
 'θερμοκρασίες':'Temperatures','λήξεις':'Expiry dates','φάρμακα / υλικά':'Medicines / supplies','καλλιέργειες':'Cultures',
 'εξοπλισμός':'Equipment','καθαριότητα / απολύμανση':'Cleaning / disinfection','υγιεινή χεριών':'Hand hygiene',
}
export function controlTypeLabel(category:unknown,language='el',typeItems:LibraryItem[]=[]){
 const text=String(category||'').trim()
 if(language!=='en'||!text)return text
 const key=text.toLocaleLowerCase('el')
 const item=typeItems.find(x=>[x.el,x.en,x.value].some(name=>String(name||'').trim().toLocaleLowerCase('el')===key))
 if(item)return item.en||item.el||text
 if(LEGACY_TYPE_EN[key])return LEGACY_TYPE_EN[key]
 const code=CODE_BY_NAME[key]
 return (code&&typeItems.find(x=>x.code===code)?.en)||text
}
// The responsible position in the screen's language: the two the editor always offers (kept in either language,
// with or without «/η»), then the hospital's positions list; any other text as written.
const BUILT_IN_OWNERS:[string,string][]=[['Προϊστάμενος/η Τμήματος','Head of Department'],['Υπεύθυνος/η βάρδιας','Shift manager']]
const ownerKey=(value:unknown)=>String(value||'').trim().toLocaleLowerCase('el').replace(/\/(η|α|τρια)(?=\s|$)/g,'')
export function controlOwnerLabel(owner:unknown,language='el',positions:LibraryItem[]=[]){
 const text=String(owner||'').trim()
 if(!text)return ''
 const key=ownerKey(text)
 const builtIn=BUILT_IN_OWNERS.find(pair=>pair.some(name=>ownerKey(name)===key))
 if(builtIn)return language==='en'?builtIn[1]:(key===ownerKey(builtIn[1])?builtIn[0]:text)
 if(language!=='en')return text
 const item=positions.find(x=>[x.el,x.en,x.value].some(name=>ownerKey(name)===key))
 return item?.en||text
}
export function categoryPreset(category:unknown,typeItems:LibraryItem[]=[]){
 const preset=PRESET_BY_CODE[controlTypeCode(category,typeItems) ?? '']
 return preset?structuredClone(preset):null
}

// Status answers that are a finding when no reportOn list says otherwise.
const FINDING_ANSWERS=new Set([NON_COMPLIANT,'Non-compliant','Μερική συμμόρφωση','Partially compliant','Μη καθαρό','Not clean','Εκτός λειτουργίας','Out of order'])
const ANSWER_EN:Record<string,string>={[COMPLIANT]:'Compliant',[NON_COMPLIANT]:'Non-compliant','Μερική συμμόρφωση':'Partially compliant','Καθαρό':'Clean','Μη καθαρό':'Not clean','Λειτουργικό':'Working','Εκτός λειτουργίας':'Out of order','Δεν εφαρμόζεται':'Not applicable'}
const ANSWER_EL=Object.fromEntries(Object.entries(ANSWER_EN).map(([el,en])=>[en,el]))

// A stored answer in Greek: entries recorded from the English screen held the
// English label.
export const canonicalAnswer=(value:unknown)=>ANSWER_EL[String(value||'')]||String(value||'')

// The status choices of a control: [{value,finding}] in the order shown.
export function choiceOptions(response:Pick<ControlResponseConfig,'options'|'reportOn'>|null|undefined={},answerItems:LibraryItem[]=[]){
 const options=(Array.isArray(response?.options)&&response.options.length?response.options:[COMPLIANT,NON_COMPLIANT]).map(canonicalAnswer).filter(Boolean)
 const reportOn=Array.isArray(response?.reportOn)?new Set(response.reportOn.map(canonicalAnswer)):null
 const codeOf=(value:string)=>answerItems.find(item=>item.value===value)?.code||null
 return [...new Set(options)].map(value=>({value,code:codeOf(value),finding:reportOn?reportOn.has(value):FINDING_ANSWERS.has(value)}))
}
export function answerLabel(value:unknown,language='el',answerItems:LibraryItem[]=[]){
 const text=canonicalAnswer(value)
 if(language!=='en')return text
 return answerItems.find(item=>item.value===text)?.en||ANSWER_EN[text]||text
}
export function isFindingAnswer(response:Pick<ControlResponseConfig,'options'|'reportOn'>|null|undefined,value:unknown,answerItems:LibraryItem[]=[]){
 const text=canonicalAnswer(value)
 return Boolean(text)&&choiceOptions(response,answerItems).some(option=>option.value===text&&option.finding)
}

// Findings of an expiry row, stored as codes.
export const EXPIRY_FINDINGS=['expired','expiring','shortage','other']
const EXPIRY_FINDING_LABEL:Record<string,string[]>={expired:['Ληγμένο','Expired'],expiring:['Κοντόληκτο','Near expiry'],shortage:['Έλλειψη','Shortage'],other:['Άλλο','Other']}
export function expiryFindingCode(value:unknown){
 const text=String(value||'').trim()
 if(!text)return ''
 if(EXPIRY_FINDINGS.includes(text))return text
 const match=Object.entries(EXPIRY_FINDING_LABEL).find(([,labels])=>labels.includes(text))
 return match?match[0]:'other'
}
export function expiryFindingLabel(value:unknown,language='el'){
 const code=expiryFindingCode(value)
 return code?EXPIRY_FINDING_LABEL[code][language==='en'?1:0]:''
}
// What a row's finding says, with the free text of «Other».
export function rowFindingText(row:{finding?:string,findingOther?:string}|null|undefined,language='el'){
 const code=expiryFindingCode(row?.finding)
 if(code==='other')return String(row?.findingOther||'').trim()||(EXPIRY_FINDINGS.includes(String(row?.finding))?expiryFindingLabel(code,language):String(row?.finding||''))
 return expiryFindingLabel(code,language)
}

// Checklist answers (shared with Quality audits).
export { CHECKLIST_ANSWERS,checklistScore,checklistSummary } from '../../core/checklist/checklistScore'
