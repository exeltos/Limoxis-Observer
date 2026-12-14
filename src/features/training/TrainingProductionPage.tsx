import './trainingScreens.css'
import { formatDay } from '../../core/i18n/formatDay'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { useCallback,useEffect,useMemo,useRef,useState } from 'react'
import { useLocation,useNavigate,useParams } from 'react-router-dom'
import { Award, BookOpenCheck, Building2, CalendarRange, Contact, CheckCircle2, ClipboardCheck, FileText, Inbox, Pencil, Plus, Send, Trash2, Users, XCircle } from 'lucide-react'
import './trainingRecord.css'
import { Page } from '../../design-system/Page'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { Button } from '../../design-system/Button'
import { SaveButton } from '../../design-system/SaveButton'
import { AttachmentField } from '../../design-system/AttachmentField'
import { FilterBar,FilterDate,FilterSelect } from '../../design-system/FilterBar'

import { RecordTabPanel } from '../../design-system/RecordTabPanel'
import { formatActiveTime, loadProgramMaterialTimes } from './trainingMaterialTime'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { RecordActions } from '../../design-system/RecordActions'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryEmptyState } from '../../design-system/RegistryEmptyState'
import { RouteLoading } from '../../design-system/RouteLoading'
import { UI_ACTIONS } from '../../core/actions/actionPolicy'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useRegistryMemory } from '../../core/navigation/useRegistryMemory'
import { useEmployeesData } from '../employees/useEmployeesData'
import { InactiveEmployeeBadge, inactiveEmployeeCodes } from '../../design-system/InactiveEmployeeBadge'
import { loadDepartments } from '../management/departmentsService'
import { demoLibrarySeed } from '../management/managementData'
import { CAPABILITIES,ROLES,can } from '../../core/permissions/roles'
import { computedAssignmentStatus } from './trainingData'
import { deleteTrainingRecordAsync,deleteTrainingRequirementAsync,loadTrainingProgramDetailAsync,loadTrainingStateAsync,saveManagedTrainingStateAsync,saveTrainingRequirementAsync } from './trainingService'
import { sendTrainingInvitationsAsync } from './trainingInvitationService'
import { TrainingProgramForm,trainingProgramIsValid,trainingCategoryLabel,trainingMethodLabel,TrainingProgramDetails,trainingDeliveryKindLabel,TRAINING_DELIVERY_KINDS } from './TrainingProgramForm'
import { programOrganizerMap } from './trainingProgramDepartments'
import { TrainingParticipantsDialog } from './TrainingParticipantsDialog'
import { TrainingAssignDepartmentsDialog } from './TrainingAssignDepartmentsDialog'
import { assignDepartmentsAsync,loadDepartmentTargetsAsync,previewDepartmentAssignmentAsync,stopDepartmentTargetsAsync,syncDemoDepartmentTargets } from './trainingDepartmentAssignService'
import { departmentTargetsText } from './trainingDepartmentAssign'
import { loadTrainingParticipantCandidatesAsync } from './trainingParticipantCandidates'
import type { DepartmentAssignSelection,DepartmentTarget } from './trainingDepartmentAssign'
import { TrainingAssessmentEditor } from './TrainingAssessmentEditor'
import { TrainingResultsReview } from './TrainingResultsReview'
import { TrainingStatusBadge,trainingStatusLabels } from './TrainingStatusBadge'
import { TrainingMyView } from './TrainingMyView'
import { TrainingProgramView } from './TrainingProgramView'
import { trainingProgramPageMode } from './trainingDepartmentPrograms'
import { TrainingRequestsPanel } from './TrainingRequestsPanel'
import { isMaterialLink,removeMaterialLinkAsync,saveMaterialLinkAsync } from './trainingMaterialLinks'
import { AddMaterialLinkButton,MaterialLinkItem,TrainingMaterialLinkDialog } from './TrainingMaterialLinks'
import { TrainingPocketCards } from './TrainingPocketCards'
import { decideTrainingRequestAsync,loadTrainingRequestsAsync } from './trainingRequestService'
import { trainingDecisionNoticeLink,trainingDecisionNoticeText } from './trainingDecisionNotice'
import { useNotifications } from '../../core/notifications/NotificationContext'
import type { TrainingParticipationRequest } from './trainingMyView'
import { exportRegistry,trainingParticipationExport,trainingProgramsExport } from '../../core/export/registryExports'
import { ExcelFieldsDialog,pickColumns,tableFields } from '../../design-system/ExcelFieldsDialog'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { PrintOptionsDialog } from '../../design-system/PrintOptionsDialog'
import { printReport } from '../../core/export/reportDocument'
import { participantsReportDoc,programSheetDoc,programmesReportDoc,trainingPlanReportDoc } from './trainingReports'
import { ExportMenu } from '../../design-system/ExportMenu'
import { CanonicalTabs } from '../../design-system/CanonicalTabs'
import { TrainingCompetencePanel } from './TrainingCompetencePanel'
import { TrainingAnnualPlanPanel,planStateText } from './TrainingAnnualPlanPanel'
import { MONTHS,annualPlanExport,annualTrainingPlan } from './trainingAnnualPlan'
import { isStaffEmployee } from '../employees/staffCategory'
import { LinkedActions } from '../quality/LinkedActions'
import { hospitalToday } from '../../core/dates/hospitalDate'
import type { TrainingAssignment, TrainingEmployee, TrainingMaterial, TrainingProgram, TrainingProgramDraft, TrainingRequirement } from './trainingTypes'
import type { ExportItem } from '../../design-system/ExportMenu'
import type { CompetenceSummary } from './TrainingCompetencePanel'
// A department in the forms' choices, and a person entered by hand.
type DepartmentOption = { id?: string, name?: string }
type ManualEntry = { id?: string, name: string, department: string, email: string }
import type { TrainingState } from './trainingData'
import type { FeedbackContextValue } from '../../core/feedback/feedbackTypes'
import type { ReactNode, RefObject } from 'react'

// An open programme's details (questions, answers, evaluations), read over the lean register.
type ProgramDetail = { key: string, program?: TrainingProgram, assignments?: TrainingAssignment[] } | null
type Persist = (state: TrainingState, message: string) => Promise<boolean>
const LinkedActionsPanel = LinkedActions

const fmt=(v: unknown)=>formatDay(v)
// «31/7 – 29/8/2026» on one line (the year once when both dates fall in it).
function periodText(start: string|null|undefined,due: string|null|undefined){
 if(!start)return fmt(due)
 if(!due)return fmt(start)
 if(String(start).slice(0,4)!==String(due).slice(0,4))return `${fmt(start)} – ${fmt(due)}`
 return `${fmt(start).replace(/\/\d{4}$/,'')} – ${fmt(due)}`
}
const labels=trainingStatusLabels
const blankState: TrainingState={programs:[],assignments:[],certificates:[],requirements:[],emailOutbox:[],history:[]}
const isActiveEmployee=(employee: Pick<TrainingEmployee,'employmentStatus'>|null|undefined)=>!employee?.employmentStatus||String(employee.employmentStatus).toLowerCase()==='active'
// Hospital staff only: collaborating physicians and external collaborators can attend a training (participant picker)
// but are not counted in coverage and plans.
const isActiveStaff=(employee: TrainingEmployee)=>isStaffEmployee(employee)&&isActiveEmployee(employee)
// The register holds lean rows; the open programme's details (questions, answers, evaluations) go over them.
function withProgramDetail(state: TrainingState,detail: ProgramDetail|undefined): TrainingState{
 if(!detail?.program)return state
 const id=detail.program.id,byId=new Map((detail.assignments as TrainingAssignment[]).map(a=>[a.id,a]))
 return {...state,programs:state.programs.map(p=>p.id===id?{...p,...detail.program}:p),assignments:state.assignments.map(a=>a.programId===id&&byId.has(a.id)?{...a,...byId.get(a.id)}:a)}
}

export function TrainingProductionPage(){
 // The employees service is not typed yet: Training reads the fields TrainingEmployee declares.
 const {programId}=useParams(),navigate=useNavigate(),location=useLocation(),registry=useRegistryMemory('training-programs'),{language,t}=useLanguage(),en=language==='en',{tenant,role,membership,isDemo}=useTenant(),{notify,notifyError,confirm}=useFeedback(),notifications=useNotifications(),employees=useEmployeesData().data as TrainingEmployee[]
 const printBlocked=()=>notify(en?'Allow pop-ups to print.':'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.','error')
 // The pocket cards' export and test, in the top bar instead of «Δημιουργία» (owner, 06/12/2026).
 const [pocketActions,setPocketActions]=useState<ReactNode>(null)
 const [leanState,setState]=useState<TrainingState>(blankState),[detail,setDetail]=useState<ProgramDetail|undefined>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[status,setStatus]=useState('all'),[category,setCategory]=useState('all'),[deliveryKind,setDeliveryKind]=useState('all'),[departmentFilter,setDepartmentFilter]=useState('all'),[dateFrom,setDateFrom]=useState(''),[dateTo,setDateTo]=useState(''),[page,setPage]=useState(1),[pageSize,setPageSize]=useState(15),[departments,setDepartments]=useState<DepartmentOption[]>([]),[sort,setSort]=useState({key:'title',dir:'asc'}),[trainingView,setTrainingView]=useState(()=>location.state?.trainingView==='requests'?'requests':location.state?.trainingView==='cards'?'cards':'programs'),[excelOpen,setExcelOpen]=useState<string|false>(false),[printDialog,setPrintDialog]=useState<string|null>(null)
 const canManage=can(role,CAPABILITIES.MANAGE_TRAINING,membership?.capabilities??[],membership?.customCapabilities??[]),managerView=role===ROLES.DEPARTMENT_MANAGER&&!canManage
 const openKey=useRef(programId);openKey.current=programId
 const loadDetail=useCallback(async (key: string|undefined): Promise<ProgramDetail>=>key&&canManage?{key,...await loadTrainingProgramDetailAsync(tenant?.id as string,key)}:null,[tenant?.id,canManage])
 const detailOrLeave=useCallback((key: string|undefined)=>loadDetail(key).catch(error=>{notifyError(error,'load',{operation:'training_program_load'});navigate('/training');return null}),[loadDetail,notifyError,navigate])
 const readAll=useCallback(async (withDetail: boolean)=>{if(!tenant?.id)return;setLoading(true);try{const [next,nextDetail]=await Promise.all([loadTrainingStateAsync(tenant.id),withDetail?detailOrLeave(openKey.current):undefined]);setState(next);if(withDetail)setDetail(nextDetail)}catch(error){notifyError(error,'load',{operation:'training_load'})}finally{setLoading(false)}},[tenant?.id,notifyError,detailOrLeave])
 const reload=useCallback(()=>readAll(true),[readAll])
 useEffect(()=>{void readAll(false)},[readAll])
 // Opening a programme reads its details; until they arrive the record waits (a save never goes out from a lean row).
 useEffect(()=>{let active=true;if(!programId||!canManage||!tenant?.id)return()=>{active=false};void detailOrLeave(programId).then(next=>{if(active&&next)setDetail(next)});return()=>{active=false}},[programId,canManage,tenant?.id,detailOrLeave])
 const state=useMemo(()=>detail?.key===programId?withProgramDetail(leanState,detail):leanState,[leanState,detail,programId])
 // «Και όσοι προστεθούν αργότερα στα τμήματα» in the Demo: the newcomers of a followed department are added (in a hospital the database trigger does it).
 useEffect(()=>{if(!isDemo||loading||!employees?.length)return;const next=syncDemoDepartmentTargets(employees,departments);if(next)setState(next)},[isDemo,loading,employees,departments])
 // loadDepartments is a plain cloud call with no demo awareness — calling it
 // with tenant.id='demo-hospital' (not a real UUID) fails with a Postgres 400.
 useEffect(()=>{let active=true;if(isDemo){setDepartments(demoLibrarySeed.departments.map(([elName,enName])=>({id:elName,name:elName,nameEn:enName})));return()=>{active=false}}if(!tenant?.id)return;loadDepartments(tenant.id).then(rows=>{if(active)setDepartments((rows||[]).filter(x=>x.is_active!==false))}).catch(()=>{if(active)setDepartments([])});return()=>{active=false}},[isDemo,tenant?.id])
 // «Αιτήσεις συμμετοχής» (owner, 20/11/2026): the requests of the people who asked to attend a programme.
 const [requests,setRequests]=useState<TrainingParticipationRequest[]>([]),[decisionBusy,setDecisionBusy]=useState<string|null>(null)
 useEffect(()=>{let active=true;if(!canManage||!tenant?.id)return()=>{active=false};loadTrainingRequestsAsync(tenant.id).then(rows=>{if(active)setRequests(rows)}).catch(()=>{if(active)setRequests([])});return()=>{active=false}},[canManage,tenant?.id])
 const pendingRequests=requests.filter(request=>request.status==='pending')
 async function decideRequest(request: TrainingParticipationRequest,accept: boolean,reason=''){
  if(decisionBusy)return
  setDecisionBusy(request.id)
  try{setRequests(await decideTrainingRequestAsync(tenant!.id,request,accept,reason));if(accept)await reload()
  // The requester's notice in the bell: the database writes it in a hospital; the Demo (whose one user is the requester) adds it here.
  if(isDemo){const program=state.programs.find(item=>item.id===request.programId);notifications.addAnnouncement({...trainingDecisionNoticeText(accept?'accepted':'rejected',program?.title||request.programTitle,reason.trim(),'el'),priority:'normal',audienceType:'all',audienceValues:[],requiresAck:false,startAt:'',endAt:'',linkPath:trainingDecisionNoticeLink(request.id,accept?'accepted':'rejected')})}
  notify(accept?(en?'The request was accepted; the training was assigned.':'Η αίτηση έγινε δεκτή· η εκπαίδευση ανατέθηκε.'):(en?'The request was rejected.':'Η αίτηση απορρίφθηκε.'),'success')}
  catch(error){notifyError(error,'save',{operation:'training_decide_participation'})}
  finally{setDecisionBusy(null)}
 }
 async function persist(next: TrainingState,success: string){if(!canManage)return false;setBusy(true);try{const saved=await saveManagedTrainingStateAsync(tenant!.id,next),nextDetail=await detailOrLeave(openKey.current);setState(saved);setDetail(nextDetail);if(success)notify(success,'success');return true}catch(error){notifyError(error,'save',{operation:'training_save'});return false}finally{setBusy(false)}}
 const [planYear,setPlanYear]=useState(()=>new Date().getFullYear())
 // «Competence» reports its figures and its «Export» up to the page (cards and top bar).
 const [,setCompetence]=useState<CompetenceSummary|null>(null),[competenceExport,setCompetenceExport]=useState<ExportItem[]|null>(null)
 const annualPlan=useMemo(()=>annualTrainingPlan({programs:state.programs,assignments:state.assignments,certificates:state.certificates,requirements:state.requirements||[],employees:(employees||[]).filter(isActiveStaff),year:planYear}),[state,employees,planYear])
 const assignments=useMemo(()=>state.assignments.map((x): TrainingAssignment=>({...x,computedStatus:computedAssignmentStatus(x)})),[state.assignments])
 // «Τμήμα» (owner, 18/11/2026): the department that organised or planned the programme.
 const programDepartments=useMemo(()=>programOrganizerMap(state.programs,employees||[]),[state.programs,employees])
 const departmentChoices=useMemo(()=>[...new Set([...programDepartments.values()].filter(Boolean))].sort((a,b)=>a.localeCompare(b,language)),[programDepartments,language])
 // Everything the row shows (owner, 19/11/2026: the searches find everything).
 const participantCounts=useMemo(()=>{const map=new Map<unknown, {total: number,done: number}>();for(const a of assignments){const item=map.get(a.programId)||{total:0,done:0};item.total+=1;if(a.computedStatus==='completed')item.done+=1;map.set(a.programId,item)}return map},[assignments])
 const programs=state.programs.filter(x=>(status==='all'||x.status===status)&&(category==='all'||x.category===category)&&(deliveryKind==='all'||(x.deliveryKind||'')===(deliveryKind==='none'?'':deliveryKind))&&(departmentFilter==='all'||programDepartments.get(x.id)===departmentFilter)&&programInRange(x,dateFrom,dateTo)&&matchesSearch(query,[x.id,x.title,x.owner,x.trainer,x.audience,trainingCategoryLabel(x.category,language),trainingMethodLabel(x.method,language),x.deliveryKind?trainingDeliveryKindLabel(x.deliveryKind,language):'',programDepartments.get(x.id),periodText(x.startDate,x.dueDate),(status=>labels[status]?.[en?1:0]||status)(shownStatus(x,participantCounts.get(x.id)))])),categories=[...new Set(state.programs.map(x=>x.category).filter(Boolean))]
 const programSortAccessors=useMemo((): Record<string, (x: TrainingProgram)=>unknown>=>({title:x=>x.title||'',trainer:x=>x.trainer||x.owner||'',audience:x=>programDepartments.get(x.id)||'',kind:x=>x.deliveryKind?trainingDeliveryKindLabel(x.deliveryKind,language):'',period:x=>x.dueDate||x.startDate||'',participants:x=>participantCounts.get(x.id)?.total??0,status:x=>labels[x.status]?.[en?1:0]||x.status||''}),[en,participantCounts,programDepartments,language])
 const sortedPrograms=useMemo(()=>{const list=[...programs];const get=programSortAccessors[sort.key]||programSortAccessors.title;list.sort((a,b)=>{const av=get(a),bv=get(b);const cmp=typeof av==='number'&&typeof bv==='number'?av-bv:String(av).localeCompare(String(bv),language);return sort.dir==='asc'?cmp:-cmp});return list},[programs,sort,programSortAccessors,language])
 function toggleProgramSort(key: string){setSort(current=>current.key===key?{key,dir:current.dir==='asc'?'desc':'asc'}:{key,dir:'asc'})}
  useEffect(()=>setPage(1),[query,status,category,dateFrom,dateTo,pageSize])
 const totalPages=Math.max(1,Math.ceil(programs.length/pageSize)),safePage=Math.min(page,totalPages),pagedPrograms=sortedPrograms.slice((safePage-1)*pageSize,safePage*pageSize)
 const selected=state.programs.find(x=>x.id===programId),selectedAssignments=selected?assignments.filter(x=>x.programId===selected.id):[]
 const overdue=assignments.filter(x=>x.computedStatus==='overdue').length
 if(loading||(selected&&canManage&&(detail?.key!==programId||(!isDemo&&!detail?.program))))return <RouteLoading/>
 if(selected&&canManage)return <ProgramRecord en={en} language={language} organizationId={tenant!.id} program={selected} pendingRequests={pendingRequests.filter(request=>request.programId===selected.id)} onShowRequests={()=>{setTrainingView('requests');navigate('/training')}} assignments={selectedAssignments} state={state} employees={employees||[]} departments={departments} busy={busy} notify={notify} notifyError={notifyError} confirm={confirm} reload={reload} onBack={location.state?.limoxisFrom?undefined:()=>navigate('/training')} onPersist={persist} onDelete={async()=>{if(selectedAssignments.length){notify(en?'The programme has participants and cannot be deleted.':'Το πρόγραμμα έχει συμμετέχοντες και δεν μπορεί να διαγραφεί.','warning');return}if(!await confirm({title:en?'Delete programme':'Διαγραφή προγράμματος',message:en?'Delete this training programme?':'Να διαγραφεί το πρόγραμμα εκπαίδευσης;',danger:true}))return;await deleteTrainingRecordAsync(tenant!.id,selected.id);navigate('/training');await reload()}}/>
 // Everyone else opens a programme read-only (owner, 21/11/2026: TrainingProgramView); «Πίσω» keeps the list's choice.
 if(selected&&trainingProgramPageMode({canManage,found:true})==='readonly')return <TrainingProgramView program={selected} state={state} language={language} isDemo={isDemo} organizationId={tenant?.id||null} departments={departments} employees={employees||[]} onStateChange={setState} onBack={location.state?.limoxisFrom?undefined:()=>navigate('/training',{state:location.state?.trainingMyView?{trainingMyView:location.state.trainingMyView}:undefined})}/>
 // The departments that do not manage training (owner, 20/11/2026): «Οι δικές μου | Του τμήματός μου | Όλο το νοσοκομείο» (TrainingMyView).
 if(!canManage)return <TrainingMyView state={state} language={language} managerView={managerView} isDemo={isDemo} organizationId={tenant?.id||null} departments={departments} employees={employees||[]} canManageTraining={canManage} onStateChange={setState}/>
 async function saveRequirement(requirement: TrainingRequirement){setBusy(true);try{setState(await saveTrainingRequirementAsync(tenant!.id,requirement,state));notify(en?'Requirement saved.':'Η απαίτηση αποθηκεύτηκε.','success');return true}catch(error){notifyError(error,'save',{operation:'training_requirement_save'});return false}finally{setBusy(false)}}
 async function removeRequirement(requirement: TrainingRequirement){if(!await confirm({title:en?'Delete requirement':'Διαγραφή απαίτησης',message:en?`Delete “${requirement.title}”? Completed training records are not affected.`:`Να διαγραφεί η απαίτηση «${requirement.title}»; Οι ολοκληρωμένες εκπαιδεύσεις δεν επηρεάζονται.`,danger:true}))return;setBusy(true);try{setState(await deleteTrainingRequirementAsync(tenant!.id,requirement.id,state));notify(en?'Requirement deleted.':'Η απαίτηση διαγράφηκε.','success')}catch(error){notifyError(error,'delete',{operation:'training_requirement_delete'})}finally{setBusy(false)}}
 function pageAction(action: string){if(action===UI_ACTIONS.CREATE)navigate('/training/new')}
 function openProgram(id: string){registry.openRecord(navigate,`/training/${id}`,id,programs.map(x=>x.id))}
 // «Report & indicators» sits in the Export menu, so the top bar keeps two buttons.
 // The tables behind print and Excel: the programmes as filtered, and their participants.
 const periodLabel=dateFrom||dateTo?`${dateFrom?dateFrom.split('-').reverse().join('/'):'…'} – ${dateTo?dateTo.split('-').reverse().join('/'):'…'}`:''
 const programmesTable=()=>trainingProgramsExport(sortedPrograms,assignments,{en,statusLabel:v=>labels[v]?.[en?1:0]||v||'',categoryLabel:v=>trainingCategoryLabel(v,language)})
 const participationTable=()=>{const ids=new Set(sortedPrograms.map(p=>p.id));return trainingParticipationExport(assignments.filter(a=>ids.has(a.programId as string)),state.programs,state.certificates,{en,statusLabel:v=>labels[v]?.[en?1:0]||v||''})}
 const programsWithParticipants=new Set(assignments.map(a=>a.programId))
 const toggleStatus=(value: string)=>setStatus(current=>current===value?'all':value)
 const totals=<RegistryTotals label={t('trainingTotals.label')} items={[
  {key:'all',always:true,value:programs.length,label:t('trainingTotals.programmes')},
  {key:'planned',value:programs.filter(x=>x.status==='planned').length,label:t('trainingTotals.planned'),active:status==='planned',onClick:()=>toggleStatus('planned')},
  {key:'active',value:programs.filter(x=>x.status==='active').length,label:t('trainingTotals.active'),active:status==='active',onClick:()=>toggleStatus('active')},
  {key:'completed',value:programs.filter(x=>x.status==='completed').length,label:t('trainingTotals.completed'),active:status==='completed',onClick:()=>toggleStatus('completed')},
  {key:'participations',value:assignments.filter(a=>programs.some(p=>p.id===a.programId)).length,label:t('trainingTotals.participations')},
  {key:'empty',value:programs.filter(p=>!programsWithParticipants.has(p.id)).length,label:t('trainingTotals.withoutParticipants')},
 ]}/>
 const reportItem=canManage&&can(role,CAPABILITIES.VIEW_ANALYSIS,membership?.capabilities??[],membership?.customCapabilities??[])?[{id:'report',kind:'report',label:en?'Report & indicators':'Αναφορά & δείκτες',onClick:()=>navigate('/analysis?tab=training')}]:[]
 return <Page fill title={en?'Training':'Εκπαίδευση'} subtitle={en?'Training programmes, participation and competency monitoring.':'Προγράμματα εκπαίδευσης, συμμετοχές και παρακολούθηση επάρκειας.'} actions={<div className="row-actions">{canManage&&trainingView==='plan'&&<ExportMenu items={[{id:'plan-print',kind:'print',label:en?'Print: plan':'Εκτύπωση: πλάνο',onClick:()=>setPrintDialog('plan')},{id:'plan-excel',kind:'excel',label:t('exportFields.menuLabel'),disabled:!annualPlan.rows.length&&!annualPlan.needs.length,onClick:()=>setExcelOpen('plan')},...reportItem]}/>}{canManage&&trainingView==='programs'&&<ExportMenu items={[{id:'programmes-print',kind:'print',label:en?'Print: programmes report':'Εκτύπωση: αναφορά προγραμμάτων',disabled:!sortedPrograms.length,onClick:()=>setPrintDialog('programmes')},{id:'participation-print',kind:'print',label:en?'Print: participants per programme':'Εκτύπωση: συμμετέχοντες ανά πρόγραμμα',disabled:!assignments.length,onClick:()=>{if(!printReport(participantsReportDoc({programs:sortedPrograms,assignments,language,statusLabel:v=>labels[v]?.[en?1:0]||v||'',period:periodLabel}),{}))printBlocked()}},{id:'training-excel',kind:'excel',label:t('exportFields.menuLabel'),disabled:!sortedPrograms.length,onClick:()=>setExcelOpen('programs')},...reportItem]}/>}{canManage&&trainingView==='competence'&&competenceExport&&<ExportMenu items={[...competenceExport,...reportItem]}/>}{canManage&&trainingView==='cards'&&pocketActions}<RecordActions actions={canManage&&trainingView!=='cards'?[UI_ACTIONS.CREATE]:[]} resourceCapability={CAPABILITIES.VIEW_TRAINING} actionCapabilities={{[UI_ACTIONS.CREATE]:CAPABILITIES.MANAGE_TRAINING}} onAction={pageAction}/></div>}>
  {canManage&&<CanonicalTabs value={trainingView} onChange={setTrainingView} ariaLabel={en?'Training view':'Προβολή εκπαίδευσης'} items={[{value:'programs',label:en?'Programmes':'Προγράμματα',icon:BookOpenCheck,count:overdue||null},{value:'plan',label:en?'Annual plan':'Ετήσιο πλάνο',icon:CalendarRange},{value:'competence',label:en?'Competence':'Επάρκεια',icon:Award,count:annualPlan.totals.uncovered||null},{value:'requests',label:en?'Participation requests':'Αιτήσεις συμμετοχής',icon:Inbox,count:pendingRequests.length||null},{value:'cards',label:en?'Pocket cards':'Κάρτες τσέπης',icon:Contact}]}/>}
  <section className="surface registry-workspace training-registry workspace-column workspace-fill">{canManage&&trainingView==='cards'?<TrainingPocketCards language={language} initialKey={location.state?.pocketCard} onActions={setPocketActions}/>:canManage&&trainingView==='requests'?<TrainingRequestsPanel requests={requests} programs={state.programs} language={language} busyId={decisionBusy} onDecide={decideRequest}/>:canManage&&trainingView==='plan'?<TrainingAnnualPlanPanel plan={annualPlan} year={planYear} onYearChange={setPlanYear} language={language} canManage={canManage} section="programmes" onShowRetraining={()=>setTrainingView('competence')}/>:canManage&&trainingView==='competence'?<TrainingCompetencePanel state={state} employees={employees||[]} departments={departments} language={language} locale={en?'en-GB':'el-GR'} canManage={canManage} busy={busy} onSaveRequirement={saveRequirement} onDeleteRequirement={removeRequirement} onSummaryChange={setCompetence} onExportChange={setCompetenceExport} monthly={<TrainingAnnualPlanPanel plan={annualPlan} year={planYear} onYearChange={setPlanYear} language={language} canManage={canManage} section="retraining" onShowRetraining={()=>setTrainingView('competence')}/>} monthlyCount={annualPlan.totals.uncovered||null}/>:canManage?<><FilterBar query={query} onQueryChange={setQuery} placeholder={en?'Search...':'Αναζήτηση...'} end={totals} activeAdvancedCount={(status==='all'?0:1)+(category==='all'?0:1)+(deliveryKind==='all'?0:1)+(departmentFilter==='all'?0:1)+(dateFrom?1:0)+(dateTo?1:0)} onClear={()=>{setQuery('');setStatus('all');setCategory('all');setDeliveryKind('all');setDepartmentFilter('all');setDateFrom('');setDateTo('')}}><FilterSelect label={en?'Status':'Κατάσταση'} value={status} onChange={setStatus}><option value="all">{en?'All':'Όλα'}</option><option value="active">{en?'Active':'Ενεργά'}</option><option value="planned">{en?'Planned':'Προγραμματισμένα'}</option><option value="completed">{en?'Completed':'Ολοκληρωμένα'}</option></FilterSelect><FilterSelect label={en?'Category':'Κατηγορία'} value={category} onChange={setCategory}><option value="all">{en?'All':'Όλες'}</option>{categories.map(x=><option key={x} value={x}>{trainingCategoryLabel(x,language)}</option>)}</FilterSelect><FilterSelect label={en?'Training type':'Είδος'} value={deliveryKind} onChange={setDeliveryKind}><option value="all">{en?'All':'Όλα'}</option>{TRAINING_DELIVERY_KINDS.map(x=><option key={x} value={x}>{trainingDeliveryKindLabel(x,language)}</option>)}<option value="none">{en?'Not set':'Χωρίς είδος'}</option></FilterSelect><FilterSelect label={en?'Organising department':'Τμήμα διοργάνωσης'} value={departmentFilter} onChange={setDepartmentFilter}><option value="all">{en?'All':'Όλα'}</option>{departmentChoices.map(x=><option key={x} value={x}>{x}</option>)}</FilterSelect><FilterDate label={en?'From':'Από'} value={dateFrom} onChange={setDateFrom}/><FilterDate label={en?'To':'Έως'} value={dateTo} onChange={setDateTo}/></FilterBar><Programs rows={pagedPrograms} counts={participantCounts} departmentsOf={programDepartments} filtered={state.programs.length>0} onClearFilters={()=>{setQuery('');setStatus('all');setCategory('all');setDeliveryKind('all');setDepartmentFilter('all');setDateFrom('');setDateTo('')}} onCreate={canManage?()=>pageAction(UI_ACTIONS.CREATE):null} en={en} language={language} onOpen={openProgram} registry={registry} toggleSort={toggleProgramSort} sort={sort}/><RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={programs.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize}/></>:null}</section>
  {excelOpen==='plan'&&<ExcelFieldsDialog storageKey="limoxis.training.plan.excel" fields={tableFields(annualPlanExport(annualPlan,{en,stateLabel:v=>planStateText(v,en)}))} onClose={()=>setExcelOpen(false)} onConfirm={keys=>{exportRegistry(pickColumns(annualPlanExport(annualPlan,{en,stateLabel:v=>planStateText(v,en)}),keys));setExcelOpen(false)}}/>}
  {printDialog==='programmes'&&<PrintOptionsDialog storageKey="limoxis.training.print.programmes" title={en?'Programmes report':'Αναφορά προγραμμάτων'} options={[{key:'groupBy',label:en?'Group':'Ομαδοποίηση',choices:[{value:'month',label:en?'By month':'Ανά μήνα'},{value:'organiser',label:en?'By organiser':'Ανά διοργανωτή'},{value:'none',label:en?'One table':'Ένας πίνακας'}]}]} onClose={()=>setPrintDialog(null)} onConfirm={({groupBy})=>{setPrintDialog(null);if(!printReport(programmesReportDoc({programs:sortedPrograms,assignments,language,groupBy,statusLabel:v=>labels[v]?.[en?1:0]||v||'',period:periodLabel}),{}))printBlocked()}}/>}
  {printDialog==='plan'&&<PrintOptionsDialog storageKey="limoxis.training.print.plan" title={en?`Training plan ${planYear}`:`Πλάνο εκπαίδευσης ${planYear}`} options={[{key:'period',label:en?'Period':'Περίοδος',choices:[{value:'year',label:en?'Whole year':'Όλο το έτος'},...MONTHS[en?'en':'el'].map((name,index)=>({value:String(index),label:name}))]},{key:'content',label:en?'Content':'Περιεχόμενο',choices:[{value:'actual',label:en?'Planned and what happened':'Προγραμματισμός και τι έγινε'},{value:'planned',label:en?'Planned only':'Μόνο προγραμματισμός'}]}]} onClose={()=>setPrintDialog(null)} onConfirm={({period,content})=>{setPrintDialog(null);if(!printReport(trainingPlanReportDoc({programs:state.programs,assignments,year:planYear,month:period==='year'?null:Number(period),withActual:content==='actual',language,stateLabel:v=>labels[v]?.[en?1:0]||v||''}),{}))printBlocked()}}/>}
  {excelOpen==='programs'&&<ExcelFieldsDialog storageKey="limoxis.training.excel" layouts={[{value:'programmes',label:en?'Programmes':'Προγράμματα'},{value:'participants',label:en?'Participants':'Συμμετέχοντες'}]} fields={layout=>tableFields(layout==='participants'?participationTable():programmesTable())} onClose={()=>setExcelOpen(false)} onConfirm={(keys,layout)=>{exportRegistry(pickColumns(layout==='participants'?participationTable():programmesTable(),keys));setExcelOpen(false)}}/>}
 </Page>
}

interface ProgramRecordProps { pendingRequests?: TrainingParticipationRequest[], onShowRequests?: ()=>void, en: boolean, language: string, organizationId: string, program: TrainingProgram, assignments: TrainingAssignment[], state: TrainingState, employees: TrainingEmployee[], departments: DepartmentOption[], busy: boolean, notify: FeedbackContextValue['notify'], notifyError: FeedbackContextValue['notifyError'], confirm: FeedbackContextValue['confirm'], reload: ()=>unknown, onBack?: ()=>unknown, onPersist: Persist, onDelete: ()=>void }
function ProgramRecord({pendingRequests=[],onShowRequests,en,language,organizationId,program,assignments,state,employees,departments,busy,notify,notifyError,confirm,reload,onBack,onPersist,onDelete}: ProgramRecordProps){
 const [sheet,setSheet]=useState<string|null>(null)
 const [tab,setTab]=useState('overview'),[dialog,setDialog]=useState<{type: string}|null>(null),[mailBusy,setMailBusy]=useState(false),[editing,setEditing]=useState(false),[draft,setDraft]=useState<TrainingProgramDraft>(program)
 useEffect(()=>{setDraft(program);setEditing(false)},[program])
 // «Ανάθεση σε τμήματα» (owner, 21/11/2026): the departments the programme follows for people added later.
 const [targets,setTargets]=useState<DepartmentTarget[]>([]),[assignBusy,setAssignBusy]=useState(false)
 const loadTargets=useCallback(()=>loadDepartmentTargetsAsync(organizationId,program).then(setTargets).catch(()=>setTargets([])),[organizationId,program])
 useEffect(()=>{void loadTargets()},[loadTargets])
 const programOpen=program.status!=='completed'&&program.status!=='cancelled'
 // «Προσθήκη συμμετεχόντων»: in a hospital the staff list comes from the server (training_participant_candidate_list), so a
 // training manager without access to the staff register still sees it; in the Demo, the staff already loaded.
 const [candidates,setCandidates]=useState<TrainingEmployee[]|null>(null),pickerOpen=dialog?.type==='participants'
 useEffect(()=>{if(!pickerOpen){setCandidates(null);return}let active=true;loadTrainingParticipantCandidatesAsync(organizationId,employees).then(rows=>{if(active)setCandidates(rows)}).catch(error=>{if(!active)return;notifyError(error,'load',{operation:'training_participant_candidate_list'});setCandidates(employees)});return()=>{active=false}},[pickerOpen,organizationId,employees,notifyError])
 const previewAssign=(selection: DepartmentAssignSelection)=>previewDepartmentAssignmentAsync(organizationId,program,selection,{employees,assignments:state.assignments,departments})
 async function assignToDepartments(selection: DepartmentAssignSelection){
  setAssignBusy(true)
  try{const {result}=await assignDepartmentsAsync(organizationId,program,selection,{employees,departments});await reload();await loadTargets();setDialog(null)
   notify(en?`${result.added} ${result.added===1?'participant':'participants'} added${result.already?` · ${result.already} already participating`:''}.`:`${result.added===1?'Προστέθηκε':'Προστέθηκαν'} ${result.added} ${result.added===1?'συμμετέχων':'συμμετέχοντες'}${result.already?` · ${result.already} συμμετείχαν ήδη`:''}.`,'success')}
  catch(error){notifyError(error,'save',{operation:'training_assign_departments'})}
  finally{setAssignBusy(false)}
 }
 async function stopTargets(){
  if(!await confirm({title:en?'Stop adding automatically':'Διακοπή αυτόματης προσθήκης',message:en?'People added to these departments later will no longer be added. The participants already added stay.':'Όσοι προστεθούν αργότερα στα τμήματα δεν θα προστίθενται πια. Οι συμμετέχοντες που προστέθηκαν μένουν.',confirmLabel:en?'Stop':'Διακοπή'}))return
  setAssignBusy(true)
  try{await stopDepartmentTargetsAsync(organizationId,targets);await loadTargets();notify(en?'Automatic adding stopped.':'Η αυτόματη προσθήκη σταμάτησε.','success')}
  catch(error){notifyError(error,'save',{operation:'training_stop_department_target'})}
  finally{setAssignBusy(false)}
 }
 // The active reading time of each participant on the programme's files (only a saved programme has any).
 const [materialSeconds,setMaterialSeconds]=useState(()=>new Map<unknown, number>())
 useEffect(()=>{let active=true;if(!program.dbId)return()=>{active=false};loadProgramMaterialTimes(program.dbId).then(rows=>{if(!active)return;const map=new Map();for(const row of rows)map.set(row.assignment_id,(map.get(row.assignment_id)||0)+(row.active_seconds||0));setMaterialSeconds(map)}).catch(()=>{});return()=>{active=false}},[program.dbId,tab])
 const tabs=[{id:'overview',label:en?'Overview':'Σύνοψη',icon:CheckCircle2},{id:'participants',label:en?'Participants':'Συμμετέχοντες',icon:Users},{id:'materials',label:en?'Material':'Υλικό',icon:FileText},{id:'assessment',label:en?'Knowledge test':'Τεστ γνώσεων',icon:ClipboardCheck},{id:'results',label:en?'Results':'Αποτελέσματα',icon:Award}]
 async function sendForms(rows: TrainingAssignment[]){const recipients=rows.filter(row=>row.email&&row.status!=='completed'&&!row.feedbackSubmittedAt);if(!recipients.length){notify(en?'Select at least one participant with an email who has not submitted the form.':'Επιλέξτε τουλάχιστον έναν συμμετέχοντα με email που δεν έχει ήδη υποβάλει τη φόρμα.','warning');return}setMailBusy(true);try{await sendTrainingInvitationsAsync(recipients.map(row=>row.id),language,organizationId);notify(en?`Evaluation form sent to ${recipients.length} participant${recipients.length===1?'':'s'}.`:`Η φόρμα αξιολόγησης στάλθηκε σε ${recipients.length} συμμετέχον${recipients.length===1?'τα':'τες'}.`,'success');await reload()}catch(error){notifyError(error,'send',{operation:'training_invitation_send'})}finally{setMailBusy(false)}}
 async function saveProgram(){if(!trainingProgramIsValid(draft)||busy)return;const next={...draft,id:program.id,dbId:program.dbId,materials:program.materials||[],assessmentQuestions:program.assessmentQuestions||[],trainerFeedbackTemplate:program.trainerFeedbackTemplate,feedbackResponses:program.feedbackResponses||[],effectiveness:program.effectiveness,createdAt:program.createdAt,updatedAt:new Date().toISOString()} as TrainingProgram;if(await onPersist({...state,programs:state.programs.map(x=>x.id===program.id?next:x)},en?'Training programme updated.':'Το πρόγραμμα εκπαίδευσης ενημερώθηκε.'))setEditing(false)}
 async function removeParticipant(row: TrainingAssignment){if(row.status==='completed'){notify(en?'Completed training records are retained for traceability.':'Οι ολοκληρωμένες εκπαιδεύσεις διατηρούνται για ιχνηλασιμότητα.','warning');return}if(!await confirm({title:en?'Remove participant':'Αφαίρεση συμμετέχοντα',message:en?'Remove this participant from the training programme?':'Να αφαιρεθεί ο συμμετέχων από το πρόγραμμα εκπαίδευσης;',danger:true}))return;try{await deleteTrainingRecordAsync(organizationId,row.id);notify(en?'Participant removed.':'Ο συμμετέχων αφαιρέθηκε.','success');await reload()}catch(error){notifyError(error,'delete',{operation:'training_participant_delete'})}}
 async function addParticipants({selected,manualEntries}: {selected: TrainingEmployee[],manualEntries: ManualEntry[]}){
  const now=new Date().toISOString(),stamp=Date.now()
  const fromEmployees=selected.map((employee,index)=>({id:`TRA-${stamp}-${index}-${employee.id}`,programId:program.id,employeeId:employee.employeeCode||employee.id,employeeName:`${employee.firstName||''} ${employee.lastName||''}`.trim(),department:employee.department||'',departmentId:employee.departmentId||null,email:employee.email||'',...(employee.userId?{userId:employee.userId}:{}),assignedDate:now.slice(0,10),dueDate:program.dueDate,status:'assigned',attendanceResponse:'not_sent',attendance:null,completionConfirmedAt:null,score:null,competent:null,certificateId:null,createdAt:now}))
  const fromManual=(manualEntries||[]).map((manual,index)=>({id:`TRA-MAN-${stamp}-${index}`,programId:program.id,employeeId:'',employeeName:manual.name.trim(),department:manual.department.trim(),email:manual.email.trim(),assignedDate:now.slice(0,10),dueDate:program.dueDate,status:'assigned',attendanceResponse:'not_sent',attendance:null,completionConfirmedAt:null,score:null,competent:null,certificateId:null,createdAt:now,manualEntry:true}))
  const saved=await onPersist({...state,assignments:[...state.assignments,...fromEmployees,...fromManual]},en?'Participants added.':'Οι συμμετέχοντες προστέθηκαν.')
  if(saved)setDialog(null)
 }
 // «Προσθήκη συνδέσμου» (owner, 11/12/2026): the training office adds a link (OneDrive, YouTube) to any programme and
 // removes it (a FileMaker material keeps its title: only its link is cleared). trainingMaterialLinks.
 const [linkOpen,setLinkOpen]=useState(false),[linkBusy,setLinkBusy]=useState(false)
 async function saveLink({title,url}: {title: string,url: string}){
  if(linkBusy)return
  setLinkBusy(true)
  try{await saveMaterialLinkAsync(organizationId,program,{title,url});setLinkOpen(false);notify(en?'The link was added.':'Ο σύνδεσμος προστέθηκε.','success');await reload()}
  catch(error){notifyError(error,'save',{operation:'training_material_link'})}
  finally{setLinkBusy(false)}
 }
 async function removeLink(item: TrainingMaterial){
  if(linkBusy||!await confirm({title:en?'Remove link':'Αφαίρεση συνδέσμου',message:en?`Remove the link “${item.title}” from the material?`:`Να αφαιρεθεί ο σύνδεσμος «${item.title}» από το υλικό;`,confirmLabel:en?'Remove':'Αφαίρεση',danger:true}))return
  setLinkBusy(true)
  try{await removeMaterialLinkAsync(organizationId,program,item);notify(en?'The link was removed.':'Ο σύνδεσμος αφαιρέθηκε.','success');await reload()}
  catch(error){notifyError(error,'delete',{operation:'training_material_link_remove'})}
  finally{setLinkBusy(false)}
 }
 async function cancelProgram(){if(!await confirm({title:en?'Cancel the programme':'Ακύρωση προγράμματος',message:en?'The programme is marked as cancelled; its participants and results are kept.':'Το πρόγραμμα σημειώνεται ως ακυρωμένο· οι συμμετέχοντες και τα αποτελέσματα διατηρούνται.',confirmLabel:en?'Cancel the programme':'Ακύρωση προγράμματος',danger:true}))return;await onPersist({...state,programs:state.programs.map(x=>x.id===program.id?{...x,status:'cancelled'}:x)},en?'The programme was cancelled.':'Το πρόγραμμα ακυρώθηκε.')}
 const programMenu=!editing?<OverflowMenu label={en?'Programme actions':'Ενέργειες προγράμματος'} items={[
   {id:'edit',label:en?'Edit':'Επεξεργασία',icon:Pencil,onClick:()=>setEditing(true)},
   ...(program.status!=='cancelled'&&program.status!=='completed'?[{id:'cancel',label:en?'Cancel the programme':'Ακύρωση προγράμματος',icon:XCircle,disabled:busy,onClick:cancelProgram}]:[]),
   {id:'delete',label:en?'Delete':'Διαγραφή',icon:Trash2,tone:'danger',separatorBefore:true,disabled:busy,onClick:onDelete},
 ]}/>:null
 const activeEmployees=(candidates||[]).filter(isActiveEmployee),assignedEmployeeIds=new Set(assignments.map(a=>String(a.employeeId||'')).filter(Boolean))
 // The programme's single «Εξαγωγή»: the programme sheet with its attendance list, and its participants in Excel.
 const statusText=(v: string)=>labels[v]?.[en?1:0]||v||''
 const participantsTable=()=>trainingParticipationExport(assignments,[program],state.certificates||[],{en,statusLabel:statusText})
 const printSheet=({attendance}: Record<string, string>)=>{setSheet(null);if(!printReport(programSheetDoc({program,assignments,language,withAttendance:attendance==='attended',categoryLabel:v=>trainingCategoryLabel(v,language),methodLabel:v=>trainingMethodLabel(v,language),statusLabel:statusText})))notify(en?'Allow pop-ups to print.':'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.','error')}
 const programExport=<ExportMenu items={[
  {id:'program-sheet',kind:'print',label:en?'Print: programme sheet':'Εκτύπωση: φύλλο προγράμματος',onClick:()=>setSheet('print')},
  {id:'program-participants-excel',kind:'excel',label:en?'Excel: participants':'Excel: συμμετέχοντες',disabled:!assignments.length,onClick:()=>setSheet('excel')},
 ]}/>
 const departmentsDialog=dialog?.type==='departments'?<TrainingAssignDepartmentsDialog en={en} departments={departments} preview={previewAssign} onApply={assignToDepartments} onClose={()=>setDialog(null)} confirm={confirm} busy={assignBusy}/>:null
 if(pickerOpen&&!candidates)return <RouteLoading/>
 if(pickerOpen)return <TrainingParticipantsDialog en={en} departments={departments} employees={activeEmployees} alreadyAssignedIds={[...assignedEmployeeIds]} busy={busy} onClose={()=>setDialog(null)} onSave={addParticipants}/>
 return (
  <Page fill>
   {departmentsDialog}
   {sheet==='print'&&<PrintOptionsDialog storageKey="limoxis.training.print.sheet" title={en?'Programme sheet':'Φύλλο προγράμματος'} options={[{key:'attendance',label:en?'Attendance list':'Λίστα παρουσιών',choices:[{value:'blank',label:en?'Blank, for signatures':'Κενή, για υπογραφές'},{value:'attended',label:en?'With who attended':'Με όσους παρακολούθησαν'}],initial:program.status==='completed'?'attended':'blank'}]} onConfirm={printSheet} onClose={()=>setSheet(null)}/>}
   {sheet==='excel'&&<ExcelFieldsDialog storageKey="limoxis.training.program.participants.excel" fields={tableFields(participantsTable())} onClose={()=>setSheet(null)} onConfirm={keys=>{exportRegistry(pickColumns(participantsTable(),keys));setSheet(null)}}/>}
   <EntityRecordShell className="training-record-shell" headerActions={programExport} avatar={<BookOpenCheck size={19}/>} eyebrow={program.id} title={program.title} subtitle={[program.category?trainingCategoryLabel(program.category,language):'',trainingMethodLabel(program.method,language),program.owner?`${en?'Organiser':'Διοργανωτής'}: ${program.owner}`:'',`${en?'Trainer':'Εκπαιδευτής'}: ${program.trainer||'—'}`].filter(part=>part&&part!=='—').join(' · ')} status={<Badge status={program.status}/>} tabs={tabs} activeTab={tab} onTabChange={setTab} onBack={onBack} backLabel={en?'Back to programmes':'Πίσω στα προγράμματα'}>
     {tab==='overview'&&<section className="record-section training-program-overview"><div className="record-section-header"><div><h3>{en?'Programme details':'Στοιχεία προγράμματος'}</h3></div>{programMenu}</div>{editing?<TrainingProgramForm value={draft} onChange={setDraft} language={language} employees={employees} departments={departments}/>:<TrainingProgramDetails value={program} language={language}/>}{!editing&&<TrainingProgramProgress en={en} program={program} assignments={assignments}/>}{!editing&&pendingRequests.length>0&&<div className="training-record-requests"><Inbox size={16} aria-hidden="true"/><span>{en?`${pendingRequests.length} participation request${pendingRequests.length===1?'':'s'} pending: ${pendingRequests.map(request=>request.requesterName).filter(Boolean).join(', ')}`:`${pendingRequests.length} ${pendingRequests.length===1?'αίτηση συμμετοχής σε αναμονή':'αιτήσεις συμμετοχής σε αναμονή'}: ${pendingRequests.map(request=>request.requesterName).filter(Boolean).join(', ')}`}</span>{onShowRequests&&<Button variant="secondary" onClick={onShowRequests}>{en?'Open requests':'Άνοιγμα αιτήσεων'}</Button>}</div>}{editing&&<div className="inline-edit-footer"><Button variant="secondary" onClick={()=>{setDraft(program);setEditing(false)}} disabled={busy}>{en?'Cancel':'Ακύρωση'}</Button><SaveButton loading={busy} disabled={!trainingProgramIsValid(draft)||busy} onClick={saveProgram}>{en?'Save':'Αποθήκευση'}</SaveButton></div>}{program.id&&<LinkedActionsPanel sourceId={`TRAINING:${program.id}`} organizationId={organizationId} returnTab="overview"/>}</section>}
     {tab==='participants'&&<Participants inactiveCodes={inactiveEmployeeCodes(employees)} materialSeconds={materialSeconds} measured={Boolean(program.materials?.length)||materialSeconds.size>0} rows={assignments} en={en} language={language} busy={busy} mailBusy={mailBusy} onInviteAll={sendForms} onRemove={removeParticipant} onAdd={()=>setDialog({type:'participants'})} onAssignDepartments={programOpen?()=>setDialog({type:'departments'}):undefined} targetsText={departmentTargetsText(targets,departments,en)} onStopTargets={programOpen?stopTargets:undefined}/>}
     {tab==='materials'&&<RecordTabPanel className="training-content-panel" title={en?'Material':'Υλικό'} subtitle={en?'Upload presentations, procedures, attendance sheets or supporting material.':'Ανεβάστε παρουσιάσεις, διαδικασίες, παρουσιολόγια ή άλλο υποστηρικτικό υλικό.'}>
       <div className="training-content-stack">
         {/* The files of the program are its attachments (below); only external links are listed here, so nothing shows twice. */}
         {(program.materials||[]).some((m: TrainingMaterial)=>m.url)&&<ul className="training-material-list" aria-label={en?'Programme material':'Υλικό προγράμματος'}>{program.materials.filter((m: TrainingMaterial)=>m.url).map((m: TrainingMaterial)=>isMaterialLink(m)?<MaterialLinkItem key={m.id} en={en} item={m} busy={linkBusy} onRemove={removeLink}/>:<li key={m.id}><strong>{m.title}</strong>{m.type&&<span>{m.type}</span>}<a href={m.url} target="_blank" rel="noopener noreferrer">{en?'Open':'Άνοιγμα'}</a></li>)}</ul>}
         <AttachmentField uploadContext="training_material" extraActions={<AddMaterialLinkButton en={en} disabled={linkBusy} onClick={()=>setLinkOpen(true)}/>} organizationId={organizationId} entityType="training_program" entityId={program.dbId||program.id} value={[]} onChange={()=>{}}/>
         {linkOpen&&<TrainingMaterialLinkDialog en={en} busy={linkBusy} onClose={()=>setLinkOpen(false)} onSave={value=>void saveLink(value)}/>}
       </div>
     </RecordTabPanel>}
     {tab==='assessment'&&<TrainingAssessmentEditor program={program} state={state} onPersist={onPersist} busy={busy} en={en} language={language}/>}
          {tab==='results'&&<TrainingResultsReview program={program} rows={assignments} state={state} onPersist={onPersist} busy={busy} en={en} language={language} organizationId={organizationId} onReviewed={reload}/>}
   </EntityRecordShell>
  </Page>
 )
}

interface ParticipantsProps { inactiveCodes: Set<string>, materialSeconds: Map<unknown, number>, measured: boolean, rows: TrainingAssignment[], en: boolean, language: string, onAdd: ()=>void, busy: boolean, mailBusy: boolean, onInviteAll: (rows: TrainingAssignment[])=>unknown, onRemove: (row: TrainingAssignment)=>unknown, onAssignDepartments?: ()=>void, targetsText?: string, onStopTargets?: ()=>unknown }
function Participants({inactiveCodes,materialSeconds,measured,rows,en,language,onAdd,busy,mailBusy,onInviteAll,onRemove,onAssignDepartments,targetsText='',onStopTargets}: ParticipantsProps){
 const [query,setQuery]=useState(''),[page,setPage]=useState(1),[pageSize,setPageSize]=useState(15),[selectedIds,setSelectedIds]=useState(()=>new Set<unknown>())
 const sent=rows.filter(x=>x.invitationSentAt).length,confirmed=rows.filter(x=>x.attendanceResponse==='confirmed').length,completed=rows.filter(x=>x.status==='completed').length
 const filtered=useMemo(()=>rows.filter(x=>matchesSearch(query,[x.employeeName,x.employeeId,x.department,x.email])),[rows,query])
 useEffect(()=>setPage(1),[query,pageSize])
 useEffect(()=>setSelectedIds(current=>new Set([...current].filter(id=>rows.some(row=>row.id===id&&row.email&&row.status!=='completed'&&!row.feedbackSubmittedAt)))),[rows])
 const totalPages=Math.max(1,Math.ceil(filtered.length/pageSize)),safePage=Math.min(page,totalPages),pagedRows=filtered.slice((safePage-1)*pageSize,safePage*pageSize)
 const selectableRows=filtered.filter(row=>row.email&&row.status!=='completed'&&!row.feedbackSubmittedAt),selectedRows=rows.filter(row=>selectedIds.has(row.id)&&row.email&&row.status!=='completed'&&!row.feedbackSubmittedAt),allVisibleSelected=selectableRows.length>0&&selectableRows.every(row=>selectedIds.has(row.id))
 function toggle(id: unknown,checked: boolean){setSelectedIds(current=>{const next=new Set(current);if(checked)next.add(id);else next.delete(id);return next})}
 function toggleAll(checked: boolean){setSelectedIds(current=>{const next=new Set(current);for(const row of selectableRows){if(checked)next.add(row.id);else next.delete(row.id)}return next})}
 const factsText=rows.length?`${sent}/${rows.length} ${en?'forms sent':'φόρμες στάλθηκαν'} · ${confirmed}/${rows.length} ${en?'attendance confirmed':'επιβεβαίωσαν συμμετοχή'} · ${completed}/${rows.length} ${en?'completed':'ολοκλήρωσαν'}`:''
 const actions=<><Button variant="secondary" disabled={busy||mailBusy||selectedRows.length===0} onClick={()=>onInviteAll(selectedRows)}><Send size={14}/>{mailBusy?(en?'Sending…':'Αποστολή…'):(en?`Send evaluation (${selectedRows.length})`:`Αποστολή αξιολόγησης (${selectedRows.length})`)}</Button>{onAssignDepartments&&<Button variant="secondary" disabled={busy} onClick={onAssignDepartments}><Building2 size={14}/>{en?'Assign to departments':'Ανάθεση σε τμήματα'}</Button>}<Button disabled={busy} onClick={onAdd}><Plus size={15}/>{en?'Add participants':'Προσθήκη συμμετεχόντων'}</Button></>
 return <RecordTabPanel className="training-participants-view" title={en?'Participants':'Συμμετέχοντες'} subtitle={factsText||undefined} actions={actions} footer={<RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize}/>}>
  <div className="training-participants-registry workspace-column workspace-fill">
   {targetsText&&<div className="training-department-targets"><Building2 size={15} aria-hidden="true"/><span>{targetsText}</span>{onStopTargets&&<Button variant="quiet" disabled={busy} onClick={onStopTargets}>{en?'Stop adding automatically':'Διακοπή αυτόματης προσθήκης'}</Button>}</div>}
   <FilterBar query={query} onQueryChange={setQuery} placeholder={en?'Search...':'Αναζήτηση...'}/>
   <div className="scroll-table"><table className="data-table sticky-table training-participants-table"><thead><tr><th className="training-select-col"><input type="checkbox" aria-label={en?'Select all eligible participants':'Επιλογή όλων των διαθέσιμων συμμετεχόντων'} checked={allVisibleSelected} onChange={e=>toggleAll(e.target.checked)} disabled={!selectableRows.length}/></th><th>{en?'Participant':'Συμμετέχων'}</th><th>{en?'Department':'Τμήμα'}</th><th>{en?'Progress':'Πρόοδος'}</th><th></th></tr></thead><tbody>{pagedRows.map(x=>{const wasSent=Boolean(x.invitationSentAt),done=x.status==='completed',submitted=Boolean(x.feedbackSubmittedAt),reviewPending=x.assessmentReviewStatus==='pending',eligible=Boolean(x.email)&&!done&&!submitted;const inactive=!x.manualEntry&&inactiveCodes?.has(String(x.employeeId||''));return <tr key={x.id} className={inactive?'inactive-employee-row':undefined}><td className="training-select-col"><input type="checkbox" aria-label={`${en?'Select':'Επιλογή'} ${x.employeeName||''}`} checked={selectedIds.has(x.id)} disabled={!eligible} onChange={e=>toggle(x.id,e.target.checked)}/></td><td><strong>{x.employeeName||'—'}</strong><InactiveEmployeeBadge inactive={inactive}/><small>{[x.manualEntry?(en?'Manual entry':'Χειροκίνητη καταχώριση'):(x.employeeId||''),x.email].filter(Boolean).join(' · ')||'—'}</small></td><td>{x.department||'—'}</td><td>{reviewPending?<span className="status-badge">{en?'Review pending':'Αναμονή ελέγχου'}</span>:done?<span className="status-badge active">{x.score!=null?`${en?'Completed':'Ολοκληρώθηκε'} · ${x.score}%`:(en?'Completed':'Ολοκληρώθηκε')}</span>:submitted?<span className="status-badge active">{en?'Form submitted':'Υποβλήθηκε η φόρμα'}</span>:x.attendanceResponse==='confirmed'?<span className="status-badge active">{en?'Attendance confirmed':'Επιβεβαίωσε συμμετοχή'}</span>:wasSent?<><span className="status-badge">{en?'Form sent':'Στάλθηκε φόρμα'}</span><small>{fmt(x.invitationSentAt)}</small></>:<span className="status-badge">{en?'Not sent':'Δεν στάλθηκε'}</span>}{measured?<small>{en?'Viewing time':'Χρόνος παρακολούθησης'}: {formatActiveTime(materialSeconds.get(x.dbId)||0,en)}</small>:null}</td><td className="open-record-cell">{!done&&!submitted&&<OverflowMenu label={en?'Participant actions':'Ενέργειες συμμετέχοντα'} items={[{id:'remove',label:en?'Remove participant':'Αφαίρεση συμμετέχοντα',icon:Trash2,tone:'danger',onClick:()=>onRemove(x)}]}/>}</td></tr>})}</tbody></table>{!filtered.length&&<div className="registry-empty-state"><strong>{rows.length?(en?'No participants match the search.':'Δεν βρέθηκαν συμμετέχοντες για την αναζήτηση.'):(en?'No participants yet.':'Δεν έχουν προστεθεί συμμετέχοντες.')}</strong></div>}</div>
  </div>
 </RecordTabPanel>
}
// A program overlaps the chosen dates when its start..due span touches [from, to]; programs with no date stay visible only when no date is chosen.
function programInRange(x: Pick<TrainingProgram,'startDate'|'dueDate'>,from: string,to: string){if(!from&&!to)return true;const start=String(x.startDate||x.dueDate||'').slice(0,10),end=String(x.dueDate||x.startDate||'').slice(0,10);if(!start)return false;return (!from||end>=from)&&(!to||start<=to)}
interface ProgramSort { key: string, dir: string }
function SortTh({k,label,toggleSort,sort}: {k: string,label: string,toggleSort: (key: string)=>void,sort: ProgramSort}){const on=sort.key===k;return <th aria-sort={on?(sort.dir==='desc'?'descending':'ascending'):'none'}><button type="button" className="registry-sort" onClick={()=>toggleSort(k)}>{label}<span className="registry-sort-arrows" aria-hidden="true"><i className={on&&sort.dir==='asc'?'on':''}>▲</i><i className={on&&sort.dir==='desc'?'on':''}>▼</i></span></button></th>}
interface ProgramsProps { rows: TrainingProgram[], counts: Map<unknown, {total: number,done: number}>, departmentsOf: Map<string, string>, filtered: boolean, onClearFilters: ()=>void, onCreate?: (()=>void)|null, en: boolean, language: string, onOpen: (id: string)=>void, registry: ReturnType<typeof useRegistryMemory>, toggleSort: (key: string)=>void, sort: ProgramSort }
function Programs({rows,counts,departmentsOf,filtered,onClearFilters,onCreate,en,language,onOpen,registry,toggleSort,sort}: ProgramsProps){return <div className="scroll-table" ref={registry.scrollRef as RefObject<HTMLDivElement>}><table className="data-table sticky-table"><thead><tr><SortTh k="title" label={en?'Programme':'Πρόγραμμα'} toggleSort={toggleSort} sort={sort}/><SortTh k="trainer" label={en?'Trainer':'Εκπαιδευτής'} toggleSort={toggleSort} sort={sort}/><SortTh k="kind" label={en?'Type':'Είδος'} toggleSort={toggleSort} sort={sort}/><SortTh k="audience" label={en?'Department':'Τμήμα'} toggleSort={toggleSort} sort={sort}/><SortTh k="period" label={en?'Period':'Περίοδος'} toggleSort={toggleSort} sort={sort}/><SortTh k="participants" label={en?'Participants':'Συμμετέχοντες'} toggleSort={toggleSort} sort={sort}/><SortTh k="status" label={en?'Status':'Κατάσταση'} toggleSort={toggleSort} sort={sort}/></tr></thead><tbody>{rows.map(x=><tr key={x.id} {...registry.rowProps(x.id,()=>onOpen(x.id))}><td><strong>{x.title}</strong><small>{trainingCategoryLabel(x.category,language)} · {trainingMethodLabel(x.method,language)}</small></td><td>{x.trainer||x.owner||'—'}</td><td>{x.deliveryKind?trainingDeliveryKindLabel(x.deliveryKind,language):'—'}</td><td>{departmentsOf.get(x.id)||'—'}</td><td className="nowrap-cell">{periodText(x.startDate,x.dueDate)}</td><td className="nowrap-cell">{counts.get(x.id)?`${counts.get(x.id)!.done} / ${counts.get(x.id)!.total}`:'—'}</td><td><Badge status={shownStatus(x,counts.get(x.id))}/></td></tr>)}</tbody></table>{!rows.length&&(filtered?<RegistryEmptyState filtered onClearFilters={onClearFilters}/>:<RegistryEmptyState icon={BookOpenCheck} title={en?'No training programmes yet':'Δεν υπάρχουν ακόμη προγράμματα εκπαίδευσης'} text={en?'A programme holds the material, the participants, the assessment and the certificates.':'Ένα πρόγραμμα συγκεντρώνει υλικό, συμμετέχοντες, αξιολόγηση και βεβαιώσεις.'} action={onCreate?{label:en?'New programme':'Νέο πρόγραμμα',icon:Plus,onClick:onCreate}:null}/>)}</div>}
// An active programme past its deadline with people still to finish shows as overdue.
const shownStatus=(program: TrainingProgram,count: {total: number,done: number}|undefined,today=hospitalToday())=>program.status==='active'&&program.dueDate&&String(program.dueDate).slice(0,10)<today&&(count?.done||0)<(count?.total||0)?'overdue':program.status
const Badge=TrainingStatusBadge
// The key figures of the open tab, with targets (a completion or a coverage below 90% asks for attention).

// «Progress» on the overview: who finished, the pass rate and when the competence runs out.
function TrainingProgramProgress({en,program,assignments}: {en: boolean,program: TrainingProgram,assignments: TrainingAssignment[]}){
 const rows=assignments.map((x): TrainingAssignment=>({...x,computedStatus:computedAssignmentStatus(x)})),done=rows.filter(x=>x.computedStatus==='completed'),late=rows.filter(x=>x.computedStatus==='overdue')
 if(!rows.length)return <div className="training-program-progress"><h4>{en?'Progress':'Πρόοδος'}</h4><p className="muted">{en?'No participants yet.':'Δεν υπάρχουν ακόμη συμμετέχοντες.'}</p></div>
 const scored=rows.filter(x=>x.score!=null),passed=scored.filter(x=>Number(x.score)>=Number(program.passScore||0))
 const lastDone=done.map(x=>String(x.completedAt||x.completionConfirmedAt||'').slice(0,10)).filter(Boolean).sort().pop()
 const until=lastDone&&Number(program.validMonths)?(()=>{const d=new Date(`${lastDone}T00:00:00`);d.setMonth(d.getMonth()+Number(program.validMonths));return d.toLocaleDateString(en?'en-GB':'el-GR')})():''
 const items=[
  [en?'Completed':'Ολοκλήρωσαν',`${done.length} / ${rows.length}`],
  late.length?[en?'Overdue':'Εκπρόθεσμοι',String(late.length)]:null,
  program.requiresAssessment&&scored.length?[en?'Pass rate':'Ποσοστό επιτυχίας',`${Math.round(passed.length/scored.length*100)}% (${passed.length}/${scored.length})`]:null,
  until?[en?'Latest competence valid until':'Η τελευταία επάρκεια ισχύει έως',until]:null,
 ].filter(Boolean)
 return <div className="training-program-progress"><h4>{en?'Progress':'Πρόοδος'}</h4><dl>{items.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
}
