import './patientsScreens.css'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent, type Ref } from 'react'
import { type LucideIcon, Activity, LogOut, Plus, ShieldAlert, UsersRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useRegistryMemory } from '../../core/navigation/useRegistryMemory'
import { Page } from '../../design-system/Page'
import { Button } from '../../design-system/Button'
import { RecordActions } from '../../design-system/RecordActions'
import { FilterBar, FilterSelect } from '../../design-system/FilterBar'
import { UI_ACTIONS, canPerform } from '../../core/actions/actionPolicy'
import { CAPABILITIES, can } from '../../core/permissions/roles'
import { useLanguage,translate} from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useOptionalTenant, useTenant } from '../../core/tenant/TenantContext'
import { patientStaysEnabled } from '../../core/tenant/menuFlags'
import { hospitalDate, hospitalToday } from '../../core/dates/hospitalDate'
import { loadPatients, suggestPatientCode } from './patientsService'
export { suggestPatientCode }
import { ManualDateField } from '../../design-system/ManualDateField'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { StatusBadge } from '../../design-system/StatusBadge'
import { ExportMenu } from '../../design-system/ExportMenu'
import { patientsListExport, registryMenu } from '../../core/export/registryExports'
import { RegistryTable } from '../../design-system/RegistryTable'
import { useTableSort } from '../../design-system/useTableSort'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { formatDay } from '../../core/i18n/formatDay'
import { Field } from '../../design-system/Field'
import { useFormValidation } from '../../design-system/FormValidation'
import { PERIOD_DAYS,departmentOptions,inPeriod,listTexts } from '../surveillance/surveillanceOptions'
import {ClinicalRiskText as ClinicalRiskTextJs} from '../clinical-scales/ClinicalRiskFlags'
import {PatientInfectionFlags} from './PatientInfectionFlags'
import {loadPatientInfectionFlags,loadPatientLastSamples} from './patientInfectionFlagsService'
import {loadLatestPatientRiskFlags} from '../clinical-scales/patientRiskFlagsService'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import type { Patient, PatientDepartment, PatientFormDraft } from './patientTypes'
import type { RiskFlagRow } from '../clinical-scales/patientRiskFlagsService'
import type { InfectionFlags } from './patientInfectionFlagsService'
import { CheckboxField } from '../../design-system/CheckboxField'
import { useAuditActor } from '../../core/audit/useAuditActor'
import { useSamplesAwaitingReview } from '../laboratory/hooks/useSamplesAwaitingReview'
import { canReviewSamples } from '../laboratory/sampleReviewModel'
import { createClinicalRepository } from '../surveillance/clinicalRepository'
import { NoSurveillanceDialog, ReviewSelectionBar, selectionTexts } from '../surveillance/SampleReviewWorklist'
import { bulkSampleActions } from '../surveillance/bulkSampleActions'
import { pendingSamplesByPatient } from '../surveillance/sampleReviewBulk'
import type { ReviewSample } from '../surveillance/surveillanceListTypes'

// clinical-scales is still JavaScript: its default (rows=[]) would type the rows as never[].
const ClinicalRiskText=ClinicalRiskTextJs as ComponentType<{ rows: RiskFlagRow[], language: string, max?: number }>

// The registry shows the patient first, as the episodes do, and the status as a badge.
const PATIENT_STATUS_TONES: Record<string, string>={active:'success',transferred:'info',discharged:'neutral',deceased:'neutral',noAdmission:'neutral'}
// A patient with no admission is not «active»: the laboratory imports can create the person alone.
const effectiveStatus=(p: Patient): string=>p.hasAdmission===false?'noAdmission':p.status||''
// «Scores» are of the stay in progress: none for a patient discharged or transferred (owner, 16/12/2026).
const scoresShown=(p: Patient,staysOn: boolean)=>!staysOn||effectiveStatus(p)==='active'
// Sorting the «Organism / Isolation» and «Scores» columns (owner, 18/12/2026): the first click puts the most serious first,
// so the rank is negative. Isolation first, then the resistance (PDR, XDR, MDR, any other), then an organism alone.
const RESISTANCE_RANK: Record<string, number>={PDR:4,XDR:3,MDR:2}
const infectionRank=(flags?: InfectionFlags|null)=>{if(!flags)return null;const resistance=flags.resistance?(RESISTANCE_RANK[String(flags.resistance.classification).toUpperCase()]||1):0;const rank=(flags.isolation?10:0)+resistance+(flags.organism?.name?0.5:0);return rank?-rank:null}
// The latest deterioration score (NEWS2, or PEWS/MEWS for the scales of children and mothers), highest first.
const deteriorationRank=(rows: RiskFlagRow[])=>{const row=rows.find(r=>['news2','pews','mews'].includes(r.scale_key));const score=Number(row?.score);return row&&row.score!=null&&Number.isFinite(score)?-score:null}

// The department's roles' patients (owner 01/12/2026): the same registry, of their department only (canAccessRecord and
// the database), every patient by default, the newest admission first (owner 15/12/2026: no active filter).
export function PatientsPage({departmentMode=false}: {departmentMode?: boolean}={}){
  const {t,language}=useLanguage()
  const {notify}=useFeedback()
  const navigate=useNavigate()
  const {canAccessRecord,tenant,isDemo,role,actualRole,membership}=useTenant()
  const registry=useRegistryMemory(departmentMode?'department-patients':'patients')
  const saved=registry.loadViewState({query:'',department:'all',status:'all',period:'all'})
  const [query,setQuery]=useState(saved.query)
  // null until the first load ends: the registry shows placeholders, not «no patients».
  const [loadedPatients,setPatients]=useState<Patient[]|null>(null)
  const patients=useMemo(()=>loadedPatients||[],[loadedPatients])
  const loading=loadedPatients===null
  const [department,setDepartment]=useState(saved.department)
  const [status,setStatus]=useState(saved.status)
  const [period,setPeriod]=useState(saved.period||'all')
  const [page,setPage]=useState(1)
  const [pageSize,setPageSize]=useState(15)
  const [riskFlags,setRiskFlags]=useState<Record<string, RiskFlagRow[]>>({})
  const [infectionFlags,setInfectionFlags]=useState<Record<string, InfectionFlags>>({})
  // A hospital without admissions and discharges: the list dates each patient by the latest sample, with no status.
  const staysOn=patientStaysEnabled(tenant)
  const [lastSamples,setLastSamples]=useState<Record<string, string>>({})
  useEffect(()=>{
    if(staysOn)return undefined
    let alive=true
    loadPatientLastSamples(tenant?.id,{isDemo}).then(value=>{if(alive)setLastSamples(value)}).catch(()=>{})
    return ()=>{alive=false}
  },[staysOn,tenant?.id,isDemo])
  const listDate=useCallback((p: Patient)=>staysOn?(p.lastAdmissionDate||p.admissionDate||''):(lastSamples[p.recordId||'']||lastSamples[p.id]||''),[staysOn,lastSamples])
  useEffect(()=>{
    let alive=true
    loadPatients(tenant?.id,{isDemo}).then(list=>{if(alive)setPatients(isDemo?list.map(item=>({...item,hasAdmission:Boolean(item.admissionDate)})):list)}).catch(error=>{if(alive){setPatients([]);notify((error as Error|null)?.message||t('patientsLoadFailed'),'danger')}})
    loadLatestPatientRiskFlags(tenant?.id,{isDemo}).then(value=>{if(alive)setRiskFlags(value)}).catch(()=>{})
    loadPatientInfectionFlags(tenant?.id,{isDemo}).then(value=>{if(alive)setInfectionFlags(value)}).catch(()=>{})
    return ()=>{alive=false}
  },[tenant?.id,isDemo,notify,t])
  useEffect(()=>{setPage(1)},[query,department,status,period,pageSize])
  // Several at once (owner, 20/11/2026): the roles that decide tick the patients with a positive sample awaiting a
  // decision («To review») and act on all those samples from the bar above the pages, as the worklist does.
  const canReview=canReviewSamples(role||actualRole)
  const awaitingReview=useSamplesAwaitingReview({enabled:canReview&&Boolean(tenant?.id||isDemo)})
  const actor=useAuditActor()
  const clinical=useMemo(()=>createClinicalRepository({isDemo,organizationId:tenant?.id,actor}),[isDemo,tenant?.id,actor])
  const canOpenEpisodes=canPerform({role:role||actualRole,addOns:membership?.capabilities??[],customCapabilities:membership?.customCapabilities??[],action:UI_ACTIONS.CREATE,resourceCapability:CAPABILITIES.CREATE_SURVEILLANCE})
  const reloadFlags=useCallback(()=>loadPatientInfectionFlags(tenant?.id,{isDemo}).then(setInfectionFlags).catch(()=>{}),[tenant?.id,isDemo])
  const bulkReview=bulkSampleActions({awaitingReview,clinical,language,t,notify,onDone:reloadFlags})
  const pending=useMemo(()=>canReview?pendingSamplesByPatient(awaitingReview.rows as unknown as ReviewSample[],patients):new Map<string,ReviewSample[]>(),[canReview,awaitingReview.rows,patients])
  const selectable=pending.size>0
  const [selected,setSelected]=useState<Set<string>>(new Set())
  const [bulkDeciding,setBulkDeciding]=useState(false)
  const [busy,setBusy]=useState(false)
  const isolated=useCallback((p: Patient)=>Boolean((infectionFlags[p.recordId||'']||infectionFlags[p.id])?.isolation),[infectionFlags])
  const departments=useMemo(()=>[...new Set(patients.map(p=>language==='el'?p.department:p.departmentEn).filter(Boolean))],[patients,language])
  // No «Department» column when every patient one can see is of the same department (owner, 16/12/2026).
  const oneDepartment=useMemo(()=>new Set(patients.filter(p=>canAccessRecord(p)).map(p=>p.department||'')).size<=1,[patients,canAccessRecord])
  const rows=useMemo(()=>patients
    .filter(p=>canAccessRecord(p))
    // Everything the row shows (owner, 19/11/2026): code, names, department, admission date, status, organism.
    .filter(p=>{const flags=infectionFlags[p.recordId||'']||infectionFlags[p.id];const state=effectiveStatus(p);return matchesSearch(query,[p.id,p.name,p.nameEn,p.hospitalRecordNumber,p.department,p.departmentEn,formatDay(listDate(p),language),state==='noAdmission'?t('patientNoAdmission'):state==='discharged'?t('patientsCountDischarged'):t(p.status||''),flags?.organism?.name,flags?.resistance?.classification,flags?.resistance?.organism,flags?.isolation?t('infectionFlags.isolation'):''])})
    .filter(p=>department==='all'||(language==='el'?p.department:p.departmentEn)===department)
    .filter(p=>inPeriod(staysOn?p.admissionDate:listDate(p),period))
    .filter(p=>status==='all'||(status==='isolation'?isolated(p):effectiveStatus(p)===status)),[query,patients,department,status,period,language,canAccessRecord,isolated,infectionFlags,t,staysOn,listDate])
  const {sorted:sortedRows,sort,onSort}=useTableSort(rows,{name:p=>language==='el'?p.name:(p.nameEn||p.name),department:p=>language==='el'?p.department:p.departmentEn,admission:p=>listDate(p),status:p=>effectiveStatus(p),infection:p=>infectionRank(infectionFlags[p.recordId||'']||infectionFlags[p.id]),scores:p=>scoresShown(p,staysOn)?deteriorationRank(riskFlags[p.recordId||'']||riskFlags[p.id]||[]):null},{key:'admission',dir:'desc'})
  useEffect(()=>{setPage(1)},[sort])
  const totalPages=Math.max(1,Math.ceil(rows.length/pageSize))
  const safePage=Math.min(page,totalPages)
  const pagedRows=sortedRows.slice((safePage-1)*pageSize,safePage*pageSize)
  const fmt=(value: unknown)=>formatDay(value,language)
  // Only what is still pending counts as ticked (a decided patient loses the tick); the header tick takes every page.
  const pendingRows=sortedRows.filter(p=>pending.has(p.id))
  const picked=pendingRows.filter(p=>selected.has(p.id))
  const allPicked=pendingRows.length>0&&picked.length===pendingRows.length
  const pickedSamples=picked.flatMap(p=>pending.get(p.id)||[])
  const toggle=(id: string)=>setSelected(current=>{const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next})
  async function runBulk(action: ()=>Promise<unknown>){
    if(busy)return
    setBusy(true)
    try{await action();setSelected(new Set())}finally{setBusy(false)}
  }
  const pageCaps={[UI_ACTIONS.CREATE]:CAPABILITIES.CREATE_PATIENT}
  const canCreate=can(role,CAPABILITIES.CREATE_PATIENT,membership?.capabilities??[],membership?.customCapabilities??[])
  // The department asks the laboratory for a sample of its patient (owner 01/12/2026), without the Laboratory in its menu.
  const canRequestSample=can(role,CAPABILITIES.REQUEST_LAB_SAMPLES,membership?.capabilities??[],membership?.customCapabilities??[])
  function pageAction(action: string){
    if(action===UI_ACTIONS.CREATE)navigate('/patients/new')
  }
  const activeAdvancedCount=(department!=='all'?1:0)+(status!=='all'?1:0)+(period!=='all'?1:0)
  const scopedPatients=patients.filter(p=>canAccessRecord(p))
  const patientSummary={
    total:scopedPatients.length,
    active:scopedPatients.filter(p=>effectiveStatus(p)==='active').length,
    discharged:scopedPatients.filter(p=>effectiveStatus(p)==='discharged').length,
    // In production a transfer between departments keeps the patient active, so the card counts isolations in place.
    isolation:scopedPatients.filter(p=>isolated(p)).length,
  }
  return <Page fill title={t(departmentMode?'departmentPatientsTitle':'patientRegistry')} actions={<div className="record-actions"><ExportMenu {...registryMenu(()=>patientsListExport(sortedRows,{language,t,fmt}),{language,kind:t('patientRegistry'),onBlocked:()=>notify(t('indicatorsRecords.allowPopups'),'error')})} disabled={!rows.length}/>{departmentMode?canRequestSample&&<Button onClick={()=>navigate('/laboratory?new=1')}><Plus size={14} aria-hidden="true"/>{t('departmentNewSample')}</Button>:<RecordActions actions={[UI_ACTIONS.CREATE]} actionCapabilities={pageCaps} onAction={pageAction} actionLabels={{[UI_ACTIONS.CREATE]:t('newPatient')}}/>}</div>}>
    <div className="surface clinical-surface workspace-fill patient-registry-shell">
      <FilterBar query={query} onQueryChange={setQuery} placeholder={t('searchPatients')} end={<RegistryTotals label={t('patientRegistry')} items={(([['all',UsersRound,'patientsCountAll',patientSummary.total],['active',Activity,'patientsCountActive',patientSummary.active],['discharged',LogOut,'patientsCountDischarged',patientSummary.discharged],['isolation',ShieldAlert,'patientsCountIsolation',patientSummary.isolation]] as Array<[string, LucideIcon, string, number]>).filter(([filter])=>staysOn||filter==='all'||filter==='isolation')).map(([filter,icon,key,value]):{key:string,icon:LucideIcon,label:string,value:number,active:boolean,onToggle:()=>void,tone?:string}=>{const active=filter!=='all'&&status===filter;return {key:filter,icon,label:t(key),value,active,onToggle:()=>setStatus(filter==='all'||active?'all':filter)}}).map(item => ({ key: item.key, value: item.value, label: item.label, tone: item.tone === 'danger' || item.tone === 'warning' ? item.tone : undefined, active: item.active, onClick: item.onToggle }))} />} activeAdvancedCount={activeAdvancedCount} activeFilters={[department!=='all'&&{key:'department',label:`${t('department')}: ${department}`,onRemove:()=>setDepartment('all')},period!=='all'&&{key:'period',label:`${t('svPeriod')}: ${t(`svPeriod${period}`)}`,onRemove:()=>setPeriod('all')}].filter(Boolean)} onClear={()=>{setQuery('');setDepartment('all');setStatus('all');setPeriod('all')}}>
        <FilterSelect label={t('department')} value={department} onChange={setDepartment}><option value="all">{t('allDepartments')}</option>{departments.map(x=><option key={x} value={x}>{x}</option>)}</FilterSelect>
        {staysOn&&<FilterSelect label={t('status')} value={status} onChange={setStatus}><option value="all">{t('all')}</option><option value="active">{t('active')}</option><option value="discharged">{t('patientsCountDischarged')}</option><option value="transferred">{t('transferred')}</option><option value="noAdmission">{t('patientNoAdmission')}</option><option value="deceased">{t('deceased')}</option><option value="isolation">{t('patientsCountIsolation')}</option></FilterSelect>}
      <FilterSelect label={t('svPeriod')} value={period} onChange={setPeriod}><option value="all">{t('svPeriodAll')}</option>{PERIOD_DAYS.map(days=><option key={days} value={String(days)}>{t(`svPeriod${days}`)}</option>)}</FilterSelect>
      </FilterBar>
      <RegistryTable
        wrapperClassName="scroll-table"
        wrapperRef={registry.scrollRef as Ref<HTMLDivElement>}
        sort={sort}
        onSort={onSort}
        columns={[...(selectable?[{key:'select',className:'sample-review-select',label:<CheckboxField checked={allPicked} disabled={!pendingRows.length||busy} ariaLabel={selectionTexts(language).selectAll} onChange={()=>setSelected(allPicked?new Set():new Set(pendingRows.map(p=>p.id)))}/>}]:[]),{key:'name',label:t('patient'),sortable:true},...(oneDepartment?[]:[{key:'department',label:t('department'),sortable:true}]),{key:'admission',label:t(staysOn?'admissionDate':'patientsColumnLastSample'),sortable:true},...(staysOn?[{key:'status',label:t('status'),sortable:true}]:[]),{key:'infection',label:t('patientsColumnInfection'),sortable:true},{key:'scores',label:t('patientsColumnScores'),sortable:true}]}
        rows={pagedRows}
        loading={loading}
        rowKey={patient=>patient.id}
        rowProps={patient=>registry.rowProps(patient.id,()=>{registry.saveViewState({query,department,status,period});registry.openRecord(navigate,`/patients/${patient.id}`,patient.id,sortedRows.map(x=>x.id))})}
        renderRow={patient=><>{selectable&&<td className="sample-review-select" onClick={event=>event.stopPropagation()} onKeyDown={event=>event.stopPropagation()}>{pending.has(patient.id)&&<CheckboxField checked={selected.has(patient.id)} disabled={busy} ariaLabel={`${selectionTexts(language).select}: ${language==='el'?patient.name:(patient.nameEn||patient.name)} · ${patient.id}`} onChange={()=>toggle(patient.id)}/>}</td>}<td><strong>{language==='el'?patient.name:(patient.nameEn||patient.name)}</strong><small>{[patient.id,patient.hospitalRecordNumber].filter(Boolean).join(' · ')}</small>{pending.has(patient.id)&&<small className="patient-pending-review">{(count=>`${count} ${t(count===1?'patientPendingSampleOne':'patientPendingSamples')}`)(pending.get(patient.id)?.length||0)}</small>}</td>{!oneDepartment&&<td>{language==='el'?patient.department:patient.departmentEn}</td>}<td>{listDate(patient)?fmt(hospitalDate(listDate(patient))):'—'}</td>{staysOn&&<td><StatusBadge tone={PATIENT_STATUS_TONES[effectiveStatus(patient)]||'neutral'}>{effectiveStatus(patient)==='noAdmission'?t('patientNoAdmission'):effectiveStatus(patient)==='discharged'?t('patientsCountDischarged'):t(patient.status||'')}</StatusBadge></td>}<td><span className="patient-flags-cell"><PatientInfectionFlags flags={infectionFlags[patient.recordId||'']||infectionFlags[patient.id]} t={t} fmtDate={(value: string)=>fmt(String(value).slice(0,10))}/></span></td><td><span className="patient-flags-cell">{scoresShown(patient,staysOn)&&<ClinicalRiskText rows={riskFlags[patient.recordId||'']||riskFlags[patient.id]||[]} language={language} max={2}/>}</span></td></>}
        emptyTitle={t('patientRegistryEmptyTitle')}
        emptyText={t('patientRegistryEmptyDescription')}
        emptyFiltered={scopedPatients.length>0}
        onClearFilters={()=>{setQuery('');setDepartment('all');setStatus('all');setPeriod('all')}}
        emptyIcon={UsersRound}
        emptyAction={canCreate?{label:t('newPatient'),icon:Plus,onClick:()=>pageAction(UI_ACTIONS.CREATE)}:null}
      />
      {picked.length>0&&<ReviewSelectionBar language={language} ariaLabel={selectionTexts(language).selectedPatients} count={picked.length} wholeList={allPicked&&pendingRows.length>pagedRows.filter(p=>pending.has(p.id)).length} busy={busy} onOpen={canOpenEpisodes?()=>runBulk(()=>bulkReview.openEpisodes(pickedSamples)):undefined} onNoSurveillance={()=>setBulkDeciding(true)} onClear={()=>setSelected(new Set())}/>}
      {rows.length>0&&<RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={rows.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize}/>}
    </div>
    {bulkDeciding&&<NoSurveillanceDialog sample={pickedSamples.length===1?pickedSamples[0]:undefined} count={pickedSamples.length} language={language} onClose={()=>setBulkDeciding(false)} onSave={async (decision: {status:'no_surveillance_needed',reason:string,note:string})=>{await runBulk(()=>bulkReview.decide(pickedSamples,decision));setBulkDeciding(false)}}/>}
  </Page>
}


export type PatientForm=ReturnType<typeof usePatientForm>
// The patient form's state and checks, shared by the «New patient» page and the
// in-place edit of the patient record.
export function usePatientForm({patient=null,departments=[],existingPatients=[]}: { patient?: Patient | null, departments?: PatientDepartment[], existingPatients?: Patient[] }){
  const {t,language}=useLanguage()
  const tenant=useOptionalTenant()?.tenant
  // Without admissions and discharges (patientStaysEnabled) the admission date is not asked: the stay starts today.
  const askAdmission=patientStaysEnabled(tenant)
  const editing=Boolean(patient)
  const [draft,setDraft]=useState<PatientFormDraft>(()=>({
    patientCode:patient?.id||'',firstName:patient?.firstName||'',lastName:patient?.lastName||'',fatherName:patient?.fatherName||'',hospitalRecordNumber:patient?.hospitalRecordNumber||'',
    dateOfBirth:patient?.dateOfBirth||'',birthWeightGrams:patient?.birthWeightGrams||'',gestationalAgeWeeks:patient?.gestationalAgeWeeks||'',sex:patient?.sex||'',departmentId:patient?.departmentId||'',department:patient?.department||'',departmentEn:patient?.departmentEn||patient?.department||'',
    admissionDate:patient?.admissionDate||'',status:patient?.status||'active',notes:patient?.notes||''
  }))
  // The code is suggested for a new patient until the person types their own.
  const codeEdited=useRef(false)
  const set=(key: string,value: unknown)=>{if(key==='patientCode')codeEdited.current=true;setDraft(d=>({...d,[key]:value}))}
  useEffect(()=>{
    if(editing||codeEdited.current)return
    const next=suggestPatientCode(existingPatients)
    if(next)setDraft(d=>(codeEdited.current||d.patientCode===next?d:{...d,patientCode:next}))
  },[editing,existingPatients])
  function setDepartment(id: string){
    const item=departments.find(value=>value.id===id)
    setDraft(d=>({...d,departmentId:id,department:item?.name||'',departmentEn:item?.nameEn||item?.name||''}))
  }
  const today=new Date();today.setHours(23,59,59,999)
  const birthDate=draft.dateOfBirth?new Date(`${draft.dateOfBirth}T12:00:00`):null
  const birthInvalid=Boolean(birthDate&&(Number.isNaN(birthDate.getTime())||birthDate>today||birthDate.getFullYear()<1900))
  const birthWeightInvalid=Boolean(draft.birthWeightGrams&&(Number(draft.birthWeightGrams)<300||Number(draft.birthWeightGrams)>7000))
  const gestationInvalid=Boolean(draft.gestationalAgeWeeks&&(Number(draft.gestationalAgeWeeks)<20||Number(draft.gestationalAgeWeeks)>45))
  const ageDays=birthDate&&!birthInvalid?Math.max(0,Math.floor((Date.now()-birthDate.getTime())/86400000)):null
  const ageYears=ageDays==null?null:Math.floor(ageDays/365.2425)
  // Neonatal fields only for a baby under 1 year, or when they already hold a value.
  const showNeonatal=(ageYears!=null&&ageYears<1)||Boolean(draft.birthWeightGrams||draft.gestationalAgeWeeks)
  // Warn while typing when the code is already taken, instead of failing on save.
  const codeKey=draft.patientCode.trim().toLowerCase()
  const duplicate=!editing&&codeKey?existingPatients.find(item=>String(item.id||item.patientCode||'').trim().toLowerCase()===codeKey):null
  const invalid=Boolean(duplicate)||!draft.patientCode.trim()||!draft.firstName.trim()||!draft.lastName.trim()||!draft.sex||(!editing&&askAdmission&&!draft.admissionDate)||birthInvalid||birthWeightInvalid||gestationInvalid
  // The shared form rule: required marks, the missing-fields line, the first missing field focused.
  const validation=useFormValidation([
    {key:'patientCode',label:t('patientId'),valid:Boolean(draft.patientCode.trim())&&!duplicate,message:duplicate?`${t('patientCodeDuplicate')}${duplicate.name?` (${duplicate.name})`:''}`:undefined},
    {key:'firstName',label:t('firstName'),valid:Boolean(draft.firstName.trim())},
    {key:'lastName',label:t('lastName'),valid:Boolean(draft.lastName.trim())},
    {key:'sex',label:t('sex'),valid:Boolean(draft.sex)},
    !editing&&askAdmission&&{key:'admissionDate',label:t('admissionDate'),valid:Boolean(draft.admissionDate)},
    {key:'dateOfBirth',label:t('dateOfBirth'),valid:!birthInvalid,message:t('invalidDateOfBirth')},
    {key:'birthWeightGrams',label:translate('copy.patientsCopy.birthWeightG',language==='el'?'el':'en'),valid:!birthWeightInvalid,message:t('invalidBirthWeight')},
    {key:'gestationalAgeWeeks',label:translate('copy.patientsCopy.gestationalAgeWeeks',language==='el'?'el':'en'),valid:!gestationInvalid,message:t('invalidGestationalAge')},
  ])
  function payload(){
    const first=draft.firstName.trim(),last=draft.lastName.trim()
    return {...draft,admissionDate:draft.admissionDate||(editing?'':hospitalToday()),patientCode:draft.patientCode.trim(),name:`${first} ${last}`.trim(),nameEn:`${first} ${last}`.trim(),birthWeightGrams:draft.birthWeightGrams?Number(draft.birthWeightGrams):null,gestationalAgeWeeks:draft.gestationalAgeWeeks?Number(draft.gestationalAgeWeeks):null}
  }
  return {editing,askAdmission,draft,set,setDepartment,validation,birthInvalid,birthWeightInvalid,gestationInvalid,ageDays,ageYears,showNeonatal,duplicate,invalid,payload}
}

export function PatientFormFields({form,t,language,departments=[],className=''}: { form: PatientForm, t: (key: string) => string, language: string, departments?: PatientDepartment[], className?: string }){
  const {editing,askAdmission,draft,set,setDepartment,validation,birthInvalid,birthWeightInvalid,gestationInvalid,ageDays,ageYears,showNeonatal,duplicate}=form
  const lang=language==='el'?'el':'en'
  // Calculated age: the helper text under the date of birth.
  const ageHint=ageYears!=null&&ageDays!=null&&!birthInvalid?(ageDays<28?t('calculatedAgeDays').replace('{age}',String(ageDays)):ageDays<730?t('calculatedAgeMonthsDays').replace('{months}',String(Math.floor(ageDays/30.4375))).replace('{days}',String(Math.floor(ageDays%30.4375))):t('calculatedAge').replace('{age}',String(ageYears))):''
  // Optional fields with a wrong value: the message shows at once, not only after a submit.
  const optionalError=(key: string,invalid: boolean,message: string)=>invalid?{fieldKey:key,error:message}:{fieldKey:key}
  return <div ref={validation.scopeRef} className={`entry-grid patient-entry-grid ${className}`.trim()}>
      <h3 className="patient-form-group">{t('patientFormGroupPatient')}</h3>
      <Field label={t('firstName')} {...validation.field('firstName')}><input autoFocus value={draft.firstName} onChange={e=>set('firstName',e.target.value)}/></Field>
      <Field label={t('lastName')} {...validation.field('lastName')}><input value={draft.lastName} onChange={e=>set('lastName',e.target.value)}/></Field>
      <Field label={t('fatherName')}><input value={draft.fatherName} onChange={e=>set('fatherName',e.target.value)}/></Field>
      <ManualDateField label={t('dateOfBirth')} value={draft.dateOfBirth} onChange={v=>set('dateOfBirth',v)} hint={ageHint} {...optionalError('dateOfBirth',birthInvalid,t('invalidDateOfBirth'))}/>
      <SearchableSelect label={t('sex')} value={draft.sex} options={['female','male','other'].map(value=>({value,label:t(value)}))} placeholder={t('select')} clearLabel="" onChange={v=>set('sex',v)} {...validation.field('sex')}/>
      {showNeonatal?<>
      <Field label={translate('copy.patientsCopy.birthWeightG',lang)} {...optionalError('birthWeightGrams',birthWeightInvalid,t('invalidBirthWeight'))}><input type="number" min="1" value={draft.birthWeightGrams} onChange={e=>set('birthWeightGrams',e.target.value)}/></Field>
      <Field label={translate('copy.patientsCopy.gestationalAgeWeeks',lang)} {...optionalError('gestationalAgeWeeks',gestationInvalid,t('invalidGestationalAge'))}><input type="number" min="20" max="45" value={draft.gestationalAgeWeeks} onChange={e=>set('gestationalAgeWeeks',e.target.value)}/></Field>
      </>:null}
      <h3 className="patient-form-group">{editing||!askAdmission?t('patientFormGroupRecord'):t('patientFormGroupAdmission')}</h3>
      {!editing&&<><SearchableSelect label={t('department')} value={draft.departmentId} options={departmentOptions(departments,language)} placeholder={t('select')} emptyLabel={listTexts(language).emptyLabel} clearLabel={listTexts(language).clearLabel} onChange={setDepartment}/>
      {askAdmission&&<ManualDateField label={t('admissionDate')} value={draft.admissionDate} onChange={v=>set('admissionDate',v)} {...validation.field('admissionDate')}/>}</>}
      <Field label={t('patientId')} {...validation.field('patientCode')} error={duplicate?`${t('patientCodeDuplicate')}${duplicate.name?` (${duplicate.name})`:''}`:validation.errorFor('patientCode')}><input disabled={editing} value={draft.patientCode} onChange={e=>set('patientCode',e.target.value)} aria-invalid={Boolean(duplicate)}/></Field>
      <Field label={t('hospitalRecordNumber')}><input value={draft.hospitalRecordNumber} onChange={e=>set('hospitalRecordNumber',e.target.value)}/></Field>
      <Field label={t('notes')} className="entry-span-2"><textarea rows={2} className="patient-notes-field" value={draft.notes} onChange={e=>set('notes',e.target.value)} onInput={(event: FormEvent<HTMLTextAreaElement>)=>{const target=event.currentTarget;target.style.height='auto';target.style.height=`${target.scrollHeight}px`}}/></Field>
    </div>
}
