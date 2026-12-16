import { previewFile } from '../../design-system/printPreview'
import './trainingMyView.css'
import './trainingProgramView.css'
import { useEffect,useMemo,useRef,useState } from 'react'
import { BookOpenCheck,ExternalLink,FileText,FileX,History,Link2,Paperclip,Pencil,Upload,UserPlus,X,XCircle } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { Page } from '../../design-system/Page'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { RecordDetailsGrid } from '../../design-system/RecordDetailsGrid'
import { RegistryTable } from '../../design-system/RegistryTable'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { Button } from '../../design-system/Button'
import { IconButton } from '../../design-system/IconButton'
import { AttachmentField } from '../../design-system/AttachmentField'
import { Meter } from '../../design-system/MiniCharts'
import { useTenant } from '../../core/tenant/TenantContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { formatDay } from '../../core/i18n/formatDay'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { getAttachmentUrl,loadAttachments,uploadAttachment } from '../../core/attachments/attachmentService'
import { fileTooLargeErrorMessage,isFileTooLargeError,prepareUploadFile } from '../../core/attachments/uploadLimits'
import { useCalendarScope } from '../calendar/useCalendarScope'
import { loadTrainingParticipationAsync,loadTrainingRequestsAsync } from './trainingRequestService'
import { trainingCategoryLabel,trainingDeliveryKindLabel,trainingMethodLabel } from './TrainingProgramForm'
import { TrainingStatusBadge as Badge } from './TrainingStatusBadge'
import { TrainingParticipantsDialog } from './TrainingParticipantsDialog'
import { TrainingDepartmentForm } from './TrainingDepartmentForm'
import { useTrainingOwnActions } from './useTrainingOwnActions'
import { canSeeDepartmentNames,latestOwnRequest,ownTrainingRows,participationFromAssignments,programParticipation,programState,type TrainingDepartment,type TrainingParticipation,type TrainingParticipationRequest,type TrainingProgramRow } from './trainingMyView'
import { amendmentReasonValid,canManageDepartmentProgram,departmentAssignments,departmentEmployees,departmentParticipants,departmentProgramLocked,findOwnDepartments,ownDepartmentKeys,participantsChangeMessage,programDepartmentAmong,programOrganizerDepartmentId,workplaceDepartmentNames } from './trainingDepartmentPrograms'
import { materialHasOwnFile,materialUploadName,missingMaterials } from './trainingMaterialFiles'
import { amendDepartmentTrainingFilesAsync,cancelDepartmentTrainingAsync,demoProgramFiles,saveDemoProgramFiles,setDepartmentTrainingParticipantsAsync } from './trainingDepartmentService'
import { amendmentKindLabel,amendmentSummary,loadTrainingAmendmentsAsync } from './trainingAmendments'
import { isMaterialLink,removeMaterialLinkAsync,saveMaterialLinkAsync } from './trainingMaterialLinks'
import { AddMaterialLinkButton,MaterialLinkItem,TrainingMaterialLinkDialog } from './TrainingMaterialLinks'
import type { TrainingState } from './trainingData'
import { NO_REQUEST_ROLES } from './trainingDepartmentPrograms'
import type { TrainingAmendment, TrainingEmployee, TrainingMaterial, TrainingProgram } from './trainingTypes'

// The programme's read-only page (owner, 21/11/2026) for everyone who does not manage training: /training/<programKey>
// from any line of «Εκπαίδευση» (TrainingMyView), of any department. The details, the description and the material
// (owner 11/12/2026: everyone opens and downloads every file, «Άνοιγμα»), «Η συμμετοχή μου» (the same buttons as the
// list: useTrainingOwnActions) and «Συμμετοχή τμήματος»: numbers for everyone, the names (status, deadline) only for
// the department heads and the Division Director of the department (canSeeDepartmentNames; the database gives them
// their department's assignments).
// A department head (the Department Manager, the Laboratory head) also edits, chooses the participants of, adds
// material to and cancels a training of one of the own departments (canManageDepartmentProgram, «⋯» on the record
// card); another department's training only reads. A completed or cancelled training changes only with «Αιτιολογία
// τροποποίησης» (the reason is asked first; «Ιστορικό τροποποιήσεων» lists every amendment). The training office keeps
// its own record (ProgramRecord).
type DepartmentOption = { id?: string, name?: string, nameEn?: string }
interface TrainingProgramViewProps { program: TrainingProgram, state: TrainingState, language: string, isDemo: boolean, organizationId: string|null, departments?: DepartmentOption[], employees?: TrainingEmployee[], onBack?: ()=>void, onStateChange: (state: TrainingState)=>void }
const fmt=(v: unknown)=>formatDay(v)
function periodText(start: string,due: string){
 if(!start)return fmt(due)
 if(!due)return fmt(start)
 if(start.slice(0,4)!==due.slice(0,4))return `${fmt(start)} – ${fmt(due)}`
 return `${fmt(start).replace(/\/\d{4}$/,'')} – ${fmt(due)}`
}
const day=(value: unknown)=>String(value||'').slice(0,10)

export function TrainingProgramView({program,state,language,isDemo,organizationId,departments=[],employees=[],onBack,onStateChange}: TrainingProgramViewProps){
 const en=language==='en',tr=(el: string,enText: string)=>en?enText:el
 const {role,membership,workplace}=useTenant(),{notify,notifyError,confirm}=useFeedback(),location=useLocation()
 const scope=useCalendarScope(),today=hospitalToday()
 const departmentList=useMemo((): TrainingDepartment[]=>departments.filter(item=>item.name).map(item=>({id:String(item.id||item.name),name:String(item.name),nameEn:item.nameEn||''})),[departments])
 // The own departments (a hybrid member's two count); the one shown is the programme's own department, if it is one.
 const ownKeys=useMemo(()=>ownDepartmentKeys(scope,membership,workplaceDepartmentNames(workplace)),[scope,membership,workplace])
 const ownDepartments=useMemo(()=>findOwnDepartments(departmentList,ownKeys),[departmentList,ownKeys])
 const programDepartment=useMemo(()=>programDepartmentAmong(program,ownDepartments),[program,ownDepartments])
 const ownDepartment=programDepartment||ownDepartments[0]||null
 const [requests,setRequests]=useState<TrainingParticipationRequest[]>([]),[participation,setParticipation]=useState<TrainingParticipation[]|null>(null)
 useEffect(()=>{let active=true;loadTrainingRequestsAsync(organizationId).then(rows=>{if(active)setRequests(rows)}).catch(()=>{if(active)setRequests([])});return()=>{active=false}},[organizationId,state])
 useEffect(()=>{let active=true;loadTrainingParticipationAsync(isDemo?null:organizationId).then(rows=>{if(active)setParticipation(rows)}).catch(()=>{/* the numbers stay «—» */});return()=>{active=false}},[isDemo,organizationId,state])
 const {actionCell,meCell,requestDialog}=useTrainingOwnActions({state,language,isDemo,organizationId,setRequests,canRequest:!NO_REQUEST_ROLES.has(String(role))})
 // The user's own part, as a line of the list (trainingMeState / trainingRowAction).
 const counted=useMemo(()=>isDemo?participationFromAssignments(state):(participation||[]),[isDemo,participation,state])
 const own=useMemo(()=>ownTrainingRows(state,scope,today).find(row=>row.assignment.programId===program.id)||null,[state,scope,today,program.id])
 const row: TrainingProgramRow={id:program.id,program,title:program.title||'',trainer:program.trainer||program.owner||'',audience:program.audience||'',startDate:day(program.startDate),dueDate:day(program.dueDate),state:programState(program,today),own,participation:programParticipation(program.id,counted,ownDepartment),request:latestOwnRequest(requests,program.id,scope),ownDepartment:Boolean(programDepartment)}
 const cancelled=program.status==='cancelled'
 // The department: numbers for everyone; names only for the Department Manager and the Division Director of it.
 const namesAllowed=canSeeDepartmentNames(role,ownDepartment,ownKeys)
 const people=useMemo(()=>namesAllowed?departmentParticipants(state,program.id,ownDepartment,today):[],[namesAllowed,state,program.id,ownDepartment,today])
 const manages=canManageDepartmentProgram(role,program,ownDepartments)&&Boolean(programDepartment)
 const locked=departmentProgramLocked(program)
 const [mode,setMode]=useState<'view'|'edit'|'participants'>(()=>manages&&!locked&&location.state?.pickParticipants?'participants':'view'),[busy,setBusy]=useState(false)
 // The reason of this visit's amendment (a locked programme), and the material opened for changes after its reason.
 const [amendReason,setAmendReason]=useState(''),[filesUnlocked,setFilesUnlocked]=useState(false)
 // The uploaded files of the programme: everyone opens them (owner 11/12/2026).
 const [files,setFiles]=useState<{id: string,name: string,path: string}[]>([]),[filesLoaded,setFilesLoaded]=useState(false),[filesVersion,setFilesVersion]=useState(0)
 useEffect(()=>{let active=true;if(isDemo||!organizationId||!program.dbId){setFilesLoaded(true);return()=>{active=false}};loadAttachments(organizationId,'training_program',program.dbId).then(rows=>{if(active)setFiles(rows.map(file=>({id:file.id,name:file.name,path:file.storagePath})))}).catch(()=>{if(active)setFiles([])}).finally(()=>{if(active)setFilesLoaded(true)});return()=>{active=false}},[isDemo,organizationId,program.dbId,mode,filesUnlocked,filesVersion])
 // «Ιστορικό τροποποιήσεων»: the amendments of a completed or cancelled training, with their reasons.
 const [amendments,setAmendments]=useState<TrainingAmendment[]>([])
 useEffect(()=>{let active=true;loadTrainingAmendmentsAsync(organizationId,program,{isDemo,state}).then(rows=>{if(active)setAmendments(rows)}).catch(()=>{if(active)setAmendments([])});return()=>{active=false}},[isDemo,organizationId,program,state])
 // A material with something to open (a link, or the Demo's uploaded file: a data: URL) is listed with «Άνοιγμα»; a
 // FileMaker material without a link is either an attached file of the same name (listed once, as the file) or a file
 // that never came over.
 const listed=(program.materials||[]).filter((item: TrainingMaterial)=>materialHasOwnFile(item))
 // A listed material whose file did not come over (owner 11/12/2026): shown with «Το αρχείο δεν μεταφέρθηκε»; a
 // material with a file of the same name is that file (trainingMaterialFiles: the names match loosely).
 const missing=filesLoaded?missingMaterials(program.materials,[...files.map(file=>file.name),...listed.map(item=>item.title)]):[]
 // A material's file opens in the preview inside the app (owner, 13/12/2026).
 function openFile(path: string,name=''){
  previewFile({name:name||path.split('/').pop()||'file',load:()=>getAttachmentUrl(path)},{onError:error=>notifyError(error,'load',{operation:'training_material_open'})})
 }
 // The Demo's file (a data: URL).
 function openDataFile(url: string,name=''){
  previewFile({name:name||'file',load:()=>url},{onError:error=>notifyError(error,'load',{operation:'training_material_open'})})
 }
 // The reason of an amendment, asked before the change (at least 3 characters; kept in the programme's history).
 async function askReason(message: string){
  const answer=await confirm({title:tr('Τροποποίηση με αιτιολογία','Amend with a reason'),message,confirmLabel:tr('Συνέχεια','Continue'),input:{label:tr('Αιτιολογία τροποποίησης *','Reason for the amendment *'),required:true,maxLength:2000,placeholder:tr('π.χ. Λάθος ημερομηνία ολοκλήρωσης','e.g. Wrong completion date')}})
  if(typeof answer!=='string')return ''
  if(!amendmentReasonValid(answer)){notify(tr('Η αιτιολογία χρειάζεται τουλάχιστον 3 χαρακτήρες.','The reason needs at least 3 characters.'),'warning');return ''}
  return answer.trim()
 }
 const lockedText=program.status==='cancelled'?tr('Η εκπαίδευση έχει ακυρωθεί.','The training is cancelled.'):tr('Η εκπαίδευση έχει ολοκληρωθεί.','The training is completed.')
 async function startAmend(kind: 'edit'|'participants'|'files'){
  const why=await askReason(`${lockedText} ${kind==='participants'?tr('Κάθε αλλαγή συμμετεχόντων καταγράφεται με την αιτιολογία της.','Every change of participants is recorded with its reason.'):kind==='files'?tr('Το υλικό που θα προσθέσετε καταγράφεται με την αιτιολογία του.','The material you add is recorded with its reason.'):tr('Η αλλαγή καταγράφεται με την αιτιολογία της στο ιστορικό του προγράμματος.','The change is recorded with its reason in the programme’s history.')}`)
  if(!why)return
  setAmendReason(why)
  if(kind==='edit'){setMode('edit');return}
  if(kind==='participants'){setMode('participants');return}
  setBusy(true)
  try{const next=await amendDepartmentTrainingFilesAsync(organizationId,program,why);if(next)onStateChange(next);setFilesUnlocked(true);notify(tr('Η αιτιολογία καταγράφηκε· προσθέστε το υλικό.','The reason was recorded; add the material.'),'success')}
  catch(error){notifyError(error,'save',{operation:'training_department_files'})}
  finally{setBusy(false)}
 }
 // «Ανέβασμα» next to a material without its file: the file takes the material's title, so it counts as present. A
 // completed or cancelled training asks the reason first («Υλικό με αιτιολογία»).
 const uploadInput=useRef<HTMLInputElement|null>(null),[uploadFor,setUploadFor]=useState<TrainingMaterial|null>(null),[uploads,setUploads]=useState(0)
 function chooseMissingFile(item: TrainingMaterial){
  if(locked&&!filesUnlocked){void startAmend('files');return}
  setUploadFor(item);uploadInput.current?.click()
 }
 async function uploadMissing(file: File|undefined){
  const item=uploadFor;setUploadFor(null)
  if(uploadInput.current)uploadInput.current.value=''
  if(!file||!item||busy)return
  const named=new File([file],materialUploadName(item.title,file.name),{type:file.type})
  setBusy(true)
  try{
   if(isDemo){
    // The same photo compression and 50 MB limit as an upload (uploadLimits; the message comes from notifyError).
    const ready=await prepareUploadFile(named)
    const dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(ready)})
    onStateChange(saveDemoProgramFiles(program.id,[...demoProgramFiles(program),{id:`MAT-UP-${Date.now()}`,name:ready.name,type:ready.type,dataUrl,category:'other'}]))
   }else{
    if(!organizationId||!program.dbId)throw new Error('MISSING_ATTACHMENT_CONTEXT')
    await uploadAttachment(organizationId,'training_program',program.dbId,named,{category:'other',description:item.title})
    setFilesVersion(value=>value+1);setUploads(value=>value+1)
   }
   notify(tr('Το αρχείο ανέβηκε.','The file was uploaded.'),'success')
  }
  catch(error){if(isFileTooLargeError(error))notify(fileTooLargeErrorMessage(error,language,'training_material'),'danger');else notifyError(error,'save',{operation:'training_material_upload'})}
  finally{setBusy(false)}
 }
 // «Προσθήκη συνδέσμου» (owner 11/12/2026): a link (OneDrive, YouTube) as material, by whoever adds material: the head of
 // the programme's department here (trainingMaterialLinks). «Σύνδεσμος» beside a material without its file fills that
 // material's link instead of a file. A completed or cancelled training asks the reason first («Υλικό με αιτιολογία»;
 // the database then accepts the change for 30 minutes). Removing a FileMaker material's link only clears it.
 const [linkFor,setLinkFor]=useState<{material: TrainingMaterial|null}|null>(null)
 function openLinkDialog(material: TrainingMaterial|null){
  if(locked&&!filesUnlocked){void startAmend('files');return}
  setLinkFor({material})
 }
 async function saveLink({title,url}: {title: string,url: string}){
  if(!linkFor||busy)return
  setBusy(true)
  try{onStateChange(await saveMaterialLinkAsync(organizationId,program,{materialKey:linkFor.material?.id||null,title,url}));setLinkFor(null);notify(tr('Ο σύνδεσμος προστέθηκε.','The link was added.'),'success')}
  catch(error){notifyError(error,'save',{operation:'training_material_link'})}
  finally{setBusy(false)}
 }
 async function removeLink(item: TrainingMaterial){
  if(busy)return
  if(!await confirm({title:tr('Αφαίρεση συνδέσμου','Remove link'),message:en?`Remove the link “${item.title}” from the material?`:`Να αφαιρεθεί ο σύνδεσμος «${item.title}» από το υλικό;`,confirmLabel:tr('Αφαίρεση','Remove'),danger:true}))return
  setBusy(true)
  try{onStateChange(await removeMaterialLinkAsync(organizationId,program,item));notify(tr('Ο σύνδεσμος αφαιρέθηκε.','The link was removed.'),'success')}
  catch(error){notifyError(error,'delete',{operation:'training_material_link_remove'})}
  finally{setBusy(false)}
 }
 const deptRows=useMemo(()=>departmentAssignments(state,program.id,ownDepartment),[state,program.id,ownDepartment])
 // «X από Y ολοκλήρωσαν»: the database's count, or the people listed when it has none (an assignment from FileMaker without
 // a department on its employee row), so the line never says «nobody» above a list of names (owner 01/12/2026).
 const shown=row.participation||(people.length?{assigned:people.length,completed:people.filter(person=>person.status==='completed').length}:null)
 async function saveParticipants(selected: TrainingEmployee[]){
  if(!programDepartment||busy)return
  setBusy(true)
  try{const result=await setDepartmentTrainingParticipantsAsync(organizationId,program,programDepartment,deptRows,selected,{reason:locked?amendReason:''});onStateChange(result.state);setMode('view');const message=participantsChangeMessage(result,en);notify(message.text,message.tone)}
  catch(error){notifyError(error,'save',{operation:'training_department_participants'})}
  finally{setBusy(false)}
 }
 // Only who has not started is offered for removal; the message says what the database actually did.
 async function removeParticipant(assignmentId: string,name: string){
  if(!programDepartment||busy)return
  const question=en?`Remove ${name} from the training?`:`Να αφαιρεθεί ο/η ${name} από την εκπαίδευση;`
  let why=''
  if(locked){why=await askReason(`${lockedText} ${question}`);if(!why)return}
  else if(!await confirm({title:tr('Αφαίρεση συμμετέχοντα','Remove participant'),message:question,confirmLabel:tr('Αφαίρεση','Remove'),danger:true}))return
  setBusy(true)
  try{const result=await setDepartmentTrainingParticipantsAsync(organizationId,program,programDepartment,deptRows.filter(item=>item.id!==assignmentId),[],{reason:why});onStateChange(result.state);const message=participantsChangeMessage(result,en);notify(message.text,message.tone)}
  catch(error){notifyError(error,'save',{operation:'training_department_participants'})}
  finally{setBusy(false)}
 }
 async function cancelProgram(){
  if(!await confirm({title:tr('Ακύρωση προγράμματος','Cancel the programme'),message:tr('Το πρόγραμμα σημειώνεται ως ακυρωμένο· οι συμμετέχοντες και τα αποτελέσματα διατηρούνται.','The programme is marked as cancelled; its participants and results are kept.'),confirmLabel:tr('Ακύρωση προγράμματος','Cancel the programme'),danger:true}))return
  setBusy(true)
  try{onStateChange(await cancelDepartmentTrainingAsync(organizationId,program.id));notify(tr('Το πρόγραμμα ακυρώθηκε.','The programme was cancelled.'),'success')}
  catch(error){notifyError(error,'save',{operation:'training_department_cancel'})}
  finally{setBusy(false)}
 }
 if(mode==='edit'&&manages&&programDepartment)return <TrainingDepartmentForm language={language} organizationId={organizationId} department={programDepartment} departments={ownDepartments} employees={employees} program={program} initialReason={amendReason} onCancel={()=>setMode('view')} onSaved={next=>{onStateChange(next);setMode('view')}}/>
 if(mode==='participants'&&manages&&programDepartment)return <TrainingParticipantsDialog registryOnly en={en} employees={departmentEmployees(employees,programDepartment)} alreadyAssignedIds={deptRows.map(item=>item.employeeId).filter(Boolean)} busy={busy} subtitle={en?`${program.title} · the staff of ${programDepartment.nameEn||programDepartment.name}`:`${program.title} · το προσωπικό του τμήματος ${programDepartment.name}`} onClose={()=>setMode('view')} onSave={({selected})=>saveParticipants(selected)}/>
 const categoryLine=[program.category?trainingCategoryLabel(program.category,language):'',program.deliveryKind?trainingDeliveryKindLabel(program.deliveryKind,language):''].filter(part=>part&&part!=='—').join(' · ')
 const organizerId=programOrganizerDepartmentId(program)
 const organiser=organizerId?(departmentList.find(item=>item.id===organizerId)?.name||program.owner):program.owner
 const method=trainingMethodLabel(program.method,language)
 // «⋯» of the record card: open → edit and cancel; completed or cancelled → every change with a reason.
 const menu=manages?<OverflowMenu label={tr('Ενέργειες προγράμματος','Programme actions')} items={locked?[
  {id:'amend',label:tr('Τροποποίηση με αιτιολογία','Amend with a reason'),icon:Pencil,disabled:busy,onClick:()=>void startAmend('edit')},
  {id:'participants',label:tr('Συμμετέχοντες με αιτιολογία','Participants with a reason'),icon:UserPlus,disabled:busy,onClick:()=>void startAmend('participants')},
  {id:'files',label:tr('Υλικό με αιτιολογία','Material with a reason'),icon:Paperclip,disabled:busy||filesUnlocked,onClick:()=>void startAmend('files')},
 ]:[
  {id:'edit',label:tr('Επεξεργασία','Edit'),icon:Pencil,disabled:busy,onClick:()=>setMode('edit')},
  {id:'cancel',label:tr('Ακύρωση προγράμματος','Cancel the programme'),icon:XCircle,tone:'danger',separatorBefore:true,disabled:busy,onClick:cancelProgram},
 ]}/>:null
 const editableFiles=manages&&(!locked||filesUnlocked)
 // While the material is editable, the links are listed below the files with «⋯» › «Αφαίρεση συνδέσμου».
 const links=listed.filter(isMaterialLink)
 const addLink=<AddMaterialLinkButton en={en} disabled={busy} onClick={()=>openLinkDialog(null)}/>
 const ownStatus=own?<Badge status={own.status}/>:null
 const resultText=own?(own.result==='review'?tr('Αναμονή ελέγχου','Review pending'):own.result==='score'?`${own.score}%`:own.result==='done'?tr('Ολοκληρώθηκε','Completed'):'—'):'—'
 const missingRows=missing.map(item=><li key={item.id} className="training-material-missing"><FileX size={14} aria-hidden="true"/><strong title={item.title}>{item.title}</strong><small className="muted">{tr('Το αρχείο δεν μεταφέρθηκε','File not transferred')}</small>{manages&&<button type="button" className="training-material-open" disabled={busy} onClick={()=>chooseMissingFile(item)}><Upload size={13} aria-hidden="true"/>{tr('Ανέβασμα','Upload')}</button>}{manages&&<button type="button" className="training-material-open" disabled={busy} onClick={()=>openLinkDialog(item)}><Link2 size={13} aria-hidden="true"/>{tr('Σύνδεσμος','Link')}</button>}</li>)
 const deptLabel=ownDepartment?(en&&ownDepartment.nameEn?ownDepartment.nameEn:ownDepartment.name):''
 return <Page fill className="training-program-view-page">
  <EntityRecordShell className="training-record-shell training-program-view" avatar={<BookOpenCheck size={19}/>} eyebrow={program.id} title={program.title} subtitle={categoryLine||undefined} status={<Badge status={cancelled?'cancelled':row.state}/>} tabs={[]} activeTab="" onTabChange={()=>{}} onBack={onBack} backLabel={tr('Πίσω στην εκπαίδευση','Back to training')}>
   <div className="training-program-view-grid">
    <section className="training-program-view-main" aria-label={tr('Στοιχεία προγράμματος','Programme details')}>
     <div className="record-section-header"><div><h3>{tr('Στοιχεία προγράμματος','Programme details')}</h3></div>{menu}</div>
     <RecordDetailsGrid className="training-program-view-details" fields={[
      {id:'period',label:tr('Περίοδος','Period'),value:periodText(day(program.startDate),day(program.dueDate))},
      {id:'trainer',label:tr('Εκπαιδευτής','Trainer'),value:program.trainer||program.owner},
      {id:'organiser',label:tr('Τμήμα διοργάνωσης','Organising department'),value:organiser},
      {id:'audience',label:tr('Απευθύνεται σε','Intended for'),value:program.audience},
      {id:'method',label:tr('Τρόπος','Method'),value:method==='—'?'':method,hidden:method==='—'},
      {id:'when',label:tr('Ώρα · διάρκεια','Time · duration'),value:[program.startTime,program.durationHours?`${program.durationHours} ${tr('ώρες','h')}`:''].filter(Boolean).join(' · '),hidden:!program.startTime&&!program.durationHours},
      {id:'location',label:tr('Τόπος','Location'),value:program.location,hidden:!program.location},
     ]}/>
     <div className="training-program-view-block">
      <h4>{tr('Σκοπός / περιγραφή','Purpose / description')}</h4>
      <p className={program.description?'training-program-view-text':'muted'}>{program.description||tr('Δεν υπάρχει περιγραφή.','No description.')}</p>
     </div>
     <div className="training-program-view-block">
      <h4>{tr('Εκπαιδευτικό υλικό','Training material')}</h4>
      {editableFiles&&isDemo?<AttachmentField uploadContext="training_material" extraActions={addLink} value={demoProgramFiles(program)} onChange={next=>onStateChange(saveDemoProgramFiles(program.id,next))}/>
      :editableFiles&&organizationId?<AttachmentField key={uploads} uploadContext="training_material" extraActions={addLink} organizationId={organizationId} entityType="training_program" entityId={program.dbId||program.id} value={[]} onChange={()=>setFilesVersion(value=>value+1)}/>:
      files.length||listed.length||missing.length?<ul className="training-material-list training-program-view-files">
       {files.map(file=><li key={file.id}><FileText size={14} aria-hidden="true"/><strong title={file.name}>{file.name}</strong>{file.path&&<button type="button" className="training-material-open" onClick={()=>openFile(file.path,file.name)}><ExternalLink size={13} aria-hidden="true"/>{tr('Άνοιγμα','Open')}</button>}</li>)}
       {listed.map(item=>isMaterialLink(item)?<MaterialLinkItem key={item.id} en={en} item={item}/>:<li key={item.id}><FileText size={14} aria-hidden="true"/><strong title={item.title||''}>{item.title||item.url}</strong>{item.type&&<span>{item.type}</span>}<button type="button" className="training-material-open" onClick={()=>void openDataFile(item.url,item.title||'')}><ExternalLink size={13} aria-hidden="true"/>{tr('Άνοιγμα','Open')}</button></li>)}
       {!editableFiles&&missingRows}
      </ul>:<p className="muted">{tr('Δεν υπάρχει υλικό.','No material.')}</p>}
      {editableFiles&&links.length>0&&<ul className="training-material-list training-program-view-files training-material-links-list" aria-label={tr('Σύνδεσμοι','Links')}>{links.map(item=><MaterialLinkItem key={item.id} en={en} item={item} busy={busy} onRemove={removeLink}/>)}</ul>}
      {editableFiles&&missing.length>0&&<ul className="training-material-list training-program-view-files training-material-missing-list">{missingRows}</ul>}
      {manages&&<input ref={uploadInput} type="file" hidden aria-hidden="true" tabIndex={-1} onChange={event=>void uploadMissing(event.target.files?.[0])}/>}
      {manages&&locked&&<p className="training-program-view-note">{lockedText} {tr('Κάθε αλλαγή (στοιχεία, συμμετέχοντες, υλικό) γίνεται από το «⋯» με αιτιολογία τροποποίησης.','Every change (details, participants, material) is made from “⋯” with a reason for the amendment.')}</p>}
     </div>
     {amendments.length>0&&<div className="training-program-view-block">
      <h4>{tr('Ιστορικό τροποποιήσεων','Amendment history')}</h4>
      <ul className="training-material-list training-program-view-files">
       {amendments.map(item=>{const summary=amendmentSummary(item,en),detail=[amendmentKindLabel(item.kind,en),summary,fmt(item.changedAt),item.changedByName].filter(Boolean).join(' · ');return <li key={item.id}><History size={14} aria-hidden="true"/><strong title={item.reason}>{item.reason}</strong><span title={detail}>{detail}</span></li>})}
      </ul>
     </div>}
    </section>
    <aside className="training-program-view-side">
     <section className="training-program-view-card" aria-label={tr('Η συμμετοχή μου','My participation')}>
      <h3>{tr('Η συμμετοχή μου','My participation')}</h3>
      {own?<><dl className="training-program-view-facts">
        <div><dt>{tr('Κατάσταση','Status')}</dt><dd>{ownStatus}</dd></div>
        <div><dt>{tr('Προθεσμία','Due')}</dt><dd>{own.dueDate?fmt(own.dueDate):'—'}</dd></div>
        <div><dt>{tr('Αποτέλεσμα','Result')}</dt><dd>{resultText}</dd></div>
        {own.certificate&&<div><dt>{tr('Πιστοποιητικό','Certificate')}</dt><dd>{own.certificate.validUntil?`${own.certificateState==='expired'?tr('Έληξε','Expired'):tr('Έως','Until')} ${fmt(own.certificate.validUntil)}`:tr('Χωρίς λήξη','No expiry')}</dd></div>}
       </dl>
       {!cancelled&&<div className="training-program-view-action">{actionCell(own,true)}</div>}</>
      :cancelled?<p className="muted">{tr('Το πρόγραμμα ακυρώθηκε.','The programme was cancelled.')}</p>
      :<><p className="muted">{row.state==='completed'?tr('Δεν συμμετείχατε σε αυτό το πρόγραμμα.','You did not take part in this programme.'):tr('Δεν συμμετέχετε σε αυτό το πρόγραμμα.','You do not take part in this programme.')}</p><div className="training-program-view-action training-hospital-own">{meCell(row)}</div></>}
     </section>
     <section className="training-program-view-card training-program-view-department" aria-label={tr('Συμμετοχή τμήματος','Department participation')}>
      <div className="training-program-view-card-head"><h3>{tr('Συμμετοχή τμήματος','Department participation')}{deptLabel&&<small>{deptLabel}</small>}</h3>{manages&&<Button variant="secondary" className="training-my-open" disabled={busy} onClick={()=>locked?void startAmend('participants'):setMode('participants')}><UserPlus size={14}/>{tr('Συμμετέχοντες','Participants')}</Button>}</div>
      {!ownDepartment?<p className="muted">{tr('Ο λογαριασμός σας δεν έχει τμήμα.','Your account has no department.')}</p>
      :shown?<div className="training-programme-participation training-program-view-meter"><span>{en?`${shown.completed} of ${shown.assigned} completed`:`${shown.completed} από ${shown.assigned} ολοκλήρωσαν`}</span><Meter value={shown.assigned?shown.completed/shown.assigned*100:0} tone={shown.completed===shown.assigned?'success':'neutral'} label={en?`${shown.completed} of ${shown.assigned} completed`:`${shown.completed} από ${shown.assigned} ολοκλήρωσαν`}/></div>
      :<p className="muted">{tr('Κανείς του τμήματος δεν έχει ανάθεση.','Nobody of the department is assigned.')}</p>}
      {namesAllowed&&people.length>0&&<RegistryTable wrapperClassName="scroll-table training-program-view-people" className="training-names-table" sortable={false} columns={[{key:'name',label:tr('Εργαζόμενος','Employee')},{key:'status',label:tr('Κατάσταση','Status')},{key:'due',label:tr('Προθεσμία','Due')},...(manages&&!locked?[{key:'remove',label:'',ariaLabel:tr('Αφαίρεση','Remove')}]:[])]} rows={people}
       renderRow={person=><tr><td><strong>{person.name||'—'}</strong></td><td><Badge status={person.status}/></td><td className="training-my-due">{person.dueDate?fmt(person.dueDate):'—'}</td>{manages&&!locked&&<td className={person.started?'training-program-view-kept':'open-record-cell'}>{person.started?<small className="muted">{tr('Δεν αφαιρείται: έχει ήδη ξεκινήσει','Cannot be removed: already started')}</small>:<IconButton size="sm" tone="danger" label={tr('Αφαίρεση συμμετέχοντα','Remove participant')} disabled={busy} onClick={()=>void removeParticipant(person.assignmentId,person.name)}><X size={14}/></IconButton>}</td>}</tr>}/>}
     </section>
    </aside>
   </div>
  </EntityRecordShell>
  {requestDialog}
  {linkFor&&<TrainingMaterialLinkDialog en={en} busy={busy} material={linkFor.material} onClose={()=>setLinkFor(null)} onSave={value=>void saveLink(value)}/>}
 </Page>
}
