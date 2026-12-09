import './indicatorsScreens.css'
import { useEffect,useState } from 'react'
import { BookOpen,Gauge,Pencil,Target,Trash2 } from 'lucide-react'
import { useLocation,useNavigate,useParams } from 'react-router-dom'
import { Page } from '../../design-system/Page'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { RecordTabPanel } from '../../design-system/RecordTabPanel'
import { ExportMenu } from '../../design-system/ExportMenu'
import { printReport } from '../../core/export/reportDocument'
import { Button } from '../../design-system/Button'
import { SaveButton } from '../../design-system/SaveButton'
import { RouteLoading } from '../../design-system/RouteLoading'
import { useRecordSequenceNavigation } from '../../core/navigation/useRecordSequenceNavigation'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { CAPABILITIES,can } from '../../core/permissions/roles'
import { loadDepartments } from '../management/departmentsService'
import { demoLibrarySeed } from '../management/managementData'
import { IndicatorDefinitionForm,indicatorDefinitionIsValid,indicatorMetricLabel } from './IndicatorDefinitionForm'
import { deleteIndicatorDefinition,loadIndicatorDefinition,saveIndicatorDefinition } from './indicatorDefinitionService'
import { loadCommitteeObjectivesForIndicator } from './indicatorCommitteeService'
import { loadObjectives } from '../quality/review/reviewService'
import { IndicatorResultPanel } from './IndicatorResultPanel'
import type { CommitteeObjectiveRow, IndicatorDefinition, IndicatorObjectiveRow } from './indicatorTypes'
import type { RecordNavigation } from '../../design-system/EntityRecordShell'

const statusLabel=(status: string,el: boolean)=>(({draft:el?'Πρόχειρο':'Draft',review:el?'Σε έλεγχο':'In review',active:el?'Ενεργό':'Active',retired:el?'Αποσυρμένο':'Retired'} as Record<string,string>)[status]||status)
const workflowStatusLabel=(status: string,el: boolean)=>(({open:el?'Ανοιχτός':'Open',in_progress:el?'Σε εξέλιξη':'In progress',completed:el?'Ολοκληρωμένος':'Completed',cancelled:el?'Ακυρωμένος':'Cancelled'} as Record<string,string>)[status]||status||'—')
const fmtDate=(value: unknown)=>value?new Date(`${String(value).slice(0,10)}T12:00:00`).toLocaleDateString('el-GR'):'—'

export function IndicatorRecordPage(){
 const {indicatorId}=useParams(),navigate=useNavigate(),location=useLocation(),{language}=useLanguage(),el=language==='el',{tenant,isDemo,role,membership}=useTenant(),{notify,confirm}=useFeedback()
 const [record,setRecord]=useState<IndicatorDefinition|null>(null),[draft,setDraft]=useState<IndicatorDefinition|null>(null),[loading,setLoading]=useState(true),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[committeeObjectives,setCommitteeObjectives]=useState<CommitteeObjectiveRow[]>([]),[qualityObjectives,setQualityObjectives]=useState<IndicatorObjectiveRow[]>([]),[departments,setDepartments]=useState<{id: string,name: string,nameEn?: string}[]>([]),[tab,setTab]=useState('result')
 const addOns=membership?.capabilities||[],custom=membership?.customCapabilities||[],canManage=can(role,CAPABILITIES.MANAGE_INDICATORS,addOns,custom)
 const recordNavigation=useRecordSequenceNavigation({registry:'indicators',currentId:indicatorId,pathForId:(id: string)=>`/indicators/${id}`}) as RecordNavigation
 useEffect(()=>{let active=true;if(!tenant?.id||!indicatorId)return;setLoading(true);loadIndicatorDefinition(tenant.id,indicatorId).then(row=>{if(!active)return;setRecord(row);setDraft(row);setError('')}).catch((err: {message?: string}|null)=>{if(active)setError(err?.message||'load_failed')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[tenant?.id,indicatorId])
 useEffect(()=>{let active=true;if(!tenant?.id||!record){setCommitteeObjectives([]);return()=>{active=false}};loadCommitteeObjectivesForIndicator(tenant.id,record).then(rows=>{if(active)setCommitteeObjectives(rows||[])}).catch(()=>{if(active)setCommitteeObjectives([])});return()=>{active=false}},[tenant?.id,record])
 // The hospital's quality objectives measured by this indicator (Indicators & objectives › Objectives).
 useEffect(()=>{let active=true;if(!tenant?.id||!record?.key){setQualityObjectives([]);return()=>{active=false}};loadObjectives(tenant.id).then(rows=>{if(active)setQualityObjectives((rows||[]).filter((o: IndicatorObjectiveRow)=>!o.registerId&&o.platformIndicatorKey===record.key).sort((a: IndicatorObjectiveRow,b: IndicatorObjectiveRow)=>Number(b.year)-Number(a.year)||String(a.code).localeCompare(String(b.code))))}).catch(()=>{if(active)setQualityObjectives([])});return()=>{active=false}},[tenant?.id,record?.key])
 // loadDepartments is a plain cloud call with no demo awareness — calling it
 // with tenant.id='demo-hospital' (not a real UUID) fails with a Postgres 400.
 useEffect(()=>{let active=true;if(isDemo){setDepartments((demoLibrarySeed.departments as unknown as [string,string][]).map(([elName,enName])=>({id:elName,name:elName,nameEn:enName})));return()=>{active=false}}if(!tenant?.id)return;loadDepartments(tenant.id).then(rows=>{if(active)setDepartments((rows||[]).filter(x=>x.is_active!==false))}).catch(()=>{if(active)setDepartments([])});return()=>{active=false}},[isDemo,tenant?.id])
 if(loading)return <RouteLoading/>
 if(error)return <Page title={el?'Δείκτες':'Indicators'}><div className="data-access-state error" role="alert">{el?'Δεν ήταν δυνατή η φόρτωση του δείκτη.':'Could not load the indicator.'}</div></Page>
 if(!record)return <Page title={el?'Δείκτες':'Indicators'}><div className="inline-empty">{el?'Ο δείκτης δεν βρέθηκε.':'Indicator not found.'}</div></Page>
 const valid=indicatorDefinitionIsValid(draft)
 async function save(){if(!canManage||!editing||!valid||busy||!draft)return;setBusy(true);try{const saved=await saveIndicatorDefinition(tenant?.id,draft);setRecord(saved);setDraft(saved);setEditing(false);notify(el?'Ο δείκτης ενημερώθηκε.':'Indicator updated.','success')}catch(err){notify((err as {message?: string}|null)?.message||(el?'Δεν ήταν δυνατή η αποθήκευση.':'Could not save indicator.'),'danger')}finally{setBusy(false)}}
 async function remove(){if(!canManage||!record||record.system||busy)return;const ok=await confirm({title:el?'Διαγραφή δείκτη':'Delete indicator',message:el?'Ο δείκτης θα διαγραφεί οριστικά. Τα ήδη αποθηκευμένα αποτελέσματα θα παραμείνουν στο ιστορικό χωρίς σύνδεση με τον ορισμό. Θέλετε να συνεχίσετε;':'The indicator definition will be permanently deleted. Existing saved results will remain in history without the definition link. Continue?',confirmLabel:el?'Διαγραφή':'Delete',danger:true});if(!ok)return;setBusy(true);try{await deleteIndicatorDefinition(tenant?.id,record);notify(el?'Ο δείκτης διαγράφηκε.':'Indicator deleted.','success');navigate('/indicators',{replace:true})}catch(err){notify((err as {message?: string}|null)?.message||(el?'Δεν ήταν δυνατή η διαγραφή.':'Could not delete indicator.'),'danger');setBusy(false)}}
 function cancel(){setDraft(record);setEditing(false)}
 // The definition as a printed sheet (the indicator report with charts comes with the next exports).
 function printDefinition(pdf: boolean){
  if(!record)return
  const category=({surveillance:['Επιτήρηση','Surveillance'],prevention:['Πρόληψη','Prevention'],laboratory:['Εργαστήριο','Laboratory'],workforce:['Προσωπικό','Staff'],quality:['Ποιότητα','Quality']} as Record<string,[string,string]>)[record.category]
  const direction=({context:['Πληροφοριακός','Context only'],higher:['Υψηλότερα είναι καλύτερα','Higher is better'],lower:['Χαμηλότερα είναι καλύτερα','Lower is better']} as Record<string,[string,string]>)[record.direction||'context']
  const pick=(pair: [string,string]|undefined)=>pair?pair[el?0:1]:''
  const ok=printReport({language,kind:el?'Ορισμός δείκτη':'Indicator definition',code:record.key,title:el?record.titleEl:(record.titleEn||record.titleEl),subtitle:[record.sourceAuthority||record.source].filter(Boolean).join(' · '),
   meta:[[el?'Κατάσταση':'Status',statusLabel(record.status,el)],[el?'Κατηγορία':'Category',pick(category)||record.category],[el?'Τύπος υπολογισμού':'Calculation type',record.calculationType==='manual'?(el?'Χειροκίνητος':'Manual'):(el?'Αυτόματος από δεδομένα':'Automatic from data')],
    [el?'Αριθμητής':'Numerator',record.numeratorMetric?indicatorMetricLabel(record.numeratorMetric,language):record.numeratorDefinition?.description],[el?'Παρονομαστής':'Denominator',record.denominatorMetric?indicatorMetricLabel(record.denominatorMetric,language):record.denominatorDefinition?.description],
    [el?'Πολλαπλασιαστής':'Multiplier',record.multiplier],[el?'Μονάδα':'Unit',record.unit],[el?'Στόχος':'Target',record.targetValue],[el?'Κατεύθυνση στόχου':'Target direction',pick(direction)],
    [el?'Ισχύει από':'Effective from',record.effectiveFrom?fmtDate(record.effectiveFrom):''],[el?'Ισχύει έως':'Effective to',record.effectiveTo?fmtDate(record.effectiveTo):'']],
   sections:committeeObjectives.length?[{title:el?'Στόχοι επιτροπών':'Committee objectives',table:{columns:[el?'Επιτροπή':'Committee',el?'Στόχος':'Objective',el?'Τιμή βάσης → στόχος':'Baseline → target',el?'Υπεύθυνος':'Owner',el?'Προθεσμία':'Due',el?'Κατάσταση':'Status'],rows:committeeObjectives.map(o=>[o.committee?.name||'—',o.title||'—',`${o.baseline||'—'} → ${o.target||'—'}`,o.owner_label||'—',fmtDate(o.due_date),workflowStatusLabel(o.status||'',el)])}}]:[],
   filename:`${record.key}_${el?'orismos':'definition'}`}, { pdf: pdf === true })
  if(!ok)notify(el?'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.':'Allow pop-ups to print.','error')
 }
 return <Page fill><EntityRecordShell className="indicator-record-shell workspace-fill" avatar={<Gauge size={19}/>} eyebrow={el?'ΔΕΙΚΤΗΣ':'INDICATOR'} title={el?record.titleEl:(record.titleEn||record.titleEl||record.key)} subtitle={record.source||''} status={<span className={`status-badge ${record.status==='active'?'active':record.status==='draft'?'temporary':''}`}>{statusLabel(record.status,el)}</span>} recordNavigation={recordNavigation} onBack={()=>navigate(location.state?.fromQuality?'/quality':'/indicators',{replace:Boolean(location.state?.fromQuality)})} headerActions={<>{canManage&&!editing&&tab!=='governance'&&<><button type="button" className="lo-icon-button lo-icon-button-edit lo-icon-button-sm" onClick={()=>{setTab('definition');setEditing(true)}} title={el?'Επεξεργασία':'Edit'} aria-label={el?'Επεξεργασία':'Edit'}><Pencil size={16}/></button>{!record.system&&<button type="button" className="lo-icon-button lo-icon-button-danger lo-icon-button-sm" onClick={remove} disabled={busy} title={el?'Διαγραφή':'Delete'} aria-label={el?'Διαγραφή':'Delete'}><Trash2 size={16}/></button>}</>}<ExportMenu onPrint={()=>printDefinition(false)} onPdf={()=>printDefinition(true)} /></>} tabs={[{id:'result',label:el?'Αποτέλεσμα':'Result',icon:Gauge},{id:'definition',label:el?'Ορισμός':'Definition',icon:BookOpen},{id:'governance',label:el?'Στόχοι':'Objectives',icon:Target}]} activeTab={tab} onTabChange={next=>{if(editing&&next!=='definition')return;setTab(next)}}>
  <div className="workspace-column workspace-fill">
   {tab==='result'&&<IndicatorResultPanel organizationId={tenant?.id} record={record} period={location.state?.indicatorPeriod} language={language}/>}
   {tab==='definition'&&<RecordTabPanel title={el?'Ορισμός':'Definition'} subtitle={el?'Πώς υπολογίζεται ο δείκτης, με ποια δεδομένα και ποιος είναι ο στόχος.':'How the indicator is calculated, from which data, and its target.'}
    footer={editing&&<div className="inline-edit-footer"><Button variant="secondary" onClick={cancel} disabled={busy}>{el?'Ακύρωση':'Cancel'}</Button><SaveButton loading={busy} disabled={!valid||busy} onClick={save}>{el?'Αποθήκευση':'Save'}</SaveButton></div>}>
    <div className="indicator-record-form">
     <IndicatorDefinitionForm value={draft} onChange={setDraft} language={language} readOnly={!editing} lockKey={Boolean(record.system)} hideKey departments={departments}/>
    </div>
   </RecordTabPanel>}
   {tab==='governance'&&<section className="record-section indicator-quality-objectives">
    <div className="record-section-header"><div><h3>{el?'Στόχοι ποιότητας με αυτόν τον δείκτη':'Quality objectives measured by this indicator'}</h3></div></div>
    {qualityObjectives.length?<div className="scroll-table"><table className="data-table"><thead><tr><th>{el?'Κωδικός':'Code'}</th><th>{el?'Έτος':'Year'}</th><th>{el?'Στόχος':'Objective'}</th><th>{el?'Όριο':'Target'}</th><th>{el?'Υπεύθυνος':'Owner'}</th></tr></thead><tbody>{qualityObjectives.map(item=><tr key={item.id} className="clickable-row" onClick={()=>navigate(`/quality/objectives/${item.id}`)}><td className="code-cell"><strong>{item.code}</strong></td><td>{item.year}</td><td>{(!el&&item.titleEn)||item.title}</td><td>{item.target==null||item.target===''?(el?'από τον δείκτη':'from the indicator'):`${item.direction==='lower'?'≤':'≥'} ${item.target}`}</td><td>{item.ownerLabel||'—'}</td></tr>)}</tbody></table></div>:<div className="inline-empty">{el?'Κανένας στόχος ποιότητας δεν μετριέται με αυτόν τον δείκτη.':'No quality objective is measured by this indicator.'}</div>}
   </section>}
   {tab==='governance'&&<section className="record-section indicator-committee-objectives">
    <div className="record-section-header"><div><span className="eyebrow">{el?'ΔΙΑΚΥΒΕΡΝΗΣΗ':'GOVERNANCE'}</span><h3>{el?'Στόχοι επιτροπών που χρησιμοποιούν τον δείκτη':'Committee objectives using this indicator'}</h3><p>{el?'Η σύνδεση προέρχεται από το ετήσιο σχέδιο δράσης των επιτροπών.':'Links come from committee annual action plans.'}</p></div></div>
    {committeeObjectives.length?<div className="scroll-table"><table className="data-table"><thead><tr><th>{el?'Επιτροπή':'Committee'}</th><th>{el?'Στόχος':'Objective'}</th><th>{el?'Τιμή βάσης → στόχος':'Baseline → target'}</th><th>{el?'Υπεύθυνος':'Owner'}</th><th>{el?'Προθεσμία':'Due'}</th><th>{el?'Κατάσταση':'Status'}</th></tr></thead><tbody>{committeeObjectives.map(item=><tr key={item.id} className={item.committee?.code?'clickable-row':''} onClick={()=>item.committee?.code&&navigate(`/committees/${item.committee.code}`)}><td><strong>{item.committee?.name||'—'}</strong></td><td>{item.title||'—'}</td><td>{item.baseline||'—'} → {item.target||'—'}</td><td>{item.owner_label||'—'}</td><td>{fmtDate(item.due_date)}</td><td><span className={`status-badge ${item.status==='completed'?'active':item.status==='in_progress'?'temporary':''}`}>{workflowStatusLabel(item.status||'',el)}</span></td></tr>)}</tbody></table></div>:<div className="inline-empty">{el?'Δεν υπάρχουν στόχοι επιτροπών συνδεδεμένοι με αυτόν τον δείκτη.':'No committee objectives are linked to this indicator.'}</div>}
   </section>}
  </div>
 </EntityRecordShell></Page>
}
