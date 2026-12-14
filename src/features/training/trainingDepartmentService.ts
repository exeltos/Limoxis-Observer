import { supabase as configuredSupabase } from '../../core/supabase/client'
import { hasSupabaseConfig } from '../../core/config/env'
import { isDemoDataEnvironment } from '../../core/data/dataEnvironment'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { DEFAULT_TRAINER_FEEDBACK_TEMPLATE,normalizeTrainerFeedbackTemplate } from './trainingFeedbackTemplate'
import { loadTrainingState,saveTrainingState,type TrainingState } from './trainingData'
import { uploadAttachment } from '../../core/attachments/attachmentService'
import { amendmentReasonValid,DEPARTMENT_TRAINING_KIND,departmentProgramLocked,isDepartmentProgram,programOrganizerDepartmentId } from './trainingDepartmentPrograms'
import { isImportedProgramKey } from './trainingMappers'
import { loadTrainingStateAsync } from './trainingService'
import type { TrainingDepartment } from './trainingMyView'
import type { TrainingAmendment, TrainingAssignment, TrainingEmployee, TrainingMaterial, TrainingProgram, TrainingProgramDraft } from './trainingTypes'
import type { AttachmentFile } from '../../design-system/AttachmentField'
import type { SupabaseClient } from '@supabase/supabase-js'

// «Εκπαίδευση τμήματος» (owner, 21/11/2026; 11/12/2026 for every department head): the trainings of the head's own
// department(s). In a hospital every write goes through the RPCs training_department_save_program /
// training_department_set_participants / training_department_amend_files / training_department_cancel_program
// (20261231608000, 20261231670600), which check the role, the department, its employees and, for a completed or
// cancelled programme, the amendment's reason. In the Demo the same changes go to the sample training state
// (departmentAmendments too), never to the database: the two are kept apart.
// The RPCs are newer than the generated types: the untyped client.
const cloud=()=>{if(!hasSupabaseConfig||!configuredSupabase)throw new Error('PRODUCTION_TRAINING_CLOUD_REQUIRED:department');return configuredSupabase as unknown as SupabaseClient}
const numberOrNull=(value: unknown)=>value===''||value==null||!(Number(value)>0)?null:Number(value)

// The programme as the department sends it: the type, the organiser and the audience follow the department; no test.
// A programme imported from FileMaker (TRN-FM-…) keeps what the department form does not show: its type, its knowledge
// test, its organiser and department (unless another own department is chosen); the database does the same.
function departmentProgram(draft: TrainingProgramDraft,department: TrainingDepartment,key: string,existing: TrainingProgram|null): TrainingProgram{
 const now=new Date().toISOString(),today=hospitalToday(),imported=isImportedProgramKey(key)
 const editing=Boolean(existing||draft.id),status=editing&&(draft.status==='planned'||draft.status==='active'||draft.status==='completed')?draft.status:editing&&imported&&existing?existing.status:(draft.startDate&&draft.startDate>today?'planned':'active')
 const sameDepartment=imported&&existing&&programOrganizerDepartmentId(existing)===department.id
 const kept=imported&&existing?{owner:sameDepartment?existing.owner:department.name,requiresAssessment:existing.requiresAssessment,passScore:existing.passScore,deliveryKind:existing.deliveryKind,organizerDepartmentId:sameDepartment?(existing.organizerDepartmentId||null):department.id,departmentManaged:existing.departmentManaged}:null
 return {...(existing||{materials:[],assessmentQuestions:[],feedbackResponses:[],trainerFeedbackTemplate:normalizeTrainerFeedbackTemplate(DEFAULT_TRAINER_FEEDBACK_TEMPLATE),createdAt:now}),
  id:key,title:String(draft.title||'').trim(),category:draft.category||(imported?'':'clinical'),method:draft.method||(imported?'':'in_person'),owner:department.name,trainer:String(draft.trainer||'').trim(),
  audience:String(draft.audience||'').trim()||department.name,description:draft.description||'',startDate:draft.startDate||'',startTime:draft.startTime||'',dueDate:draft.dueDate||'',
  durationHours:numberOrNull(draft.durationHours),location:draft.location||'',validMonths:numberOrNull(draft.validMonths),requiresAssessment:false,passScore:null,status,
  deliveryKind:DEPARTMENT_TRAINING_KIND,organizerDepartmentId:department.id,departmentManaged:true,departmentId:existing?.departmentId??null,...(kept||{}),updatedAt:now} as TrainingProgram
}

const reasonOrThrow=(reason: string)=>{if(!amendmentReasonValid(reason))throw new Error('TRAINING_AMENDMENT_REASON_REQUIRED');return reason.trim()}
// The Demo's amendment (as training_department_record_amendment): who, when, why and what changed.
export function demoAmendment(state: TrainingState,programId: string,kind: TrainingAmendment['kind'],reason: string,changes: Record<string, unknown>): TrainingState{
 const amendment: TrainingAmendment={id:`AMD-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,programId,kind,reason,changes,changedByName:'Demo',changedAt:new Date().toISOString()}
 return {...state,departmentAmendments:[amendment,...((state.departmentAmendments as TrainingAmendment[]|undefined)||[])]}
}
const AMENDED_FIELDS=['title','category','method','trainer','audience','description','startDate','dueDate','validMonths','status','startTime','durationHours','location','organizerDepartmentId'] as const
// The fields that changed (before / after), as the database writes them.
export function changedProgramFields(before: Partial<TrainingProgram>,after: Partial<TrainingProgram>){
 const value=(v: unknown)=>v===''||v==null?null:String(v)
 return Object.fromEntries(AMENDED_FIELDS.filter(key=>value(before[key])!==value(after[key])).map(key=>[key,{before:value(before[key]),after:value(after[key])}]))
}

// New or changed: returns the saved state, the programme's key and its database id. A completed or cancelled
// programme changes only with `reason` (the amendment); a cancelled one stays cancelled.
export async function saveDepartmentTrainingAsync(organizationId: string|null|undefined,draft: TrainingProgramDraft,department: TrainingDepartment,{reason=''}: {reason?: string}={}): Promise<{state: TrainingState,key: string,dbId: string|null}>{
 if(isDemoDataEnvironment()){
  const state=loadTrainingState(),existing=draft.id?state.programs.find(program=>program.id===draft.id)||null:null
  if(existing&&!isDepartmentProgram(existing))throw new Error('TRAINING_DEPARTMENT_SCOPE_DENIED')
  const locked=departmentProgramLocked(existing),why=locked?reasonOrThrow(reason):''
  const key=existing?.id||`TRN-D-${Date.now()}`,saved=departmentProgram(draft,department,key,existing),program=existing?.status==='cancelled'?{...saved,status:'cancelled'}:saved
  const assignments=existing?state.assignments.map(row=>row.programId===key&&row.status==='assigned'?{...row,dueDate:program.dueDate}:row):state.assignments
  let next: TrainingState={...state,programs:existing?state.programs.map(item=>item.id===key?program:item):[program,...state.programs],assignments}
  if(locked&&existing)next=demoAmendment(next,key,'edit',why,{fields:changedProgramFields(existing,program)})
  return {state:saveTrainingState(next),key,dbId:null}
 }
 if(!organizationId)throw new Error('PRODUCTION_TRAINING_ORGANIZATION_REQUIRED:department_save')
 const key=draft.id||`TRN-D-${Date.now()}`,program=departmentProgram(draft,department,key,null)
 const {data,error}=await cloud().rpc('training_department_save_program',{p_organization_id:organizationId,p_program:{...program,organizerDepartmentId:department.id},p_reason:reason.trim()||null})
 if(error)throw error
 return {state:await loadTrainingStateAsync(organizationId),key,dbId:data?String(data):null}
}

// What a change of participants did: added, cancelled (removed) and kept (left out but already started or completed:
// never removed). The message says exactly this.
export interface DepartmentParticipantsResult { state: TrainingState, added: number, cancelled: number, kept: number }
const startedAssignment=(row: TrainingAssignment)=>row.status!=='assigned'||row.attendanceResponse==='confirmed'||Boolean(row.feedbackSubmittedAt||row.completionConfirmedAt)

// The participants: `keep` are the department's current assignments that stay, `add` the employees chosen now. Whoever
// of the department is left out and has not started is cancelled (the database does the same); who has started stays.
// A completed or cancelled programme changes only with `reason`.
export async function setDepartmentTrainingParticipantsAsync(organizationId: string|null|undefined,program: Pick<TrainingProgram,'id'|'dueDate'|'status'>,department: TrainingDepartment,keep: TrainingAssignment[],add: TrainingEmployee[],{reason=''}: {reason?: string}={}): Promise<DepartmentParticipantsResult>{
 const locked=departmentProgramLocked(program),why=locked?reasonOrThrow(reason):''
 if(isDemoDataEnvironment()){
  const state=loadTrainingState(),now=new Date().toISOString(),stamp=Date.now(),kept=new Set(keep.map(row=>row.id))
  const inDepartment=(row: TrainingAssignment)=>row.departmentId===department.id||row.department===department.name
  const leftOut=(row: TrainingAssignment)=>row.programId===program.id&&inDepartment(row)&&row.status!=='cancelled'&&!kept.has(row.id)
  const cancelledIds=new Set(state.assignments.filter(row=>leftOut(row)&&row.status==='assigned'&&!startedAssignment(row)).map(row=>row.id))
  const keptCount=state.assignments.filter(row=>leftOut(row)&&startedAssignment(row)).length
  const assignments=state.assignments.map(row=>cancelledIds.has(row.id)?{...row,status:'cancelled'}:row)
  const present=new Set(assignments.filter(row=>row.programId===program.id&&row.status!=='cancelled').map(row=>String(row.employeeId)))
  const added=add.filter(employee=>!present.has(String(employee.employeeCode||employee.id))&&!present.has(String(employee.id))).map((employee,index): TrainingAssignment=>({id:`TRA-${stamp}-${index}-${employee.id}`,programId:program.id,employeeId:employee.employeeCode||employee.id,employeeName:`${employee.firstName||''} ${employee.lastName||''}`.trim(),department:employee.department||department.name,departmentId:employee.departmentId||null,email:employee.email||'',accountLinked:true,assignedDate:hospitalToday(),dueDate:program.dueDate,status:'assigned',attendanceResponse:'not_sent',attendance:null,completionConfirmedAt:null,score:null,competent:null,certificateId:null,createdAt:now}))
  let next: TrainingState={...state,assignments:[...assignments,...added]}
  if(locked&&(added.length||cancelledIds.size))next=demoAmendment(next,program.id,'participants',why,{added:added.length,cancelled:cancelledIds.size,kept:keptCount})
  return {state:saveTrainingState(next),added:added.length,cancelled:cancelledIds.size,kept:keptCount}
 }
 if(!organizationId)throw new Error('PRODUCTION_TRAINING_ORGANIZATION_REQUIRED:department_participants')
 const ids=[...new Set([...keep.map(row=>row.employeeDbId),...add.map(employee=>employee.dbId)].filter(Boolean))] as string[]
 const {data,error}=await cloud().rpc('training_department_set_participants',{p_organization_id:organizationId,p_program_key:program.id,p_employee_ids:ids,p_reason:why||null})
 if(error)throw error
 const result=(data||{}) as {added?: number,cancelled?: number,kept?: number}
 return {state:await loadTrainingStateAsync(organizationId),added:Number(result.added)||0,cancelled:Number(result.cancelled)||0,kept:Number(result.kept)||0}
}

// Material on a completed or cancelled programme: first the reason (training_department_amend_files); the database then
// lets the head upload for 30 minutes.
export async function amendDepartmentTrainingFilesAsync(organizationId: string|null|undefined,program: Pick<TrainingProgram,'id'>,reason: string,fileNames: string[]=[]): Promise<TrainingState|null>{
 const why=reasonOrThrow(reason)
 if(isDemoDataEnvironment())return saveTrainingState(demoAmendment(loadTrainingState(),program.id,'files',why,{files:fileNames}))
 if(!organizationId)throw new Error('PRODUCTION_TRAINING_ORGANIZATION_REQUIRED:department_files')
 const {error}=await cloud().rpc('training_department_amend_files',{p_organization_id:organizationId,p_program_key:program.id,p_reason:why,p_files:fileNames})
 if(error)throw error
 return null
}

// The Demo keeps a department's uploaded files on the programme, as material with the file's data (data: URL).
const isDemoFile=(item: TrainingMaterial)=>/^data:/i.test(String(item.url||''))
export function demoProgramFiles(program: Pick<TrainingProgram,'materials'>): AttachmentFile[]{
 return (program.materials||[]).filter(isDemoFile).map(item=>({id:item.id,name:item.title,type:item.type,dataUrl:item.url,category:'other'}))
}
export function saveDemoProgramFiles(programId: string,files: AttachmentFile[]): TrainingState{
 const state=loadTrainingState()
 const materials=(program: TrainingProgram): TrainingMaterial[]=>[...(program.materials||[]).filter(item=>!isDemoFile(item)),...files.filter(file=>file.dataUrl).map(file=>({id:file.id,title:file.name||'',type:file.type||'',url:file.dataUrl||''}))]
 return saveTrainingState({...state,programs:state.programs.map(program=>program.id===programId?{...program,materials:materials(program)}:program)})
}

// «Υλικό» of the new training's form: the files queued in the form are uploaded right after the programme is saved
// (AttachmentField without a record keeps the file in the page: objectUrl / dataUrl). Returns how many failed.
export async function uploadQueuedProgramFilesAsync(organizationId: string|null|undefined,program: {id: string,dbId: string|null},files: AttachmentFile[]): Promise<{state: TrainingState|null,failed: number}>{
 if(!files.length)return {state:null,failed:0}
 if(isDemoDataEnvironment()){
  const current=loadTrainingState().programs.find(item=>item.id===program.id)
  return {state:saveDemoProgramFiles(program.id,[...(current?demoProgramFiles(current):[]),...files.filter(file=>file.dataUrl)]),failed:files.filter(file=>!file.dataUrl).length}
 }
 if(!organizationId||!program.dbId)return {state:null,failed:files.length}
 let failed=0
 for(const file of files){
  try{
   const source=file.objectUrl||file.dataUrl
   if(!source){failed++;continue}
   const blob=await (await fetch(source)).blob()
   await uploadAttachment(organizationId,'training_program',program.dbId,new File([blob],file.name||'file',{type:file.type||blob.type}),{category:file.category||'other',description:file.description||''})
  }catch{failed++}
 }
 return {state:null,failed}
}

// «Ακύρωση προγράμματος»: the programme is marked cancelled; its participants and results are kept.
export async function cancelDepartmentTrainingAsync(organizationId: string|null|undefined,programKey: string): Promise<TrainingState>{
 if(isDemoDataEnvironment()){const state=loadTrainingState();return saveTrainingState({...state,programs:state.programs.map(program=>program.id===programKey?{...program,status:'cancelled'}:program)})}
 if(!organizationId)throw new Error('PRODUCTION_TRAINING_ORGANIZATION_REQUIRED:department_cancel')
 const {error}=await cloud().rpc('training_department_cancel_program',{p_organization_id:organizationId,p_program_key:programKey})
 if(error)throw error
 return loadTrainingStateAsync(organizationId)
}
