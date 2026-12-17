import './indicatorsScreens.css'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { useCallback,useEffect,useMemo,useState,type ReactNode,type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { KpiFigures } from '../../design-system/KpiCard'
import { useNavigate } from 'react-router-dom'
import { Activity,AlertTriangle,CheckCircle2,ClipboardCheck,Database,Plus,RefreshCcw } from 'lucide-react'
import { Page, usePageEmbedded } from '../../design-system/Page'
import { Button } from '../../design-system/Button'
import { IconButton } from '../../design-system/IconButton'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { TableSkeleton } from '../../design-system/LoadingSkeleton'
import { ExportMenu } from '../../design-system/ExportMenu'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { exportRegistry } from '../../core/export/registryExports'
import { FilterBar,FilterDate,FilterSelect } from '../../design-system/FilterBar'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryTable } from '../../design-system/RegistryTable'
import { useTableSort } from '../../design-system/useTableSort'
import { RegistryEmptyState } from '../../design-system/RegistryEmptyState'
import { useRegistryMemory } from '../../core/navigation/useRegistryMemory'
import { useTenant } from '../../core/tenant/TenantContext'
import { useLanguage,translate} from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { CAPABILITIES,can,scopeFor } from '../../core/permissions/roles'
import { DATA_SCOPES } from '../../core/permissions/scopeTypes'
import { loadDepartments } from '../management/departmentsService'
import { demoLibrarySeed } from '../management/managementData'
import { escapeHtml,printReport } from '../../core/export/reportDocument'
import { formatIndicatorEvidence } from './indicatorFormat'
import { loadRiskAssessments } from '../quality/risk/riskService'
import { loadObjectives } from '../quality/review/reviewService'
import { rememberQualitySection } from '../quality/qualityReturnSection'
import { loadEntries,loadRegisters } from '../registers/registerService'
import { computeIndicator,textOf as registerText } from '../registers/registerEngine'
import { approveIndicatorSnapshot,collectCloudIndicatorMetrics,calculateCloudDefinition,loadOperationalIndicatorDefinitions,loadIndicatorSnapshots,visibleForDepartment } from './indicatorCloudService'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { indicatorsForModules } from './indicatorModules'
import type { IndicatorDepartmentRow, IndicatorObjectiveRow, IndicatorRow, IndicatorSnapshotRow, OperationalIndicator } from './indicatorTypes'

type T=(key: string)=>string

const today=()=>hospitalToday()
const monthStart=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`}
const yearStart=()=>`${new Date().getFullYear()}-01-01`
const categoryLabel=(category: string,t: T)=>(({surveillance:t('surveillance'),prevention:t('prevention'),workforce:t('workforce'),laboratory:t('laboratory'),pharmacy:t('pharmacy'),quality:t('indicatorsRecords.qualityCategory'),register:t('indicatorsRecords.registerCategory')} as Record<string,string>)[category]||category)
const statusText=(status: string,t: T)=>status==='onTarget'?t('indicatorsRecords.onTargetStatus'):status==='attention'?t('indicatorsRecords.attentionStatus'):t('indicatorsRecords.contextStatus')

function fmtIndicatorDay(value: string|null|undefined){const [y,m,d]=String(value||'').slice(0,10).split('-');return y&&m&&d?`${Number(d)}/${Number(m)}/${y}`:(value||'—')}
function fmtIndicatorValue(value: unknown,el: boolean){if(value==null||value==='')return '—';const n=Number(value);return Number.isFinite(n)?new Intl.NumberFormat(el?'el-GR':'en-GB',{maximumFractionDigits:2}).format(n):String(value)}
// actionsSlot: inside another page (Quality Center), the element of that page's top bar
// where «Export» and «⋯» go; that page's «Create» offers the new indicator.
// withRegisters: «Indicators & objectives» lists the department registers' indicators too, with their source and target.
interface IndicatorsPageProps {defaultPeriod?: string,registryKey?: string,actionsSlot?: Element|null,withRegisters?: boolean,tabsBar?: ReactNode}
export function IndicatorsPage({defaultPeriod='month',registryKey='indicators',actionsSlot=null,withRegisters=false,tabsBar=null}: IndicatorsPageProps={}){
 // Inside the Management Center (Lists › Indicator definitions) the list has the group's own heading and no figures on top.
 const embedded=usePageEmbedded()
 const navigate=useNavigate();const registry=useRegistryMemory(registryKey);const {tenant,membership,role,isDemo,moduleEnabled}=useTenant();const {t,language}=useLanguage();const {notify}=useFeedback();const el=language==='el'
 const addOns=membership?.capabilities||[],customCapabilities=membership?.customCapabilities||[];const canManage=can(role,CAPABILITIES.MANAGE_INDICATORS,addOns,customCapabilities)
 const indicatorScope=scopeFor(CAPABILITIES.VIEW_INDICATORS,{role,scopeOverrides:(membership as {scopeOverrides?: Record<string,string>}|null)?.scopeOverrides||{}})
 const scopedDepartmentIds=useMemo(()=>membership?.previewDepartment?[membership.previewDepartment]:(membership?.departmentIds||[]),[membership?.previewDepartment,membership?.departmentIds])
 const departmentScoped=indicatorScope===DATA_SCOPES.DEPARTMENT
 const defaultFrom=defaultPeriod==='year'?yearStart():monthStart(),defaultTo=today();const remembered=registry.loadViewState({from:defaultFrom,to:defaultTo,department:'',query:'',category:'all',page:1,pageSize:15})
 const [from,setFrom]=useState(()=>remembered.from||defaultFrom);const [to,setTo]=useState(()=>remembered.to||defaultTo);const [department,setDepartment]=useState(()=>remembered.department||'');const [departments,setDepartments]=useState<IndicatorDepartmentRow[]>([]);const [definitions,setDefinitions]=useState<OperationalIndicator[]>([]);const [rows,setRows]=useState<IndicatorRow[]>([]);const [snapshots,setSnapshots]=useState<IndicatorSnapshotRow[]>([]);const [loading,setLoading]=useState(true);const [approvingId,setApprovingId]=useState('');const [query,setQuery]=useState(()=>remembered.query||'');const [category,setCategory]=useState(()=>remembered.category||'all');const [page,setPage]=useState(()=>Number(remembered.page)||1);const [pageSize,setPageSize]=useState(()=>Number(remembered.pageSize)||15)
 const allowedDepartments=useMemo(()=>departmentScoped?departments.filter(d=>scopedDepartmentIds.includes(d.id)):departments,[departments,departmentScoped,scopedDepartmentIds]);const effectiveDepartment=departmentScoped?(department||allowedDepartments[0]?.id||''):department
 useEffect(()=>{if(isDemo){setDepartments((demoLibrarySeed.departments as unknown as [string,string][]).map(([name,nameEn])=>({id:name,name,nameEn})));return}if(!tenant?.id)return;loadDepartments(tenant.id).then(data=>setDepartments((data||[]).filter(x=>x.is_active!==false))).catch(()=>setDepartments([]))},[tenant?.id,isDemo])
 useEffect(()=>{if(!departmentScoped)return;if(!allowedDepartments.length){setDepartment('');return}if(!department||!allowedDepartments.some(d=>d.id===department))setDepartment(allowedDepartments[0].id)},[departmentScoped,allowedDepartments,department])
 useEffect(()=>{registry.saveViewState({from,to,department,query,category,page,pageSize})},[from,to,department,query,category,page,pageSize,registry])
 // Without the Surveillance module the indicators computed from its episodes are left out (not shown with 0); one line says so.
 const surveillanceOn=moduleEnabled?.('surveillance')!==false;const [surveillanceHidden,setSurveillanceHidden]=useState(false)
 const calculate=useCallback(async()=>{if(!tenant?.id||!from||!to||to<from){setLoading(false);return}if(departmentScoped&&!effectiveDepartment){setLoading(false);return}setLoading(true);const calculatedFrom=from,calculatedTo=to,calculatedDepartment=effectiveDepartment||null;try{const [metrics,allDefs,history]=await Promise.all([collectCloudIndicatorMetrics(tenant.id,{from:calculatedFrom,to:calculatedTo,departmentId:calculatedDepartment}),loadOperationalIndicatorDefinitions(tenant.id,{from:calculatedFrom,to:calculatedTo}),loadIndicatorSnapshots(tenant.id,{departmentId:calculatedDepartment})]);const shownDefs=allDefs.filter(def=>visibleForDepartment(def,calculatedDepartment));const defs=indicatorsForModules(shownDefs,module=>module!=='surveillance'||surveillanceOn);setSurveillanceHidden(defs.length<shownDefs.length);setDefinitions(defs);setSnapshots(history);const storedManual: Record<string,string>={};for(const snap of history.filter(s=>s.period_start===calculatedFrom&&s.period_end===calculatedTo&&s.calculation_type==='manual'))storedManual[snap.indicator_key||'']=String(snap.value??'');const calculated=defs.map(def=>calculateCloudDefinition({...def,manualValue:storedManual[def.id]},metrics));/* A department sees only the indicators its own records feed (owner, 17/12/2026): no NICU or survey rows without data in the ICU. */setRows(departmentScoped?calculated.filter(r=>r.value!=null):calculated)}catch(error){notify((error as {message?: string}|null)?.message||t('indicatorsRecords.calculationFailed'),'error')}finally{setLoading(false)}},[tenant?.id,from,to,effectiveDepartment,departmentScoped,surveillanceOn,notify,t])
 useEffect(()=>{void calculate()},[calculate])
 // The registers' indicators for the same period: computed from their entries, judged against the target set in their definition.
 const [registerRows,setRegisterRows]=useState<IndicatorRow[]>([])
 useEffect(()=>{
  if(!withRegisters||!tenant?.id||!from||!to||to<from){setRegisterRows([]);return undefined}
  let live=true
  ;(async()=>{try{
   const registers=(await loadRegisters(tenant.id)).filter(register=>register.status==='active')
   const period={from,to,key:`range:${from}:${to}`},out: IndicatorRow[]=[]
   // The registers are read together, not one after the other.
   const lists=await Promise.all(registers.map(register=>loadEntries(tenant.id,register.id,{register}).catch(()=>[])))
   for(const [index,register] of registers.entries()){
    const entries=lists[index]
    for(const indicator of register.indicators||[]){
     if(indicator.archived)continue
     const result=computeIndicator(register,indicator,entries,period)
     const target=indicator.target===''||indicator.target==null?null:Number(indicator.target)
     // A register's indicator without a target only informs (counts, shares, means): it stays in its register, not in this list or its print.
     if(target==null)continue
     out.push({id:`register:${register.id}:${indicator.id}`,registerId:register.id,indicatorKey:indicator.id,titleEl:registerText(indicator,'el'),titleEn:registerText(indicator,'en'),category:'register',source:el?register.name:(register.nameEn||register.name),value:result.value,unit:indicator.unit||'',unitEn:indicator.unitEn||indicator.unit||'',status:result.status==='breach'?'attention':(result.status||''),target,direction:indicator.direction,evidence:result.denominator!=null?`${result.numerator} / ${result.denominator}`:'',calculation:'auto'})
    }
   }
   if(live)setRegisterRows(out)
  }catch(error){console.error(error);if(live)setRegisterRows([])}})()
  return ()=>{live=false}
 },[withRegisters,tenant?.id,from,to,el])
 const listRows=useMemo(()=>(withRegisters?[...rows,...registerRows]:rows),[withRegisters,rows,registerRows])
 // «Indicators & objectives» opens on the indicators with a target; «All» shows the informative ones too.
 const defaultTargetFilter=withRegisters?'with':'all'
 const [targetFilter,setTargetFilter]=useState(defaultTargetFilter)
 const hasTarget=(r: IndicatorRow)=>r.target!=null&&r.target!==''
 // The year's objective of each indicator (Indicators & objectives): its target and code are shown in the list, and a missing one is set from the row.
 const [objectives,setObjectives]=useState<IndicatorObjectiveRow[]>([])
 useEffect(()=>{if(!withRegisters||!tenant?.id){setObjectives([]);return undefined}let live=true;loadObjectives(tenant.id).then(list=>{if(live)setObjectives(list||[])}).catch(()=>{if(live)setObjectives([])});return()=>{live=false}},[withRegisters,tenant?.id])
 const canSetObjective=can(role,CAPABILITIES.MANAGE_QUALITY,addOns,customCapabilities)
 const objectiveYear=Number(String(to).slice(0,4))
 const objectiveFor=(r: IndicatorRow)=>objectives.find(o=>Number(o.year)===objectiveYear&&o.status!=='archived'&&(r.registerId?(o.registerId===r.registerId&&o.indicatorKey===r.indicatorKey):(!o.registerId&&o.platformIndicatorKey===r.id)))
 // On a tablet the link reads the short "Target" label (one line); the full words stay in its title and its name.
 const setTargetButton=(r: IndicatorRow)=><button type="button" className="indicator-set-target" title={t('indicatorsRecords.setYearObjective')} aria-label={t('indicatorsRecords.setYearObjective')} onClick={()=>setObjective(r)}><span className="indicator-set-target-full">{t('indicatorsRecords.setYearObjective')}</span><span className="indicator-set-target-short">{t('indicatorsRecords.targetLabel')}</span></button>
 const fmtTarget=(direction: string,value: unknown)=>`${direction==='higher'?'≥ ':direction==='lower'?'≤ ':''}${fmtIndicatorValue(Number(value),el)}`
 function setObjective(r: IndicatorRow){const prefill=r.registerId?{measure:'register',registerId:r.registerId,indicatorKey:r.indicatorKey,level:'department'}:{measure:'indicator',platformIndicatorKey:r.id};navigate('/quality/objectives/new',{state:{prefill:{...prefill,year:objectiveYear,direction:['higher','lower'].includes(r.direction||'')?r.direction:'higher',unit:r.unit||'',target:hasTarget(r)?r.target:'',title:el?r.titleEl:(r.titleEn||r.titleEl)}}})}
 // The risks of the latest assessment that this indicator monitors.
 const [riskCounts,setRiskCounts]=useState(()=>new Map<string,number>())
 useEffect(()=>{if(!tenant?.id)return;let active=true;loadRiskAssessments(tenant.id).then(list=>{if(!active)return;const latest=(list||[]).find(a=>a.status!=='archived')||(list||[])[0];const counts=new Map<string,number>();for(const risk of latest?.risks||[])for(const key of risk.indicatorKeys||[])counts.set(key,(counts.get(key)||0)+1);setRiskCounts(counts)}).catch(()=>{if(active)setRiskCounts(new Map())});return()=>{active=false}},[tenant?.id])
 // Until the first calculation ends: placeholders, not 0 figures and «no active indicators».
 const firstLoad=loading&&!rows.length
 async function approveSnapshot(snapshot: IndicatorSnapshotRow|null|undefined){if(!tenant?.id||!snapshot)return;setApprovingId(snapshot.id);try{await approveIndicatorSnapshot(tenant.id,snapshot.id);setSnapshots(await loadIndicatorSnapshots(tenant.id,{departmentId:effectiveDepartment||null}));notify(t('indicatorsRecords.indicatorApproved'),'success')}catch(error){notify((error as {message?: string}|null)?.message||t('indicatorsRecords.approvalFailed'),'error')}finally{setApprovingId('')}}
 const snapshotFor=useCallback((r: IndicatorRow)=>snapshots.find(s=>s.indicator_key===r.id&&s.period_start===from&&s.period_end===to),[snapshots,from,to])
 const [kpi,setKpi]=useState('all')
 // The approval column only when some result has been saved for the period.
 // The approval column only when the period has a saved value to approve (owner, 13/12/2026).
 const showApproval=snapshots.some(item=>item.period_start===from&&item.period_end===to)
 const kpiMatch=useCallback((r: IndicatorRow)=>kpi==='all'||(kpi==='approved'?snapshotFor(r)?.status==='approved':r.status===kpi),[kpi,snapshotFor])
 const filtered=useMemo(()=>listRows.filter(r=>(category==='all'||r.category===category)&&(targetFilter==='all'||(targetFilter==='with')===hasTarget(r))&&kpiMatch(r)&&matchesSearch(query,[r.titleEl,r.titleEn,r.source,categoryLabel(r.category||'',t),r.unit,r.unitEn,r.evidence,hasTarget(r)?statusText(r.status,t):''])),[listRows,category,query,kpiMatch,targetFilter,t]);const onTarget=listRows.filter(r=>r.status==='onTarget').length,attention=listRows.filter(r=>r.status==='attention').length,approvedCount=listRows.filter(r=>snapshotFor(r)?.status==='approved').length
 // The arrows in the headers sort the whole filtered list; then the page is cut.
 const approvalRank: Record<string,number>={approved:2,calculated:1,reviewed:1}
 const {sorted:sortedRows,sort,onSort}=useTableSort(filtered,{
  indicator:r=>el?r.titleEl:(r.titleEn||r.titleEl),
  result:r=>(r.value==null?null:Number(r.value)),
  status:r=>r.status,
  source:r=>(r.category==='register'?r.source:categoryLabel(r.category||'',t)),
  target:r=>(hasTarget(r)?Number(r.target):null),
  approval:r=>approvalRank[snapshotFor(r)?.status||'']??0,
 })
 useEffect(()=>setPage(1),[query,category,kpi,targetFilter,effectiveDepartment,from,to,pageSize,sort])
 // The totals beside the search count what the other filters leave; each one narrows the list to its rows.
 const base=listRows.filter(r=>(category==='all'||r.category===category)&&(targetFilter==='all'||(targetFilter==='with')===hasTarget(r))&&matchesSearch(query,[r.titleEl,r.titleEn,r.source,categoryLabel(r.category||'',t),r.unit,r.unitEn,r.evidence,hasTarget(r)?statusText(r.status,t):'']))
 const totalPages=Math.max(1,Math.ceil(filtered.length/pageSize)),safePage=Math.min(page,totalPages),pagedRows=sortedRows.slice((safePage-1)*pageSize,safePage*pageSize);const sequenceIds=sortedRows.map(r=>r.definitionId).filter(Boolean)
 const activeFilterCount=(category!=='all'?1:0)+(targetFilter!==defaultTargetFilter?1:0)+(kpi!=='all'?1:0)+(!departmentScoped&&department?1:0)+(from!==defaultFrom?1:0)+(to!==defaultTo?1:0)
 function clearFilters(){setQuery('');setCategory('all');setTargetFilter(defaultTargetFilter);setKpi('all');if(!departmentScoped)setDepartment('');setFrom(defaultFrom);setTo(defaultTo);setPage(1)}
 // A card narrows the list to its rows (like Employees and Controls); clicking it again shows them all.
 function toggleKpi(next: string){setKpi(current=>current===next?'all':next)}
 // Opened from the Quality Center, the back arrow returns to its Indicators view.
 function openIndicator(row: IndicatorRow){if(row.registerId){rememberQualitySection('indicators:indicators');navigate(`/registers/${row.registerId}`,{state:{registerTab:'indicators'}});return}if(!row.definitionId)return;const fromQuality=registryKey==='quality.indicators';if(fromQuality)rememberQualitySection('indicators:indicators');registry.openRecord(navigate,`/indicators/${row.definitionId}`,row.definitionId,sequenceIds,{state:{indicatorPeriod:{from,to,departmentId:effectiveDepartment||null},fromQuality}})}
 const departmentLabel=effectiveDepartment?(allowedDepartments.find(d=>d.id===effectiveDepartment)?.name||effectiveDepartment):t('indicatorsRecords.wholeHospital')
 // The list as a report on the shared document layout: real text and tables, the hospital band and page numbers.
 function exportPdf(pdf: boolean){
  if(loading||to<from)return
  const approvalText=(r: IndicatorRow)=>{const snapshot=snapshotFor(r);return !snapshot?'—':snapshot.status==='approved'?t('indicatorsRecords.approvedLabel'):t('indicatorsRecords.pendingApproval')}
  const resultText=(r: IndicatorRow)=>r.value==null&&r.calculation!=='manual'?t('noData'):`${fmtIndicatorValue(r.value,el)}${r.calculation!=='manual'&&r.unit?` ${el?r.unit:(r.unitEn||r.unit)}`:''}`
  const target=(r: IndicatorRow)=>r.target==null?'—':`${r.direction==='higher'?'≥ ':r.direction==='lower'?'≤ ':''}${fmtIndicatorValue(Number(r.target),el)}`
  const status=(r: IndicatorRow)=>({text:statusText(r.status,t),className:r.status==='attention'?'rd-bad':r.status==='onTarget'?'rd-good':''})
  // For an audit (owner, 6/11/2026): four columns, grouped by source, one summary line; the full detail stays in Excel.
  const sourceOf=(r: IndicatorRow)=>r.category==='register'?r.source:categoryLabel(r.category||'',t)
  const groups=[...new Set(sortedRows.map(sourceOf))]
  const withApproval=sortedRows.some(r=>snapshotFor(r)?.status==='approved')
  const resultCell=(r: IndicatorRow)=>({align:'right',className:r.status==='attention'?'rd-bad':r.status==='onTarget'?'rd-good':'',html:`${escapeHtml(resultText(r))}${r.calculation==='manual'?`<small>${escapeHtml(translate('copy.indicatorsCopy.manualEntry',language))}</small>`:r.evidence?`<small>${escapeHtml(formatIndicatorEvidence(r.evidence,language))}</small>`:''}`})
  // Fixed widths, so the tables of the groups line up under each other.
  const columns=[{text:t('indicatorsRecords.tableIndicator'),width:withApproval?'42%':'52%'},{text:t('indicatorsRecords.tableResult'),align:'right',width:'18%'},{text:t('indicatorsRecords.targetLabel'),width:'9%'},{text:t('status'),width:'21%'},...(withApproval?[{text:t('indicatorsRecords.approvalLabel'),width:'10%'}]:[])]
  const filters=[category!=='all'&&[t('indicatorsRecords.reportCategoryLabel'),categoryLabel(category,t)],query.trim()&&[t('indicatorsRecords.reportSearchLabel'),query.trim()]].filter(Boolean)
  const summary=`${fmtIndicatorDay(from)} – ${fmtIndicatorDay(to)} · ${departmentLabel} · ${sortedRows.length} ${t('indicatorsRecords.totalIndicators')} · ${sortedRows.filter(r=>r.status==='onTarget').length} ${t('indicatorsRecords.totalOnTarget')} · ${sortedRows.filter(r=>r.status==='attention').length} ${t('indicatorsRecords.totalAttention')}`
  const ok=printReport({language,kind:t('indicators'),code:`${fmtIndicatorDay(from)} – ${fmtIndicatorDay(to)}`,title:t('indicatorsRecords.reportTitle'),subtitle:summary,metaColumns:2,meta:filters,
   sections:groups.map(group=>({title:`${group} (${sortedRows.filter(r=>sourceOf(r)===group).length})`,table:{columns,
    rows:sortedRows.filter(r=>sourceOf(r)===group).map(r=>[el?r.titleEl:(r.titleEn||r.titleEl),resultCell(r),target(r),hasTarget(r)?status(r):'—',...(withApproval?[approvalText(r)]:[])])}})),
   filename:`${tenant?.name||'Indicators'}_${from}_${to}${effectiveDepartment?`_${departmentLabel}`:''}`}, { pdf: pdf === true })
  if(!ok)notify(t('indicatorsRecords.allowPopups'),'error')
 }
 function exportExcel(){
  const target=(r: IndicatorRow)=>r.target==null?'':`${r.direction==='higher'?'≥ ':r.direction==='lower'?'≤ ':''}${fmtIndicatorValue(Number(r.target),el)}`
  exportRegistry({name:`${t('indicatorsRecords.excelFileName')}_${from}_${to}`,
   headers:[t('indicatorsRecords.tableIndicator'),t('indicatorsRecords.sourceColumn'),t('indicatorsRecords.tableResult'),t('indicatorsRecords.unitLabel'),t('indicatorsRecords.numeratorDenominatorLabel'),t('indicatorsRecords.targetLabel'),t('indicatorsRecords.objectiveCodeLabel'),t('indicatorsRecords.statusFieldLabel')],
   rows:sortedRows.map(r=>{const objective=objectiveFor(r);return [el?r.titleEl:(r.titleEn||r.titleEl),r.category==='register'?r.source:categoryLabel(r.category||'',t),r.value==null?'':Number(r.value),el?r.unit:(r.unitEn||r.unit),formatIndicatorEvidence(r.evidence,language),target(r),objective?.code||'',hasTarget(r)?statusText(r.status,t):'']})})
 }
 const exportMenu=<ExportMenu disabled={loading||to<from||!filtered.length} onExcel={exportExcel} onPrint={()=>exportPdf(false)} onPdf={()=>exportPdf(true)}/>
 const newButton=canManage?<Button onClick={()=>navigate('/indicators/new')}><Plus size={16}/>{t('indicatorsRecords.newIndicatorTitle')}</Button>:null
 const moreMenu=<OverflowMenu label={t('indicatorsRecords.moreActions')} items={[{id:'recalculate',label:t('recalculate'),icon:RefreshCcw,disabled:loading,onClick:calculate}]}/>
 const toggle=(key: string)=>()=>key==='all'?setKpi('all'):toggleKpi(key)
 const totals=<RegistryTotals label={t('indicatorsRecords.totalsLabel')} items={[
  {key:'all',always:true,value:base.length,label:t('indicatorsRecords.totalIndicators'),active:kpi==='all',onClick:toggle('all')},
  {key:'attention',value:base.filter(r=>r.status==='attention').length,label:t('indicatorsRecords.totalAttention'),active:kpi==='attention',onClick:toggle('attention')},
  {key:'onTarget',value:base.filter(r=>r.status==='onTarget').length,label:t('indicatorsRecords.totalOnTarget'),active:kpi==='onTarget',onClick:toggle('onTarget')},
  {key:'approved',value:base.filter(r=>snapshotFor(r)?.status==='approved').length,label:t('indicatorsRecords.totalApproved'),active:kpi==='approved',onClick:toggle('approved')},
 ]}/>
 const summary=<KpiFigures label={t('indicators')} loading={firstLoad} figures={[
  {key:'all',icon:Activity,value:(departmentScoped?rows.length:definitions.length)+(withRegisters?registerRows.length:0),label:t('indicatorsRecords.activeDefinitions'),active:kpi==='all'&&category==='all'&&!query,go:toggle('all')},
  {key:'onTarget',icon:CheckCircle2,value:onTarget,label:t('indicatorsRecords.onTargetStatus'),active:kpi==='onTarget',go:toggle('onTarget')},
  {key:'attention',icon:AlertTriangle,value:attention,label:t('indicatorsRecords.needAttentionLabel'),tone:'warning',active:kpi==='attention',go:toggle('attention')},
  {key:'approved',icon:ClipboardCheck,value:approvedCount,label:t('indicatorsRecords.approvedResults'),active:kpi==='approved',go:toggle('approved')},
 ]}/>
 return <Page fill className="indicators-page" title={t('indicators')} subtitle={t('indicatorsRecords.operationalSubtitle')} actions={actionsSlot?null:<div className="row-actions">{exportMenu}{newButton}{moreMenu}</div>}>
  {tabsBar}
  {actionsSlot&&createPortal(exportMenu,actionsSlot)}
  {!embedded&&summary}
  {departmentScoped&&<div className="governance-banner"><Database size={16}/><span>{t('indicatorsRecords.departmentScopedBanner')}</span></div>}
  {surveillanceHidden&&<div className="source-truth-note">{t('indicatorsRecords.surveillanceIndicatorsHidden')}</div>}
  <section className="surface registry-workspace workspace-column workspace-fill indicator-registry">
   <FilterBar query={query} onQueryChange={setQuery} placeholder={t('indicatorsRecords.searchPlaceholder')} activeAdvancedCount={activeFilterCount} onClear={clearFilters} end={actionsSlot?<>{/* The period once, beside the totals (owner, 13/12/2026); it changes from the filters. */}<span className="indicator-period-label">{from===defaultFrom&&to===defaultTo&&defaultPeriod==='year'?t('indicatorsRecords.periodThisYear'):`${fmtIndicatorDay(from)} – ${fmtIndicatorDay(to)}`}</span>{totals}<IconButton label={t('recalculate')} disabled={loading} onClick={calculate}><RefreshCcw size={16}/></IconButton></>:null} advanced={<><FilterDate label={t('indicatorsRecords.fromDate')} value={from} onChange={setFrom}/><FilterDate label={t('indicatorsRecords.toDate')} value={to} onChange={setTo}/></>}>{withRegisters&&<FilterSelect label={t('indicatorsRecords.targetLabel')} value={targetFilter} onChange={setTargetFilter}><option value="all">{t('indicatorsRecords.allFeminine')}</option><option value="with">{t('indicatorsRecords.withTarget')}</option><option value="without">{t('indicatorsRecords.withoutTarget')}</option></FilterSelect>}<FilterSelect label={t('category')} value={category} onChange={setCategory}><option value="all">{t('indicatorsRecords.allFeminine')}</option>{[...new Set(listRows.map(r=>r.category))].map(x=><option key={x} value={x||''}>{categoryLabel(x||'',t)}</option>)}</FilterSelect><FilterSelect label={t('department')} value={effectiveDepartment} onChange={setDepartment}>{!departmentScoped&&<option value="">{t('indicatorsRecords.wholeHospital')}</option>}{allowedDepartments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</FilterSelect></FilterBar>
   {to<from&&<div className="inline-empty">{t('indicatorsRecords.endDateAfterStart')}</div>}
   {firstLoad?<TableSkeleton/>:loading&&<div className="inline-empty">{t('indicatorsRecords.calculatingEllipsis')}</div>}
   <div className="scroll-table" ref={registry.scrollRef as RefObject<HTMLDivElement>} style={firstLoad?{display:'none'}:undefined}><RegistryTable bare className="indicator-click-table" sort={sort} onSort={onSort} rows={pagedRows} rowKey={r=>r.definitionId||r.id} columns={[{key:'indicator',label:t('indicatorsRecords.tableIndicator'),sortable:true},{key:'result',label:t('indicatorsRecords.tableResult'),sortable:true},...(withRegisters?[{key:'target',label:t('indicatorsRecords.targetLabel'),sortable:true}]:[]),{key:'status',label:t('status'),sortable:true},...(showApproval?[{key:'approval',label:t('indicatorsRecords.approvalLabel'),sortable:true}]:[])]} renderRow={r=>{const snapshot=snapshotFor(r);return <tr {...registry.rowProps(r.definitionId||r.id,()=>openIndicator(r))}><td><strong>{el?r.titleEl:r.titleEn}</strong><small>{r.category==='register'?r.source:categoryLabel(r.category||'',t)}{r.calculation==='manual'?(translate('copy.indicatorsCopy.manual',el?'el':'en')):''}{riskCounts.get(r.id)?` · ${t('indicatorsRecords.risksLabel')}: ${riskCounts.get(r.id)}`:''}</small></td><td className={`indicator-result-cell ${r.status}`}>{r.value==null&&r.calculation!=='manual'?<strong className="indicator-no-data">{t('noData')}</strong>:<><strong>{fmtIndicatorValue(r.value,el)}</strong><small>{r.calculation==='manual'?(translate('copy.indicatorsCopy.enterInsideIndicator',el?'el':'en')):[el?r.unit:(r.unitEn||r.unit),formatIndicatorEvidence(r.evidence,language)].filter(Boolean).join(' · ')}</small></>}{r.target!=null&&!withRegisters&&<small className="indicator-target">{t('indicatorsRecords.targetLabel')} {r.direction==='higher'?'≥':r.direction==='lower'?'≤':''} {fmtIndicatorValue(Number(r.target),el)}</small>}</td>{withRegisters&&<td onClick={event=>{if((event.target as Element).closest('button'))event.stopPropagation()}}>{(()=>{const objective=objectiveFor(r);const own=objective&&objective.target!==''&&objective.target!=null
    if(own||objective)return <><strong>{fmtTarget((own?objective.direction:r.direction)||'',own?objective.target:r.target)}</strong><button type="button" className="indicator-objective-link" onClick={()=>navigate(`/quality/objectives/${objective.id}`)}>{t('indicatorsRecords.qualityObjective')}</button></>
    if(hasTarget(r))return <><span className="indicator-target-default" title={t('indicatorsRecords.defaultTargetHint')}>{fmtTarget(r.direction||'',r.target)}</span>{canSetObjective&&setTargetButton(r)}</>
    return <><span className="indicator-target-default">{t('indicatorsRecords.noTargetYet')}</span>{canSetObjective&&setTargetButton(r)}</>})()}</td>}<td>{hasTarget(r)?<span className={`indicator-status ${r.status}`}>{statusText(r.status,t)}</span>:<span className="indicator-approval-none">—</span>}</td>{showApproval&&<td onClick={event=>event.stopPropagation()} onKeyDown={event=>event.stopPropagation()}>{(()=>{
    const pendingReview=snapshot&&(snapshot.status==='calculated'||snapshot.status==='reviewed')
    const stale=pendingReview&&r.value!=null&&Number(snapshot.value)!==Number(r.value)
    if(!snapshot)return <span className="indicator-approval-none" title={t('indicatorsRecords.notSaved')} aria-label={t('indicatorsRecords.notSaved')}>—</span>
    if(snapshot.status==='approved')return <span className="indicator-approval-approved"><ClipboardCheck size={14}/>{t('indicatorsRecords.approvedLabel')}</span>
    if(pendingReview&&stale)return <span className="indicator-approval-pending">{t('indicatorsRecords.valueChangedResaveRequired')}</span>
    if(pendingReview)return canManage?<IconButton size="sm" label={t('indicatorsRecords.approveIndicatorAction')} disabled={approvingId===snapshot.id} onClick={()=>approveSnapshot(snapshot)}><ClipboardCheck size={15}/></IconButton>:<span className="indicator-approval-pending">{t('indicatorsRecords.pendingApproval')}</span>
    return null
  })()}</td>}</tr>}}/>{!loading&&!filtered.length&&(rows.length?<RegistryEmptyState filtered onClearFilters={clearFilters}/>:<RegistryEmptyState icon={Activity} title={t('indicatorsRecords.noActiveIndicators')} text={t('indicatorsRecords.emptyRegistryText')} action={canManage?{label:t('indicatorsRecords.newIndicatorTitle'),icon:Plus,onClick:()=>navigate('/indicators/new')}:null}/>)}</div>
   {!firstLoad&&<RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize}/>}
  </section>
 </Page>
}
