import { useState } from 'react'
import { ChevronDown,ChevronUp } from 'lucide-react'
import { DetailFields } from '../../design-system/DetailList'
import { ManualDateField } from '../../design-system/ManualDateField'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { TimeField } from '../../design-system/TimeField'
import { YesNoField } from '../../design-system/YesNoField'
import type { TrainingEmployee, TrainingProgramDraft } from './trainingTypes'
// A department in the form's choices (a library or a hospital department).
type DepartmentOption = { name?: string, label?: string, title?: string }

export const TRAINING_PROGRAM_DEFAULTS: TrainingProgramDraft={title:'',category:'ipc',method:'in_person',owner:'',trainer:'',audience:'',deliveryKind:'',startTime:'',durationHours:'',location:'',cost:'',status:'active',startDate:'',dueDate:'',validMonths:'12',requiresAssessment:true,passScore:'80',description:''}
const TRAINING_CATEGORY_OPTIONS=[['ipc','Πρόληψη & έλεγχος λοιμώξεων','Infection prevention & control'],['clinical','Κλινική εκπαίδευση','Clinical training'],['quality','Ποιότητα & ασφάλεια','Quality & safety'],['occupational_health','Υγεία & ασφάλεια εργαζομένων','Occupational health & safety'],['mandatory','Υποχρεωτική / κανονιστική','Mandatory / regulatory'],['other','Άλλο','Other']]
const TRAINING_DELIVERY_KIND_OPTIONS=[['internal','Εσωτερική','Internal'],['external','Εξωτερική','External'],['intra_department','Ενδοτμηματική','Intra-departmental']]
export const TRAINING_DELIVERY_KINDS=TRAINING_DELIVERY_KIND_OPTIONS.map(([key])=>key)
const TRAINING_METHOD_OPTIONS=[['in_person','Δια ζώσης','In person'],['online','Διαδικτυακά','Online'],['hybrid','Υβριδικά','Hybrid'],['on_the_job','Εκπαίδευση στο χώρο εργασίας','On-the-job'],['self_study','Αυτοεκπαίδευση','Self-study']]
// Older or imported programmes may carry a method written another way («elearning», «classroom»): it is read as the
// matching method, and a code that is still unknown is never shown as such («—»); free text in words is shown as written.
const TRAINING_LABEL_ALIASES: Record<string, string[]>={elearning:['e_learning','e-learning','elearning','online_course','lms'],online:['webinar','virtual','remote','distance','teleconference'],in_person:['classroom','onsite','on_site','face_to_face','in-person','inperson','lecture'],hybrid:['blended','mixed'],on_the_job:['ojt','on-the-job','workplace'],self_study:['self-study','selfstudy','self_paced','self-paced'],simulation:['sim','drill'],workshop:['hands_on','hands-on','practical']}
const TRAINING_EXTRA_LABELS: Record<string, [string, string]>={elearning:['Ηλεκτρονική εκπαίδευση','E-learning'],simulation:['Προσομοίωση / άσκηση','Simulation / drill'],workshop:['Πρακτικό εργαστήριο','Hands-on workshop']}
function optionLabel(options: string[][],value: string|null|undefined,language='el'){
 const key=String(value||'').trim();if(!key)return '—'
 const folded=key.toLowerCase().replace(/\s+/g,'_'),pick=(row: string[]|[string,string])=>language==='en'?row[row.length-1]:row[row.length-2]
 const direct=options.find(x=>x[0]===key||x[0]===folded||x[0]===folded.replace(/-/g,'_'));if(direct)return pick(direct)
 const alias=Object.entries(TRAINING_LABEL_ALIASES).find(([,names])=>names.includes(folded))?.[0]||(folded in TRAINING_EXTRA_LABELS?folded:'')
 const aliased=alias&&options.find(x=>x[0]===alias);if(aliased)return pick(aliased)
 if(alias&&TRAINING_EXTRA_LABELS[alias]&&options===TRAINING_METHOD_OPTIONS)return pick(TRAINING_EXTRA_LABELS[alias])
 return /^[a-z0-9]+([_-][a-z0-9]+)*$/i.test(key)?'—':key
}
export function trainingCategoryLabel(value: string|null|undefined,language='el'){const row=TRAINING_CATEGORY_OPTIONS.find(x=>x[0]===value);return row?(language==='en'?row[2]:row[1]):value||'—'}
export function trainingDeliveryKindLabel(value: string|null|undefined,language='el'){return optionLabel(TRAINING_DELIVERY_KIND_OPTIONS,value,language)}
export function trainingMethodLabel(value: string|null|undefined,language='el'){return optionLabel(TRAINING_METHOD_OPTIONS,value,language)}
function normalizeTrainingProgramDraft(value: TrainingProgramDraft|null|undefined={}): TrainingProgramDraft{return {...TRAINING_PROGRAM_DEFAULTS,...value}}
export function trainingProgramIsValid(v: TrainingProgramDraft|null|undefined){return Boolean(v?.title?.trim()&&v?.trainer?.trim()&&v?.audience?.trim()&&v?.dueDate&&(!v.startDate||v.dueDate>=v.startDate)&&(!v.requiresAssessment||Number(v.passScore)>=0&&Number(v.passScore)<=100))}
function unique(values: unknown[]){return [...new Set(values.map(x=>String(x||'').trim()).filter(Boolean))]}

// `compact` (a new programme): the essentials first, the rest under «More details». The status is not asked: it follows the start date.
// `departmentMode` («Εκπαίδευση τμήματος» of the Department Manager): the type is «Ενδοτμηματική» and the organiser his
// department (both fixed, not asked), no cost and no knowledge test; the status only when a saved programme is edited (never for a cancelled one: it stays cancelled).
interface TrainingProgramFormProps { value: TrainingProgramDraft|null|undefined, onChange?: (value: TrainingProgramDraft)=>void, language?: string, readOnly?: boolean, employees?: Pick<TrainingEmployee,'firstName'|'lastName'|'department'>[], departments?: DepartmentOption[], compact?: boolean, departmentMode?: boolean }
export function TrainingProgramForm({value,onChange,language='el',readOnly=false,employees=[],departments=[],compact=false,departmentMode=false}: TrainingProgramFormProps){
 const [more,setMore]=useState(!compact)
 const en=language==='en',v=normalizeTrainingProgramDraft(value),set=(key: string,next: unknown)=>onChange?.({...v,[key]:next}),datesInvalid=Boolean(v.startDate&&v.dueDate&&v.dueDate<v.startDate)
 const people=unique(employees.map(x=>`${x.firstName||''} ${x.lastName||''}`.trim()))
 const personOptions=people.map(x=>({value:x,label:x}))
 // The organizer may be a whole department or service (e.g. «Ιατρική Υπηρεσία»), a person, or anything typed.
 const departmentNames=unique(departments.map(x=>x.name||x.label||x.title))
 const organizerOptions=[...departmentNames.map(x=>({value:x,label:x,description:en?'Department':'Τμήμα'})),...personOptions.filter(option=>!departmentNames.includes(option.value))]
 const audiences=unique([en?'All staff':'Όλο το προσωπικό',...departments.map(x=>x.name||x.label||x.title),...employees.map(x=>x.department)])
 return <div className="entry-grid">
  <label className="entry-span-2"><span>{en?'Title *':'Τίτλος *'}</span><input autoFocus={!readOnly} disabled={readOnly} value={v.title} onChange={e=>set('title',e.target.value)}/></label>
  <SearchableSelect label={en?'Audience *':'Κοινό *'} disabled={readOnly} value={v.audience} onChange={x=>set('audience',x||'')} options={audiences.map(x=>({value:x,label:x}))} allowCustom placeholder={en?'Select a department or type freely':'Επιλέξτε τμήμα ή πληκτρολογήστε ελεύθερα'}/>
  {!departmentMode&&<SearchableSelect label={en?'Organizer / owner':'Υπεύθυνος / διοργανωτής'} disabled={readOnly} value={v.owner} onChange={x=>set('owner',x||'')} options={organizerOptions} allowCustom customLabel={(text: string)=>en?`Use «${text}»`:`Χρήση «${text}»`} placeholder={en?'A department, a person, or type freely':'Τμήμα, πρόσωπο ή ελεύθερο κείμενο'}/>}
  <SearchableSelect label={en?'Instructor *':'Εκπαιδευτής *'} disabled={readOnly} value={v.trainer} onChange={x=>set('trainer',x||'')} options={personOptions} allowCustom placeholder={en?'Select or type a name':'Επιλέξτε ή πληκτρολογήστε όνομα'}/>
  <ManualDateField label={en?'Start date':'Ημερομηνία έναρξης'} value={v.startDate} onChange={x=>set('startDate',x)} optional disabled={readOnly}/><ManualDateField label={en?'Completion / due date *':'Ημερομηνία ολοκλήρωσης / προθεσμία *'} value={v.dueDate} onChange={x=>set('dueDate',x)} disabled={readOnly}/>
  {datesInvalid&&<div className="source-truth-note entry-span-2">{en?'The due date cannot precede the start date.':'Η προθεσμία δεν μπορεί να προηγείται της ημερομηνίας έναρξης.'}</div>}
  {!compact&&(!departmentMode||(Boolean(v.id)&&v.status!=='cancelled'))&&<SearchableSelect label={en?'Status':'Κατάσταση'} disabled={readOnly} value={v.status} onChange={x=>set('status',x||'active')} options={[{value:'planned',label:en?'Planned':'Προγραμματισμένο'},{value:'active',label:en?'Active':'Ενεργό'},{value:'completed',label:en?'Completed':'Ολοκληρωμένο'},...(departmentMode?[]:[{value:'cancelled',label:en?'Cancelled':'Ακυρωμένο'}])]}/>}
  {compact&&<button type="button" className="entry-span-2 training-form-more" aria-expanded={more} onClick={()=>setMore(value=>!value)}>{more?<ChevronUp size={15}/>:<ChevronDown size={15}/>}{more?(en?'Fewer details':'Λιγότερα στοιχεία'):(en?'More details':'Περισσότερα στοιχεία')}</button>}
  {more&&<>
  <SearchableSelect label={en?'Category':'Κατηγορία'} disabled={readOnly} value={v.category} onChange={x=>set('category',x||'ipc')} options={TRAINING_CATEGORY_OPTIONS.map(([key,elLabel,enLabel])=>({value:key,label:en?enLabel:elLabel}))}/>
  <SearchableSelect label={en?'Method':'Τρόπος'} disabled={readOnly} value={v.method} onChange={x=>set('method',x||'in_person')} options={TRAINING_METHOD_OPTIONS.map(([key,elLabel,enLabel])=>({value:key,label:en?enLabel:elLabel}))}/>
  {!departmentMode&&<SearchableSelect label={en?'Training type':'Είδος εκπαίδευσης'} value={v.deliveryKind||''} options={TRAINING_DELIVERY_KIND_OPTIONS.map(([key,elLabel,enLabel])=>({value:key,label:en?enLabel:elLabel}))} onChange={x=>set('deliveryKind',x||'')} placeholder={en?'Choose a type':'Επιλέξτε είδος'} emptyLabel={en?'No match':'Δεν βρέθηκε'} clearLabel={en?'Clear':'Καθαρισμός'} disabled={readOnly}/>}
  <TimeField label={en?'Start time':'Ώρα έναρξης'} value={v.startTime||''} onChange={x=>set('startTime',x)} disabled={readOnly}/>
  <label><span>{en?'Duration (hours)':'Διάρκεια (ώρες)'}</span><input disabled={readOnly} type="number" min="0.5" step="0.5" value={v.durationHours??''} onChange={e=>set('durationHours',e.target.value)}/></label>
  <label><span>{en?'Location':'Τόπος'}</span><input disabled={readOnly} value={v.location||''} onChange={e=>set('location',e.target.value)}/></label>
  {!departmentMode&&<label><span>{en?'Cost (€)':'Κόστος (€)'}</span><input disabled={readOnly} type="number" min="0" step="0.01" value={v.cost??''} onChange={e=>set('cost',e.target.value)}/></label>}
  <label><span>{en?'Competency validity (months)':'Ισχύς επάρκειας (μήνες)'}</span><input disabled={readOnly} type="number" min="1" value={v.validMonths as string|number|undefined} onChange={e=>set('validMonths',e.target.value)}/></label>
  {!departmentMode&&<YesNoField label={en?'Knowledge assessment required':'Απαιτείται αξιολόγηση γνώσεων'} value={Boolean(v.requiresAssessment)} onChange={x=>!readOnly&&set('requiresAssessment',x)}/>}
  {!departmentMode&&v.requiresAssessment&&<label><span>{en?'Pass score (%)':'Όριο επιτυχίας (%)'}</span><input disabled={readOnly} type="number" min="0" max="100" value={v.passScore as string|number|undefined} onChange={e=>set('passScore',e.target.value)}/></label>}
  <label className="entry-span-2"><span>{en?'Purpose / description':'Σκοπός / περιγραφή'}</span><textarea disabled={readOnly} rows={4} value={v.description} onChange={e=>set('description',e.target.value)}/></label>
  </>}
 </div>
}

// The programme as read (Overview): the filled fields only; «Edit» in «⋯» opens the form.
const STATUS_LABELS: Record<string, [string, string]>={planned:['Προγραμματισμένο','Planned'],active:['Ενεργό','Active'],completed:['Ολοκληρωμένο','Completed'],cancelled:['Ακυρώθηκε','Cancelled']}
export function TrainingProgramDetails({value,language='el'}: {value: TrainingProgramDraft|null|undefined,language?: string}){
 const en=language==='en',v=normalizeTrainingProgramDraft(value)
 const day=(iso: unknown)=>iso?new Intl.DateTimeFormat(en?'en-GB':'el-GR').format(new Date(`${String(iso).slice(0,10)}T12:00:00`)):''
 const present=(x: unknown)=>x!==''&&x!=null
 return <DetailFields fields={[
  {label:en?'Category':'Κατηγορία',value:trainingCategoryLabel(v.category,language)},
  {label:en?'Status':'Κατάσταση',value:STATUS_LABELS[v.status as string]?.[en?1:0]||v.status},
  {label:en?'Method':'Τρόπος',value:trainingMethodLabel(v.method,language)},
  {label:en?'Training type':'Είδος εκπαίδευσης',value:v.deliveryKind?trainingDeliveryKindLabel(v.deliveryKind,language):'',hidden:!v.deliveryKind},
  {label:en?'Organizer / owner':'Υπεύθυνος / διοργανωτής',value:v.owner},
  {label:en?'Instructor':'Εκπαιδευτής',value:v.trainer},
  {label:en?'Audience':'Κοινό',value:v.audience},
  {label:en?'Period':'Περίοδος',value:v.startDate?`${day(v.startDate)} – ${day(v.dueDate)}`:`${en?'by':'έως'} ${day(v.dueDate)}`},
  {label:en?'Start time':'Ώρα έναρξης',value:v.startTime,hidden:!v.startTime},
  {label:en?'Duration':'Διάρκεια',value:`${v.durationHours} ${en?'h':'ώρες'}`,hidden:!present(v.durationHours)},
  {label:en?'Location':'Τόπος',value:v.location,hidden:!v.location},
  {label:en?'Cost':'Κόστος',value:`${v.cost} €`,hidden:!present(v.cost)},
  {label:en?'Competency validity':'Ισχύς επάρκειας',value:`${v.validMonths} ${en?'months':'μήνες'}`,hidden:!present(v.validMonths)},
  {label:en?'Knowledge assessment':'Αξιολόγηση γνώσεων',value:v.requiresAssessment?(en?`Yes · pass ≥ ${v.passScore}%`:`Ναι · επιτυχία ≥ ${v.passScore}%`):(en?'No':'Όχι')},
  {label:en?'Purpose / description':'Σκοπός / περιγραφή',value:v.description,hidden:!v.description},
 ]}/>
}
