// Excel (.csv) exports of the main registries. Each builder returns the
// headers and rows of what the list currently shows (after its filters), so
// the file matches the screen an inspector is looking at.
import { downloadXlsx } from './xlsxExport'
import { printReport } from './reportDocument'
import { hospitalToday } from '../dates/hospitalDate'
import type { XlsxSheet } from './xlsxExport'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- εγγραφές διαφόρων πινάκων, όπως τις δίνουν οι λίστες
type Row = Record<string, any>
type Label = (value: string) => string
// A list as a builder returns it: its name, the column headers and the rows.
export interface RegistryExport { name: string; headers: string[]; rows: unknown[][] }

const day=(value: string|number|Date|null|undefined,en?: boolean)=>{
 if(!value)return ''
 const date=new Date(String(value).length===10?`${value}T12:00:00`:value)
 return Number.isNaN(date.getTime())?String(value):new Intl.DateTimeFormat(en?'en-GB':'el-GR').format(date)
}
const stamp=()=>hospitalToday()

// «Excel» of a list: a real .xlsx (column widths that fit the text, a header row, filters). `sheets` gives one sheet per group.
export function exportRegistry({name,headers,rows,sheets}: Partial<RegistryExport> & { sheets?: XlsxSheet[] }){
 downloadXlsx(`${name}_${stamp()}.xlsx`,sheets||[{name:String(name||'Sheet').slice(0,31),headers,rows}])
}

export function documentsExport(families: Row[],{en,typeLabels={},statusLabels={}}: {en?: boolean,typeLabels?: Record<string,string>,statusLabels?: Record<string,string>}){
 return {
  name:en?'documents':'eggrafa',
  headers:en?['Code','Title','Type','Current version','Versions','Owner','Department / audience','Effective','Review','Status']:['Κωδικός','Τίτλος','Τύπος','Τρέχουσα έκδοση','Εκδόσεις','Υπεύθυνος','Τμήμα / κοινό','Ισχύς από','Αναθεώρηση','Κατάσταση'],
  rows:families.map(family=>{const x=family.current||{};const live=family.activePublished||x;return [family.root?.id||x.id,x.title,typeLabels[x.type]||x.type,x.version,family.versionCount||1,x.owner,x.department,day(live.effectiveDate,en),day(live.reviewDate,en),statusLabels[x.status]||x.status]}),
 }
}

export function trainingProgramsExport(programs: Row[],assignments: Row[],{en,statusLabel=value=>value,categoryLabel=value=>value}: {en?: boolean,statusLabel?: Label,categoryLabel?: Label}){
 const byProgram=new Map<unknown,Row[]>()
 for(const a of assignments){const list=byProgram.get(a.programId)||[];list.push(a);byProgram.set(a.programId,list)}
 return {
  name:en?'training-programmes':'programmata-ekpaideusis',
  headers:en?['Code','Programme','Category','Organiser','Trainer','Audience','Start','Due','Hours','Location','Valid (months)','Assessment','Pass score','Participants','Completed','Overdue','Completion %','Status']:['Κωδικός','Πρόγραμμα','Κατηγορία','Διοργανωτής','Εκπαιδευτής','Κοινό','Έναρξη','Προθεσμία','Ώρες','Τόπος','Ισχύς (μήνες)','Αξιολόγηση','Βάση','Συμμετέχοντες','Ολοκλήρωσαν','Εκπρόθεσμοι','Ολοκλήρωση %','Κατάσταση'],
  rows:programs.map(p=>{const list=byProgram.get(p.id)||[];const done=list.filter(a=>a.computedStatus==='completed').length;const late=list.filter(a=>a.computedStatus==='overdue').length;return [p.id,p.title,p.category?categoryLabel(p.category):'',p.owner||'',p.trainer||'',p.audience,day(p.startDate,en),day(p.dueDate,en),p.durationHours??'',p.location||'',p.validMonths??'',p.requiresAssessment?(en?'Yes':'Ναι'):(en?'No':'Όχι'),p.requiresAssessment?(p.passScore??''):'',list.length,done,late,list.length?Math.round(done/list.length*100):'',statusLabel(p.status)]}),
 }
}

export function trainingParticipationExport(assignments: Row[],programs: Row[],certificates: Row[],{en,statusLabel=value=>value}: {en?: boolean,statusLabel?: Label}){
 const programById=new Map<unknown,Row>(programs.map(p=>[p.id,p]))
 const certificateByAssignment=new Map<unknown,Row>(certificates.map(c=>[c.assignmentId,c]))
 return {
  name:en?'training-participation':'symmetoxes-ekpaideusis',
  headers:en?['Programme code','Programme','Person','Department','Email','Assigned','Due','Attendance','Completed','Score %','Status','Certificate','Valid until']:['Κωδικός προγράμματος','Πρόγραμμα','Άτομο','Τμήμα','Email','Ανάθεση','Προθεσμία','Παρουσία','Ολοκλήρωση','Βαθμός %','Κατάσταση','Πιστοποιητικό','Ισχύει έως'],
  rows:assignments.map(a=>{const p=programById.get(a.programId)||{};const c=certificateByAssignment.get(a.id)||{};return [a.programId,p.title||'',a.employeeName,a.department,a.email,day(a.assignedDate,en),day(a.dueDate,en),a.attendanceResponse==='confirmed'||a.attendance===true?(en?'Confirmed':'Επιβεβαιώθηκε'):(en?'Pending':'Εκκρεμεί'),day(a.completedDate||a.completionConfirmedAt,en),a.score??'',statusLabel(a.computedStatus||a.status),c.id||'',day(c.validUntil,en)]}),
 }
}

export function controlsExport(rows: {item: Row,departments: string[]}[],{en,frequencyLabel=()=>'' ,stateLabel=value=>value,nextDue=(item,department)=>item.assignments?.[department]?.nextDueAt,criticality=()=>'',criticalityLabel=value=>value}: {en?: boolean,frequencyLabel?: Label,stateLabel?: (assignment: Row,item: Row,department: string)=>unknown,nextDue?: (item: Row,department: string)=>unknown,criticality?: (item: Row)=>string,criticalityLabel?: Label}){
 const lines: unknown[][]=[]
 for(const {item,departments} of rows){
  for(const department of departments){
   const assignment=item.assignments?.[department]||{}
   // Counted in the database (control_assignment_summary, voided entries left out).
   const summary=assignment.summary||{}
   lines.push([item.id,item.title,item.category,department,frequencyLabel(assignment.frequency||item.frequency),criticalityLabel(criticality(item)),item.owner,summary.executions||0,summary.findings||0,day(assignment.lastCompletedAt,en),day(nextDue(item,department) as string,en),stateLabel(assignment,item,department)])
  }
 }
 return {
  name:en?'controls-programme':'programma-elegxon',
  headers:en?['Code','Check','Category','Department','Frequency','Criticality','Responsible','Entries','With finding','Last done','Next due','Status']:['Κωδικός','Έλεγχος','Κατηγορία','Τμήμα','Συχνότητα','Κρισιμότητα','Υπεύθυνος','Καταχωρίσεις','Με εύρημα','Τελευταία','Επόμενη','Κατάσταση'],
  rows:lines,
 }
}

export function qualityExport(section: string,rows: Row[],{en,t=value=>value}: {en?: boolean,t?: Label}){
 const owner=(r: Row)=>(r.owners?.length?r.owners:[r.owner].filter(Boolean)).join(', ')
 // A bare number is the FileMaker record number of an imported record: kept in the data, not printed.
 const shownSource=(id: unknown)=>/^\d+$/.test(String(id??'').trim())?'':(id||'')
 const title=(r: Row)=>(en?r.titleEn:r.title)||r.title
 const department=(r: Row)=>(en?r.departmentEn:r.department)||r.department
 const common=[en?'Code':'Κωδικός',en?'Title':'Τίτλος',en?'Department':'Τμήμα']
 if(section==='capas'){
  return {name:en?'capa':'capa',headers:[...common,en?'Type':'Τύπος',en?'Priority':'Προτεραιότητα',en?'Owner':'Υπεύθυνος',en?'Due':'Προθεσμία',en?'Steps done':'Βήματα',en?'Source':'Πηγή',en?'Effectiveness review':'Έλεγχος αποτελεσματικότητας',en?'Effectiveness':'Αποτελεσματικότητα',en?'Status':'Κατάσταση'],
   rows:rows.map(r=>{const steps=r.subActions||[];return [r.displayId||r.id,title(r),department(r),t(r.actionType),t(r.priority),owner(r),day(r.dueDate,en),steps.length?`${steps.filter((s: Row)=>s.done).length}/${steps.length}`:'',shownSource(r.sourceId),day(r.effectivenessDue,en),t(r.effectivenessStatus),t(r.status)]})}
 }
 if(section==='incidents'){
  return {name:en?'incidents':'symvanta',headers:[...common,en?'Date':'Ημερομηνία',en?'Type':'Τύπος',en?'Severity':'Σοβαρότητα',en?'Reached patient':'Έφτασε στον ασθενή',en?'Harm':'Βλάβη',en?'Owner':'Υπεύθυνος',en?'Status':'Κατάσταση'],
   rows:rows.map(r=>[r.displayId||r.id,title(r),department(r),day(r.date,en),r.incidentClass||'',t(r.severity),r.reachedPatient?(en?'Yes':'Ναι'):(en?'No':'Όχι'),r.harmOccurred?(en?'Yes':'Ναι'):(en?'No':'Όχι'),owner(r),t(r.status)])}
 }
 if(section==='findings'){
  return {name:en?'findings':'evrimata',headers:[...common,en?'Date':'Ημερομηνία',en?'Severity':'Σοβαρότητα',en?'Source':'Πηγή',en?'Owner':'Υπεύθυνος',en?'Status':'Κατάσταση'],
   rows:rows.map(r=>[r.displayId||r.id,title(r),department(r),day(r.date,en),t(r.severity),[t(r.source),shownSource(r.sourceId)].filter(Boolean).join(' · '),owner(r),t(r.status)])}
 }
 return {name:en?'audits':'epitheoriseis',headers:[en?'Code':'Κωδικός',en?'Title':'Τίτλος',en?'Type':'Τύπος',en?'Planned':'Προγραμματισμένη',en?'Completed':'Ολοκληρώθηκε',en?'Lead auditor':'Επικεφαλής ελεγκτής',en?'Status':'Κατάσταση'],
  rows:rows.map(r=>[r.displayId||r.id,title(r),t(r.auditType),day(r.plannedDate,en),day(r.completedDate,en),r.leadAuditor||'',t(r.status)])}
}

// The Excel (.csv) file of what the open tab lists, after its search and filters.
export function surveillanceListExport(mode: string, rows: Row[], { language, t, fmt, organism, resistance, screening }: { language?: string, t: Label, fmt: (value: unknown) => string, organism: (row: Row) => unknown, resistance: (row: Row) => unknown, screening: Label }) {
  const en = language === 'en'
  const pick = (el: unknown, enValue: unknown) => (en ? enValue || el : el)
  if (mode === 'employees')
    return {
      name: en ? 'employee-screenings' : 'elegxoi-ergazomenon',
      headers: en ? ['Employee', 'Code', 'Department', 'Started', 'Screening', 'Result', 'Status'] : ['Εργαζόμενος', 'Κωδικός', 'Τμήμα', 'Έναρξη', 'Έλεγχος', 'Αποτέλεσμα', 'Κατάσταση'],
      rows: rows.map(x => [pick(x.employeeName, x.employeeNameEn), x.employeeId || '', pick(x.department, x.departmentEn), fmt(x.startedAt), (x.screeningTypes || []).map(screening).join(', '), t(x.resultStatus || 'pending'), t(x.status)]),
    }
  if (mode === 'environmental')
    return {
      name: en ? 'environmental-sampling' : 'perivallontiki-epitirisi',
      headers: en ? ['Code', 'Type', 'Department', 'Sampling point', 'Date', 'Batch', 'Result', 'CFU', 'Status'] : ['Κωδικός', 'Τύπος', 'Τμήμα', 'Σημείο δειγματοληψίας', 'Ημερομηνία', 'Παρτίδα', 'Αποτέλεσμα', 'CFU', 'Κατάσταση'],
      rows: rows.map(x => [x.code || x.id, x.type || '', x.department || '', [x.location, x.point].filter(Boolean).join(' · '), fmt(x.collectedAt || x.requestedAt), x.environmentalBatchId || '', x.result ? t(x.result) : '', x.microbiologyResults?.[0]?.cfuCount ?? '', t(x.status)]),
    }
  return {
    name: en ? 'surveillance-episodes' : 'epeisodia-epitirisis',
    headers: en ? ['Patient', 'Patient code', 'Department', 'Started', 'Organism', 'Resistance', 'Status', 'Next review'] : ['Ασθενής', 'Κωδικός ασθενούς', 'Τμήμα', 'Έναρξη', 'Μικροοργανισμός', 'Αντοχή', 'Κατάσταση', 'Επόμενη επανεκτίμηση'],
    rows: rows.map(x => [pick(x.patient, x.patientEn), x.patientId || '', pick(x.department, x.departmentEn), fmt(x.startedAt), organism(x), resistance(x), t(x.status), x.status === 'active' ? fmt(x.groupReviewDue ?? x.reviewDue) : '']),
  }
}

// The Excel (.csv) file of the registry as filtered on screen.
export function patientsListExport(rows: Row[],{language,t,fmt}: {language?: string,t: Label,fmt: (value: unknown)=>string}){
  const en=language==='en'
  return {
    name:en?'patients':'asthenis',
    headers:en?['Patient','Patient code','Record number','Department','Admission','Status']:['Ασθενής','Κωδικός ασθενούς','Αριθμός φακέλου','Τμήμα','Εισαγωγή','Κατάσταση'],
    rows:rows.map(p=>[en?(p.nameEn||p.name):p.name,p.id,p.hospitalRecordNumber||'',en?p.departmentEn:p.department,fmt(p.admissionDate),t(p.status)]),
  }
}

// The same list as the spreadsheet, on the shared document layout (landscape), to
// print or keep as PDF: so «Export» offers print and Excel on every list.
// Returns false when the browser blocked the window.
export function printRegistry({name,headers,rows}: RegistryExport,{language='el',kind='',title='',pdf=false}={}){
 return printReport({language,orientation:'landscape',kind,title,metaColumns:1,meta:[[language==='en'?'Records':'Εγγραφές',String(rows.length)]],sections:[{title,table:{columns:headers,rows:rows.map(row=>row.map(cell=>cell==null?'':String(cell))),empty:language==='en'?'No records.':'Δεν υπάρχουν εγγραφές.'}}],filename:name},{pdf})
}

// «Export» of a list (owner, 2/11/2026): print and PDF on the shared landscape document and Excel, all from the one
// description the list builds on click (what it shows now, after its filters). Spread it into an ExportMenu:
// <ExportMenu {...registryMenu(() => patientsListExport(...), { language, kind, title, onBlocked })} />
export function registryMenu(build: () => RegistryExport,{language='el',kind='',title='',onBlocked}: {language?: string,kind?: string,title?: string,onBlocked?: () => void}={}){
 const print=(pdf: boolean)=>()=>{if(!printRegistry(build(),{language,kind,title:title||kind,pdf}))onBlocked?.()}
 return {onPrint:print(false),onPdf:print(true),onExcel:()=>exportRegistry(build())}
}

// The same for a menu of several lists: the print and Excel items of one list, to spread into ExportMenu `items`.
export function registryItems(id: string,label: string,build: () => RegistryExport,{language='el',kind='',title='',onBlocked,disabled=false}: {language?: string,kind?: string,title?: string,onBlocked?: () => void,disabled?: boolean}={}){
 const en=language==='en',menu=registryMenu(build,{language,kind,title:title||label,onBlocked})
 return [
  {id:`${id}-print`,kind:'print',label:`${en?'Print':'Εκτύπωση'}: ${label}`,disabled,onClick:menu.onPrint},
  {id:`${id}-excel`,kind:'excel',label:`Excel: ${label}`,disabled,onClick:menu.onExcel},
 ]
}
