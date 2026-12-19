// Demo dates are written relative to now, so they never need the Demo clock.
import { emptyInPreview } from '../../core/preview/emptyPreview'
import { seededRandom } from '../../core/data/demoSeed'
import { nextDueAfterExecution,periodBounds,zonedInstant,zonedParts } from './controlDueRules'
import type { ControlAssignmentRow, ControlDefinitionRow, ControlDraftRow, ControlExecutionRow } from './controlTypes'
const iso=(offsetHours:number)=>{
 const d=new Date()
 d.setTime(d.getTime()+offsetHours*60*60*1000)
 return d.toISOString()
}

// A Demo entry `day` days back at a wall-clock time in Athens (minutes after midnight), so it falls in the check's
// window (owner, 11/12/2026: the Demo's on-time adherence shows realistic figures, mostly on time).
const localToday=zonedParts(new Date())
const atLocal=(day:number,minutes:number)=>zonedInstant(localToday.year,localToday.month,localToday.day-day,minutes).toISOString()
// Minutes around a set time: inside its window (1 hour before to 1 hour after), or, for a late entry, past it.
const onTimeJitter=(rand:()=>number)=>Math.round(rand()*80)-40
const LATE_MINUTES=75

// The surgical ward's latest fridge reading: today's, once its time has passed (else yesterday's).
const surgeryLatest=Date.now()>=new Date(atLocal(0,9*60+25)).getTime()?atLocal(0,9*60+25):atLocal(1,9*60+25)
const surgeryHistoryFrom=surgeryLatest===atLocal(0,9*60+25)?1:2

const departmentRow=(name:string)=>({id:name,name})

const definition1={
 id:'ctrl-def-fridge',
 organization_id:'demo-hospital',
 code:'CTRL-0001',
 title:'Έλεγχος θερμοκρασίας ψυγείου φαρμάκων',
 category:'Θερμοκρασίες',
 description:'Καταγραφή θερμοκρασίας ψυγείου φαρμάκων στην αρχή κάθε βάρδιας.',descriptionEn:'Record the medication fridge temperature at the start of every shift.',
 owner_id:null,
 response_config:{mode:'numeric',unit:'°C',min:2,max:8,label:'Θερμοκρασία',criticality:'high',requiresEvidence:true,deviationActions:'1. Μεταφορά φαρμάκων και εμβολίων στο εφεδρικό ψυγείο.\n2. Ενημέρωση φαρμακείου και προϊσταμένου βάρδιας.\n3. Νέα μέτρηση σε 30 λεπτά και καταγραφή συμβάντος.',deviationActionsEn:'1. Move medicines and vaccines to the backup fridge.\n2. Inform the pharmacy and the shift manager.\n3. Measure again in 30 minutes and record an incident.',__meta:{titleEn:'Pharmacy fridge temperature check',ownerLabel:'Υπεύθυνος βάρδιας',equipment:'Ψυγείο φαρμάκων',location:'Σταθμός νοσηλευτών',createdByScope:'infection_control',createdForDepartment:null,createdByName:'',updatedByName:''}},
 frequency_config:{kind:'daily',timesPerDay:1,times:['09:00'],interval:1},
 status:'active',
 created_by:'',
 updated_by:'',
 created_at:iso(-24*30),
 updated_at:iso(-24*10),
}

const definition2={
 id:'ctrl-def-disinfect',
 organization_id:'demo-hospital',
 code:'CTRL-0002',
 title:'Έλεγχος συμμόρφωσης απολύμανσης επιφανειών',
 category:'Καθαριότητα / Απολύμανση',
 description:'Οπτικός έλεγχος συμμόρφωσης απολύμανσης επιφανειών υψηλής επαφής.',descriptionEn:'Visual check of disinfection compliance on high-touch surfaces.',
 owner_id:null,
 response_config:{mode:'choice',options:['Συμμορφώνεται','Μη συμμόρφωση'],label:'Κατάσταση',__meta:{titleEn:'Surface disinfection compliance check',ownerLabel:'Προϊστάμενος τμήματος',createdByScope:'infection_control',createdForDepartment:null,createdByName:'',updatedByName:''}},
 frequency_config:{kind:'weekly',interval:1,timesPerDay:1,times:['09:00']},
 status:'active',
 created_by:'',
 updated_by:'',
 created_at:iso(-24*20),
 updated_at:iso(-24*6),
}

// The ten items the demo expiry check goes through, with expiry dates around
// today so the list shows items that expire soon and a couple already expired.
function demoExpiryCatalogue(){
 const on=(days:number)=>{const d=new Date();d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
 return ([['Adrenaline 1mg/ml',10,'ampoule',-6,''],['Atropine 0.5mg/ml',6,'ampoule',12,''],['Amiodarone 150mg/3ml',4,'ampoule',75,''],['Φυσιολογικός ορός 0,9% 500ml',24,'bottle',160,''],['Ηπαρίνη 5.000 IU/ml',8,'vial',25,'Στο ψυγείο'],['Midazolam 5mg/ml',5,'ampoule',-2,'Ελεγχόμενο'],['Παρακεταμόλη 500mg',40,'tablet',210,''],['Σύριγγες 10ml',120,'piece',400,''],['Χλωρεξιδίνη 2% διάλυμα',12,'flacon',48,''],['Naloxone 0.4mg/ml',3,'ampoule',19,'Τροχήλατο ανάνηψης']] as [string,number,string,number,string][])
  .map(([item,quantity,form,days,note],index)=>({id:`cat-demo-${index+1}`,item,quantity:String(quantity),form,expiry:on(days),note,departments:[],category:form==='piece'?'supply':'medicine'}))
}
const definition3={...definition2,id:'ctrl-def-expiry',code:'CTRL-0003',title:'Έλεγχος λήξεων φαρμάκων και υλικών',category:'Λήξεις',description:'Περιοδικός έλεγχος λήξεων φαρμάκων και αναλωσίμων.',descriptionEn:'Periodic check of medicine and supply expiry dates.',response_config:{mode:'list',template:'medication_expiry',label:'Ευρήματα',expiryBeforeDays:30,expiryAfterDays:7,expiryCatalogue:demoExpiryCatalogue(),deviationActions:'Απομάκρυνση του ληγμένου ή κοντόληκτου από το ράφι, επικοινωνία με το Φαρμακείο για αντικατάσταση και αίτημα «Προς έγκριση» από την καρτέλα «Υλικά & λήξεις».',deviationActionsEn:'Remove the expired or near-expiry item from the shelf, contact the Pharmacy for a replacement and send a «For approval» request from the «Items & expiry» tab.',__meta:{titleEn:'Medication and supply expiry check',ownerLabel:'Προϊστάμενος τμήματος',createdByScope:'infection_control'}},frequency_config:{kind:'monthly',interval:1,timesPerDay:1,times:['10:00']}}
// A weekly checklist audit: every item is answered Yes / No / N/A and the
// entry carries its compliance.
const AUDIT_ITEMS=[
 ['Διαθέσιμο αλκοολούχο αντισηπτικό στο σημείο φροντίδας','Alcohol-based hand rub at the point of care'],
 ['Καθαρές επιφάνειες υψηλής επαφής (κομοδίνο, κλίνη, πόμολα)','High-touch surfaces clean (bedside table, bed rail, handles)'],
 ['Σωστός διαχωρισμός αποβλήτων και αιχμηρών','Waste and sharps segregated correctly'],
 ['Περιέκτες αιχμηρών κάτω από τα 3/4','Sharps containers below the 3/4 line'],
 ['Σήμανση απομόνωσης όπου χρειάζεται','Isolation signage where needed'],
 ['Διαθέσιμα ΜΑΠ (γάντια, ποδιές, μάσκες)','PPE available (gloves, aprons, masks)'],
 ['Καθαρά και καλυμμένα αποθηκευμένα υλικά','Stored supplies clean and covered'],
 ['Ενημερωμένο φύλλο καθαριότητας θαλάμου','Room cleaning log up to date'],
]
const definition4={...definition2,created_at:iso(-24*58),id:'ctrl-def-audit',code:'CTRL-0004',title:'Εβδομαδιαία επιθεώρηση θαλάμων',category:'Επιθεώρηση με λίστα ελέγχου',description:'Επιθεώρηση θαλάμων με τη λίστα ελέγχου υγιεινής και καθαριότητας. Σε κάθε «Όχι» σημειώστε τι βρέθηκε.',descriptionEn:'Ward inspection with the hygiene and cleaning checklist. For every “No”, note what was found.',response_config:{mode:'checklist',label:'Λίστα ελέγχου',criticality:'medium',checklist:AUDIT_ITEMS.map(([el,en],index)=>({id:`audit-${index+1}`,el,en,required:true})),deviationActions:'Άμεση διόρθωση όπου είναι δυνατό και ενημέρωση της Προϊσταμένης τμήματος.',deviationActionsEn:'Correct on the spot where possible and inform the Head of Department.',__meta:{titleEn:'Weekly ward audit',ownerLabel:'Νοσηλευτής/τρια Επιτήρησης Λοιμώξεων (ΝΕΛ)',ownerPerson:{employeeId:'demo-nel',name:'Παπαδοπούλου Ελένη',nameEn:'Eleni Papadopoulou',userId:null},location:'Θάλαμος',createdByScope:'infection_control'}},frequency_config:{kind:'weekly',interval:1,timesPerDay:1,times:['10:00']}}
// Four times a day: the ICU has done today's four, the internal ward three, so
// the list shows «4/4 σήμερα» / «3/4 σήμερα» and the entry screen the guard.
const definition5={...definition1,id:'ctrl-def-hand-rub',code:'CTRL-0005',title:'Έλεγχος διαθεσιμότητας αλκοολούχου αντισηπτικού',category:'Υγιεινή χεριών',description:'Έλεγχος ότι κάθε σημείο φροντίδας έχει αντισηπτικό σε επάρκεια, σε κάθε βάρδια.',descriptionEn:'Check that every point of care has enough hand rub, on every shift.',response_config:{mode:'choice',options:['Συμμορφώνεται','Μη συμμόρφωση'],label:'Κατάσταση',criticality:'medium',__meta:{titleEn:'Alcohol hand rub availability check',ownerLabel:'Προϊστάμενος τμήματος',createdByScope:'infection_control',createdForDepartment:null,createdByName:'',updatedByName:''}},frequency_config:{kind:'daily',timesPerDay:4,times:['07:00','11:00','15:00','19:00'],interval:1},created_at:iso(-24*41)}
// The monthly culture sampling programme: it is not part of the Controls, its annual plan is in the environmental surveillance.
const definition6={...definition2,id:'ctrl-def-cultures',code:'CTRL-0006',title:'Καλλιέργειες επιφανειών',category:'Περιβαλλοντικός μικροβιολογικός έλεγχος',description:'Μηνιαία δειγματοληψία επιφανειών για καλλιέργεια.',descriptionEn:'Monthly surface sampling for culture.',response_config:{...definition2.response_config,__meta:{...definition2.response_config.__meta,titleEn:'Surface cultures'}},frequency_config:{kind:'monthly',interval:1,timesPerDay:1,times:['10:00']}}
export const controlDefinitionRows:ControlDefinitionRow[]=[definition1,definition2,definition3,definition4,definition5,definition6]

const assignment1={
 id:'ctrl-asg-fridge-icu',
 control_id:definition1.id,
 organization_id:'demo-hospital',
 department_id:'ΜΕΘ',
 department:departmentRow('ΜΕΘ'),
 status:'scheduled',
 last_completed_at:iso(-24-3),
 next_due_at:iso(-3),
}

const assignment2={
 id:'ctrl-asg-fridge-surgery',
 control_id:definition1.id,
 organization_id:'demo-hospital',
 department_id:'Χειρουργική',
 department:departmentRow('Χειρουργική'),
 status:'scheduled',
 last_completed_at:iso(-9),
 next_due_at:iso(6),
}

const assignment3={
 id:'ctrl-asg-disinfect-surgery',
 control_id:definition2.id,
 organization_id:'demo-hospital',
 department_id:'Χειρουργική',
 department:departmentRow('Χειρουργική'),
 status:'scheduled',
 last_completed_at:iso(-24*3),
 next_due_at:iso(24*4),
}

const assignment4={id:'ctrl-asg-expiry-internal',control_id:definition3.id,organization_id:'demo-hospital',department_id:'Παθολογική',department:departmentRow('Παθολογική'),status:'scheduled',last_completed_at:iso(-24*25),next_due_at:iso(24*5)}
const assignment5={id:'ctrl-asg-disinfect-ed',control_id:definition2.id,organization_id:'demo-hospital',department_id:'ΤΕΠ',department:departmentRow('ΤΕΠ'),status:'scheduled',last_completed_at:iso(-24*9),next_due_at:iso(-24*2)}
const assignment6={id:'ctrl-asg-audit-icu',control_id:definition4.id,organization_id:'demo-hospital',department_id:'ΜΕΘ',department:departmentRow('ΜΕΘ'),status:'scheduled',last_completed_at:iso(-24*6-2),next_due_at:iso(-2)}
const assignment7={id:'ctrl-asg-audit-internal',control_id:definition4.id,organization_id:'demo-hospital',department_id:'Παθολογική',department:departmentRow('Παθολογική'),status:'scheduled',last_completed_at:iso(-24*3),next_due_at:iso(24*4)}
export const controlAssignmentRows:ControlAssignmentRow[]=[assignment1,assignment2,assignment3,assignment4,assignment5,assignment6,assignment7]

export const controlExecutionRows:ControlExecutionRow[]=[
 {
  id:'ctrl-exec-fridge-icu-1',
  assignment_id:assignment1.id,
  control_id:definition1.id,
  organization_id:'demo-hospital',
  department_id:'ΜΕΘ',
  status:'completed',
  value_text:'4.2',
  response_data:{structuredData:null,actorName:'Ελένη Παπαδοπούλου',actorEmail:'infection@demo.hospital',previousLastCompletedAt:iso(-48-3),previousNextDueAt:iso(-24-3)},
  notes:'',
  has_finding:false,
  performed_at:atLocal(1,9*60+12),
  performed_by:'',
  edited_at:null,
  edited_by:null,
  cancelled_at:null,
  cancelled_by:null,
  cancellation_reason:'',
 },
 {
  id:'ctrl-exec-fridge-icu-2',
  assignment_id:assignment1.id,
  control_id:definition1.id,
  organization_id:'demo-hospital',
  department_id:'ΜΕΘ',
  status:'completed',
  value_text:'9.1',
  response_data:{structuredData:null,actorName:'Ελένη Παπαδοπούλου',actorEmail:'infection@demo.hospital',previousLastCompletedAt:iso(-72-3),previousNextDueAt:iso(-48-3)},
  notes:'Υπέρβαση ανώτατου ορίου, ενημερώθηκε ο τεχνικός.',
  has_finding:true,
  performed_at:atLocal(2,9*60-18),
  performed_by:'',
  edited_at:null,
  edited_by:null,
  cancelled_at:null,
  cancelled_by:null,
  cancellation_reason:'',
 },
 {
  id:'ctrl-exec-fridge-surgery-1',
  assignment_id:assignment2.id,
  control_id:definition1.id,
  organization_id:'demo-hospital',
  department_id:'Χειρουργική',
  status:'completed',
  value_text:'5.0',
  response_data:{structuredData:null,actorName:'Νίκος Δημητρίου',actorEmail:'laboratory@demo.hospital',previousLastCompletedAt:iso(-33),previousNextDueAt:iso(-9)},
  notes:'',
  has_finding:false,
  performed_at:surgeryLatest,
  performed_by:'',
  edited_at:null,
  edited_by:null,
  cancelled_at:null,
  cancelled_by:null,
  cancellation_reason:'',
 },
 {
  id:'ctrl-exec-disinfect-surgery-1',
  assignment_id:assignment3.id,
  control_id:definition2.id,
  organization_id:'demo-hospital',
  department_id:'Χειρουργική',
  status:'completed',
  value_text:'Συμμορφώνεται',
  response_data:{structuredData:null,actorName:'Ελένη Παπαδοπούλου',actorEmail:'infection@demo.hospital',previousLastCompletedAt:iso(-24*10),previousNextDueAt:iso(-24*3)},
  notes:'',
  has_finding:false,
  performed_at:atLocal(3,9*60+20),
  performed_by:'',
  edited_at:null,
  edited_by:null,
  cancelled_at:null,
  cancelled_by:null,
  cancellation_reason:'',
 },
]

// Demo history: a month of routine executions behind the recent ones above, around the set time (09:00), with
// a few missed and a few late slots, so programme adherence has something to show.
const historyRun=(assignment:ControlAssignmentRow,definition:ControlDefinitionRow,department:string,actorName:string,days:number[],{missed=[],late=[]}:{missed?:number[],late?:number[]}={})=>{
 const rand=seededRandom(`fridge|${assignment.id}`)
 return days.filter(day=>!missed.includes(day)).map(day=>{
  const at=atLocal(day,9*60+(late.includes(day)?LATE_MINUTES:onTimeJitter(rand)))
  return {id:`ctrl-exec-${assignment.id}-d${day}`,assignment_id:assignment.id,control_id:definition.id,organization_id:'demo-hospital',department_id:department,status:'completed',value_text:definition.response_config?.mode==='numeric'?'4.6':'',response_data:{structuredData:null,actorName,actorEmail:'',previousLastCompletedAt:null,previousNextDueAt:atLocal(day,10*60)},notes:'',has_finding:false,performed_at:at,performed_by:'',edited_at:null,edited_by:null,cancelled_at:null,cancelled_by:null,cancellation_reason:''}
 })
}
const range=(from:number,to:number)=>Array.from({length:to-from+1},(_,i)=>from+i)
controlExecutionRows.push(
 ...historyRun(assignment1,definition1,'ΜΕΘ','Ελένη Παπαδοπούλου',range(3,29),{missed:[8,17],late:[5,12,24]}),
 ...historyRun(assignment2,definition1,'Χειρουργική','Νίκος Δημητρίου',range(surgeryHistoryFrom,29),{missed:[14,26],late:[9,21]}),
 ...historyRun(assignment3,definition2,'Χειρουργική','Νίκος Δημητρίου',[10]),
)

// The weekly disinfection and monthly expiry programmes in six wards since 1 January 2025
// (the Demo shows the whole of 2025), with the occasional finding, so the Controls and
// Analysis screens show trends.
const HISTORY_DAYS=Math.ceil((Date.now()-Date.UTC(2025,0,1))/86_400_000)
const newAssignment=(id:string,definition:ControlDefinitionRow,department:string,lastDays:number,intervalDays:number)=>({id,control_id:definition.id,organization_id:'demo-hospital',department_id:department,department:departmentRow(department),status:'scheduled',last_completed_at:iso(-24*lastDays-3),next_due_at:iso(24*(intervalDays-lastDays)+6)})
const programmeAssignments:[ControlAssignmentRow,ControlDefinitionRow,string,string,number,number?][]=[
 [newAssignment('ctrl-asg-disinfect-icu',definition2,'ΜΕΘ',2,7),definition2,'ΜΕΘ','Ελένη Παπαδοπούλου',7],
 [newAssignment('ctrl-asg-disinfect-internal',definition2,'Παθολογική',4,7),definition2,'Παθολογική','Νίκος Δημητρίου',7],
 [newAssignment('ctrl-asg-disinfect-cardio',definition2,'Καρδιολογική',1,7),definition2,'Καρδιολογική','Σοφία Οικονόμου',7],
 [newAssignment('ctrl-asg-disinfect-nicu',definition2,'Νεογνολογική / ΜΕΝΝ',5,7),definition2,'Νεογνολογική / ΜΕΝΝ','Γεωργία Φωτίου',7],
 [newAssignment('ctrl-asg-expiry-icu',definition3,'ΜΕΘ',12,30),definition3,'ΜΕΘ','Ελένη Παπαδοπούλου',30],
 [newAssignment('ctrl-asg-expiry-surgery',definition3,'Χειρουργική',8,30),definition3,'Χειρουργική','Νίκος Δημητρίου',30],
 [newAssignment('ctrl-asg-expiry-ed',definition3,'ΤΕΠ',16,30),definition3,'ΤΕΠ','Ανδρέας Μάρκου',30],
 [newAssignment('ctrl-asg-expiry-cardio',definition3,'Καρδιολογική',20,30),definition3,'Καρδιολογική','Σοφία Οικονόμου',30],
 [newAssignment('ctrl-asg-expiry-nicu',definition3,'Νεογνολογική / ΜΕΝΝ',6,30),definition3,'Νεογνολογική / ΜΕΝΝ','Γεωργία Φωτίου',30],
 [newAssignment('ctrl-asg-cultures-icu',definition6,'ΜΕΘ',14,30),definition6,'ΜΕΘ','Ελένη Παπαδοπούλου',30],
 [newAssignment('ctrl-asg-cultures-surgery',definition6,'Χειρουργική',9,30),definition6,'Χειρουργική','Νίκος Δημητρίου',30],
 [newAssignment('ctrl-asg-cultures-nicu',definition6,'Νεογνολογική / ΜΕΝΝ',21,30),definition6,'Νεογνολογική / ΜΕΝΝ','Γεωργία Φωτίου',30],
]
controlAssignmentRows.push(...programmeAssignments.map(([assignment])=>assignment))
// Existing assignments get the rest of their year too.
programmeAssignments.push([assignment3,definition2,'Χειρουργική','Νίκος Δημητρίου',7,17],[assignment5,definition2,'ΤΕΠ','Ανδρέας Μάρκου',7,9],[assignment4,definition3,'Παθολογική','Νίκος Δημητρίου',30,25])
const FINDING_VALUE:Record<string,string[]>={[definition2.id]:['Μη συμμόρφωση','Υπολείμματα σε επιφάνειες υψηλής επαφής.'],[definition3.id]:['Κοντόληκτο','Κοντόληκτα υλικά αποσύρθηκαν και ενημερώθηκε το φαρμακείο.'],[definition6.id]:['Μη συμμόρφωση','Θετική καλλιέργεια επιφάνειας· επαναλήφθηκε ο καθαρισμός και η δειγματοληψία.']}
const OK_VALUE:Record<string,string>={[definition2.id]:'Συμμορφώνεται',[definition3.id]:'Χωρίς εύρημα',[definition6.id]:'Συμμορφώνεται'}
// The medicines and supplies each ward listed at its latest expiry check:
// dates relative to today, so some expire soon and a few have already expired.
const dayFromNow=(days:number)=>{const d=new Date();d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
const EXPIRY_STOCK:[string,number,string][]=[['Adrenaline 1mg/ml',10,'AD2291'],['Atropine 0.5mg/ml',6,'AT1170'],['Amiodarone 150mg/3ml',4,'AM8812'],['Φυσιολογικός ορός 0,9% 500ml',24,'NS4410'],['Ηπαρίνη 5.000 IU/ml',8,'HP3307'],['Midazolam 5mg/ml',5,'MZ6620'],['Σύριγγες 10ml',120,'SY0912'],['Ουροκαθετήρας Foley 14Fr',15,'FL1402'],['Χλωρεξιδίνη 2% διάλυμα',12,'CH2205'],['Naloxone 0.4mg/ml',3,'NX0418']]
const expiryRows=(seed:string)=>{
 const rand=seededRandom(`expiry|${seed}`)
 const offsets=[-12,-3,5,11,19,26,48,95,160,240]
 return EXPIRY_STOCK.map(([item,quantity,lot],index)=>({item,quantity:String(quantity),lot,expiry:dayFromNow(offsets[(index+Math.floor(rand()*offsets.length))%offsets.length]),finding:'',findingOther:''}))
  .slice(0,5+Math.floor(rand()*4))
}
// The set time of a check, minutes after midnight (09:00 when it has none).
const setMinutes=(definition:ControlDefinitionRow)=>{const [h,m]=String(definition.frequency_config?.times?.[0]||'09:00').split(':').map(Number);return h*60+(m||0)}
for(const [assignment,definition,department,actorName,interval,firstDay] of programmeAssignments){
 const rand=seededRandom(`controls|${assignment.id}`),clock=seededRandom(`clock|${assignment.id}`)
 const lastDay=Math.round((Date.now()-new Date(assignment.last_completed_at as string).getTime())/86_400_000)
 for(let day=firstDay??lastDay;day<=HISTORY_DAYS;day+=interval){
  const finding=rand()<(definition.id===definition3.id?0.16:0.09)
  const stock=definition.id===definition3.id&&day===(firstDay??lastDay)?{rows:expiryRows(assignment.id)}:null
  controlExecutionRows.push({id:`ctrl-exec-${assignment.id}-y${day}`,assignment_id:assignment.id,control_id:definition.id,organization_id:'demo-hospital',department_id:department,status:'completed',value_text:finding?FINDING_VALUE[definition.id][0]:OK_VALUE[definition.id],response_data:{structuredData:stock,actorName,actorEmail:'',previousLastCompletedAt:iso(-24*(day+interval)-3),previousNextDueAt:iso(-24*day-3)},notes:finding?FINDING_VALUE[definition.id][1]:'',has_finding:finding,performed_at:atLocal(day,setMinutes(definition)+onTimeJitter(clock)),performed_by:'',edited_at:null,edited_by:null,cancelled_at:null,cancelled_by:null,cancellation_reason:''})
 }
}

// The weekly ward audits since 1 January 2025: most items pass, now and then one does not.
for(const [assignment,department,actorName,lastDay] of [[assignment6,'ΜΕΘ','Ελένη Παπαδοπούλου',6],[assignment7,'Παθολογική','Νίκος Δημητρίου',3]] as [ControlAssignmentRow,string,string,number][]){
 const rand=seededRandom(`audit|${assignment.id}`),clock=seededRandom(`clock|${assignment.id}`)
 for(let week=0;lastDay+week*7<=HISTORY_DAYS;week++){
  const day=lastDay+week*7
  const rows=AUDIT_ITEMS.map(([item,itemEn],index)=>{const no=rand()<0.1;return {id:`audit-${index+1}`,item,itemEn,required:true,answer:index===4&&rand()<0.5?'na':no?'no':'yes',note:no?'Διορθώθηκε επί τόπου.':''}})
  const answered=rows.filter(r=>r.answer!=='na'),yes=answered.filter(r=>r.answer==='yes').length
  controlExecutionRows.push({id:`ctrl-exec-${assignment.id}-w${week}`,assignment_id:assignment.id,control_id:definition4.id,organization_id:'demo-hospital',department_id:department,status:'completed',value_text:`${yes}/${answered.length} συμμόρφωση (${Math.round(yes*100/answered.length)}%)`,response_data:{structuredData:{template:'checklist',rows},actorName,actorEmail:''},notes:'',has_finding:rows.some(r=>r.answer==='no'),performed_at:atLocal(day,setMinutes(definition4)+onTimeJitter(clock)),performed_by:'',edited_at:null,edited_by:null,cancelled_at:null,cancelled_by:null,cancellation_reason:''})
 }
}

// The four-a-day control (07:00, 11:00, 15:00, 19:00): 40 days of entries around the set times, now and then one
// late or the evening one missed, and today's entries for the slots already open (the internal ward one short).
{
 const SLOTS=[7*60,11*60,15*60,19*60]
 for(const [id,department,actorName,todayShort] of [['ctrl-asg-hand-rub-icu','ΜΕΘ','Ελένη Παπαδοπούλου',0],['ctrl-asg-hand-rub-internal','Παθολογική','Νίκος Δημητρίου',1]] as [string,string,string,number][]){
  const rand=seededRandom(`hand-rub|${id}`)
  const entries:string[]=[]
  for(let day=40;day>=1;day-=1)SLOTS.forEach((slot,index)=>{
   const roll=rand()
   // A missed slot is the evening one: an earlier gap would make the day's later entries count against the earlier times.
   if(index===SLOTS.length-1&&roll<0.08)return
   entries.push(atLocal(day,slot+(roll>0.95?LATE_MINUTES:onTimeJitter(rand))))
  })
  const now=Date.now(),open=SLOTS.filter(slot=>new Date(atLocal(0,slot-60)).getTime()<=now)
  open.slice(0,Math.max(0,open.length-todayShort)).forEach(slot=>entries.push(new Date(Math.min(new Date(atLocal(0,slot+onTimeJitter(rand))).getTime(),now-60_000)).toISOString()))
  entries.forEach((at,index)=>controlExecutionRows.push({id:`ctrl-exec-${id}-${index}`,assignment_id:id,control_id:definition5.id,organization_id:'demo-hospital',department_id:department,status:'completed',value_text:'Συμμορφώνεται',response_data:{structuredData:null,actorName,actorEmail:''},notes:'',has_finding:false,performed_at:at,performed_by:'',edited_at:null,edited_by:null,cancelled_at:null,cancelled_by:null,cancellation_reason:''}))
  const last=entries[entries.length-1],doneToday=entries.filter(at=>new Date(at)>=periodBounds(definition5.frequency_config,new Date()).start).length
  controlAssignmentRows.push({id,control_id:definition5.id,organization_id:'demo-hospital',department_id:department,department:departmentRow(department),status:'scheduled',last_completed_at:last,next_due_at:nextDueAfterExecution(definition5.frequency_config,new Date(last),doneToday||1)})
 }
}

const draft1={id:'ctrl-draft-expiry-1',assignment_id:assignment4.id,control_id:definition3.id,organization_id:'demo-hospital',department_id:'Παθολογική',status:'draft',value_text:'Κοντόληκτο',response_data:{structuredData:{rows:[{item:'Adrenaline 1mg/ml',quantity:'6',lot:'AD2291',expiry:'2026-10-15',finding:'Κοντόληκτο',findingOther:''}]},actorName:'Demo User'},notes:'Σε εξέλιξη ο έλεγχος ραφιού.',has_finding:true,performed_at:null}
export const controlDraftRows:ControlDraftRow[]=[draft1]


// Every demo assignment's last entry and next due date follow from its entries
// with the due rules (controlDueRules), as the database trigger keeps them.
for(const assignment of controlAssignmentRows){
 const definition=controlDefinitionRows.find(row=>row.id===assignment.control_id)
 const entries=controlExecutionRows.filter(row=>row.assignment_id===assignment.id&&row.status!=='cancelled'&&!row.is_extra&&row.performed_at).map(row=>row.performed_at).sort()
 if(!definition||!entries.length)continue
 const last=entries[entries.length-1]
 const {start,end}=periodBounds(definition.frequency_config!,new Date(last))
 assignment.last_completed_at=last
 assignment.next_due_at=nextDueAfterExecution(definition.frequency_config!,new Date(last),entries.filter(at=>new Date(at)>=start&&new Date(at)<end).length)
}
// Empty-hospital preview (?helpEmpty=1): no sample records.
emptyInPreview(controlDefinitionRows)
emptyInPreview(controlAssignmentRows)
emptyInPreview(controlExecutionRows)
emptyInPreview(controlDraftRows)
