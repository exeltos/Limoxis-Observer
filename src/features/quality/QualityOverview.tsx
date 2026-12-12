import type { Dispatch, SetStateAction } from 'react'
import { useMemo,useState } from 'react'
import { BarChart3,ShieldCheck } from 'lucide-react'
import { auditReadiness } from './audits/auditModel'
import { formatDay } from '../../core/i18n/formatDay'
import { daysUntil } from './QualityGlance'
import { isOpenRecord } from './QualityLists'
import { stageLabel } from './QualityReportRegister'
import { IMPACTS,INCIDENT_CLASSES,REPORT_KINDS,harmLevel,incidentCategoryLabel,isLegacyRecordNumber,qualityCode,reportKindOf,vocabularyLabel } from './qualityVocabulary'
import './risk/riskAssessment.css'
import { CheckboxField } from '../../design-system/CheckboxField'
import { roleTitleText } from '../../core/i18n/roleTitles'
import type { AttentionItem, CategoryItem, OverviewBar, OverviewMonth, QualityDraft, QualityRecord, ReportRow } from './qualityTypes'
import type { ReactNode } from 'react'

// The first tab of the Quality Center, built like the risk assessment's
// «Analysis»: what needs a decision first, what falls due next, then the
// reports of the last twelve months by month, category, department and harm.

const SOON_DAYS=30
// Older than this (or brought over from FileMaker), a pending item leaves «Needs a decision now» for one «Old pending items» line (owner, 02/12/2026).
const OLD_DAYS=180
const OLD_KEY='old'
const FIRST=8
const L=(en: boolean,el: string,enText: string)=>en?enText:el
const titleOf=(row: QualityDraft | ReportRow,en: boolean)=>(en?row.titleEn:row.title)||row.title||''
const departmentOf=(row: QualityDraft | ReportRow,en: boolean)=>(en?row.departmentEn:row.department)||row.department||''

// A short coloured figure in front of a list line: days late, days left, age.
function Chip({value,unit,tone='neutral',title}: { value?: ReactNode, unit?: ReactNode, tone?: string, title?: string }){
 return <span className={`quality-chip is-${tone}`} title={title}><strong>{value}</strong>{unit&&<small>{unit}</small>}</span>
}

function AttentionList({items,empty,onOpen}: { items: AttentionItem[], empty: string, onOpen: (item: AttentionItem) => void }){
 if(!items.length)return <p className="risk-empty-note">{empty}</p>
 return <ol className="risk-list quality-attention-list">{items.map((item: AttentionItem)=><li key={item.key}><button type="button" onClick={()=>onOpen(item)}>
  <Chip {...item.chip}/><span><strong>{[item.code,item.title].filter(Boolean).join(' · ')}</strong><small>{item.meta.filter(Boolean).join(' · ')}</small></span>
 </button></li>)}</ol>
}

function Panel({title,caption,count,onAll,allLabel,children}: { title: string, caption: string, count: number, onAll?: () => void, allLabel?: string, children: ReactNode }){
 return <section className="risk-panel quality-panel">
  <header><h3>{title}{count>0&&<span className="quality-panel-count">{count}</span>}</h3>{caption&&<small>{caption}</small>}</header>
  {children}
  {onAll&&count>0&&<button type="button" className="quality-panel-all" onClick={onAll}>{allLabel}</button>}
 </section>
}

// Horizontal bars of a few groups, largest first; the value is written beside each bar.
// A row can be picked (filters the other charts) and can carry the change from the previous period.
function Delta({row,en}: { row: OverviewBar | OverviewMonth, en: boolean }){
 if(row.prev==null)return null
 const diff=row.value-row.prev
 return <small className={`quality-delta${diff>0?' is-up':diff<0?' is-down':''}`} title={L(en,`Προηγούμενη περίοδος: ${row.prev}`,`Previous period: ${row.prev}`)}>{diff>0?'▲ +':diff<0?'▼ −':'= '}{diff===0?0:Math.abs(diff)}</small>
}
// «Ομάδα · Κατηγορία» shows the category only (the group is the same for many rows and
// pushed the category out of sight); the full name is in the row's tooltip.
const shortLabel=(label: string)=>String(label||'').split(' · ').pop()
function BarList({rows,empty,en,onPick,picked}: { rows: OverviewBar[], empty: string, en: boolean, onPick?: Dispatch<SetStateAction<string | null>>, picked?: string | null }){
 const max=Math.max(1,...rows.map((row: OverviewBar)=>Math.max(row.value,row.prev||0)))
 if(!rows.length)return <p className="risk-empty-note">{empty}</p>
 return <ul className="quality-bars">{rows.map((row: OverviewBar)=>{
  const body=<>
   <span>{shortLabel(row.label)}</span><span className="quality-bar">{row.prev!=null&&<b style={{width:`${row.prev*100/max}%`}}/>}<i style={{width:`${row.value*100/max}%`}}/></span><strong>{row.value}</strong>{row.prev!=null?<Delta row={row} en={en}/>:<small>{row.share!=null?`${row.share}%`:''}</small>}
  </>
  return <li key={row.key} title={`${row.label}: ${row.value}`} className={picked===row.key?'is-picked':undefined}>
   {onPick?<button type="button" aria-pressed={picked===row.key} onClick={()=>onPick(picked===row.key?null:row.key)}>{body}</button>:body}
  </li>})}</ul>
}

// Monthly columns, the current month last; each column shows its count and can be picked.
function MonthColumns({months,en,picked,onPick}: { months: OverviewMonth[], en: boolean, picked: string[], onPick: (key: string) => void }){
 const max=Math.max(1,...months.map((month: OverviewMonth)=>Math.max(month.value,month.prev||0)))
 return <div className="quality-columns" style={{gridTemplateColumns:`repeat(${months.length},minmax(0,1fr))`}} role="group" aria-label={L(en,'Αναφορές ανά μήνα','Reports by month')}>
  {months.map((month: OverviewMonth)=><button type="button" key={month.key} className={`quality-column${picked.includes(month.key)?' is-picked':''}`} aria-pressed={picked.includes(month.key)} onClick={()=>onPick(month.key)}
   title={`${month.label}: ${month.value}${month.prev!=null?` · ${L(en,'πριν','before')}: ${month.prev}`:''}`}>
   <small>{month.value||''}</small><span>{month.prev!=null&&<b style={{height:`${month.prev*100/max}%`}}/>}<i style={{height:`${month.value*100/max}%`}}/></span><em>{month.short}</em>
  </button>)}
 </div>
}

const monthKey=(date: string)=>String(date||'').slice(0,7)
function lastMonths(count: number,locale: string){
 const now=new Date()
 return Array.from({length:count},(_,index)=>{
  const day=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-(count-1-index),1))
  return {key:day.toISOString().slice(0,7),short:day.toLocaleDateString(locale,{month:'short',timeZone:'UTC'}).replace('.',''),label:day.toLocaleDateString(locale,{month:'long',year:'numeric',timeZone:'UTC'})}
 })
}
function grouped(rows: ReportRow[],keyOf: (row: ReportRow) => string | undefined,labelOf: (key: string) => string,limit=6,prevRows?: ReportRow[]): OverviewBar[]{
 const count=(list: ReportRow[])=>{const counts=new Map<string, number>();list.forEach((row: ReportRow)=>{const key=keyOf(row);if(key)counts.set(key,(counts.get(key)||0)+1)});return counts}
 const counts=count(rows),before=prevRows&&count(prevRows)
 const total=rows.length
 return [...counts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,limit).map(([key,value])=>({key,label:labelOf(key),value,share:total?Math.round(value*100/total):null,prev:before?(before.get(key)||0):undefined}))
}
const shiftMonth=(key: string,by: number)=>{const [y,m]=key.split('-').map(Number);return new Date(Date.UTC(y,m-1+by,1)).toISOString().slice(0,7)}
const PERIODS=[3,6,12]

export function QualityOverview({reports,capas,audits,findings=[],language,categories,onOpen,onGo,onMeetings}: { reports: ReportRow[], objectives?: unknown[], capas: QualityRecord[], audits: QualityRecord[], findings?: QualityRecord[], language: string, categories: CategoryItem[], onOpen: (type: string, id: string) => void, onGo?: (target: string) => void, onMeetings: () => void }){
 const en=language==='en'
 const locale=en?'en-GB':'el-GR'
 const data=useMemo(()=>{
  const plural=(n: number,one: string,many: string,oneEn: string,manyEn: string)=>en?(n===1?oneEn:manyEn):(n===1?one:many)
  const openReports=reports.filter((row: ReportRow)=>!['closed','voided'].includes(row.stage as string))
  const openCapas=capas.filter(isOpenRecord)
  // Serious adverse events (sentinel) stay on top whatever their age.
  const sentinel=openReports.filter((row: ReportRow)=>row.sentinel).map((row: ReportRow)=>{const days=daysUntil(row.record.rcaDueDate);return {key:`s:${row.id}`,type:'incidents',id:row.id,rank:-1000+(days??0),age:0,code:row.code,title:titleOf(row,en),
   chip:days==null?{value:L(en,'Ανάλυση','RCA'),tone:'danger'}:days<0?{value:-days,unit:L(en,'ημέρες καθυστέρηση','days late'),tone:'danger',title:L(en,'Ανάλυση βασικής αιτίας εκπρόθεσμη','Root cause analysis overdue')}:{value:days,unit:L(en,'ημέρες για ανάλυση','days to RCA'),tone:'danger'},
   meta:[L(en,'Σοβαρό ανεπιθύμητο συμβάν','Serious adverse event'),departmentOf(row,en),stageLabel(row.stage,language)]}})
  const overdueCapas=openCapas.filter((row: QualityRecord)=>row.dueDate&&Number(daysUntil(row.dueDate))<0)
  const overdue=overdueCapas.map((row: QualityRecord)=>{const late=-Number(daysUntil(row.dueDate));return {key:`c:${row.id}`,type:'capas',id:row.id,rank:-late,age:isLegacyRecordNumber(row.sourceId)?Infinity:late,code:qualityCode(row,language),title:titleOf(row,en),chip:{value:late,unit:L(en,'ημέρες καθυστέρηση','days late'),tone:'danger'},meta:[L(en,'Εκπρόθεσμη διορθωτική ενέργεια','Overdue corrective action'),departmentOf(row,en),(row.owners?.length?row.owners:[row.owner]).filter(Boolean).map((name: string)=>roleTitleText(name,language)).join(', ')]}})
  const toAssess=openReports.filter((row: ReportRow)=>row.stage==='toAssess'&&!row.sentinel).map((row: ReportRow)=>{const age=Math.max(0,-(daysUntil(row.date)??0));return {key:`r:${row.id}`,type:'incidents',id:row.id,rank:1000-age,age:isLegacyRecordNumber(row.record.sourceId)?Infinity:age,code:row.code,title:titleOf(row,en),chip:{value:age,unit:plural(age,'ημέρα','ημέρες','day','days'),tone:age>7?'warning':'neutral',title:L(en,'Από την αναφορά','Since reported')},meta:[L(en,'Προς αξιολόγηση','To assess'),vocabularyLabel(REPORT_KINDS,row.kind,language),departmentOf(row,en)]}})
  // CAPAs whose effectiveness is to be checked: in verification, or due for the check and still pending.
  const late=(days: number | null)=>({value:-(days as number),unit:L(en,'ημέρες καθυστέρηση','days late'),tone:'danger'})
  const checks=capas.filter((row: QualityRecord)=>row.lifecycleStatus!=='voided'&&(row.effectivenessStatus||'pending')==='pending'&&(row.effectivenessDue?Number(daysUntil(row.effectivenessDue))<=SOON_DAYS:row.status==='verification'))
  const checkItem=(row: QualityRecord)=>{const days=daysUntil(row.effectivenessDue);return {key:`e:${row.id}`,type:'capas',id:row.id,days:days??0,kind:L(en,'Έλεγχος αποτελεσματικότητας','Effectiveness check'),code:qualityCode(row,language),title:titleOf(row,en),chip:days==null?{value:'✓?',tone:'warning'}:days<0?late(days):{value:days,unit:plural(days,'ημέρα','ημέρες','day','days'),tone:'warning'},meta:[row.status==='verification'?L(en,'Σε επαλήθευση','In verification'):L(en,'Έλεγχος έως','Check by')+' '+formatDay(row.effectivenessDue,language),departmentOf(row,en)]}}
  const isLate=(date: string | undefined)=>Boolean(date)&&Number(daysUntil(date))<0
  // A check already late goes to «Needs a decision now», once: not for an action already listed there as overdue.
  const lateChecks=checks.filter((row: QualityRecord)=>isLate(row.effectivenessDue)&&!overdueCapas.some((capa: QualityRecord)=>capa.id===row.id)).map((row: QualityRecord)=>{const item=checkItem(row),days=-item.days;return {...item,rank:-days,age:days,meta:[L(en,'Εκπρόθεσμος έλεγχος αποτελεσματικότητας','Overdue effectiveness check'),...item.meta.slice(1)]}})
  const openAudits=audits.filter((row: QualityRecord)=>!['completed','cancelled'].includes(row.status)&&row.lifecycleStatus!=='voided'&&row.plannedDate&&Number(daysUntil(row.plannedDate))<=SOON_DAYS)
  const auditItem=(row: QualityRecord)=>{const days=daysUntil(row.plannedDate) as number;return {key:`a:${row.id}`,type:'audits',id:row.id,days,kind:L(en,'Επιθεώρηση','Audit'),code:qualityCode(row,language),title:titleOf(row,en),chip:days<0?late(days):{value:days===0?L(en,'Σήμερα','Today'):days,unit:days===0?'':plural(days,'ημέρα','ημέρες','day','days'),tone:days<=7?'warning':'neutral'},meta:[formatDay(row.plannedDate,language),departmentOf(row,en),roleTitleText(row.leadAuditor,language)]}}
  const lateAudits=openAudits.filter((row: QualityRecord)=>isLate(row.plannedDate)).map((row: QualityRecord)=>{const item=auditItem(row),days=-item.days;return {...item,rank:-days,age:days,meta:[L(en,'Εκπρόθεσμη επιθεώρηση','Overdue audit'),...item.meta]}})
  const pending=[...sentinel,...overdue,...lateChecks,...lateAudits,...toAssess].sort((a,b)=>a.rank-b.rank)
  const decide=pending.filter(item=>item.age<=OLD_DAYS)
  const old=pending.filter(item=>item.age>OLD_DAYS)
  // Only what has not fallen due yet: what is late is in «Needs a decision now».
  const dueSoon=openCapas.filter((row: QualityRecord)=>{const days=daysUntil(row.dueDate);return days!=null&&days>=0&&days<=SOON_DAYS}).sort((a: QualityRecord,b: QualityRecord)=>String(a.dueDate).localeCompare(String(b.dueDate))).map((row: QualityRecord)=>{const days=daysUntil(row.dueDate) as number;return {key:`d:${row.id}`,type:'capas',id:row.id,days,kind:L(en,'Λήξη ενέργειας','Action due'),code:qualityCode(row,language),title:titleOf(row,en),chip:{value:days===0?L(en,'Σήμερα','Today'):days,unit:days===0?'':plural(days,'ημέρα','ημέρες','day','days'),tone:days<=7?'warning':'neutral'},meta:[formatDay(row.dueDate,language),departmentOf(row,en)]}})
  const effectiveness=checks.filter((row: QualityRecord)=>!isLate(row.effectivenessDue)).map(checkItem)
  const auditsDue=openAudits.filter((row: QualityRecord)=>!isLate(row.plannedDate)).sort((a: QualityRecord,b: QualityRecord)=>String(a.plannedDate).localeCompare(String(b.plannedDate))).map(auditItem)

  // Off-track objectives are not due in 30 days: the «Objectives not met» figure counts and opens them.
  const next=[...dueSoon,...effectiveness,...auditsDue].sort((a,b)=>(a.days??0)-(b.days??0)).map(item=>({...item,meta:[item.kind,...item.meta]}))
  const oldRow=old.length?{key:OLD_KEY,type:'',id:'',code:'',title:L(en,'Παλιές εκκρεμότητες','Old pending items'),chip:{value:old.length,tone:'neutral'},meta:[L(en,'Πάνω από 6 μήνες ή παλιές καταχωρίσεις','Over 6 months old or older records')]}:null
  return {decide,old,oldRow,next}
 },[reports,capas,audits,language,en])
 // One readiness number (the mean of the audited standards); the standards one by one are on the audits' «Summary».
 const readiness=useMemo(()=>{const rows=auditReadiness(audits,findings).rows.filter(row=>row.rate!=null);return rows.length?Math.round(rows.reduce((sum,row)=>sum+(row.rate as number),0)/rows.length):null},[audits,findings])

 // The reports by month and in groups: a period of 3, 6 or 12 months, optionally against the one before it.
 const [period,setPeriod]=useState(12)
 const [compare,setCompare]=useState(false)
 const [pickedMonths,setPickedMonths]=useState<string[]>([])
 const [category,setCategory]=useState<string | null>(null)
 const [department,setDepartment]=useState<string | null>(null)
 const pickMonth=(key: string)=>setPickedMonths(list=>list.includes(key)?list.filter(item=>item!==key):[...list,key])
 const changePeriod=(value: number)=>{setPeriod(value);setPickedMonths([])}
 const stats=useMemo(()=>{
  const all=lastMonths(period*2,locale)
  const months=all.slice(period),before=all.slice(0,period)
  const since=months[0].key,until=months[months.length-1].key
  const base=reports.filter((row: ReportRow)=>row.stage!=='voided')
  const catOf=(row: ReportRow)=>row.category,depOf=(row: ReportRow)=>departmentOf(row,en)
  const pass=(row: ReportRow,skip?: string)=>(skip==='category'||!category||catOf(row)===category)&&(skip==='department'||!department||depOf(row)===department)
  const inMonths=(row: ReportRow,keys: string[])=>keys.includes(monthKey(row.date))
  const chosen=pickedMonths.length?pickedMonths:months.map(month=>month.key)
  const chosenBefore=chosen.map(key=>shiftMonth(key,-period))
  const rows=(skip?: string)=>base.filter((row: ReportRow)=>inMonths(row,chosen)&&pass(row,skip))
  const prevRows=(skip?: string)=>compare?base.filter((row: ReportRow)=>inMonths(row,chosenBefore)&&pass(row,skip)):undefined
  const monthRows=base.filter((row: ReportRow)=>pass(row))
  const monthCount=(key: string)=>monthRows.filter((row: ReportRow)=>monthKey(row.date)===key).length
  const byMonth=months.map((month,index)=>({...month,value:monthCount(month.key),prev:compare?monthCount(before[index].key):undefined}))
  const current=rows()
  const patientOf=(list: ReportRow[])=>list?.filter((row: ReportRow)=>['clinical','nonClinical'].includes(reportKindOf(row.record)))
  // Only incidents whose outcome was recorded (the ΟΔΙΠΥ form does not ask for it).
  const patientIncidents=patientOf(current)?.filter((row: ReportRow)=>row.record.incidentClass)
  const outcomeOf=(row: ReportRow)=>row.record.incidentClass==='harmful'?harmLevel(row.record.impact):row.record.incidentClass||'nearMiss'
  const outcomeLabel=(key: string)=>INCIDENT_CLASSES.some(item=>item.value===key)?vocabularyLabel(INCIDENT_CLASSES,key,language):vocabularyLabel(IMPACTS,key,language)
  const ORDER=['nearMiss','noHarm','mild','moderate','severe','death']
  const total=current.length,totalBefore=compare?(prevRows() as ReportRow[]).length:null
  return {
   byMonth,total,totalBefore,since,until,
   byCategory:grouped(rows('category'),catOf,(key: string)=>incidentCategoryLabel(key,categories,language),6,prevRows('category')),
   byDepartment:grouped(rows('department'),depOf,(key: string)=>key,6,prevRows('department')),
   byKind:grouped(current,(row: ReportRow)=>row.kind,(key: string)=>vocabularyLabel(REPORT_KINDS,key,language),4,prevRows()),
   byOutcome:grouped(patientIncidents as ReportRow[],outcomeOf,outcomeLabel,ORDER.length,patientOf(prevRows() as ReportRow[])).sort((a,b)=>ORDER.indexOf(a.key)-ORDER.indexOf(b.key)),
   patient:patientIncidents.length,
   pickedLabels:chosen.length&&pickedMonths.length?months.filter(month=>pickedMonths.includes(month.key)).map(month=>month.label):[]
  }
 },[reports,period,compare,pickedMonths,category,department,language,en,locale,categories])
 const catLabel=category?incidentCategoryLabel(category,categories,language):null
 const hasFilter=pickedMonths.length>0||category||department
 const clearFilters=()=>{setPickedMonths([]);setCategory(null);setDepartment(null)}

 const [showOld,setShowOld]=useState(false)
 const [showAnalysis,setShowAnalysis]=useState(false)
 const open=(item: AttentionItem)=>item.key===OLD_KEY?setShowOld(!showOld):onOpen(item.type,item.id)
 const [allDecide,setAllDecide]=useState(false)
 const [allNext,setAllNext]=useState(false)
 const more=(count: number,shown: boolean,toggle: () => void)=>count>FIRST&&<button type="button" className="quality-panel-all" onClick={toggle}>{shown?L(en,'Λιγότερα','Less'):L(en,`Όλα (${count})`,`All (${count})`)}</button>
 return <div className="risk-analysis quality-overview quality-dash">
  <div className="risk-two-columns risk-analysis-decide">
   <Panel title={L(en,'Θέλει απόφαση τώρα','Needs a decision now')} caption={L(en,'Σοβαρά ανεπιθύμητα συμβάντα, εκπρόθεσμες ενέργειες και επιθεωρήσεις, αναφορές προς αξιολόγηση','Serious adverse events, overdue actions and audits, reports to assess')} count={data.decide.length}>
    <AttentionList items={[...(allDecide?data.decide:data.decide.slice(0,FIRST)),...(data.oldRow?[{...data.oldRow,meta:[...data.oldRow.meta,showOld?L(en,'πάτησε για απόκρυψη','click to hide'):L(en,'πάτησε για να ανοίξουν','click to show')]}]:[]),...(showOld?data.old:[])]} onOpen={open} empty={L(en,'Τίποτα δεν περιμένει απόφαση.','Nothing is waiting for a decision.')}/>
    {more(data.decide.length,allDecide,()=>setAllDecide(!allDecide))}
   </Panel>
   <Panel title={L(en,`Επόμενες ${SOON_DAYS} ημέρες`,`Next ${SOON_DAYS} days`)} caption={L(en,'Λήξεις ενεργειών, έλεγχοι αποτελεσματικότητας, επιθεωρήσεις','Actions due, effectiveness checks, audits')} count={data.next.length}>
    <AttentionList items={allNext?data.next:data.next.slice(0,FIRST)} onOpen={open} empty={L(en,'Τίποτα τις επόμενες ημέρες.','Nothing in the coming days.')}/>
    {more(data.next.length,allNext,()=>setAllNext(!allNext))}
   </Panel>
  </div>
  {/* The analysis is for the monthly report, not the day: it opens on demand. */}
  <div className="quality-dash-toggle">
   <button type="button" className="quality-panel-all" aria-expanded={showAnalysis} onClick={()=>setShowAnalysis(!showAnalysis)}><BarChart3 size={14} aria-hidden="true"/>{showAnalysis?L(en,'Απόκρυψη ανάλυσης','Hide the analysis'):L(en,'Ανάλυση αναφορών','Report analysis')}</button>
   {readiness!=null&&<button type="button" className={`quality-panel-all quality-readiness-figure is-${readiness>=90?'good':readiness>=75?'warning':'danger'}`} onClick={()=>onGo?.('readiness')}><ShieldCheck size={14} aria-hidden="true"/>{L(en,'Ετοιμότητα επιθεωρήσεων','Audit readiness')} <strong>{readiness}%</strong> →</button>}
   {onMeetings&&<button type="button" className="quality-panel-all" onClick={onMeetings}>{L(en,'Συνεδριάσεις & αποφάσεις','Meetings & decisions')} →</button>}
  </div>
  {showAnalysis&&<section className="risk-panel quality-panel quality-dash-analysis">
   <header className="quality-dash-head">
    <h3>{L(en,'Αναφορές','Reports')}</h3>
    <span className="quality-period-summary">{L(en,'Στην επιλογή','In the selection')}: <b>{stats.total}</b>{stats.totalBefore!=null&&<> {L(en,'έναντι','against')} <b>{stats.totalBefore}</b>{stats.totalBefore>0&&<> ({stats.total>=stats.totalBefore?'+':'−'}{Math.abs(Math.round((stats.total-stats.totalBefore)*100/stats.totalBefore))}%)</>}</>}</span>
    <div className="quality-period-bar">
     {hasFilter&&<span className="quality-active-filters">
      {stats.pickedLabels.length>0&&<button type="button" onClick={()=>setPickedMonths([])}>{stats.pickedLabels.join(', ')} ✕</button>}
      {catLabel&&<button type="button" onClick={()=>setCategory(null)}>{catLabel} ✕</button>}
      {department&&<button type="button" onClick={()=>setDepartment(null)}>{department} ✕</button>}
      <button type="button" className="is-clear" onClick={clearFilters}>{L(en,'Καθαρισμός','Clear')}</button>
     </span>}
     <CheckboxField className="quality-compare-toggle" checked={compare} onChange={setCompare} label={L(en,'Σύγκριση με την προηγούμενη περίοδο','Compare with the previous period')}/>
     <div className="quality-period-options" role="group" aria-label={L(en,'Περίοδος','Period')}>
      {PERIODS.map(value=><button key={value} type="button" aria-pressed={period===value} className={period===value?'is-active':undefined} onClick={()=>changePeriod(value)}>{L(en,`${value} μήνες`,`${value} months`)}</button>)}
     </div>
    </div>
   </header>
   <div className="quality-dash-grid">
    <div className="quality-dash-cell quality-dash-months"><h4>{L(en,'Ανά μήνα','By month')}<small>{compare?L(en,'αχνές στήλες: προηγούμενη περίοδος','faint columns: previous period'):L(en,'Πάτησε για φίλτρο','Click to filter')}</small></h4><MonthColumns months={stats.byMonth} en={en} picked={pickedMonths} onPick={pickMonth}/></div>
    <div className="quality-dash-cell"><h4>{L(en,'Ανά κατηγορία','By category')}</h4><BarList rows={stats.byCategory} en={en} picked={category} onPick={setCategory} empty={L(en,'Καμία αναφορά.','No reports.')}/></div>
    <div className="quality-dash-cell"><h4>{L(en,'Ανά τμήμα','By department')}<small>{L(en,'Τα 6 με τις περισσότερες','Top 6')}</small></h4><BarList rows={stats.byDepartment} en={en} picked={department} onPick={setDepartment} empty={L(en,'Καμία αναφορά.','No reports.')}/></div>
    <div className="quality-dash-cell"><h4>{L(en,'Είδος αναφοράς','Kind of report')}</h4><BarList rows={stats.byKind} en={en} empty={L(en,'Καμία αναφορά.','No reports.')}/></div>
    <div className="quality-dash-cell"><h4>{L(en,'Έκβαση για τον ασθενή','Outcome for the patient')}<small>{L(en,`${stats.patient} συμβάντα`,`${stats.patient} incidents`)}</small></h4><BarList rows={stats.byOutcome} en={en} empty={L(en,'Κανένα κλινικό ή μη κλινικό συμβάν.','No clinical or non-clinical incident.')}/></div>
   </div>
  </section>}
 </div>
}
