import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../core/supabase/client'
import { cloudClient } from '../../core/supabase/cloudContext'
import { hasSupabaseConfig } from '../../core/config/env'
import { hospitalDate, hospitalToday } from '../../core/dates/hospitalDate'
import { readUserCache, writeUserCache } from '../../core/data/userCache'
import { cachedRead, forgetCachedReads, peekCachedRead } from '../../core/data/readCache'

export type DashboardMetrics=Record<string, number>

const countOf=async (query: PromiseLike<{ count: number | null, error: unknown }>)=>{
  const {count,error}=await query
  if(error)return null
  return Number(count||0)
}

const startOfToday=()=>`${hospitalToday()}T00:00:00.000Z`
const endOfToday=()=>`${hospitalToday()}T23:59:59.999Z`
const addDays=(days: number)=>{const d=new Date(`${hospitalDate()}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}

// The home page and the bell ask for the same counts when the home page opens, and the home page again when the user
// returns to it: one read serves them for a short while (readCache, 2 minutes; a save empties it).
export function forgetDashboardMetrics(){forgetCachedReads()}
const scopeKey=(organizationId: string,departmentIds: string[] | null | undefined)=>`${organizationId}|${departmentIds?.length?[...departmentIds].sort().join(','):'*'}`

// `departmentIds` narrows the department-level counts to a department role's own departments.
export function loadDashboardMetrics(organizationId: string | null | undefined,{departmentIds=null}: { departmentIds?: string[] | null }={}): Promise<DashboardMetrics>{
  if(!hasSupabaseConfig||!supabase||!organizationId)return Promise.resolve({})
  const key=scopeKey(organizationId,departmentIds)
  return cachedRead('dashboard_metrics',key,()=>{
    const promise=readDashboardMetrics(organizationId,departmentIds)
    // The user is read when the request starts: a sign-out or another user's sign-in before the answer arrives drops the
    // write, so one user's counts never land under another's key. An empty answer (every count failed) is not kept.
    const startedFor=storedKey(key)
    promise.then(async metrics=>{
      const before=await startedFor
      if(!before||!Object.keys(metrics).length)return
      if(await storedKey(key)===before)writeUserCache(before,metrics)
    }).catch(()=>{})
    return promise
  },{keep:metrics=>Boolean(Object.keys(metrics).length)})
}
// The counts read a moment ago, at once (no read): the home page shows them on its first paint when the user returns.
export function peekDashboardMetrics(organizationId: string | null | undefined,{departmentIds=null}: { departmentIds?: string[] | null }={}): DashboardMetrics | undefined{
  if(!hasSupabaseConfig||!supabase||!organizationId)return undefined
  return peekCachedRead<DashboardMetrics>('dashboard_metrics',scopeKey(organizationId,departmentIds))
}

// The home page's last counts for this user, hospital and scope (userCache): shown at once while the fresh ones load.
async function storedKey(key: string): Promise<string | null> {
  const session=await Promise.resolve(supabase?.auth?.getSession?.()).catch(()=>null)
  const userId=session?.data?.session?.user?.id
  return userId?`homeMetrics|${userId}|${key}`:null
}
export async function readStoredDashboardMetrics(organizationId: string | null | undefined,{departmentIds=null}: { departmentIds?: string[] | null }={}): Promise<DashboardMetrics | null>{
  if(!hasSupabaseConfig||!supabase||!organizationId)return null
  const stored=await storedKey(scopeKey(organizationId,departmentIds))
  return stored?readUserCache<DashboardMetrics>(stored):null
}

// One call (dashboard_metrics, 20261127100000) returns every count; the
// separate counts below are kept for a database without it yet.
async function readDashboardMetrics(organizationId: string,departmentIds: string[] | null): Promise<DashboardMetrics>{
  const [metrics,selfAssessments]=await Promise.all([readAllMetrics(organizationId,departmentIds),departmentIds?.length?countSelfAssessmentsOpen(organizationId,departmentIds):null])
  // «Έλεγχοι για σήμερα» comes with the counts (dashboard_metrics, 20261231671000); a database without it yet is counted here.
  const dueToday=departmentIds?.length&&metrics.controlsDueToday==null?await countControlsDueToday(organizationId,departmentIds):null
  const withDue=dueToday===null?metrics:{...metrics,controlsDueToday:dueToday}
  return selfAssessments===null?withDue:{...withDue,selfAssessmentsOpen:selfAssessments}
}
// A department's self-assessments released and not yet submitted (quality_self_assessments, 20261214100000).
function countSelfAssessmentsOpen(organizationId: string,departmentIds: string[]){
  return countOf(cloudClient().from('quality_self_assessments').select('id',{count:'exact',head:true}).eq('organization_id',organizationId).in('department_id',departmentIds).eq('status','released'))
}
async function readAllMetrics(organizationId: string,departmentIds: string[] | null): Promise<DashboardMetrics>{
  const supabase=cloudClient()
  if(typeof supabase.rpc==='function'){
    const {data,error}=await supabase.rpc('dashboard_metrics',{p_organization_id:organizationId,p_department_ids:departmentIds?.length?departmentIds:undefined})
    if(!error&&data&&typeof data==='object')return Object.fromEntries(Object.entries(data).map(([key,value])=>[key,Number(value||0)]))
  }
  return readDashboardCounts(organizationId,departmentIds)
}
// The assignments with their control, as the overdue and «for today» rule reads them (controlOverdue).
const ASSIGNMENT_COLUMNS='department_id,status,next_due_at,frequency_config,control:control_definitions(status,category,frequency_config)'
async function readControlAssignments(organizationId: string,departmentIds: string[] | null){
  let query=cloudClient().from('control_assignments').select(ASSIGNMENT_COLUMNS).eq('organization_id',organizationId).neq('status','paused')
  if(departmentIds?.length)query=query.in('department_id',departmentIds)
  const {data,error}=await query
  if(error)return null
  const {dbAssignments}=await import('../controls/controlOverdue')
  return dbAssignments((data||[]) as never)
}
// A department's controls to record today (the list «/controls?due=today»): due by today 23:59 Athens, overdue ones
// included, in use and not paused.
async function countControlsDueToday(organizationId: string,departmentIds: string[]){
  const rows=await readControlAssignments(organizationId,departmentIds)
  if(!rows)return null
  const {dueTodayAssignments}=await import('../controls/controlOverdue')
  return dueTodayAssignments(rows,new Date()).length
}
// «Εκπρόθεσμοι έλεγχοι» and their departments, as the Controls page counts them.
async function countOverdueControls(organizationId: string,departmentIds: string[] | null){
  const rows=await readControlAssignments(organizationId,departmentIds)
  if(!rows)return null
  const {overdueAssignments,overdueFigure}=await import('../controls/controlOverdue')
  return overdueFigure(overdueAssignments(rows,new Date()))
}

async function readDashboardCounts(organizationId: string,departmentIds: string[] | null): Promise<DashboardMetrics>{
  // The table name is a parameter here: a client without the database types.
  const supabase=cloudClient() as unknown as SupabaseClient
  const now=new Date().toISOString(),today=hospitalToday(),monthAgo=addDays(-30),soon=addDays(30)
  const q=(table: string)=>supabase.from(table).select('id',{count:'exact',head:true}).eq('organization_id',organizationId)
  const departmental=departmentIds?.length?(table: string)=>q(table).in('department_id',departmentIds):q
  const pending: Array<[string, Promise<number | null>]>=[
    ['activeUsers',countOf(q('organization_members').eq('status','active'))],
    ['activeDepartments',countOf(q('departments').eq('is_active',true))],
    ['patientDayPeriods',countOf(q('patient_day_periods'))],
    ['inpatients',countOf(departmental('patients').is('discharge_date',null))],
    ['activeSurveillance',countOf(departmental('surveillance_cases').eq('status','active'))],
    ['isolationReviewsDue',countOf(departmental('isolation_episodes').eq('status','active').lte('review_due_at',now))],
    ['pendingSamples',countOf(departmental('laboratory_samples').not('status','in','("completed","validated","cancelled","rejected")'))],
    ['newSamplesToday',countOf(q('laboratory_samples').gte('created_at',startOfToday()).lte('created_at',endOfToday()))],
    ['positiveLab',countOf(q('microbiology_results').eq('result_status','positive'))],
    ['criticalUncommunicated',countOf(q('microbiology_results').eq('is_critical',true).is('critical_communicated_at',null))],
    ['recentMdro',countOf(q('microbiology_results').in('resistance_class',['MDR','XDR','PDR']).gte('resulted_at',`${monthAgo}T00:00:00.000Z`))],
    ['employeesWithoutDepartment',countOf(q('employees').eq('employment_status','active').eq('staff_category','employee').is('department_id',null))],
    ['activeEmployees',countOf(q('employees').eq('employment_status','active').eq('staff_category','employee'))],
    ['newEmployees30d',countOf(q('employees').gte('created_at',`${monthAgo}T00:00:00.000Z`))],
    ['ohVisitsToday',countOf(q('occupational_health_visits').eq('visit_date',today))],
    ['ohFollowupsDue',countOf(q('occupational_health_visits').not('follow_up_date','is',null).lte('follow_up_date',today).not('status','in','("completed","closed","cancelled")'))],
    ['vaccinationsDue',countOf(q('employee_vaccinations').not('valid_until','is',null).gte('valid_until',today).lte('valid_until',soon))],
    ['openIncidents',countOf(q('quality_incidents').not('status','in','("closed","completed","cancelled")'))],
    ['severeOpenIncidents',countOf(q('quality_incidents').eq('severity','high').not('status','in','("closed","completed","cancelled")'))],
    ['overdueCapa',countOf(q('quality_capa_actions').lt('due_date',today).not('status','in','("completed","closed","cancelled")'))],
    ['pendingApprovals',countOf(q('antimicrobial_therapies').eq('approval_status','pending'))],
    ['antimicrobialTherapies',countOf(q('antimicrobial_therapies'))],
    ['administrations',countOf(q('antimicrobial_therapy_administrations').eq('status','administered'))],
    ['upcomingMeetings',countOf(q('committee_meetings').gte('scheduled_at',now).neq('status','cancelled'))],
    ['pendingMinutes',countOf(q('committee_meetings').lte('scheduled_at',now).is('finalized_at',null).neq('status','cancelled'))],
    ['openDecisions',countOf(q('committee_decisions').not('status','in','("completed","closed","cancelled")'))],
  ]
  // Each pair holds a promise; await the counts themselves, not the pairs.
  const [entries,overdue]=await Promise.all([Promise.all(pending.map(async([key,count])=>[key,await count])),countOverdueControls(organizationId,departmentIds)])
  const overdueEntries=overdue?[['overdueControls',overdue.count],['overdueControlDepartments',overdue.departments]]:[]
  return Object.fromEntries([...entries,...overdueEntries].filter(([,value])=>value!==null)) as DashboardMetrics
}
