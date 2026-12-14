import { CanonicalTabs } from '../../../design-system/CanonicalTabs'
import { ExportMenu } from '../../../design-system/ExportMenu'
import { useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode } from 'react'
import { useLocation,useNavigate,useParams,useSearchParams } from 'react-router-dom'
import { ArrowLeft, BarChart3, BookOpen, CheckCircle2, ClipboardList, GitCompareArrows, Lightbulb, RotateCcw, Send, ShieldAlert, Archive, Trash2, Info, Pencil, Gauge, Plus } from 'lucide-react'
import { ActionButton } from '../../../design-system/ActionButton'
import { Page } from '../../../design-system/Page'
import { EntityRecordShell } from '../../../design-system/EntityRecordShell'
import { OverflowMenu } from '../../../design-system/OverflowMenu'
import { ObserverDialog,DialogActions } from '../../../design-system/ObserverDialog'
import { ManualDateField } from '../../../design-system/ManualDateField'
import { printElement } from '../../../design-system/printElement'
import { useLanguage } from '../../../core/i18n/LanguageContext'
import { useTenant } from '../../../core/tenant/TenantContext'
import { useAuth } from '../../../core/auth/AuthContext'
import { useFeedback } from '../../../core/feedback/FeedbackContext'
import { can,CAPABILITIES,ROLES } from '../../../core/permissions/roles'
import { useContextualNavigation } from '../../../core/navigation/useContextualNavigation'
import { auditActorFromAuth,auditEvent } from '../../../core/audit/actor'
import { exportRegistry } from '../../../core/export/registryExports'
import { createRiskAssessment,deleteRiskAssessment,loadRiskAssessment,loadRiskAssessments,saveRisk,saveRiskAssessment } from './riskService'
import { levelLabel,riskEvidence,scored,suggestPeriodLabel,summarizeRisks } from './riskModel'
import { loadQualityRecords } from '../qualityService'
import { ModeSwitch,type ModeSwitchOption } from '../../../design-system/ModeSwitch'
import { RiskRegister } from './RiskRegister'
import { RiskAnalysis } from './RiskAnalysis'
import { RiskComparison } from './RiskComparison'
import { RiskOpportunities } from './RiskOpportunities'
import { RiskMethodology } from './RiskMethodology'
import { RiskReport } from './RiskReport'
import { AssessmentDetailsDialog } from './RiskAssessmentsPanel'
import { RiskAssessmentDetails } from './RiskAssessmentDetails'
import { rememberQualitySection } from '../qualityReturnSection'
import { LinkIndicatorsDialog } from './RiskIndicatorsUi'
import { loadIndicatorValues } from './riskIndicators'
import { AssessmentStatusBadge,L,fmtDate,rememberRow,statusLabel,txt,useReturnedRow } from './riskUi'
import './riskAssessment.css'
import { TableSkeleton } from '../../../design-system/LoadingSkeleton'
import { hospitalToday } from '../../../core/dates/hospitalDate'
import type { AssessmentAction,HeatCell,IndicatorLink,IndicatorValueMap,Opportunity,QualityRecordLink,RegisterPreset,Risk,RiskAssessment,RiskAssessmentDraft,RiskViewState } from './riskTypes'

const EDITABLE=['draft','under_review']

// The pane that scrolls inside the tab card: the tab's own pane, else its table.
const scrollerOf=(el: Element|null)=>el?.querySelector('.risk-tab-scroll')||el?.querySelector('.scroll-table')||null

export function RiskAssessmentPage(){
 const {assessmentCode}=useParams()
 const [search,setSearch]=useSearchParams()
 const {language,locale}=useLanguage();const en=language==='en'
 const {role,membership,tenant,actualRole,isRolePreview,moduleEnabled}=useTenant()
 const surveillanceOn=moduleEnabled?.('surveillance')!==false
 const {profile,user}=useAuth()
 const {notify}=useFeedback()
 const {goBack:goBackTo}=useContextualNavigation('/quality')
 // Back to where the user came from; when that is the Quality Center (or unknown), its risk tab.
 const goBack=()=>{if(view.riskOrigin){returnToOrigin();return};const from=location.state?.limoxisFrom?.pathname;if(!from||from==='/quality')rememberQualitySection('risks');goBackTo()}
 const actor=useMemo(()=>auditActorFromAuth({profile,user}),[profile,user])
 const organizationId=tenant?.id
 const addOns=membership?.capabilities??[];const custom=membership?.customCapabilities??[]
 const canManage=(!isRolePreview&&actualRole===ROLES.PLATFORM_OWNER)||can(role,CAPABILITIES.MANAGE_QUALITY,addOns,custom)
 const [assessment,setAssessment]=useState<RiskAssessment | null>(null)
 const [all,setAll]=useState<RiskAssessment[]>([])
 const [loading,setLoading]=useState(true)
 const location=useLocation()
 const navigate=useNavigate()
 // Back from a risk returns to the tab it was opened from.
 // The tab, a filter the register was opened with, and where a link came
 // from live in the history state: «Πίσω» and the browser's back button return
 // to the tab, the spot and the item the user started from.
 const view=location.state||{}
 const tab=view.riskTab||'register'
 const preset=view.riskPreset||null
 const cell=preset?.cell||null
 const origin=view.riskOrigin||null
 const setView=(next: RiskViewState,push=false)=>navigate(`${location.pathname}${location.search}`,{replace:!push,state:{...view,riskPreset:null,riskOrigin:null,riskScroll:null,...next}})
 const setTab=(t: string)=>setView({riskTab:t})
 // The spot is also kept on the entry being left, for the browser's back button.
 const jump=(t: string,riskPreset: RegisterPreset,mark: string)=>{const scroll=scrollerOf(bodyRef.current)?.scrollTop||0;navigate(`${location.pathname}${location.search}`,{replace:true,state:{...view,riskScroll:scroll}});setView({riskTab:t,riskPreset,riskOrigin:{tab,mark,scroll}},true)}
 const pendingScroll=useRef<number|null>(null)
 const returnToOrigin=()=>{pendingScroll.current=origin.scroll;setView({riskTab:origin.tab,riskMark:origin.mark||null})}
 // Back at the origin, once it has rendered: the same spot on the page.
 useLayoutEffect(()=>{const top=pendingScroll.current??view.riskScroll;if(top==null)return;const scroller=scrollerOf(bodyRef.current);if(scroller)scroller.scrollTop=top;pendingScroll.current=null},[tab,location.key,view.riskScroll])
 const [confirm,setConfirm]=useState<{kind: string} | null>(null)
 const [approving,setApproving]=useState(false)
 const [detailsOpen,setDetailsOpen]=useState(false)
 const [creatingNext,setCreatingNext]=useState(false)
 const [saving,setSaving]=useState(false)
 const [indicatorValues,setIndicatorValues]=useState<IndicatorValueMap | null>(null)
 const [linking,setLinking]=useState(false)
 // The incidents and findings the register sets beside each risk (12 months).
 const [practice,setPractice]=useState<{incidents: QualityRecordLink[],findings: QualityRecordLink[]}>({incidents:[],findings:[]})
 useEffect(()=>{let active=true;Promise.all([loadQualityRecords('incidents',organizationId).catch(()=>[]),loadQualityRecords('findings',organizationId).catch(()=>[])]).then(([incidents,findings])=>{if(active)setPractice({incidents,findings})});return()=>{active=false}},[organizationId])
 const evidenceOf=useCallback((risk: Risk)=>riskEvidence(risk,practice),[practice])
 const reportRef=useRef<HTMLDivElement|null>(null)
 const bodyRef=useRef<HTMLDivElement|null>(null)
 // The risk and the opportunity last opened stay highlighted on the way back.
 const riskRow=useReturnedRow(`limoxis.quality.risk.returned.${assessmentCode}`)
 const opportunityRow=useReturnedRow(`limoxis.quality.opportunity.returned.${assessmentCode}`)
 useEffect(()=>{if(!loading)bodyRef.current?.querySelector('.registry-row-returned')?.scrollIntoView?.({block:'nearest'})},[loading])

 useEffect(()=>{let active=true;setLoading(true)
  Promise.all([loadRiskAssessment(organizationId,assessmentCode as string),loadRiskAssessments(organizationId).catch(()=>[])])
   .then(([one,list])=>{if(active){setAssessment(one);setAll(list)}}).catch(()=>{if(active)setAssessment(null)}).finally(()=>{if(active)setLoading(false)})
  return()=>{active=false}},[organizationId,assessmentCode])
 // The indicators of the Indicators module, with their 90-day values; the page works without them.
 useEffect(()=>{let active=true;loadIndicatorValues(organizationId,undefined,surveillanceOn).then(v=>{if(active)setIndicatorValues(v)}).catch(()=>{if(active)setIndicatorValues(new Map())});return()=>{active=false}},[organizationId,surveillanceOn])
 // A CAPA links back here with ?risk=R001: open that risk.
 useEffect(()=>{const key=search.get('risk');if(!key||!assessment)return;if((assessment.risks||[]).some(r=>r.lineageKey===key))navigate(`/quality/risks/${assessment.code}/${key}`,{replace:true});else setSearch(p=>{p.delete('risk');return p},{replace:true})},[assessment,search,setSearch,navigate])

 const risks=useMemo(()=>assessment?.risks||[],[assessment])
 const summary=useMemo(()=>summarizeRisks(risks),[risks])
 const comparable=useMemo(()=>all.map(a=>a.id===assessment?.id?{...a,risks}:a),[all,assessment?.id,risks])
 const previous=useMemo(()=>{if(!assessment)return null;const others=comparable.filter(a=>a.id!==assessment.id);return others.find(a=>a.id===assessment.sourceAssessmentId)||others.filter(a=>String(a.assessedOn)<String(assessment.assessedOn)).sort((a,b)=>String(b.assessedOn).localeCompare(String(a.assessedOn)))[0]||null},[comparable,assessment])

 if(loading)return <Page title={L(en,'Εκτίμηση κινδύνου','Risk assessment')}><TableSkeleton/></Page>
 if(!assessment)return <Page title={L(en,'Εκτίμηση κινδύνου','Risk assessment')}><div className="inline-empty">{L(en,'Η εκτίμηση δεν βρέθηκε.','The assessment was not found.')}</div></Page>
 const canEdit=canManage&&EDITABLE.includes(assessment.status)

 async function persistAssessment(change: RiskAssessmentDraft,action: string){
  if(!assessment)return false
  setSaving(true)
  try{const next={...assessment,...change,history:[...(assessment.history||[]),auditEvent(action,{actor})]};const saved=await saveRiskAssessment(organizationId,next);setAssessment(current=>({...current,...saved,risks:current?.risks,opportunities:current?.opportunities}) as RiskAssessment);notify(L(en,'Η εκτίμηση ενημερώθηκε.','The assessment was updated.'),'success');return true}
  catch{notify(L(en,'Δεν ήταν δυνατή η αποθήκευση.','Could not save.'),'error');return false}finally{setSaving(false)}
 }
 // Bulk linking: adds the confirmed indicators to each risk, keeping the ones it had.
 async function linkIndicators(changes: IndicatorLink[]){
  if(!assessment)return
  setSaving(true)
  try{
   const saved: Risk[]=[]
   for(const {risk,keys} of changes)saved.push(await saveRisk(organizationId,assessment.id,{...risk,indicatorKeys:[...new Set([...(risk.indicatorKeys||[]),...keys])]}))
   setAssessment(current=>({...current,risks:current?.risks.map(r=>saved.find(s=>s.id===r.id)||r)}) as RiskAssessment)
   setLinking(false);notify(L(en,`Συνδέθηκαν δείκτες σε ${saved.length} κινδύνους.`,`Indicators linked to ${saved.length} risks.`),'success')
  }catch{notify(L(en,'Δεν ήταν δυνατή η σύνδεση των δεικτών.','Could not link the indicators.'),'error')}finally{setSaving(false)}
 }
 const openRisk=(risk: Risk)=>{if((risks||[]).some(r=>r.lineageKey===risk.lineageKey)){riskRow.remember(risk.lineageKey);navigate(`/quality/risks/${assessment.code}/${risk.lineageKey}`,{state:{riskTab:tab,returnState:view}})}}
 // The next period, with this assessment's risks carried over to be reassessed.
 async function createNext(draft: RiskAssessmentDraft,carryFrom: RiskAssessment|null){
  try{const created=await createRiskAssessment(organizationId,{...draft,history:[auditEvent('riskAssessmentCreated',{actor})]},{carryFrom});setCreatingNext(false);navigate(`/quality/risks/${created.code}`)}
  catch{notify(L(en,'Δεν ήταν δυνατή η δημιουργία της εκτίμησης.','Could not create the assessment.'),'error')}
 }
 async function removeAssessment(){if(!assessment)return;try{await deleteRiskAssessment(organizationId,assessment);goBack()}catch{notify(L(en,'Δεν ήταν δυνατή η διαγραφή.','Could not delete.'),'error')}}
 function exportCsv(){
  if(!assessment)return
  const headers=en?['Code','Section','Process','Applies to','Risk','Inherent L','Inherent C','Inherent score','Inherent level','Existing controls','Residual L','Residual C','Residual score','Residual level','Additional measures','Owner','Due date','Review frequency','Indicator','Target L','Target C','Target score','Target level','JCI','JCI reference','FMEA']:['Κωδικός','Ενότητα','Διεργασία','Τμήμα / αφορά','Κίνδυνος','Εγγενής πιθανότητα','Εγγενής συνέπεια','Εγγενής βαθμός','Εγγενής κατηγορία','Προληπτικά μέτρα','Υπολειπόμενη πιθανότητα','Υπολειπόμενη συνέπεια','Υπολειπόμενος βαθμός','Υπολειπόμενη κατηγορία','Πρόσθετα μέτρα','Υπεύθυνος','Προθεσμία','Συχνότητα ελέγχου','Δείκτης','Πιθανότητα στόχου','Συνέπεια στόχου','Βαθμός στόχου','Κατηγορία στόχου','JCI','Αναφορά JCI','FMEA']
  exportRegistry({name:`${en?'risk-assessment':'ektimisi-kindynou'}_${assessment.periodLabel}`,headers,rows:risks.map(r=>{const s=scored(r);return [r.lineageKey,r.section,txt(r,'process',en),txt(r,'scope',en),txt(r,'hazard',en),s.inherent.l,s.inherent.c,s.inherent.score,levelLabel(s.inherent.level,en),txt(r,'existingControls',en),s.residual.l,s.residual.c,s.residual.score,levelLabel(s.residual.level,en),txt(r,'additionalMeasures',en),txt(r,'owner',en),r.dueDate||'',txt(r,'reviewFrequency',en),r.indicator,s.target.l,s.target.c,s.target.score,levelLabel(s.target.level,en),r.jci,r.jciReference,r.prioritized?'✓':'']})})
 }
 const print=()=>{if(!printElement(reportRef.current,{title:`${assessment.formCode||''} ${assessment.periodLabel}`.trim()}))notify(L(en,'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.','Allow pop-ups to print.'),'error')}

 const statusItems=canManage?[
  canEdit&&{id:'indicators',label:L(en,'Αντιστοίχιση δεικτών','Link indicators'),icon:Gauge,onClick:()=>setLinking(true)},
  canEdit&&{id:'details',label:L(en,'Επεξεργασία στοιχείων','Edit details'),icon:Pencil,onClick:()=>setDetailsOpen(true)},
  assessment.status==='draft'&&{id:'review',label:L(en,'Υποβολή για έλεγχο','Submit for review'),icon:Send,onClick:()=>persistAssessment({status:'under_review'},'riskAssessmentSubmitted')},
  EDITABLE.includes(assessment.status)&&{id:'approve',label:L(en,'Έγκριση','Approve'),icon:CheckCircle2,onClick:()=>setApproving(true)},
  assessment.status!=='draft'&&{id:'reopen',label:L(en,'Επαναφορά σε πρόχειρο','Back to draft'),icon:RotateCcw,onClick:()=>persistAssessment({status:'draft',approvedByLabel:'',approvedOn:null},'riskAssessmentReopened')},
  assessment.status==='approved'&&{id:'archive',label:L(en,'Αρχειοθέτηση','Archive'),icon:Archive,onClick:()=>persistAssessment({status:'archived'},'riskAssessmentArchived')},
  assessment.status==='draft'&&{id:'delete',label:L(en,'Διαγραφή εκτίμησης','Delete assessment'),icon:Trash2,tone:'danger',separatorBefore:true,onClick:()=>setConfirm({kind:'assessment'})},
 ].filter(Boolean) as AssessmentAction[]:[]
 // Print, export and the status flow share one "…" menu.
 // Print / PDF / Excel in the one export control; the status flow in «…».
 const menuItems=statusItems
 // The next step of the approval cycle, offered on the «Στοιχεία» tab.
 const nextStep=statusItems.find(item=>item.id===(assessment.status==='draft'?'review':assessment.status==='under_review'?'approve':assessment.status==='approved'?'archive':''))||null
 // «Εξαγωγή» in the header of the record; «⋯» at the top right of the card, as on every record.
 // «New risk» / «New opportunity» in the header, as the platform's other pages.
 const createAction=canEdit&&(tab==='register'||tab==='opportunities')?<ActionButton label={tab==='register'?L(en,'Νέος κίνδυνος','New risk'):L(en,'Νέα ευκαιρία','New opportunity')} tone="primary" onClick={()=>navigate(tab==='register'?`/quality/risks/${assessment.code}/new`:`/quality/risks/${assessment.code}/opportunities/new`,tab==='register'?{state:{riskTab:tab}}:undefined)}><Plus size={16}/><span>{tab==='register'?L(en,'Νέος κίνδυνος','New risk'):L(en,'Νέα ευκαιρία','New opportunity')}</span></ActionButton>:null
 const exportMenu=<ExportMenu onPrint={print} onPdf={print} items={[{id:'register',kind:'excel',label:L(en,'Excel: μητρώο κινδύνων','Excel: risk register'),onClick:exportCsv}]}/>
 const moreMenu=menuItems.length>0?<span className="risk-tabs-menu"><OverflowMenu label={L(en,'Ενέργειες εκτίμησης','Assessment actions')} width={280} items={menuItems}/></span>:null

 const tabs=[
  {id:'register',label:L(en,`Μητρώο (${risks.length})`,`Register (${risks.length})`),icon:ClipboardList},
  {id:'analysis',label:L(en,'Ανάλυση','Analysis'),icon:BarChart3,also:['comparison']},
  {id:'opportunities',label:L(en,'Ευκαιρίες','Opportunities'),icon:Lightbulb},
  {id:'details',label:L(en,'Στοιχεία','Details'),icon:Info,also:['methodology']},
 ]
 const viewLabel=(id: string)=>({comparison:L(en,'Σύγκριση περιόδων','Period comparison'),methodology:L(en,'Μεθοδολογία','Method')})[id]||tabs.find(t=>t.id===id)?.label||''
 // The layout of the Quality Center: each tab's KPIs above one card that holds
 // the tabs, the tab's toolbar and its table (or its own scrolling pane).
 // The tabs as the platform's white tab strip (like Meetings), above the KPI cards and the card with the table.
 const activeTab=tabs.find(t=>t.id===tab||(t.also||[]).includes(tab))?.id||tab
 const tabNav=<div className="risk-tabs risk-tabs-flat"><CanonicalTabs items={tabs.map(({id,label,icon})=>({value:id,icon,label}))} value={activeTab} onChange={setTab} ariaLabel={L(en,'Εκτίμηση κινδύνου','Risk assessment')}/></div>
 const notices=<>
  {!canEdit&&canManage&&<p className="risk-locked">{L(en,`Η εκτίμηση είναι «${statusLabel(assessment.status,en)}» και δεν αλλάζει. Για αλλαγές: «Επαναφορά σε πρόχειρο».`,`The assessment is “${statusLabel(assessment.status,en)}” and locked. To change it: “Back to draft”.`)}</p>}
  {origin&&<button type="button" className="risk-origin-back" onClick={returnToOrigin}><ArrowLeft size={14}/>{L(en,`Πίσω σε «${viewLabel(origin.tab)}»`,`Back to “${viewLabel(origin.tab)}”`)}</button>}
 </>
 // Two tabs hold two views each: Analysis and the period comparison; Details and the method.
 const pair=(first: ModeSwitchOption,second: ModeSwitchOption)=>(kpis: ReactNode,content: ReactNode,options?: {registry?: boolean,name?: string})=>frame(kpis,<>{<div className="risk-subswitch"><ModeSwitch ariaLabel={L(en,'Προβολή','View')} value={tab} onChange={setTab} options={[first,second]}/></div>}{content}</>,options)
 const analysisFrame=pair({value:'analysis',icon:BarChart3,label:L(en,'Ανάλυση','Analysis')},{value:'comparison',icon:GitCompareArrows,label:L(en,'Σύγκριση περιόδων','Period comparison')})
 const detailsFrame=pair({value:'details',icon:Info,label:L(en,'Στοιχεία','Details')},{value:'methodology',icon:BookOpen,label:L(en,'Μεθοδολογία','Method')})
 const frame=(kpis: ReactNode,content: ReactNode,{registry=false,name=''}: {registry?: boolean,name?: string}={})=><>
  {tabNav}
  {kpis&&<div className="risk-kpi-row">{kpis}</div>}
  <div className={`surface risk-workspace${registry?' is-registry':''}${name?` ${name}`:''}`} ref={bodyRef}>{/* The assessment's actions («⋯») only on «Στοιχεία»: a list opens its rows, no dots. */}{tab==='details'||tab==='methodology'?moreMenu:null}{registry?<>{(origin||(!canEdit&&canManage))&&<div className="risk-notices">{notices}</div>}{content}</>:<div className="risk-tab-scroll">{notices}{content}</div>}</div>
 </>
 // The assessments by date: ‹ › moves to the year before or after, in place.
 const years=[...all].sort((a,b)=>String(a.assessedOn||'').localeCompare(String(b.assessedOn||'')))
 const at=years.findIndex(a=>a.code===assessment.code)
 const yearNavigation=at>=0&&years.length>1?{position:at+1,total:years.length,hasPrevious:at>0,hasNext:at<years.length-1,previous:()=>at>0&&navigate(`/quality/risks/${years[at-1].code}`,{replace:true,state:location.state}),next:()=>at<years.length-1&&navigate(`/quality/risks/${years[at+1].code}`,{replace:true,state:location.state})}:null
 return <Page fill className="risk-assessment-page"><EntityRecordShell
  className="quality-record-shell risk-assessment-shell workspace-fill"
  avatar={<ShieldAlert size={19}/>}
  eyebrow={assessment.code}
  title={txt(assessment,'title',en)}
  subtitle={[assessment.formCode,assessment.periodLabel,fmtDate(assessment.assessedOn,locale)].filter(Boolean).join(' · ')}
  status={<AssessmentStatusBadge status={assessment.status} en={en}/>}
  headerActions={<>{exportMenu}{createAction}</>}
  recordNavigation={yearNavigation}
  onBack={goBack} backLabel={origin?L(en,`Πίσω σε «${viewLabel(origin.tab)}»`,`Back to “${viewLabel(origin.tab)}”`):L(en,'Πίσω στο Κέντρο Ποιότητας','Back to the Quality Centre')}>
   {tab==='register'&&<RiskRegister frame={frame} key={JSON.stringify(preset)} preset={preset} risks={risks} en={en} cell={cell} onClearCell={()=>setView({riskTab:'register',riskOrigin:origin})} onOpen={openRisk} indicatorValues={indicatorValues} returned={riskRow.returned} evidenceOf={evidenceOf}/>}
   {tab==='analysis'&&<RiskAnalysis frame={analysisFrame} mark={view.riskMark||''} returned={riskRow.returned} summary={summary} risks={risks} indicatorValues={indicatorValues} en={en} onOpen={openRisk} onCell={(c: HeatCell)=>jump('register',{cell:c},`${c.kind}:${c.l}:${c.c}`)}/>}
   {tab==='comparison'&&<RiskComparison frame={analysisFrame} returned={riskRow.returned} assessment={{...assessment,risks}} assessments={comparable} en={en} locale={locale} onOpen={(risk: Risk,from: RiskAssessment)=>{if(from&&from.id!==assessment.id){rememberRow(`limoxis.quality.risk.returned.${from.code}`,risk.lineageKey);navigate(`/quality/risks/${from.code}/${risk.lineageKey}`,{state:{riskTab:'comparison'}})}else openRisk(risk)}}/>}
   {tab==='opportunities'&&<RiskOpportunities frame={frame} returned={opportunityRow.returned} items={assessment.opportunities||[]} en={en} onOpen={(item: Opportunity)=>{opportunityRow.remember(item.id);navigate(`/quality/risks/${assessment.code}/opportunities/${item.id}`,{state:{returnState:view}})}}/>}
   {tab==='methodology'&&<RiskMethodology frame={detailsFrame} en={en} risks={risks} returned={view.riskMark||''} onJci={(jci: string)=>jump('register',{jci},`jci:${jci}`)} onPickFmea={()=>jump('register',{quick:'highOrAbove'},'fmea')}/>}
   {tab==='details'&&<RiskAssessmentDetails frame={detailsFrame} assessment={assessment} assessments={all} en={en} locale={locale} nextStep={nextStep} onOpenAssessment={(code: string)=>navigate(`/quality/risks/${code}`)} onCreateNext={canManage?()=>setCreatingNext(true):null}/>}
  <div className="risk-print-host" aria-hidden="true"><RiskReport ref={reportRef} assessment={{...assessment,risks}} summary={summary} previous={previous} organizationName={tenant?.name||''} en={en} locale={locale}/></div>
  {linking&&<LinkIndicatorsDialog risks={risks} values={indicatorValues||new Map()} en={en} saving={saving} onClose={()=>setLinking(false)} onSave={linkIndicators}/>}
  {creatingNext&&<AssessmentDetailsDialog en={en} assessments={[{...assessment,risks}]} initial={{title:assessment.title,formCode:assessment.formCode,periodKind:assessment.periodKind,assessorLabel:assessment.assessorLabel,scopeNote:assessment.scopeNote,periodLabel:suggestPeriodLabel(assessment.periodKind,hospitalToday(),en)}} onClose={()=>setCreatingNext(false)} onSave={createNext}/>}
  {detailsOpen&&<AssessmentDetailsDialog initial={assessment} en={en} onClose={()=>setDetailsOpen(false)} onSave={async (draft: RiskAssessmentDraft)=>{if(await persistAssessment(draft,'riskAssessmentUpdated'))setDetailsOpen(false)}}/>}
  {approving&&<ApproveDialog en={en} onClose={()=>setApproving(false)} onSave={async ({by,on}: {by: string,on: string})=>{if(await persistAssessment({status:'approved',approvedByLabel:by,approvedOn:on},'riskAssessmentApproved'))setApproving(false)}}/>}
  {confirm&&<ObserverDialog width="compact" title={L(en,'Διαγραφή εκτίμησης','Delete assessment')} onClose={()=>setConfirm(null)} footer={<DialogActions onCancel={()=>setConfirm(null)} onSave={async()=>{setConfirm(null);await removeAssessment()}} saveLabel={L(en,'Διαγραφή','Delete')}/>}>
   <p>{L(en,`Θα διαγραφεί η εκτίμηση ${assessment.periodLabel} με ${risks.length} κινδύνους.`,`The ${assessment.periodLabel} assessment with ${risks.length} risks will be deleted.`)}</p>
  </ObserverDialog>}
 </EntityRecordShell></Page>
}

function ApproveDialog({en,onClose,onSave}: {en: boolean,onClose: ()=>void,onSave: (value: {by: string,on: string})=>void|Promise<void>}){
 const [by,setBy]=useState('')
 const [on,setOn]=useState(hospitalToday())
 return <ObserverDialog width="compact" title={L(en,'Έγκριση εκτίμησης','Approve assessment')} subtitle={L(en,'Μετά την έγκριση η εκτίμηση κλειδώνει.','After approval the assessment is locked.')} onClose={onClose} footer={<DialogActions onCancel={onClose} onSave={()=>onSave({by,on})} disabled={!by.trim()||!on} saveLabel={L(en,'Έγκριση','Approve')}/>}>
  <div className="risk-editor-grid risk-editor-grid-single"><label className="risk-field"><span>{L(en,'Εγκρίθηκε από','Approved by')}</span><input value={by} onChange={e=>setBy(e.target.value)} placeholder={L(en,'π.χ. Επιτροπή Ποιότητας','e.g. Quality Committee')}/></label><ManualDateField label={L(en,'Ημερομηνία έγκρισης','Approval date')} value={on} onChange={setOn}/></div>
 </ObserverDialog>
}

