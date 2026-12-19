import './controlsScreens.css'
import { useCallback,useEffect,useMemo,useState } from 'react'
import { ArrowLeft, Building2, CalendarX2, ClipboardCheck, Clock, FileClock, ListChecks, LockKeyhole, PlayCircle, Pencil, FileText, RotateCcw, Send, Trash2 } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { useLocation,useNavigate,useParams,useSearchParams } from 'react-router-dom'
import { Page } from '../../design-system/Page'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { ExportMenu } from '../../design-system/ExportMenu'
import { downloadRecordJson } from '../../core/export/recordExport'
import { printReportLater, type ReportDoc } from '../../core/export/reportDocument'
import { ActionButton } from '../../design-system/ActionButton'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryTable } from '../../design-system/RegistryTable'
import { FilterBar,FilterSelect } from '../../design-system/FilterBar'
import { DetailList } from '../../design-system/DetailList'
import { SectionHeader } from '../../design-system/SectionHeader'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useAuth } from '../../core/auth/AuthContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { ControlEditor } from './ControlEditor'
import { ControlEntryMeta,ControlExecutionEditor,ControlExecutionModal } from './ControlExecutionForm'
import type { ControlHeaderMeta } from './ControlExecutionForm'
import { SignalBadge } from '../../design-system/StatusBadge'
import { formatDateTime } from '../../core/i18n/formatDay'
import { ownerText,personLabel } from '../employees/peopleOptions'
import { ControlEvidenceLinks } from './ControlEvidence'
import { controlCriticality,criticalityLabel,deviationActions,requiresEvidence } from './controlCriticality'
import { assignmentResponse,limitsText,responseVariants } from './controlResponse'
import { ControlCancellationModal } from './ControlCancellationModal'
import { ControlExpiryPanel } from './ControlExpiryPanel'
import { ControlDepartmentListDialog } from './ControlDepartmentListDialog'
import { expiryCounts,expiryItems,isExpiryControl,prefilledExpiryRows,recordsFindingsOnly } from './controlExpiry'
import { removeExpiryItem } from './controlExpiryRemoval'
import { ReplacementStatus, ReplacementSubmitDialog, replacementCandidates, rowKeyOf, useReplacementRows } from '../replacements/ReplacementSubmit'
import { controlActorFromAuth } from './controlActor'
import { printControlForm,structuredSummary } from './controlStructured'
import { assignmentFrequency,assignmentNextDue,assignmentProgress,assignmentStatus,controlFrequencyLabel,frequencyLabel,canRecordAnytime,getAssignment,nextRecordWindow,recordWindow,scheduleVariants,timesWithWindows } from './controlScheduling'
import { contactText,heldHint as heldHintOf,heldText as heldTextOf,nextWindowText } from './controlWindowText'
import { slotStarts,slotWindowMinutes,zonedInstant,zonedParts } from './controlDueRules'
import { AdherenceFigure,RateMeter,doneOf,useAdherenceLines } from './ControlAdherencePanel'
import { ControlMissedDialog,missedText } from './ControlMissedDialog'
import { DEFAULT_PERIOD,isToday,periodRange,periodShort,reportEnd } from './controlAdherence'
import { ControlPeriodPicker } from './ControlPeriodPicker'
import { progressCompleteMessage,progressText } from './controlProgress'
import { controlOverallStatus,controlRecordPermissions,pickControlDepartment } from './controlRecordAccess'
import { roleLabel } from '../../core/permissions/roleLabels'
import { completeControlExecution,deleteControlDefinition,loadControlByCode,loadControlHistoryPage,loadControlLastEntryAt,loadControlsOnTimeFrom,saveControlDefinition,updateControlExecution,voidControlExecution } from './controlCloudService'
import { useRecordSequenceNavigation } from '../../core/navigation/useRecordSequenceNavigation'
import { LinkedActions as LinkedActionsJs } from '../quality/LinkedActions'
import './controlRecord.css'
import type { ControlActor, ControlDraft, ControlExecution, PeriodProgress } from './controlTypes'
import type { ExecutionPayload } from './controlCloudService'
import type { AdherenceLine, MissedDay } from './controlAdherence'
import type { RecordWindow } from './controlScheduling'

// An entry of the history, with its department.
type HistoryRow = ControlExecution & { department: string, missed?: false }
// A missed execution shown between the entries.
type MissedRow = { id: string, missed: true, department: string, at: string, miss: MissedDay }
// What a failed save says: the period is complete (with its count), or the entry is outside its window.
type SaveError = { code?: string, progress?: PeriodProgress | null, message?: string } | null
// The department a membership names in older records.
type MembershipDepartment = { department?: string } | null
import type { ControlRecord } from './controlTypes'
import { departmentNameLabel,libraryValueLabel,useLibraries } from '../management/useLibraries'
import { controlOwnerLabel,controlTypeLabel } from './controlVocabulary'
import type { ExportItem } from '../../design-system/ExportMenu'
import type { RecordNavigation } from '../../design-system/EntityRecordShell'

// LinkedActions (Quality) is still JavaScript and reads its returnTab default (null) as the prop's type.
const LinkedActions=LinkedActionsJs as (props:{sourceId:string,prefix?:boolean,organizationId?:string|null,returnTab?:string|null,className?:string})=>JSX.Element|null

export function ControlRecordPage(){
 const {controlId}=useParams()
 const [searchParams]=useSearchParams()
 const navigate=useNavigate()
 // Where an entry started from the list or the home page returns to after saving.
 const location=useLocation(),returnTo=location.state?.returnTo||null
 const {confirm,notify,notifyError}=useFeedback()
 const {language,locale}=useLanguage();const en=language==='en'
 // The library values the control keeps in Greek (type, place, equipment, position, departments), in the screen's language.
 const {libraries:lists,departments:libraryDepartments}=useLibraries()
 const depName=(dep:unknown)=>departmentNameLabel(libraryDepartments,dep,language)
 const listText=(keys:string[],value:unknown)=>libraryValueLabel(keys.flatMap(key=>lists[key]||[]),value,language)
 const shownOwner=(item:object|null|undefined)=>ownerText(item?{...item,owner:controlOwnerLabel((item as {owner?:string}).owner,language,lists.positions)}:item,language)
 const {role,membership,tenant,canAccessRecord}=useTenant()
 const {profile,user}=useAuth()
 const actor=useMemo(()=>controlActorFromAuth({profile,user}),[profile,user])
 const [tab,setTab]=useState(()=>searchParams.get('tab')||'')
 // Moving to another control (‹ ›) opens it on its details again.
 const [tabFor,setTabFor]=useState(controlId)

 const [expiryExport,setExpiryExport]=useState<ExportItem[]|null>(null)
 const [entryExport,setEntryExport]=useState<ExportItem[]|null>(null)
 const [entryMeta,setEntryMeta]=useState<ControlHeaderMeta|null>(null)
 const [listDepartment,setListDepartment]=useState<string|null>(null)
 const [cancelExecution,setCancelExecution]=useState<HistoryRow|null>(null)
 const [deleteExecution,setDeleteExecution]=useState<HistoryRow|null>(null)
 const [editExecution,setEditExecution]=useState<HistoryRow|null>(null)
 const [record,setRecord]=useState<ControlRecord|null>(null)
 const [loading,setLoading]=useState(true)
 const [historyPage,setHistoryPage]=useState(1)
 const [historyPageSize,setHistoryPageSize]=useState(15)
 const [historyDepartment,setHistoryDepartment]=useState('all')
 // The period of this control's rates and of its executions list (the same choices as the Controls page).
 const [period,setPeriod]=useState(DEFAULT_PERIOD)
 // Entries before the day the hospital's times are judged from count as on time (owner, 2/11/2026).
 const [judgedFrom,setJudgedFrom]=useState<string|null>(null)
 useEffect(()=>{let live=true;loadControlsOnTimeFrom(tenant?.id).then(day=>{if(live)setJudgedFrom(day)}).catch(()=>{});return()=>{live=false}},[tenant?.id])
 const [withMissed,setWithMissed]=useState(false)
 // The order of the executions (newest first by default): the arrow of the date column; the database orders the whole list.
 const [historyOrder,setHistoryOrder]=useState<'asc'|'desc'>('desc')
 const [missedOf,setMissedOf]=useState<{lines:AdherenceLine[],title:string}|null>(null)
 // Moving to another control starts on its own tab and on the first page of its history.
 if(tabFor!==controlId){setTabFor(controlId);setTab(searchParams.get('tab')||'');setHistoryPage(1)}
 const ownDepartment=membership?.previewDepartment||membership?.departmentName||(membership as MembershipDepartment)?.department||''
 const executing=searchParams.get('execute')==='1'
 const editing=searchParams.get('edit')==='1'
 const recordNavigation=useRecordSequenceNavigation({registry:'controls',currentId:controlId,pathForId:id=>`/controls/${id}`})

 const reload=useCallback(async()=>{
  if(!tenant?.id){setRecord(null);setLoading(false);return}
  setLoading(true)
  try{setRecord(await loadControlByCode(tenant.id,controlId!))}
  catch(error){setRecord(null);notifyError(error,'load',{operation:'control_record_load'})}
  finally{setLoading(false)}
 },[tenant?.id,controlId,notifyError])
 useEffect(()=>{void reload()},[reload])

 // The executions tab reads one page at a time from the database (a control
 // done daily for years has thousands of entries); it reloads with the record.
 const [historyData,setHistoryData]=useState<{key:string,rows:ControlExecution[],total:number}>({key:'',rows:[],total:0})
 // One department or all of them (the «Department» choice above the table).
 const historyAssignmentIds=useMemo(()=>record?record.departments.filter(dep=>canAccessRecord({department:dep,departmentId:record.departmentIdByName?.[dep]||null})).filter(dep=>historyDepartment==='all'||dep===historyDepartment).map(dep=>record.assignments?.[dep]?.dbId).filter(Boolean):[],[record,canAccessRecord,historyDepartment])
 const historyFrom=useMemo(()=>periodRange(period,new Date()).from.toISOString().slice(0,13),[period])
 const historyKey=`${historyAssignmentIds.join(',')}|${historyPage}|${historyPageSize}|${historyFrom}|${historyOrder}`
 const historyOpen=tab==='history'
 useEffect(()=>{
  if(!tenant?.id||!historyOpen||!historyAssignmentIds.length)return undefined
  let active=true
  loadControlHistoryPage(tenant.id,historyAssignmentIds,{page:historyPage,pageSize:historyPageSize,from:periodRange(period,new Date()).from,to:new Date(periodRange(period,new Date()).to.getTime()+1000),order:historyOrder})
   .then(result=>{if(active)setHistoryData({key:historyKey,...result})})
   .catch(error=>{if(active){setHistoryData({key:historyKey,rows:[],total:0});notifyError(error,'load',{operation:'control_history_load'})}})
  return()=>{active=false}
 },[tenant?.id,historyOpen,historyAssignmentIds,historyPage,historyPageSize,historyKey,historyOrder,period,record,notifyError])
 // The rates and the missed executions per department, read only for the two tabs that show them.
 const adherenceRows=useMemo(()=>record?[{item:record,departments:record.departments.filter(dep=>canAccessRecord({department:dep,departmentId:record.departmentIdByName?.[dep]||null}))}]:[],[record,canAccessRecord])
 // The same end as the Controls list (owner, 11/12/2026): while the entries are still kept elsewhere, every rate but
 // today's ends on the last day with entries, so the list and the control show the same rate.
 // Expiry replacement requests (owner, 17/12/2026): «Προς έγκριση» on the expiry tab, and each item's status.
 const replacements=useReplacementRows(searchParams.get('tab')==='expiry'||tab==='expiry')
 const [requesting,setRequesting]=useState(false)
 const [lastEntryAt,setLastEntryAt]=useState<string|null>(null)
 useEffect(()=>{if(!tenant?.id)return undefined;let active=true;loadControlLastEntryAt(tenant.id).then(at=>{if(active)setLastEntryAt(at)}).catch(()=>{});return()=>{active=false}},[tenant?.id,record])
 const until=useMemo(()=>{if(!lastEntryAt)return null;const end=reportEnd(lastEntryAt);return Date.now()-end.getTime()>60000?end:null},[lastEntryAt])
 // Read on every tab: the printed control carries the departments' adherence of the period.
 const adherence=useAdherenceLines(adherenceRows,tenant?.id,period,record,isToday(period)?null:until)

 if(loading)return <Page title={en?'Checks':'Έλεγχοι'}><div className="inline-empty">{en?'Loading check…':'Φόρτωση ελέγχου…'}</div></Page>
 if(!record)return <Page title={en?'Checks':'Έλεγχοι'}><div className="inline-empty">{en?'Check not found.':'Δεν βρέθηκε ο έλεγχος.'}</div></Page>

 const visibleDepartments=record.departments.filter(dep=>canAccessRecord({department:dep,departmentId:record.departmentIdByName?.[dep]||null}))
 const requestedDepartment=searchParams.get('department')||''
 const department=pickControlDepartment(visibleDepartments,requestedDepartment,ownDepartment)
 const recordUrl=`/controls/${controlId}`
 const assignments=visibleDepartments.map(dep=>({department:dep,assignment:getAssignment(record,dep)}))
 // Departments that run on different schedules show each one's own in the Departments tab.
 const differentSchedules=scheduleVariants(record,visibleDepartments)>1
 // Limits per department, when they are not the same everywhere.
 const differentLimits=record.responseConfig?.mode==='numeric'&&responseVariants(record,visibleDepartments)>1

 const {canModifyDefinition,editsOwnDepartmentOnly,canDeleteDraft,canRemoveDefinition,canExecuteDepartment,canCancelHistory,canDeleteHistory,canEditHistory}=controlRecordPermissions({role,membership,record,actorId:actor.id,allDepartmentsVisible:record.departments.length>0&&visibleDepartments.length===record.departments.length})
 const canExecute=Boolean(department)&&canExecuteDepartment(department)
 // A department records a daily control with set times only inside its window (1 hour before to its margin after);
 // only the hospital administrator and the platform owner record at any time.
 const windowOf=(dep:string):RecordWindow=>canRecordAnytime(role)?{gated:false}:recordWindow(record,dep)
 const heldBack=(dep:string)=>{const win=windowOf(dep);return win.gated&&win.state!=='open'}
 const heldText=(dep:string)=>heldTextOf(windowOf(dep),language)
 const heldHint=(dep:string)=>heldHintOf(windowOf(dep),language,nextRecordWindow(record,dep))
 const fmt=(v:string|null|undefined)=>formatDateTime(v,language)
 const status=controlOverallStatus(record,visibleDepartments)
 const hasDraft=assignments.some(x=>Boolean(x.assignment?.hasDraft))
 const sourceLabel=roleLabel(record.createdByScope==='platform'?'platform_owner':record.createdByScope==='hospital_admin'?'hospital_admin':record.createdByScope==='quality'?'quality_manager':record.createdByScope==='department'?'department_manager':'infection_control_lead',language)
 const historyLoaded=!historyAssignmentIds.length||historyData.key===historyKey
 const historyRows=assignments.flatMap(({department:dep,assignment:current})=>(historyLoaded?historyData.rows:[]).filter(h=>h.assignmentId===current?.dbId).map((h):HistoryRow=>({...h,department:dep}))).sort((a,b)=>new Date(b.at).getTime()-new Date(a.at).getTime())
 const historyTotal=historyLoaded?historyData.total:0
 const historyTotalPages=Math.max(1,Math.ceil(historyTotal/historyPageSize))
 const historySafePage=Math.min(historyPage,historyTotalPages)
 const pagedHistory=historyRows
 // One «Filters» button (as in the lists): the period (and, in the executions, the department and the missed ones) sit inside it.
 const periodSelect=<ControlPeriodPicker value={period} onChange={value=>{setPeriod(value);setHistoryPage(1)}} language={language}/>
 // Always in sight (owner, 2/11/2026): the period is chosen every time.
 const periodChips=periodSelect
 const lineOf=(dep:string)=>adherence.lines.find(line=>line.department===dep)
 const hhmm=(minutes:number)=>`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`
 // The set time an entry belongs to (the nearest) and whether it fell inside that time's window.
 const timeOfEntry=(h:HistoryRow)=>{
  const f=assignmentFrequency(record,h.department)
  if(f?.kind!=='daily'||!(f.times||[]).some(Boolean))return null
  const starts=slotStarts(f),p=zonedParts(h.at),m=p.hour*60+p.minute
  let index=0,best=Infinity
  starts.forEach((start,k)=>{const d=Math.abs(m-start);if(d<best){best=d;index=k}})
  const window=slotWindowMinutes(f,index)
  const before=judgedFrom&&`${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`<judgedFrom
  return {time:hhmm(starts[index]),onTime:Boolean(before)||(m>=window.open&&m<=window.close)}
 }
 // The printed control (owner, 2/11/2026): the shared document (logo, hospital, code, date printed) with the control's
 // details, its departments with the adherence of the period chosen, and every execution of that period (read on click).
 const PRINT_LIMIT=500
 const printControl=(pdf?:boolean)=>{
  const title=en?record.titleEn||record.title:record.title
  const range=periodRange(period,new Date())
  const ids=assignments.map(({assignment:current})=>current?.dbId).filter(Boolean)
  const departmentOf=new Map(assignments.map(({department:dep,assignment:current})=>[current?.dbId,dep]))
  const ok=printReportLater(async()=>{
   const loaded=ids.length?await loadControlHistoryPage(tenant!.id,ids,{page:1,pageSize:PRINT_LIMIT,from:range.from,to:new Date(range.to.getTime()+1000),order:'desc'}):{rows:[],total:0}
   const executions=(loaded.rows||[]).filter(h=>h.status!=='cancelled')
   const texts=[record.goal&&[en?'Goal':'Στόχος',record.goal],record.acceptanceCriteria&&[en?'Acceptance criteria':'Κριτήρια αποδοχής',record.acceptanceCriteria],[en?'Instructions':'Οδηγίες',record.description||(en?'No instructions.':'Δεν υπάρχουν οδηγίες.')],record.guideNotes&&[en?'Guidance notes':'Σημειώσεις καθοδήγησης',record.guideNotes],deviationActions(record,visibleDepartments[0],language)&&[en?'Actions on deviation':'Ενέργειες σε απόκλιση',deviationActions(record,visibleDepartments[0],language)]].filter(Boolean)
   const periodName=periodShort(period,language)
   return {
    language,kind:en?'Check':'Έλεγχος',title,code:(record as {code?:string}).code,
    meta:[[en?'Check type':'Είδος ελέγχου',controlTypeLabel(record.category,language,lists.controlTypes)||'—'],[en?'Criticality':'Κρισιμότητα',criticalityLabel(controlCriticality(record),language)],[en?'Evidence':'Τεκμήριο',requiresEvidence(record)?(en?'Required on every entry':'Υποχρεωτικό σε κάθε καταχώριση'):(en?'Optional':'Προαιρετικό')],[en?'Responsible':'Υπεύθυνος',shownOwner(record)||'—'],[en?'Frequency':'Συχνότητα',controlFrequencyLabel(record,visibleDepartments,language)],...(!differentSchedules?[[en?'Execution times':'Ώρες εκτέλεσης',timesWithWindows(assignmentFrequency(record,visibleDepartments[0]))||'—']]:[]),[en?'Period':'Περίοδος',periodName]],
    sections:[
     {title:en?'Goal and instructions':'Στόχος και οδηγίες',facts:texts,factColumns:1},
     {title:`${en?'Departments':'Τμήματα'} · ${periodName}`,table:{columns:[en?'Department':'Τμήμα',en?'Responsible':'Υπεύθυνος',en?'Schedule':'Πρόγραμμα',en?'Done':'Έγιναν',en?'Missed':'Χάθηκαν',en?'On-time adherence':'Εμπρόθεσμη τήρηση',en?'Last entry':'Τελευταία καταχώριση'],rows:assignments.map(({department:dep,assignment:current})=>{const line=lineOf(dep);return [depName(dep),personLabel(record.assignees?.[dep],language)||shownOwner(record)||'—',[frequencyLabel(assignmentFrequency(record,dep),language),timesWithWindows(assignmentFrequency(record,dep))].filter(Boolean).join(' · '),line?`${Math.min(line.performed,line.expected)} / ${line.expected}${line.rate==null?'':` (${line.rate}%)`}`:'—',line?String(line.missed):'—',line?.onTimeRate==null?'—':`${line.onTimeRate}%`,current?.lastCompletedAt?fmt(current.lastCompletedAt):'—']})}},
     {title:`${en?'Executions':'Εκτελέσεις'} · ${periodName}`,note:(loaded.total||0)>(loaded.rows||[]).length?(en?`The first ${PRINT_LIMIT} of ${loaded.total}.`:`Οι πρώτες ${PRINT_LIMIT} από ${loaded.total}.`):undefined,
      table:{columns:[en?'Date / time':'Ημερομηνία / ώρα',en?'Department':'Τμήμα',en?'Result':'Αποτέλεσμα',en?'Recorded by':'Καταχώρισε',en?'Notes':'Σημειώσεις'],rows:executions.length?executions.map(h=>{const row:HistoryRow={...h,department:departmentOf.get(h.assignmentId as string)||''};return [fmt(row.at),row.department,[row.isExtra?(en?'Extra':'Έκτακτη'):'',structuredSummary(row,{record,language}),row.resultText].filter(Boolean).join(' · '),row.by||'—',row.notes||'']}):[[{text:en?'No executions in the period.':'Δεν υπάρχουν εκτελέσεις στην περίοδο.',colSpan:5}]]}},
    ],
    signatures:[en?'Checked by':'Ελέγχθηκε από'],
   } as ReportDoc
  },{pdf,language,onError:error=>notifyError(error,'export',{operation:'control_print'})})
  if(!ok)notify(en?'Allow pop-ups to print.':'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.','error')
 }
 // The missed executions as rows between the entries of the page, newest first.
 const missedRows=withMissed&&historyLoaded?adherence.lines.filter(line=>historyDepartment==='all'||line.department===historyDepartment).flatMap(line=>(line.missedDays||[]).flatMap((miss:MissedDay):MissedRow[]=>{
  const [y,mo,d]=miss.day.split('-').map(Number)
  const times=miss.times?.length?miss.times:[null]
  return times.map((time:string|null)=>{const minutes=time?Number(time.slice(0,2))*60+Number(time.slice(3,5)):23*60+59;return {id:`missed|${line.department}|${miss.day}|${time||''}`,missed:true,department:line.department,at:zonedInstant(y,mo,d,minutes).toISOString(),miss:{...miss,times:time?[time]:[]}}})
 })):[]
 const newestFirst=historyOrder==='desc',firstAt=new Date(pagedHistory[0]?.at||0).getTime(),lastAt=new Date(pagedHistory[pagedHistory.length-1]?.at||0).getTime()
 const upper=(newestFirst?historySafePage===1:historySafePage>=historyTotalPages)?Infinity:(newestFirst?firstAt:lastAt)
 const lower=(newestFirst?historySafePage>=historyTotalPages:historySafePage===1)?-Infinity:(newestFirst?lastAt:firstAt)
 const shownHistory=withMissed?[...pagedHistory,...missedRows.filter(row=>{const t=new Date(row.at).getTime();return t<=upper&&t>lower})].sort((a,b)=>(newestFirst?1:-1)*(new Date(b.at).getTime()-new Date(a.at).getTime())):pagedHistory
 const expiryControl=isExpiryControl(record)
 const expiry=expiryControl?expiryCounts(expiryItems(record,visibleDepartments)):{expired:0,expiring:0,alerting:0}
 // A control opens on its details; links from the expiry lists and alerts ask for ?tab=expiry.
 const currentTab=tab==='expiry'&&!expiryControl?'details':tab||'details'
 const isDeletedExecution=(h:Pick<ControlExecution,'status'|'cancellationReason'>)=>h.status==='cancelled'&&String(h.cancellationReason||'').startsWith('[DELETE]')
 const cancellationText=(h:Pick<ControlExecution,'cancellationReason'>)=>String(h.cancellationReason||'').replace(/^\[DELETE\]\s*/,'')

 const removeDefinition=async()=>{
  const deleting=canDeleteDraft
  const ok=await confirm({title:deleting?(en?'Delete check':'Διαγραφή ελέγχου'):(en?'Archive check':'Αρχειοθέτηση ελέγχου'),message:deleting?(en?'The draft check and its schedule will be deleted. Continue?':'Ο πρόχειρος έλεγχος θα διαγραφεί μαζί με το πρόγραμμά του. Θέλετε να συνεχίσετε;'):(en?'The check will be removed from the active programme while its execution history remains preserved. Continue?':'Ο έλεγχος θα αφαιρεθεί από το ενεργό πρόγραμμα, ενώ το ιστορικό εκτελέσεων θα διατηρηθεί. Θέλετε να συνεχίσετε;'),confirmLabel:deleting?(en?'Delete':'Διαγραφή'):(en?'Archive':'Αρχειοθέτηση'),danger:true})
  if(!ok)return
  try{
   if(deleting)await deleteControlDefinition(tenant!.id,record)
   else await saveControlDefinition(tenant!.id,{...record,status:'archived'},{actorName:actor.name,createdByScope:record.createdByScope,createdForDepartment:record.createdForDepartment})
   notify(deleting?(en?'Check deleted.':'Ο έλεγχος διαγράφηκε.'):(en?'Check archived.':'Ο έλεγχος αρχειοθετήθηκε.'),'success')
   navigate('/controls')
  }catch(error){notifyError(error,deleting?'delete':'save',{operation:deleting?'control_definition_delete':'control_definition_archive'})}
 }
 const saveDefinition=async(draft:ControlDraft)=>{
  try{await saveControlDefinition(tenant!.id,{...record,...draft},{actorName:actor.name,createdByScope:record.createdByScope,createdForDepartment:record.createdForDepartment});await reload();navigate(recordUrl,{replace:true});notify(en?'Changes saved.':'Οι αλλαγές αποθηκεύτηκαν.','success')}
  catch(error){notifyError(error,'save',{operation:'control_definition_update'})}
 }
 const saveExecution=async(payload:ExecutionPayload)=>{
  try{
   await completeControlExecution(tenant!.id,record,department,payload)
   await reload()
   setTab('history')
   setHistoryPage(1)
   notify(en?'Check recorded.':'Ο έλεγχος καταχωρίστηκε.','success')
   // Back to where the entry started (the list or the home page), else to the control.
   navigate(returnTo||recordUrl,{replace:true})
  }catch(error){
   // Someone else completed the period meanwhile: say so and show the new count.
   if((error as SaveError)?.code==='control_period_complete'){await reload();notify(progressCompleteMessage((error as SaveError)!.progress||assignmentProgress(record,department),language),'warning');return}
   if(/control_outside_window/.test(String((error as SaveError)?.message||''))){await reload();notify(`${en?'This check can be recorded only inside the window of its time.':'Ο έλεγχος καταχωρείται μόνο μέσα στο παράθυρο της ώρας του.'} ${contactText(language)}`,'warning');return}
   notifyError(error,'save',{operation:'control_execution_create'});throw error
  }
 }
 const editExistingExecution=async(payload:ExecutionPayload)=>{
  const dep=editExecution?.department||department
  try{await updateControlExecution(tenant!.id,record,dep,editExecution!,payload);setEditExecution(null);await reload();notify(en?'Entry updated.':'Η καταχώριση ενημερώθηκε.','success')}
  catch(error){notifyError(error,'save',{operation:'control_execution_update'})}
 }
 const voidExecution=async(payload:{reason:string,actor:ControlActor})=>{
  const dep=cancelExecution?.department||department
  try{await voidControlExecution(tenant!.id,record,dep,cancelExecution!,payload);setCancelExecution(null);await reload();notify(en?'Entry voided.':'Η καταχώριση αναιρέθηκε.','success')}
  catch(error){notifyError(error,'save',{operation:'control_execution_void'})}
 }
 const deleteExecutionEntry=async(payload:{reason:string,actor:ControlActor})=>{
  const dep=deleteExecution?.department||department
  try{await voidControlExecution(tenant!.id,record,dep,deleteExecution!,{...payload,reason:`[DELETE] ${payload.reason.trim()}`});setDeleteExecution(null);await reload();notify(en?'Entry deleted.':'Η καταχώριση διαγράφηκε.','success')}
  catch(error){notifyError(error,'save',{operation:'control_execution_delete'})}
 }

 const historyActions=(h:HistoryRow)=>{
  return [
   (h.structuredData?.rows?.length as number)>0?{id:'entry-form',label:isExpiryControl(record)?(en?'Print change form':'Εκτύπωση εντύπου αλλαγών'):(en?'Print entry form':'Εκτύπωση εντύπου καταχώρισης'),icon:FileText,onClick:()=>printControlForm({record,department:h.department,execution:h})}:null,
   canEditHistory(h)?{id:'edit',label:en?'Edit entry':'Επεξεργασία καταχώρισης',icon:Pencil,onClick:()=>setEditExecution(h)}:null,
   canDeleteHistory(h)?{id:'delete',label:en?'Delete entry':'Διαγραφή καταχώρισης',icon:Trash2,tone:'danger',separatorBefore:true,onClick:()=>setDeleteExecution(h)}:null,
   canCancelHistory(h)?{id:'void',label:en?'Void entry':'Αναίρεση καταχώρισης',icon:RotateCcw,onClick:()=>setCancelExecution(h)}:null,
  ]
 }

 if(editing&&canModifyDefinition)return <ControlEditor initial={record} departmentOnly={editsOwnDepartmentOnly} fixedDepartment={editsOwnDepartmentOnly?(record.createdForDepartment||visibleDepartments[0]||''):''} onCancel={()=>navigate(recordUrl,{replace:true})} onSave={saveDefinition}/>

 if(executing){
  // Outside the window of its time, or nothing to record now (owner, 11/12/2026): not a dead end; the check, its next
  // window («Επόμενη: αύριο 08:00–10:00»), the way back and who to ask (the infection control team).
  if(!canExecute||heldBack(department)){
   const held=canExecute,win:RecordWindow=held?windowOf(department):{gated:true,state:'closed'}
   const next=win.state==='before'&&win.opens&&win.closes?{opens:win.opens,closes:win.closes}:nextRecordWindow(record,department)
   const why=win.state==='before'?(en?'The entry opens 1 hour before its time.':'Η καταχώριση ανοίγει 1 ώρα πριν την ώρα του ελέγχου.'):held||next?(en?'The time of this check has passed.':'Η ώρα του ελέγχου πέρασε.'):(en?'This check is not available for execution right now.':'Ο έλεγχος δεν είναι διαθέσιμος για καταχώριση αυτή τη στιγμή.')
   return <Page title={en?'Checks':'Έλεγχοι'}><div className="inline-empty control-held-screen"><Clock size={22} aria-hidden="true"/><strong>{language==='el'?record.title:record.titleEn||record.title}</strong><span>{[department&&depName(department),held||next?heldTextOf(win,language):''].filter(Boolean).join(' · ')}</span>{next&&<span className="control-held-next">{nextWindowText(next,new Date(),language)}</span>}<span>{why} {contactText(language)}</span><Button variant="secondary" onClick={()=>navigate(returnTo||recordUrl,{replace:true})}><ArrowLeft size={15}/> {en?'Back':'Επιστροφή'}</Button></div></Page>
  }
  return <Page fill><EntityRecordShell className="control-record-shell control-execution-record-shell workspace-fill" avatar={<ClipboardCheck size={19}/>} eyebrow={en?'Check':'Έλεγχος'} recordId={record.id} title={`${en?'Record check':'Καταχώριση ελέγχου'} · ${language==='el'?record.title:record.titleEn}`} subtitle={<>{`${department} · ${frequencyLabel(assignmentFrequency(record,department),language)}`}{entryMeta&&<> · <ControlEntryMeta meta={entryMeta} language={language}/></>}</>} tabs={[]} headerActions={entryExport?<ExportMenu items={entryExport}/>:null} onBack={()=>navigate(returnTo||recordUrl,{replace:true})}>
   <div className="record-section control-execution-page-card"><ControlExecutionEditor organizationId={tenant!.id} record={record} department={department} onExportChange={setEntryExport} onHeaderMeta={setEntryMeta} onDraftSaved={async()=>{await reload()}} onSave={saveExecution}/></div>
  </EntityRecordShell></Page>
 }

 // «Record» on the control's details and its executions only, not on every tab (owner, 7/11/2026).
 const recordTab=currentTab==='details'||currentTab==='history'
 const requestable=expiryControl?replacementCandidates(expiryItems(record,visibleDepartments),replacements.byRow,canExecuteDepartment):[]
 const headerActions=<>
  {canExecute&&visibleDepartments.length===1&&recordTab&&heldBack(department)&&<ActionButton label={heldHint(department)} title={heldHint(department)} tone="primary" disabled onClick={()=>{}}><PlayCircle size={15}/><span>{heldText(department)}</span></ActionButton>}
  {canExecute&&visibleDepartments.length===1&&recordTab&&!heldBack(department)&&<ActionButton label={en?'Record check':'Καταχώριση ελέγχου'} tone="primary" onClick={()=>navigate(`/controls/${controlId}?department=${encodeURIComponent(department)}&execute=1`)}><PlayCircle size={15}/><span>{en?'Record':'Καταχώριση'}</span></ActionButton>}
  {currentTab==='expiry'&&requestable.length>0&&<ActionButton label={en?`Send ${requestable.length} items for approval`:`Αποστολή ${requestable.length} υλικών προς έγκριση`} tone="primary" onClick={()=>setRequesting(true)}><Send size={15}/><span>{en?'For approval':'Προς έγκριση'} ({requestable.length})</span></ActionButton>}
  {canModifyDefinition&&<ActionButton label={en?'Edit check':'Επεξεργασία ελέγχου'} tone="edit" onClick={()=>navigate(`${recordUrl}?edit=1`)}><Pencil size={15}/><span>{en?'Edit':'Επεξεργασία'}</span></ActionButton>}
  {canRemoveDefinition&&<ActionButton label={canDeleteDraft?(en?'Delete check':'Διαγραφή ελέγχου'):(en?'Archive check':'Αρχειοθέτηση ελέγχου')} tone="danger" onClick={removeDefinition}><Trash2 size={15}/><span>{canDeleteDraft?(en?'Delete':'Διαγραφή'):(en?'Archive':'Αρχειοθέτηση')}</span></ActionButton>}
  {/* «Υλικά & λήξεις»: only its three choices (owner, 17/12/2026); elsewhere the record's print, PDF and data file. */}
  {currentTab==='expiry'&&expiryExport?<ExportMenu menuWidth={260} items={expiryExport}/>:<ExportMenu menuWidth={220} ownPrint onPrint={()=>printControl(false)} onPdf={()=>printControl(true)} items={[{id:'json',kind:'data',label:en?'Data file (JSON)':'Αρχείο δεδομένων',onClick:()=>downloadRecordJson(record as unknown as Record<string,unknown>,{filename:record?.id})}]} />}
 </>
 const subtitle=visibleDepartments.length===1?depName(visibleDepartments[0]):`${visibleDepartments.length} ${en?'departments':'τμήματα'}`

 return <Page fill><EntityRecordShell className="control-record-shell workspace-fill" avatar={<ClipboardCheck size={19}/>} eyebrow={en?'Check':'Έλεγχος'} recordId={record.id} title={language==='el'?record.title:record.titleEn} subtitle={`${subtitle} · ${record.id}`} status={<div className="control-status-stack">{expiry.expired>0&&<SignalBadge tone="danger">{expiry.expired} {en?'expired':(expiry.expired===1?'ληγμένο':'ληγμένα')}</SignalBadge>}{expiry.expiring>0&&<SignalBadge tone="warning">{expiry.expiring} {en?'expiring':(expiry.expiring===1?'λήγει':'λήγουν')}</SignalBadge>}{hasDraft&&<SignalBadge tone="info">{en?'Draft':'Πρόχειρη'}</SignalBadge>}<SignalBadge tone={status==='overdue'?'danger':status==='dueSoon'?'warning':'success'}>{status==='overdue'?(en?'Overdue':'Εκπρόθεσμος'):status==='dueSoon'?(en?'Due soon':'Πλησιάζει'):(en?'On schedule':'Εντός προγράμματος')}</SignalBadge></div>} headerActions={headerActions} recordNavigation={recordNavigation as RecordNavigation} tabs={[{id:'details',label:en?'Check details':'Στοιχεία ελέγχου',icon:LockKeyhole},{id:'departments',label:en?'Departments':'Τμήματα',icon:Building2},expiryControl&&{id:'expiry',label:en?'Items & expiry':'Υλικά & λήξεις',icon:CalendarX2},{id:'history',label:en?'Executions':'Εκτελέσεις',icon:FileClock}].filter(Boolean)} activeTab={currentTab} onTabChange={next=>{setTab(next);if(next==='history')setHistoryPage(1)}}>
  {currentTab==='details'&&<div className="record-view-stack control-record-view workspace-fill">
   <div className="control-record-cards">
    <section className="control-record-card">
     <SectionHeader title={en?'What is checked':'Τι ελέγχεται'}/>
     <DetailList className="control-record-details" sections={[{items:[
      {label:en?'Check type':'Είδος ελέγχου',value:controlTypeLabel(record.category,language,lists.controlTypes)},
      record.location&&{label:en?'Location':'Χώρος',value:listText(['environmentalLocations'],record.location)},
      record.equipment&&{label:en?'Equipment / point':'Εξοπλισμός / σημείο',value:listText(['equipment','surfacePoints'],record.equipment)},
      {label:en?'Criticality':'Κρισιμότητα',value:criticalityLabel(controlCriticality(record),language)},
      {label:en?'Evidence':'Τεκμήριο',value:requiresEvidence(record)?(en?'Required on every entry':'Υποχρεωτικό σε κάθε καταχώριση'):(en?'Optional':'Προαιρετικό')},
     ].filter(Boolean)}]}/>
     {assignments.length>0&&<div className="control-record-dept-chips" aria-label={en?'Departments':'Τμήματα'}>{assignments.map(({department:dep})=><span key={dep} className="control-dept-chip">{depName(dep)}</span>)}</div>}
    </section>
    <section className="control-record-card">
     <SectionHeader title={en?'Responsibility and schedule':'Υπευθυνότητα και προγραμματισμός'}/>
     <DetailList sections={[{items:[
      {label:en?'Responsible':'Υπεύθυνος',value:shownOwner(record)},
      {label:en?'Frequency':'Συχνότητα',value:controlFrequencyLabel(record,visibleDepartments,language)},
      !differentSchedules&&{label:en?'Execution times':'Ώρες εκτέλεσης',value:timesWithWindows(assignmentFrequency(record,visibleDepartments[0]))},
      {label:en?'Created by':'Δημιουργία από',value:<>{record.createdBy||sourceLabel}{record.createdBy&&<small>{sourceLabel}</small>}</>},
      record.updatedBy&&{label:en?'Last changed by':'Τελευταία αλλαγή από',value:record.updatedBy},
     ].filter(Boolean)}]}/>
    </section>
   </div>
   <section className="control-record-card control-record-guidance">
    <SectionHeader title={en?'Goal and instructions':'Στόχος και οδηγίες'}/>
    <DetailList className="control-record-texts" sections={[{items:[
     record.goal&&{label:en?'Goal':'Στόχος',value:record.goal,wide:true},
     record.acceptanceCriteria&&{label:en?'Acceptance criteria':'Κριτήρια αποδοχής',value:record.acceptanceCriteria,wide:true},
     (record.description||!(record.goal||record.acceptanceCriteria||record.guideNotes))&&{label:en?'Instructions':'Οδηγίες',value:(en&&record.descriptionEn)||record.description||(en?'No instructions.':'Δεν υπάρχουν οδηγίες.'),wide:true},
     record.guideNotes&&{label:en?'Guidance notes':'Σημειώσεις καθοδήγησης',value:record.guideNotes,wide:true},
     deviationActions(record,visibleDepartments[0],language)&&{label:en?'Actions on deviation':'Ενέργειες σε απόκλιση',value:deviationActions(record,visibleDepartments[0],language),wide:true},
    ].filter(Boolean)}]}/>
   </section>
   {record.id&&<LinkedActions sourceId={`${record.id}#`} prefix organizationId={tenant?.id} returnTab="details"/>}
  </div>}
  {currentTab==='departments'&&<div className="record-view-stack control-record-view workspace-fill">
   <section className="control-record-departments">
    <SectionHeader title={en?'Departments of this check':'Τμήματα του ελέγχου'} subtitle={`${assignments.length} ${en?(assignments.length===1?'department':'departments'):(assignments.length===1?'τμήμα':'τμήματα')}`} actions={periodChips}/>
    <RegistryTable sortable={false}
     className="control-ov-department-table"
     columns={[{key:'department',label:en?'Department':'Τμήμα'},{key:'responsible',label:en?'Responsible':'Υπεύθυνος'},{key:'schedule',label:en?'Schedule':'Πρόγραμμα'},...(differentLimits?[{key:'limits',label:en?'Limits':'Όρια'}]:[]),{key:'status',label:en?'Status':'Κατάσταση'},{key:'rate',label:`${en?'On-time adherence':'Εμπρόθεσμη τήρηση'} · ${periodShort(period,language).toLowerCase()}`},{key:'next',label:en?'Next entry':'Επόμενη καταχώριση'},{key:'last',label:en?'Last entry':'Τελευταία καταχώριση'},...(expiryControl&&assignments.some(({department:dep})=>!recordsFindingsOnly(record,dep))?[{key:'list',label:en?'Department list':'Λίστα τμήματος'}]:[]),{key:'action',label:'',ariaLabel:en?'Actions':'Ενέργειες',className:'control-ov-action-col'}]}
     rows={assignments}
     rowKey={row=>row.department}
     emptyTitle={en?'No departments':'Δεν υπάρχουν τμήματα'}
     renderRow={({department:dep,assignment:current})=>{const state=assignmentStatus(record,dep),draft=Boolean(current?.hasDraft),allowed=canExecuteDepartment(dep);return <tr className={`control-ov-department ${state}`}>
      <td><strong>{dep}</strong></td>
      <td>{personLabel(record.assignees?.[dep],language)||shownOwner(record)||'—'}</td>
      <td>{frequencyLabel(assignmentFrequency(record,dep),language)}{(assignmentFrequency(record,dep).times||[]).length>0&&<small>{timesWithWindows(assignmentFrequency(record,dep))}</small>}</td>
      {differentLimits&&<td>{limitsText(assignmentResponse(record,dep))||'—'}</td>}
      <td><div className="control-status-stack">{draft&&<SignalBadge tone="info">{en?'Draft':'Πρόχειρη'}</SignalBadge>}<SignalBadge tone={state==='overdue'?'danger':state==='dueSoon'?'warning':'success'}>{state==='overdue'?(en?'Overdue':'Εκπρόθεσμος'):state==='dueSoon'?(en?'Due soon':'Πλησιάζει'):(en?'On schedule':'Εντός προγράμματος')}</SignalBadge><small className="control-progress-text">{progressText(assignmentProgress(record,dep),language)}</small></div></td>
      <td>{lineOf(dep)?<><AdherenceFigure row={lineOf(dep)!} language={language}/>{lineOf(dep)!.missed>0&&<button type="button" className="control-missed-link" onClick={()=>setMissedOf({lines:[lineOf(dep)!],title:`${language==='el'?record.title:record.titleEn||record.title} · ${dep}`})}>{en?`${lineOf(dep)!.missed} missed`:`${lineOf(dep)!.missed} ${lineOf(dep)!.missed===1?'χαμένος':'χαμένοι'}`}</button>}</>:'—'}</td>
      <td className={state==='overdue'?'control-ov-late':''}>{fmt(current?.nextDueAt?assignmentNextDue(record,dep):null)}</td>
      <td>{fmt(current?.lastCompletedAt)}</td>
      {expiryControl&&assignments.some(({department:d})=>!recordsFindingsOnly(record,d))&&<td>{!recordsFindingsOnly(record,dep)&&<ActionButton label={en?`List of ${dep}`:`Λίστα: ${dep}`} tone="neutral" onClick={()=>setListDepartment(dep)}><ListChecks size={15}/><span>{en?'List':'Λίστα'} ({prefilledExpiryRows(record,dep).length})</span></ActionButton>}</td>}
      <td className="control-ov-action-col">{allowed&&assignments.length>1&&heldBack(dep)&&<ActionButton label={heldHint(dep)} title={heldHint(dep)} tone="primary" disabled onClick={()=>{}}><PlayCircle size={15}/><span>{heldText(dep)}</span></ActionButton>}{allowed&&assignments.length>1&&!heldBack(dep)&&<ActionButton label={draft?(en?'Continue draft entry':'Συνέχιση προσωρινής καταχώρισης'):(en?'Record check':'Καταχώριση ελέγχου')} tone="primary" onClick={()=>navigate(`/controls/${controlId}?department=${encodeURIComponent(dep)}&execute=1`)}><PlayCircle size={15}/><span>{draft?(en?'Continue':'Συνέχιση'):(en?'Record':'Καταχώριση')}</span></ActionButton>}</td>
     </tr>}}
    />
   </section>
   {listDepartment&&<ControlDepartmentListDialog record={record} department={listDepartment} language={language} onClose={()=>setListDepartment(null)}/>}
  </div>}
  {currentTab==='expiry'&&expiryControl&&<ControlExpiryPanel actorName={actor.name} onExportChange={setExpiryExport} sources={[{record,departments:visibleDepartments}]} canRemove={(_,dep)=>canExecuteDepartment(dep)} onRemove={item=>removeExpiryItem({item,organizationId:tenant!.id,actor,language,confirm,notify,notifyError,reload})} statusExtra={item=><ReplacementStatus item={replacements.byRow.get(rowKeyOf(item))} language={language}/>} language={language} locale={locale}/>}
  {requesting&&<ReplacementSubmitDialog items={requestable} departmentIdOf={dep=>record.departmentIdByName?.[dep]||null} onClose={()=>setRequesting(false)} onDone={async()=>{setRequesting(false);await replacements.reload()}}/>}
  {currentTab==='history'&&<section className="record-tab-panel control-history-panel workspace-fill"><div className="control-history-toolbar"><FilterBar end={periodSelect} activeAdvancedCount={(historyDepartment!=='all'?1:0)+(withMissed?1:0)} onClear={()=>{setHistoryDepartment('all');setHistoryPage(1);setWithMissed(false)}}>{assignments.length>1&&<FilterSelect label={en?'Department':'Τμήμα'} value={historyDepartment} onChange={value=>{setHistoryDepartment(value);setHistoryPage(1)}}><option value="all">{en?'All departments':'Όλα τα τμήματα'}</option>{assignments.map(({department:dep})=><option key={dep} value={dep}>{dep}</option>)}</FilterSelect>}<FilterSelect label={en?'Executions':'Εκτελέσεις'} value={withMissed?'missed':'done'} onChange={value=>setWithMissed(value==='missed')}><option value="done">{en?'Recorded only':'Μόνο καταχωρισμένες'}</option><option value="missed">{en?'With the missed':'Με τα χαμένα'}</option></FilterSelect></FilterBar></div>{adherence.lines.length>0&&<div className="control-history-adherence" aria-label={en?'Adherence per department':'Τήρηση ανά τμήμα'}>{adherence.lines.map(line=><button type="button" key={line.department} className={`control-history-adherence-item${historyDepartment===line.department?' is-active':''}`} aria-pressed={historyDepartment===line.department} onClick={()=>{setHistoryDepartment(historyDepartment===line.department?'all':line.department);setHistoryPage(1)}}><span>{line.department}</span><RateMeter rate={line.onTimeRate}/><small>{en?'done':'έγιναν'} {doneOf(line)} {en?'of':'από'} {line.expected}</small></button>)}</div>}<div className="record-tab-panel-body"><RegistryTable sort={{key:'at',dir:historyOrder}} onSort={()=>{setHistoryOrder(order=>order==='desc'?'asc':'desc');setHistoryPage(1)}}
    wrapperClassName="scroll-table"
    className="control-history-table"
    columns={[{key:'at',label:en?'Date / time':'Ημερομηνία / ώρα',sortable:true},{key:'department',label:en?'Department':'Τμήμα'},{key:'slot',label:en?'Check time':'Ώρα ελέγχου'},{key:'result',label:en?'Result':'Αποτέλεσμα'},{key:'by',label:en?'Recorded by':'Καταχώρισε'},{key:'notes',label:en?'Notes':'Σημειώσεις'},{key:'actions',label:'',className:'control-history-menu-col'}]}
    rows={shownHistory}
    rowKey={h=>h.id}
    emptyTitle={historyLoaded?(en?'No executions yet':'Δεν υπάρχουν ακόμη εκτελέσεις'):(en?'Loading executions…':'Φόρτωση εκτελέσεων…')}
    emptyText={historyLoaded?(en?'Entries appear here once the check is recorded.':'Οι καταχωρίσεις εμφανίζονται εδώ μόλις καταχωριστεί ο έλεγχος.'):undefined}
    rowProps={h=>({className:h.missed===true?'control-history-missed':h.status==='cancelled'?'control-history-cancelled':''})}
    renderRow={h=>{if(h.missed===true){const text=missedText(h.miss,language);return <><td><strong>{text.when}</strong></td><td>{h.department}</td><td>{text.times}</td><td><SignalBadge tone="danger">{en?'Missed':'Χάθηκε'}</SignalBadge></td><td>—</td><td>—</td><td/></>}const deleted=isDeletedExecution(h);const slot=timeOfEntry(h);return <><td><strong>{fmt(h.at)}</strong>{h.editedAt&&<small>{en?'Edited':'Επεξεργάστηκε'} {fmt(h.editedAt)}</small>}{h.status==='cancelled'&&<small>{deleted?(en?'Deleted':'Διαγράφηκε'):(en?'Voided':'Ακυρώθηκε')} {fmt(h.cancelledAt)}</small>}</td><td>{h.department}</td><td>{h.isExtra?<SignalBadge tone="warning">{en?'Extra':'Έκτακτη'}</SignalBadge>:slot?<><strong>{slot.time}</strong><small>{slot.onTime?(en?'On time':'Στην ώρα'):(en?'Late':'Με καθυστέρηση')}</small></>:'—'}</td><td>{h.isExtra&&h.status!=='cancelled'&&<><SignalBadge tone="warning">{en?'Extra entry':'Έκτακτη'}</SignalBadge><small>{h.extraReason}</small></>}{h.status==='cancelled'?<SignalBadge tone="danger">{deleted?(en?'Deleted':'Διαγράφηκε'):(en?'Voided':'Ακυρώθηκε')}</SignalBadge>:<><SignalBadge tone={h.hasFinding?'danger':'success'}>{structuredSummary(h,{record,language})}</SignalBadge>{h.resultText&&<small>{en?'Result details':'Αναλυτικό αποτέλεσμα'}: {h.resultText}</small>}{h.checkedPoints&&<small>{en?'Points checked':'Σημεία ελέγχου'}: {h.checkedPoints}</small>}<ControlEvidenceLinks evidence={h.evidence} language={language}/></>}</td><td title={h.email||undefined}><strong>{h.by||'—'}</strong>{h.editedBy&&<small>{en?'Last change':'Τελευταία αλλαγή'}: {h.editedBy}</small>}{h.status==='cancelled'&&<small>{deleted?(en?'Deleted by':'Διαγραφή από'):(en?'Voided by':'Αναίρεση')}: {h.cancelledBy||'—'}</small>}</td><td>{h.status==='cancelled'?cancellationText(h):(h.notes||'—')}</td><td className="open-record-cell control-history-menu-col"><OverflowMenu items={historyActions(h)} label={en?'Entry actions':'Ενέργειες καταχώρισης'} align="end"/></td></>}}
  /></div>{historyTotal>0&&<RegistryPagination language={language} page={historySafePage} totalPages={historyTotalPages} totalItems={historyTotal} pageSize={historyPageSize} onPageChange={setHistoryPage} onPageSizeChange={size=>{setHistoryPageSize(size);setHistoryPage(1)}}/>}</section>}
 </EntityRecordShell>
 {missedOf&&<ControlMissedDialog lines={missedOf.lines} title={missedOf.title} language={language} onClose={()=>setMissedOf(null)}/>}
 {editExecution&&<ControlExecutionModal organizationId={tenant!.id} record={record} department={editExecution.department||department} initialExecution={editExecution} onClose={()=>setEditExecution(null)} onSave={editExistingExecution}/>} 
 {cancelExecution&&<ControlCancellationModal execution={cancelExecution} onClose={()=>setCancelExecution(null)} onConfirm={voidExecution}/>} 
 {deleteExecution&&<ControlCancellationModal mode="delete" execution={deleteExecution} onClose={()=>setDeleteExecution(null)} onConfirm={deleteExecutionEntry}/>} 
 </Page>
}

