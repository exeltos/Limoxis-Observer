import '../dashboard/departmentHome.css'
import './trainingMyView.css'
import { useEffect,useMemo,useRef,useState,type ReactNode } from 'react'
import { GraduationCap } from 'lucide-react'
import { useLocation,useNavigate } from 'react-router-dom'
import { Page } from '../../design-system/Page'
import { FilterBar,FilterSelect } from '../../design-system/FilterBar'
import { SegmentedControl } from '../../design-system/SegmentedControl'
import { RegistryTable } from '../../design-system/RegistryTable'
import { useTableSort } from '../../design-system/useTableSort'
import { lastRecordClass } from '../../core/navigation/lastRecord'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RecordActions } from '../../design-system/RecordActions'
import { Meter } from '../../design-system/MiniCharts'
import { useTenant } from '../../core/tenant/TenantContext'
import { formatDay } from '../../core/i18n/formatDay'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { useCalendarScope } from '../calendar/useCalendarScope'
import { dueInText,overdueDurationText } from '../calendar/calendarView'
import { UI_ACTIONS } from '../../core/actions/actionPolicy'
import { CAPABILITIES,ROLES } from '../../core/permissions/roles'
import { loadTrainingOrganizersAsync,loadTrainingParticipationAsync,loadTrainingRequestsAsync } from './trainingRequestService'
import { trainingCategoryLabel,trainingMethodLabel,trainingDeliveryKindLabel } from './TrainingProgramForm'
import { TrainingStatusBadge as Badge } from './TrainingStatusBadge'
import { useTrainingOwnActions } from './useTrainingOwnActions'
import { canCreateDepartmentTraining,findOwnDepartment,findOwnDepartments,ownDepartmentKeys,workplaceDepartmentNames } from './trainingDepartmentPrograms'
import { TrainingDepartmentForm } from './TrainingDepartmentForm'
import { programOrganizerMap } from './trainingProgramDepartments'
import { filterProgramRows,filterTrainingRows,hospitalProgramRows,ownTrainingRows,participationFromAssignments,programStatusCounts,programTiles,trainingStatusCounts,trainingTiles,type TrainingDepartment,type TrainingMyRow,type TrainingMyScope,type TrainingMyStatus,type TrainingParticipation,type TrainingParticipationRequest,type TrainingProgramFilter,type TrainingProgramRow } from './trainingMyView'
import type { TrainingState } from './trainingData'
import { TrainingPocketCards } from './TrainingPocketCards'
import { NO_REQUEST_ROLES } from './trainingDepartmentPrograms'
import type { TrainingEmployee, TrainingProgram } from './trainingTypes'

// «Εκπαίδευση» for the departments that do not manage training (owner, 20/11/2026): «Οι δικές μου | Του τμήματός μου |
// Όλο το νοσοκομείο» at the top (the Department User and the Link Nurse start on their own, the Department Manager on the
// department, a hospital-wide role on the hospital), four figures, then a paged list that fills the screen.
// «Οι δικές μου»: one line per programme of the user with one small button (trainingRowAction): «Έναρξη» / «Συνέχεια»
// open the learner's page of the user's own assignment (training_my_access gives its personal link), «Αποτέλεσμα» shows
// a submitted one; the certificate's «Λήψη» where there is a certificate.
// «Του τμήματός μου» and «Όλο το νοσοκομείο»: programmes, never employees («δεν θέλω να βλέπω εργαζόμενους αλλά
// εκπαιδεύσεις»): «Συμμετοχή τμήματος» in numbers, «Εγώ» with the user's own part or «Αίτηση συμμετοχής». Filters:
// «Τμήμα» (any department of the hospital), «Κατάσταση», «Κατηγορία». A row opens the programme's read-only page
// (/training/<programKey>, TrainingProgramView); the way back keeps the choice and the filters (location.state).
// The department heads (the Department Manager and the Laboratory head) also have «Νέα εκπαίδευση τμήματος» (owner,
// 21/11/2026; 11/12/2026): a training of their own department, or of either of their two departments.
type DepartmentOption = { id?: string, name?: string, nameEn?: string }
interface TrainingMyViewProps { state: TrainingState, language: string, managerView: boolean, isDemo: boolean, organizationId?: string|null, departments?: DepartmentOption[], employees?: TrainingEmployee[], canManageTraining?: boolean, onStateChange?: (state: TrainingState)=>void }
// What the list keeps when a programme opens, so «Πίσω» comes back to the same choice.
export interface TrainingMyViewMemory { view: TrainingMyScope, departmentId: string, programFilter: TrainingProgramFilter, category: string, status: TrainingMyStatus, query: string }
const fmt=(v: unknown)=>formatDay(v)
// «31/7 – 29/8/2026» on one line (the year once when both dates fall in it), as the programmes' list.
function periodText(start: string,due: string){
 if(!start)return fmt(due)
 if(!due)return fmt(start)
 if(start.slice(0,4)!==due.slice(0,4))return `${fmt(start)} – ${fmt(due)}`
 return `${fmt(start).replace(/\/\d{4}$/,'')} – ${fmt(due)}`
}
const PLAIN_ROLES=new Set(['department_user','link_nurse'])
// «Της διεύθυνσής μου»: the «Τμήμα» choice that stands for every department of the director's division.
const DIVISION_SCOPE='__division'
// The Staff User sees only their own trainings and certificates (owner, 13/12/2026): «Η εκπαίδευσή μου», no other choice.
const OWN_ONLY_ROLES=new Set(['staff_user'])

export function TrainingMyView({state,language,managerView,isDemo,organizationId=null,departments=[],employees=[],canManageTraining=false,onStateChange}: TrainingMyViewProps){
 const en=language==='en',tr=(el: string,enText: string)=>en?enText:el
 const navigate=useNavigate(),location=useLocation(),{role,membership,workplace}=useTenant()
 const memory=(location.state?.trainingMyView||null) as TrainingMyViewMemory|null
 const scope=useCalendarScope(),today=hospitalToday()
 // The hospital's departments for «Τμήμα», and the user's own (the department scope; a hospital-wide role its membership's).
 const departmentList=useMemo((): TrainingDepartment[]=>departments.filter(item=>item.name).map(item=>({id:String(item.id||item.name),name:String(item.name),nameEn:item.nameEn||''})).sort((a,b)=>a.name.localeCompare(b.name,'el')),[departments])
 // A hybrid member's two departments count as own (the head manages the trainings of both).
 const ownKeys=useMemo(()=>ownDepartmentKeys(scope,membership,workplaceDepartmentNames(workplace)),[scope,membership,workplace])
 const ownDepartment=useMemo(()=>findOwnDepartment(departmentList,ownKeys),[departmentList,ownKeys])
 const ownDepartments=useMemo(()=>findOwnDepartments(departmentList,ownKeys),[departmentList,ownKeys])
 const ownOnly=OWN_ONLY_ROLES.has(String(role))
 // «Της διεύθυνσής μου» (owner, 15/12/2026): the Division Director sees the programmes of every department of the division.
 const divisionView=role===ROLES.DIVISION_DIRECTOR&&ownDepartments.length>1,ownStart=divisionView?DIVISION_SCOPE:ownDepartment?.id
 const initialView: TrainingMyScope=ownOnly?'mine':scope.all?'hospital':PLAIN_ROLES.has(String(role))&&!managerView?'mine':'department'
 // The pocket cards' export and test, in the top bar (owner, 06/12/2026).
 const [pocketActions,setPocketActions]=useState<ReactNode>(null)
 const [view,setView]=useState<TrainingMyScope>(ownOnly?'mine':memory?.view||(location.state?.trainingView==='cards'?'cards':initialView)),[status,setStatus]=useState<TrainingMyStatus>(memory?.status||'open'),[programFilter,setProgramFilter]=useState<TrainingProgramFilter>(memory?.programFilter||'all'),[category,setCategory]=useState(memory?.category||'all'),[departmentId,setDepartmentId]=useState(memory?.departmentId||'all'),[query,setQuery]=useState(memory?.query||''),[page,setPage]=useState(1),[pageSize,setPageSize]=useState(15)
 // «Του τμήματός μου» opens on the user's department once the departments are known. A start the page set itself follows
 // when more is known: the workplace department loads first, the division's departments after it (owner, 16/12/2026).
 const autoStart=useRef<string|null>(null)
 useEffect(()=>{if(view==='department'&&ownStart&&ownStart!==departmentId&&(departmentId==='all'||departmentId===autoStart.current)){autoStart.current=ownStart;setDepartmentId(ownStart)}},[view,ownStart])// eslint-disable-line react-hooks/exhaustive-deps
 // The figures per department (numbers only) and the user's requests; the Demo keeps both in its sample data.
 const [participation,setParticipation]=useState<TrainingParticipation[]|null>(null),[requests,setRequests]=useState<TrainingParticipationRequest[]>([]),[creating,setCreating]=useState(false)
 // The HR Office and the Division Director ask for no programme (owner, 16/12/2026).
 const requestsAllowed=!NO_REQUEST_ROLES.has(String(role))
 const {actionCell,meCell,requestDialog}=useTrainingOwnActions({state,language,isDemo,organizationId,setRequests,canRequest:requestsAllowed})
 useEffect(()=>{let active=true;loadTrainingParticipationAsync(isDemo?null:organizationId).then(rows=>{if(active)setParticipation(rows)}).catch(()=>{/* a failed load keeps the last numbers the database gave */});return()=>{active=false}},[isDemo,organizationId,state])
 useEffect(()=>{let active=true;loadTrainingRequestsAsync(organizationId).then(rows=>{if(active)setRequests(rows)}).catch(()=>{if(active)setRequests([])});return()=>{active=false}},[organizationId,state])
 const mine=view==='mine'
 const rows=useMemo(()=>mine?ownTrainingRows(state,scope,today):[],[mine,state,scope,today])
 const tiles=trainingTiles(rows,today,mine?{records:state,own:scope}:null),counts=trainingStatusCounts(rows)
 const programDetail=(program: TrainingProgram|null|undefined)=>[program?.category?trainingCategoryLabel(program.category,language):'',program?.deliveryKind?trainingDeliveryKindLabel(program.deliveryKind,language):program?.method?trainingMethodLabel(program.method,language):''].filter(part=>part&&part!=='—').join(' · ')
 const detailOf=(row: TrainingMyRow)=>programDetail(row.program)
 const filtered=useMemo(()=>filterTrainingRows(rows,status).filter(row=>matchesSearch(query,[row.title,row.department,detailOf(row)])),[rows,status,query])// eslint-disable-line react-hooks/exhaustive-deps
 // The programmes: those the chosen department organised or attended (owner, 23/11/2026), or of the whole hospital.
 const department=departmentList.find(item=>item.id===departmentId)||null,wholeDivision=divisionView&&departmentId===DIVISION_SCOPE
 // In a hospital the numbers come only from the database (the assignments the user reads are limited by RLS, so they
 // are never counted as totals); until they arrive, or when they fail, the column shows «—». The Demo counts its own.
 const counted=useMemo(()=>isDemo?participationFromAssignments(state):(participation||[]),[isDemo,participation,state])
 // «Διοργάνωση» (owner, 21/11/2026): the organiser department, resolved as the training office's list does.
 // In a hospital the database resolves it (a department user reads only their own employee row); the Demo from its data.
 const [serverOrganizers,setServerOrganizers]=useState<Map<string, string>|null>(null)
 useEffect(()=>{let active=true;if(isDemo){setServerOrganizers(null);return()=>{active=false}}loadTrainingOrganizersAsync(organizationId).then(map=>{if(active&&map)setServerOrganizers(map)}).catch(()=>{/* the last resolved organisers stay */});return()=>{active=false}},[isDemo,organizationId,state.programs])
 const organizers=useMemo(()=>isDemo?programOrganizerMap(state.programs,employees):(serverOrganizers||new Map<string, string>()),[isDemo,state.programs,employees,serverOrganizers])
 const programRows=useMemo(()=>hospitalProgramRows(state,scope,today,{department,participation:counted,requests,departments:departmentList,organizers,en,ownDepartments}).filter(row=>!wholeDivision||row.ownDepartment),[state,scope,today,department,counted,requests,departmentList,organizers,en,ownDepartments,wholeDivision])
 const tileRows=useMemo(()=>mine?hospitalProgramRows(state,scope,today,{participation:counted,requests}).filter(row=>row.own&&row.own.status!=='completed'):programRows,[mine,state,scope,today,counted,requests,programRows])
 const programFigures=programTiles(tileRows,today,requests,scope),programCounts=programStatusCounts(programRows)
 const categories=useMemo(()=>[...new Set(programRows.map(row=>row.program.category).filter(Boolean))] as string[],[programRows])
 const programsShown=useMemo(()=>filterProgramRows(programRows,programFilter,query,(row: TrainingProgramRow)=>[programDetail(row.program)],category),[programRows,programFilter,query,category])// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>setPage(1),[view,status,programFilter,category,departmentId,query,pageSize])
 // Header arrows sort the whole list, then the page is cut (owner, 16/12/2026).
 const ownSort=useTableSort(filtered,{title:(row: TrainingMyRow)=>row.title,due:(row: TrainingMyRow)=>row.dueDate,status:(row: TrainingMyRow)=>row.status,result:(row: TrainingMyRow)=>row.score??row.result})
 const programSort=useTableSort(programsShown,{title:(row: TrainingProgramRow)=>row.title,period:(row: TrainingProgramRow)=>row.startDate,organizer:(row: TrainingProgramRow)=>row.organizer||'',audience:(row: TrainingProgramRow)=>row.audience,participation:(row: TrainingProgramRow)=>row.participation?.assigned?row.participation.completed/row.participation.assigned:null,status:(row: TrainingProgramRow)=>row.state})
 const shownCount=mine?filtered.length:programsShown.length
 const totalPages=Math.max(1,Math.ceil(shownCount/pageSize)),safePage=Math.min(page,totalPages),pageRows=ownSort.sorted.slice((safePage-1)*pageSize,safePage*pageSize),programPage=programSort.sorted.slice((safePage-1)*pageSize,safePage*pageSize)
 function changeView(next: TrainingMyScope){setView(next);if(next==='department')setDepartmentId(ownStart||'all');if(next==='hospital')setDepartmentId('all')}
 // Another department in «Του τμήματός μου» stays there; «Όλα» is the whole hospital.
 function changeDepartment(next: string){setDepartmentId(next);if(next==='all'&&view==='department')setView('hospital')}
 // A programme opens on its own page; the list's choice and filters go with it, for the way back.
 function openProgram(programId: string|null|undefined){if(!programId)return;const keep: TrainingMyViewMemory={view,departmentId,programFilter,category,status,query};navigate(`/training/${encodeURIComponent(programId)}`,{state:{trainingMyView:keep}})}
 const rowOpen=(programId: string|null|undefined)=>({className:`clickable-row ${programId?lastRecordClass(`/training/${programId}`):''}`.trim(),tabIndex:0,title:tr('Άνοιγμα προγράμματος','Open programme'),onClick:()=>openProgram(programId),onKeyDown:(event: {key: string})=>{if(event.key==='Enter')openProgram(programId)}})
 // «Νέα εκπαίδευση τμήματος»: only a department head, for an own department.
 const canCreate=canCreateDepartmentTraining(role,canManageTraining,ownDepartments)
 const expired=tiles.certificates.expired
 const scopeText=wholeDivision?tr('στη διεύθυνση','in the division'):department?tr('στο τμήμα','in the department'):tr('στο νοσοκομείο','in the hospital')
 const requestsTile={key:'requests',label:tr('Οι αιτήσεις μου','My requests'),value:programFigures.requests,detail:programFigures.rejected?(en?`${programFigures.rejected} rejected`:`${programFigures.rejected} ${programFigures.rejected===1?'απορρίφθηκε':'απορρίφθηκαν'}`):tr('σε αναμονή απάντησης','awaiting an answer'),tone:'',onClick:()=>{changeView(ownDepartment?'department':'hospital');setProgramFilter('all')}}
 // For the Staff User the requests give way to the certificates that need renewal (they ask for no programme).
 const certificatesTile={key:'certificates',label:tr('Πιστοποιητικά προς ανανέωση','Certificates to renew'),value:tiles.certificates.count,detail:expired?(en?`${expired} expired`:`${expired} ${expired===1?'έληξε':'έληξαν'}`):tr('κανένα δεν λήγει σύντομα','none expiring soon'),tone:expired>0?'danger':tiles.certificates.count>0?'warning':'',onClick:()=>setStatus('all')}
 const tileList=mine?[
  {key:'current',label:tr('Προγράμματα σε εξέλιξη','Programmes in progress'),value:programFigures.current,detail:tr('όσα παρακολουθώ τώρα','the ones I attend now'),tone:'',onClick:()=>setStatus('open')},
  {key:'planned',label:tr('Προγραμματισμένα','Planned'),value:programFigures.planned,detail:programFigures.nextStart?`${tr('επόμενο','next')} ${fmt(programFigures.nextStart)}`:tr('κανένα επόμενο','none upcoming'),tone:'',onClick:()=>setStatus('open')},
  {key:'open',label:tr('Να ολοκληρώσω','To complete'),value:tiles.open,detail:tiles.nextDue?`${tr('επόμενη προθεσμία','next due')} ${fmt(tiles.nextDue)}`:expired?(en?`${expired} certificate(s) expired`:`${expired} ${expired===1?'πιστοποιητικό έληξε':'πιστοποιητικά έληξαν'}`):tr('καμία επόμενη προθεσμία','no upcoming deadline'),tone:tiles.overdue>0?'danger':'',onClick:()=>setStatus('open')},
  ownOnly||!requestsAllowed?certificatesTile:requestsTile,
 ]:[
  {key:'current',label:tr('Προγράμματα σε εξέλιξη','Programmes in progress'),value:programFigures.current,detail:en?`running now ${scopeText}`:`τρέχουν τώρα ${scopeText}`,tone:'',onClick:()=>setProgramFilter('current')},
  {key:'planned',label:tr('Προγραμματισμένα','Planned'),value:programFigures.planned,detail:programFigures.nextStart?`${tr('επόμενο','next')} ${fmt(programFigures.nextStart)}`:tr('κανένα επόμενο','none upcoming'),tone:'',onClick:()=>setProgramFilter('planned')},
  {key:'pending',label:wholeDivision?tr('Εκκρεμούν στη διεύθυνση','Pending in the division'):department?tr('Εκκρεμούν στο τμήμα','Pending in the department'):tr('Εκκρεμούν στο νοσοκομείο','Pending in the hospital'),value:programFigures.pending,detail:tr('συμμετοχές σε τρέχοντα προγράμματα','participations in running programmes'),tone:programFigures.pending>0?'warning':'',onClick:()=>setProgramFilter('current')},
  requestsAllowed?requestsTile:certificatesTile,
 ]
 const dueCell=(row: TrainingMyRow)=>{
  if(!row.dueDate)return <td className="training-my-due">—</td>
  const note=row.status==='completed'?(row.completedDate?`${tr('ολοκληρώθηκε','completed')} ${fmt(row.completedDate)}`:''):row.status==='overdue'?(en?`${overdueDurationText(row.dueDate,today,language)} late`:`καθυστέρηση ${overdueDurationText(row.dueDate,today,language)}`):dueInText(row.dueDate,today,language)
  return <td className="training-my-due">{fmt(row.dueDate)}{note&&<small className={row.status==='overdue'?'danger':''}>{note}</small>}</td>
 }
 const resultText=(row: TrainingMyRow)=>row.result==='review'?tr('Αναμονή ελέγχου','Review pending'):row.result==='score'?`${row.score}%`:row.result==='done'?tr('Ολοκληρώθηκε','Completed'):'—'
 const certificateCell=(row: TrainingMyRow)=>{
  if(!row.certificate)return <td>—</td>
  const until=row.certificate.validUntil
  return <td className="training-my-certificate">{until?<span className={row.certificateState==='expired'?'status-badge danger':row.certificateState==='expiring'?'status-badge warning':''}>{row.certificateState==='expired'?`${tr('Έληξε','Expired')} ${fmt(until)}`:`${tr('Έως','Until')} ${fmt(until)}`}</span>:tr('Χωρίς λήξη','No expiry')}</td>
 }
 const participationCell=(row: TrainingProgramRow)=>{
  if(!row.participation)return <td className="training-programme-participation">—</td>
  const {assigned,completed}=row.participation,label=en?`${completed} of ${assigned}`:`${completed} από ${assigned}`
  return <td className="training-programme-participation"><span>{label}</span><Meter value={assigned?completed/assigned*100:0} tone={completed===assigned?'success':'neutral'} label={en?`${completed} of ${assigned} completed`:`${completed} από ${assigned} ολοκλήρωσαν`}/></td>
 }
 const columns=[{key:'title',label:tr('Εκπαίδευση','Training'),sortable:true},{key:'due',label:tr('Προθεσμία','Due'),sortable:true},{key:'status',label:tr('Κατάσταση','Status'),sortable:true},{key:'result',label:tr('Αποτέλεσμα','Result'),sortable:true},{key:'certificate',label:tr('Πιστοποιητικό','Certificate')},{key:'action',label:'',ariaLabel:tr('Ενέργεια','Action')}]
 const programColumns=[{key:'title',label:tr('Εκπαίδευση','Training'),sortable:true},{key:'period',label:tr('Περίοδος','Period'),sortable:true},{key:'organizer',label:tr('Διοργάνωση','Organised by'),sortable:true},{key:'audience',label:tr('Απευθύνεται σε','Intended for'),sortable:true},{key:'participation',label:department?tr('Συμμετοχή τμήματος','Department participation'):tr('Συμμετοχή','Participation'),sortable:true},{key:'status',label:tr('Κατάσταση','Status'),sortable:true},{key:'me',label:tr('Εγώ','Me')}]
 const programEmpty=state.programs.length?tr('Κανένα πρόγραμμα σε αυτή την επιλογή.','No programme in this choice.'):tr('Δεν υπάρχουν προγράμματα εκπαίδευσης στο νοσοκομείο.','No training programmes in the hospital.')
 const subtitle=view==='cards'?tr('Οι κλινικές κάρτες τσέπης του νοσοκομείου: σκορ έγκαιρης προειδοποίησης, κλινική ανταπόκριση, αέρια αίματος.','The hospital’s clinical pocket cards: early-warning scores, clinical response, blood gases.'):mine?tr('Οι εκπαιδεύσεις σας, οι προθεσμίες και τα πιστοποιητικά σας.','Your trainings, deadlines and certificates.'):wholeDivision?tr('Τα προγράμματα εκπαίδευσης που διοργάνωσαν τα τμήματα της διεύθυνσής σας.','The training programmes organised by the departments of your division.'):department?(en?`The training programmes organised or attended by ${department.nameEn||department.name}.`:`Τα προγράμματα εκπαίδευσης που διοργάνωσε ή παρακολούθησε το τμήμα ${department.name}.`):tr('Τα προγράμματα εκπαίδευσης του νοσοκομείου.','The hospital’s training programmes.')
 const emptyTitle=rows.length?tr('Καμία εκπαίδευση σε αυτή την επιλογή.','No training in this choice.'):tr('Δεν σας έχει ανατεθεί εκπαίδευση.','No training is assigned to you.')
 const statusLabel: Record<TrainingProgramFilter, string>={current:tr('Τρέχοντα','Current'),planned:tr('Προγραμματισμένα','Planned'),completed:tr('Ολοκληρωμένα','Completed'),all:tr('Όλα','All')}
 const departmentName=(item: TrainingDepartment)=>en&&item.nameEn?item.nameEn:item.name
 const activeFilters=[
  ...(department?[{key:'department',label:`${tr('Τμήμα','Department')}: ${departmentName(department)}`,onRemove:()=>changeDepartment('all')}]:[]),
  ...(programFilter!=='all'?[{key:'status',label:`${tr('Κατάσταση','Status')}: ${statusLabel[programFilter]}`,onRemove:()=>setProgramFilter('all')}]:[]),
  ...(category!=='all'?[{key:'category',label:`${tr('Κατηγορία','Category')}: ${trainingCategoryLabel(category,language)}`,onRemove:()=>setCategory('all')}]:[]),
 ]
 const viewOptions=[{value:'mine',label:tr('Οι δικές μου','Mine')},...(ownDepartment?[{value:'department',label:divisionView?tr('Της διεύθυνσής μου','My division'):tr('Του τμήματός μου','My department')}]:[]),{value:'hospital',label:tr('Όλο το νοσοκομείο','Whole hospital')},{value:'cards',label:tr('Κάρτες τσέπης','Pocket cards')}]
 const shownView=view==='department'&&!ownDepartment?'hospital':view
 if(creating&&ownDepartment)return <TrainingDepartmentForm language={language} organizationId={organizationId} department={ownDepartment} departments={ownDepartments} employees={employees} onCancel={()=>setCreating(false)} onSaved={(next,key)=>{onStateChange?.(next);setCreating(false);navigate(`/training/${encodeURIComponent(key)}`,{state:{trainingMyView:{view,departmentId,programFilter,category,status,query},pickParticipants:true}})}}/>
 return <Page fill className="training-my-page" title={ownOnly?tr('Η εκπαίδευσή μου','My training'):tr('Εκπαίδευση','Training')} subtitle={subtitle} actions={<div className="row-actions">{!ownOnly&&<SegmentedControl ariaLabel={tr('Ποιες εκπαιδεύσεις','Which trainings')} value={shownView} onChange={value=>changeView(value as TrainingMyScope)} options={viewOptions}/>}{shownView==='cards'&&pocketActions}{canCreate&&shownView!=='cards'&&<RecordActions actions={[UI_ACTIONS.CREATE]} resourceCapability={CAPABILITIES.VIEW_TRAINING} actionLabels={{[UI_ACTIONS.CREATE]:tr('Νέα εκπαίδευση τμήματος','New department training')}} onAction={()=>setCreating(true)}/>}</div>}>
  {shownView==='cards'?<section className="surface registry-workspace training-registry workspace-column workspace-fill"><TrainingPocketCards language={language} initialKey={location.state?.pocketCard} onActions={setPocketActions}/></section>:<>
  <div className="dephome-tiles training-my-tiles" style={{'--dephome-tiles':tileList.length}}>
   {tileList.map(tile=><button type="button" key={tile.key} className={`dephome-tile${tile.tone?` is-${tile.tone}`:''}`} onClick={tile.onClick}>
    <span className="dephome-tile-label">{tile.label}</span>
    <span className="dephome-tile-figure"><strong className="dephome-tile-value">{tile.value}</strong></span>
    <small className="dephome-tile-detail">{tile.detail}</small>
   </button>)}
  </div>
  {!mine?<section className="surface registry-workspace training-registry training-my-list workspace-column workspace-fill">
   <FilterBar query={query} onQueryChange={setQuery} placeholder={tr('Αναζήτηση προγράμματος, εκπαιδευτή ή κατηγορίας…','Search programme, trainer or category…')} activeAdvancedCount={activeFilters.length} activeFilters={activeFilters} onClear={()=>{changeDepartment('all');setProgramFilter('all');setCategory('all')}}>
    <FilterSelect label={tr('Τμήμα','Department')} value={departmentId} onChange={changeDepartment}><option value="all">{tr('Όλα','All')}</option>{divisionView&&<option value={DIVISION_SCOPE}>{tr('Όλη η διεύθυνση','Whole division')}</option>}{departmentList.map(item=><option key={item.id} value={item.id}>{departmentName(item)}</option>)}</FilterSelect>
    <FilterSelect label={tr('Κατάσταση','Status')} value={programFilter} onChange={value=>setProgramFilter(value as TrainingProgramFilter)}>{(['current','planned','completed','all'] as TrainingProgramFilter[]).map(value=><option key={value} value={value}>{`${statusLabel[value]} (${programCounts[value]})`}</option>)}</FilterSelect>
    <FilterSelect label={tr('Κατηγορία','Category')} value={category} onChange={setCategory}><option value="all">{tr('Όλες','All')}</option>{categories.map(value=><option key={value} value={value}>{trainingCategoryLabel(value,language)}</option>)}</FilterSelect>
   </FilterBar>
   <RegistryTable className="training-my-table training-hospital-table" sort={programSort.sort} onSort={programSort.onSort} columns={programColumns} rows={programPage} emptyTitle={programEmpty} emptyIcon={state.programs.length?undefined:GraduationCap} emptyFiltered={Boolean(programRows.length&&(query||activeFilters.length))} onClearFilters={()=>{setQuery('');changeDepartment('all');setProgramFilter('all');setCategory('all')}}
    rowProps={(row: TrainingProgramRow)=>rowOpen(row.id)}
    renderRow={(row: TrainingProgramRow)=>{const detail=[programDetail(row.program),row.trainer].filter(Boolean).join(' · ');return <tr>
     <td className="training-my-title"><strong title={row.title}>{row.title}</strong>{detail&&<small title={detail}>{detail}</small>}</td>
     <td className="training-my-due">{periodText(row.startDate,row.dueDate)||'—'}</td>
     <td className="training-hospital-organizer">{row.organizer||'—'}</td>
     <td className="training-hospital-audience" title={row.audience}>{row.audience||'—'}</td>
     {participationCell(row)}
     <td><Badge status={row.state}/></td>
     <td className="open-record-cell"><span className="training-hospital-own">{meCell(row)}</span></td>
    </tr>}}/>
   <RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={programsShown.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize}/>
  </section>:<section className="surface registry-workspace training-registry training-my-list workspace-column workspace-fill">
   <FilterBar query={query} onQueryChange={setQuery} placeholder={tr('Αναζήτηση εκπαίδευσης…','Search training…')} end={<SegmentedControl ariaLabel={tr('Κατάσταση','Status')} value={status} onChange={value=>setStatus(value as TrainingMyStatus)} options={[{value:'open',label:`${tr('Σε εξέλιξη','In progress')} (${counts.open})`},{value:'completed',label:`${tr('Ολοκληρωμένες','Completed')} (${counts.completed})`},{value:'all',label:`${tr('Όλες','All')} (${counts.all})`}]}/>}/>
   <RegistryTable className="training-my-table" sort={ownSort.sort} onSort={ownSort.onSort} columns={columns} rows={pageRows} emptyTitle={emptyTitle} emptyIcon={rows.length?undefined:GraduationCap} emptyFiltered={Boolean(rows.length&&query)} onClearFilters={()=>setQuery('')}
    rowProps={(row: TrainingMyRow)=>row.program?rowOpen(row.program.id):null}
    renderRow={(row: TrainingMyRow)=>{const detail=detailOf(row);return <tr>
     <td className="training-my-title"><strong title={row.title}>{row.title}</strong>{detail&&<small>{detail}</small>}{row.times>1&&<small>{en?`${row.times} times · latest ${fmt(row.lastDate)}`:`${row.times} φορές · τελευταία ${fmt(row.lastDate)}`}</small>}</td>
     {dueCell(row)}
     <td><Badge status={row.status}/></td>
     <td className="training-my-result">{resultText(row)}</td>
     {certificateCell(row)}
     <td className="open-record-cell">{actionCell(row,true)}</td>
    </tr>}}/>
   <RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize}/>
  </section>}
  </>}
  {requestDialog}
 </Page>
}
