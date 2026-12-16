import './analysisScreens.css'
// Presentational pieces of the Analysis page: filters, KPI strip, charts,
// the microbiology line list and cluster alerts.
import { ExportMenu } from '../../design-system/ExportMenu'
import { useState,type ChangeEventHandler,type ReactNode } from 'react'
import { ShieldAlert } from 'lucide-react'

import { RegistryTable } from '../../design-system/RegistryTable'
import { ModeSwitch } from '../../design-system/ModeSwitch'
import { downloadCsv } from '../../core/export/csvExport'
import { BarList,ChartCard,DonutChart,MatrixTable,Scoreboard,TrendChart,numericRows } from './AnalysisCharts'
import { siteLabel,fmtDate,numberValue,continuousMonths,chartLanguage,type MetricRow } from './analysisPageModel'
import { signalDemoScenario } from '../demo/demoScenarioSignals'
import { FINDING_CATEGORIES,categoryCounts,findingCategory,isIdentified,organismLabel,resistanceLabel,specimenLabel } from './microbiologyLabels'
import { isSurveillanceOrganism } from './surveillanceOrganisms'
import type { Translate } from '../../types/featureTypes'
import type { DomainMetrics } from './analysisTypes'

// A chart of a section (buildSectionModel): type, title and its rows, points or cells.
export type SectionChart=DomainMetrics

export function AnalysisSelect({label,value,onChange,children}: {label: ReactNode; value: string; onChange: ChangeEventHandler<HTMLSelectElement>; children?: ReactNode}){return <label className="analysis-filter-field"><span>{label}</span><select value={value} onChange={onChange}>{children}</select></label>}
// KPI tile: [label, value, hint, tone] — tone is good / warning / danger.
const KPI_TONES=new Set(['good','warning','danger'])
// The section's figures as one line of text («28 επεισόδια · 19 ΛΣΦΥ · …»), no cards: the value, its label and, in its
// tone, whether it is off target. The period reads in the page's subtitle.
export function KpiStrip({rows,compareRows,tx,compareLabel}: {rows: MetricRow[]; compareRows?: MetricRow[]|null; tx?: Translate; period?: string; compareLabel?: string}){return <FiguresLine rows={rows} compareRows={compareRows} tx={tx} compareLabel={compareLabel}/>}
// Each figure as a small card (ιδιοκτήτης 16/11/2026): the value in its tone, its label, then the other period's value and
// the difference («2025: 70,1% · +2,7 μον.») or, for today's counts ('now'), «σήμερα» and no comparison; the hint below.
// A number in the page's language: «10,4» and «1.159» in Greek, «10.4» and «1,159» in English.
const shown=(value: unknown,tx?: Translate)=>(typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat(tx&&tx('el','en')==='en'?'en-GB':'el-GR',{maximumFractionDigits:2}).format(value):value)
function versusText(value: unknown,other: unknown,tx: Translate|undefined,label: string){if(other==null||other==='—'||value==null||value==='—')return null;const diff=Math.round((numberValue(value)-numberValue(other))*10)/10;if(!Number.isFinite(diff))return null;const percent=String(value).includes('%'),sign=diff>0?'+':diff<0?'−':'',size=String(Math.abs(diff)).replace('.',tx&&tx('el','en')==='en'?'.':',');const change=diff===0?'0':`${sign}${size}${percent?(tx?tx(' μον.',' pts'):' μον.'):''}`;const was=shown(other,tx);return label?`${label}: ${was} · ${change}`:tx?tx(`έναντι ${was} · ${change}`,`vs ${was} · ${change}`):`${other}`}
export function FiguresLine({rows:allRows,compareRows,tx,compareLabel=''}: {rows: MetricRow[]; compareRows?: MetricRow[]|null; tx?: Translate; compareLabel?: string}){const rows=allRows.filter(row=>row[1]!=null&&row[1]!==''&&row[1]!=='—');const other=compareRows?.length?new Map(compareRows.map(row=>[row[0],row[1]])):null;return <div className="analysis-figures" role="list">{rows.map(([label,value,hint,tone,kind])=>{const now=kind==='now';const versus=other&&!now?versusText(value,other.get(label),tx,compareLabel):null;return <div role="listitem" key={label} className={`analysis-figure${KPI_TONES.has(tone)?` analysis-figure-${tone}`:''}`}><b>{value==null||value===''?'—':shown(value,tx) as ReactNode}</b><span title={String(label)}>{label}</span>{versus&&<small className="analysis-figure-versus">{versus}</small>}{now&&other&&<small className="analysis-figure-versus">{tx?tx('σήμερα · χωρίς σύγκριση','today · not compared'):''}</small>}{hint&&hint!=='—'&&<small className="analysis-figure-hint" title={String(hint)}>{String(hint)}</small>}</div>})}</div>}
// A cross-tabulation or trend the data source does not provide is left out.
// A donut with a single slice (one outcome, one status: «1 · 100%») says nothing a figure does not: left out.
const donutSays=(chart: SectionChart)=>(chart.rows||[]).filter((row: MetricRow)=>Number(row?.[1])>0).length>1
// A half-width card left alone in its row (before a wide one, or last) takes the whole width.
function withLoneCardsWide(charts: SectionChart[]){const out=charts.map(chart=>({...chart}));let open: SectionChart|null=null;for(const chart of out){const wide=chart.wide||chart.type==='note';if(wide){if(open)open.wide=true;open=null}else open=open?null:chart}if(open)open.wide=true;return out}
// Organisms: only those the surveillance names (WHO priority pathogens, national surveillance), on the rows or the columns.
const surveillanceCells=(chart: SectionChart)=>chart.organisms==='rows'?(chart.cells||[]).filter(([row]: MetricRow)=>isSurveillanceOrganism(row)):chart.organisms==='columns'?(chart.cells||[]).filter(([,column]: MetricRow)=>isSurveillanceOrganism(column)):chart.cells
// A chart with something to show; the empty ones go to one line at the end (owner, 7/11/2026: nothing empty in between).
const hasData=(chart: SectionChart)=>chart.type==='note'||(chart.type==='trend'?(chart.points||[]).filter(([,v]: MetricRow)=>Number(v)>0).length>0&&(chart.points||[]).length>1:chart.type==='matrix'?(chart.cells||[]).some(([,,n]: MetricRow)=>Number(n)>0):chart.type==='scoreboard'?(chart.rows||[]).length>0:numericRows(chart.rows).some(([,v])=>v>0))
// Nothing calculated in a section: no figure with a value and no chart with data (the owner's reports hide an empty group, 10/12/2026).
export const sectionIsEmpty=(rows: MetricRow[],charts?: SectionChart[]|null)=>!rows.some(row=>row[1]!=null&&row[1]!==''&&row[1]!=='—')&&!(charts||[]).some(chart=>chart.type!=='note'&&hasData(chart))
export function SectionCharts({charts,en,compareCharts=null,compareLabel=''}: {charts: SectionChart[]; en: boolean; compareCharts?: SectionChart[]|null; compareLabel?: string}){const visible=charts.filter(chart=>chart.type==='matrix'?Array.isArray(chart.cells):chart.type==='trend'?Array.isArray(chart.points):chart.type==='donut'?donutSays(chart):true).map(chart=>chart.organisms?{...chart,cells:surveillanceCells(chart)}:chart);const shown=visible.filter(hasData),empty=visible.filter(chart=>!hasData(chart));const otherPoints=(title: string)=>(compareCharts||[]).find(chart=>chart&&chart.type==='trend'&&chart.title===title)?.points||null
const otherRows=(title: string)=>(compareCharts||[]).find(chart=>chart&&(chart.type==='rate'||chart.type==='bars')&&chart.title===title)?.rows||null;return <><div className="analysis-chart-grid">{withLoneCardsWide(shown).map(chart=>chart.type==='note'?<p key={chart.text} className="analysis-section-note">{chart.text}</p>:<ChartCard key={chart.title} wide={chart.wide} title={chart.title} subtitle={chart.subtitle}>{chart.type==='trend'?<TrendChart points={chart.sparse?chart.points:continuousMonths(chart.points)} en={en} label={chart.title} few={chart.few} percent={chart.percent} compare={otherPoints(chart.title)&&(chart.sparse?otherPoints(chart.title):continuousMonths(otherPoints(chart.title)))} compareLabel={compareLabel}/>:chart.type==='donut'?<DonutChart rows={chart.rows} en={en} centerLabel={chart.center} colors={chart.colors}/>:chart.type==='rate'?<BarList rows={chart.rows} en={en} scale={chart.relative?undefined:100} suffix="%" max={12} compare={otherRows(chart.title)} compareLabel={compareLabel}/>:chart.type==='matrix'?<MatrixTable cells={chart.cells} rowLabel={chart.rowLabel} en={en} columnOrder={chart.columnOrder}/>:chart.type==='scoreboard'?<Scoreboard rows={chart.rows} columns={chart.columns} rowLabel={chart.rowLabel} en={en}/>:<BarList rows={chart.rows} en={en} max={12} compare={otherRows(chart.title)} compareLabel={compareLabel}/>}</ChartCard>)}</div>{empty.length>0&&<p className="analysis-empty-charts"><b>{en?'Not calculated yet':'Ο υπολογισμός δεν έχει ξεκινήσει ακόμη'}:</b> {empty.find(chart=>chart.emptyText)?.emptyText||empty.map(chart=>chart.title).join(' · ')}</p>}</>}
export function MetricBars({rows,tx}: {rows: MetricRow[]; tx: Translate}){return <BarList rows={rows} en={chartLanguage(tx)} max={12}/>}
export function MicrobiologyDistribution({details,tx}: {details: DomainMetrics|null|undefined; tx: Translate}){const en=chartLanguage(tx);return <div className="analysis-chart-grid"><ChartCard wide title={tx('Τάση θετικών αποτελεσμάτων','Positive-results trend')} subtitle={tx('Θετικά μικροβιολογικά αποτελέσματα ανά μήνα · περάστε το ποντίκι για τιμές.','Positive microbiology results by month · hover for values.')}><TrendChart points={details?.monthly||[]} en={en} label={tx('Τάση θετικών αποτελεσμάτων','Positive-results trend')}/></ChartCard></div>}
// The detailed line list every other microbiology chart on this page only
// summarizes: one row per distinct (organism, resistance, department,
// exact specimen-library type, technical category) combination actually seen.
// The library specimen is what users see; the technical category remains only
// for clinical/environment/staff filtering and indicator compatibility.
export function NationalRowsTable({rows,tx,emptyText}: {rows: MetricRow[]|null|undefined; tx: Translate; emptyText?: string}){
  const columns=[
    {key:'organism',label:tx('Μικροοργανισμός','Organism')},
    {key:'resistance',label:tx('Ανθεκτικότητα','Resistance')},
    {key:'department',label:tx('Τμήμα','Department')},
    {key:'source',label:tx('Είδος δείγματος','Specimen type')},
    {key:'category',label:tx('Κατηγορία δείγματος','Specimen category')},
    {key:'count',label:tx('Πλήθος','Count')},
    {key:'lastDate',label:tx('Τελευταία καταγραφή','Last recorded')},
  ]
  return <RegistryTable columns={columns} rows={rows||[]} rowKey={(row,index)=>row.join('|')||index} emptyTitle={emptyText} renderRow={([organism,resistanceClass,department,source,count,lastDate,sampleType])=><>
    <td>{organismLabel(organism,tx)}</td>
    <td>{resistanceClass&&resistanceClass!=='—'?<span className="status-badge danger">{resistanceClass}</span>:resistanceLabel(resistanceClass,organism,tx)}</td>
    <td>{department}</td>
    <td>{specimenLabel(source,tx)}</td>
    <td>{siteLabel(sampleType,tx)}</td>
    <td>{count}</td>
    <td>{fmtDate(lastDate)}</td>
  </>}/>
}
export function exportNationalRowsCsv(rows: MetricRow[]|null|undefined,tx: Translate,filename: string){
  const headers=[tx('Μικροοργανισμός','Organism'),tx('Ανθεκτικότητα','Resistance'),tx('Τμήμα','Department'),tx('Είδος δείγματος','Specimen type'),tx('Κατηγορία δείγματος','Specimen category'),tx('Πλήθος','Count'),tx('Τελευταία καταγραφή','Last recorded')]
  const csvRows=(rows||[]).map(([organism,resistanceClass,department,source,count,lastDate,sampleType])=>[organismLabel(organism,tx),resistanceLabel(resistanceClass,organism,tx),department,specimenLabel(source,tx),siteLabel(sampleType,tx),count,fmtDate(lastDate)])
  downloadCsv(`${filename}.csv`,headers,csvRows)
  signalDemoScenario('analysis_export')
}
export function ExportCsvButton({rows,tx,filename}: {rows: MetricRow[]|null|undefined; tx: Translate; filename: string}){return <ExportMenu compact disabled={!rows?.length} onExcel={()=>exportNationalRowsCsv(rows,tx,filename)}/>}
// Outbreak/cluster early-warning signal (platform review roadmap, P2):
// same organism, same department, within a rolling window — reuses the
// analysis-signal-card/analysis-signal-grid styling the load-error card
// already established for this page, so a cluster reads as an alert
// rather than another neutral chart.
export function ClusterAlerts({clusters,tx}: {clusters?: DomainMetrics[]|null; tx: Translate}){
  if(!clusters?.length)return null
  return <article className="analysis-signal-card"><header><div><ShieldAlert size={18}/><div><strong>{tx('Πιθανές συρροές λοιμώξεων','Possible infection clusters')}</strong><span>{tx('Ίδιος μικροοργανισμός στο ίδιο τμήμα μέσα σε στενό χρονικό διάστημα — ενδεικτικό σήμα επιτήρησης, δεν αποτελεί επιβεβαιωμένη επιδημική έξαρση.','Same organism in the same department within a short time span — a surveillance signal, not a confirmed outbreak.')}</span></div></div></header><div className="analysis-signal-grid">{clusters.slice(0,6).map((cluster,index)=><div key={index} className={cluster.resistanceLabels?.length?'critical':'warning'}><strong>{cluster.organism}</strong><span>{cluster.department} · {cluster.count} {tx('ασθενείς σε','patients in')} {cluster.windowDays} {tx('ημέρες','days')}{cluster.resistanceLabels?.length?` · ${cluster.resistanceLabels.join(', ')}`:''}</span><small>{fmtDate(cluster.firstDate)} → {fmtDate(cluster.lastDate)}</small></div>)}</div></article>
}
// The resistance of the European surveillance (EARS-Net): each organism against its reference antibiotic, from the
// indicator metrics (the same figures as «Δείκτες & στόχοι»). Under MIN_TESTED isolates the rate says nothing: «λίγα δεδομένα».
const AMR_PAIRS: [string, string, [string, string]][]=[
 ['klebsiella','Klebsiella pneumoniae',['καρβαπενέμες (μεροπενέμη)','carbapenems (meropenem)']],
 ['acinetobacter','Acinetobacter baumannii',['καρβαπενέμες (μεροπενέμη)','carbapenems (meropenem)']],
 ['pseudomonas','Pseudomonas aeruginosa',['καρβαπενέμες (μεροπενέμη)','carbapenems (meropenem)']],
 ['ecoli','Escherichia coli',['κεφαλοσπορίνες 3ης γενιάς (κεφτριαξόνη)','3rd-generation cephalosporins (ceftriaxone)']],
 ['saureus','Staphylococcus aureus',['οξακιλλίνη (MRSA)','oxacillin (MRSA)']],
 ['enterococcus','Enterococcus spp.',['βανκομυκίνη (VRE)','vancomycin (VRE)']],
]
export function amrPairRows(metrics: Record<string, unknown>|null|undefined){
 return AMR_PAIRS.map(([key,organism,drug])=>{const tested=Number(metrics?.[`amr_tested_${key}`])||0,resistant=Number(metrics?.[`amr_resistant_${key}`])||0;return {key,organism,drug,tested,resistant,rate:tested?Math.round(resistant/tested*1000)/10:null,few:tested>0&&tested<MIN_TESTED}})
}
function AmrPairs({metrics,compareMetrics,compareLabel,tx}: {metrics?: Record<string, unknown>|null; compareMetrics?: Record<string, unknown>|null; compareLabel: string; tx: Translate}){
 if(!metrics)return null
 const en=tx('el','en')==='en',pct=(value: number)=>`${new Intl.NumberFormat(en?'en-GB':'el-GR',{maximumFractionDigits:1}).format(value)}%`
 const before=compareMetrics?new Map(amrPairRows(compareMetrics).map(row=>[row.key,row])):null
 const rows=amrPairRows(metrics)
 const columns=[{key:'organism',label:tx('Μικροοργανισμός','Organism')},{key:'drug',label:tx('Αντοχή σε','Resistance to')},{key:'rate',label:tx('Αντοχή','Resistance')},{key:'tested',label:tx('Ανθεκτικά / ελεγμένα','Resistant / tested')},...(before?[{key:'before',label:compareLabel||tx('Σύγκριση','Comparison')}]:[])]
 const empty=rows.every(row=>!row.tested)
 return <article className="analysis-chart-card analysis-wide-card"><header><div><strong>{tx('Αντοχή ανά μικρόβιο και φάρμακο','Resistance by organism and antibiotic')}</strong><span>{tx('Οι δείκτες της ευρωπαϊκής επιτήρησης: ανθεκτικά προς ελεγμένα στελέχη στο αντιβιόγραμμα.','The European surveillance indicators: resistant over tested isolates in the susceptibility tests.')}</span></div></header>{empty?<p className="analysis-chart-note">{tx('Δεν υπάρχουν αντιβιογράμματα στην περίοδο για αυτούς τους μικροοργανισμούς.','No susceptibility tests in the period for these organisms.')}</p>:<RegistryTable columns={columns} rows={rows} rowKey={row=>row.key} renderRow={row=>{const other=before?.get(row.key);return <>
  <td>{row.organism}</td>
  <td>{en?row.drug[1]:row.drug[0]}</td>
  <td>{row.rate==null?'—':row.few||row.rate<10?<strong>{pct(row.rate)}</strong>:<span className={`status-badge ${row.rate>=25?'danger':'warning'}`}>{pct(row.rate)}</span>}{row.few&&<small className="analysis-figure-hint"> · {tx('λίγα δεδομένα','few data')}</small>}</td>
  <td>{row.tested?`${row.resistant}/${row.tested}`:'—'}</td>
  {before&&<td>{other?.rate==null?'—':pct(other.rate)}</td>}
 </>}}/>}</article>
}
// The whole platform (no indicator metrics): resistance per organism over all tested antibiotics, as before.
function AmrByOrganism({amr,tx}: {amr?: MetricRow[]|null; tx: Translate}){
 const rows=(amr||[]).filter(([organism,tested])=>Number(tested)>=MIN_TESTED&&isSurveillanceOrganism(organism)).map(([organism,tested,resistant])=>[`${organism} (${resistant}/${tested})`,Math.round(Number(resistant)/Number(tested)*1000)/10])
 if(!rows.length)return null
 return <article className="analysis-chart-card analysis-wide-card"><header><div><strong>{tx('Αντοχή ανά μικροοργανισμό (%)','Resistance by organism (%)')}</strong><span>{tx('Ανθεκτικά προς ελεγμένα απομονώματα.','Resistant over tested isolates.')}</span></div></header><BarList rows={rows} en={chartLanguage(tx)} scale={100} suffix="%" max={12}/></article>
}
// Microbiology & AMR tab: cluster alerts, the positives trend and distributions,
// resistance per organism, and one line list that can narrow to MDR/XDR/PDR.
// Resistance by organism needs enough isolates: under this many tested, a percentage (2/2 = 100%) says nothing.
const MIN_TESTED=5
export function NationalSurveillance({details,clusters,amr=[],metrics,compareMetrics,compareLabel='',tx}: {details: DomainMetrics|null|undefined; clusters?: DomainMetrics[]|null; amr?: MetricRow[]|null; metrics?: Record<string, unknown>|null; compareMetrics?: Record<string, unknown>|null; compareLabel?: string; tx: Translate}){const [resistantOnly,setResistantOnly]=useState(false);const [showList,setShowList]=useState(false);const [category,setCategory]=useState('clinical');const nationalRows: MetricRow[]=details?.nationalRows||[];const counts=categoryCounts(nationalRows);const inCategory=(row: MetricRow)=>findingCategory(row[6])===category;const listRows=(resistantOnly?nationalRows.filter(([,resistanceClass])=>['MDR','XDR','PDR'].includes(resistanceClass)):nationalRows).filter(inCategory);const organismRows=nationalRows.filter(([organism,,,,,,site])=>isIdentified(organism)&&isSurveillanceOrganism(organism)&&findingCategory(site)==='clinical');const resistanceClasses=(details?.resistance||[]).filter(([,n]: MetricRow)=>Number(n)>0);return <><ClusterAlerts clusters={clusters} tx={tx}/><MicrobiologyDistribution details={details} tx={tx}/><div className="analysis-chart-grid">{resistanceClasses.length>1&&<article className="analysis-chart-card analysis-wide-card"><header><div><strong>{tx('Κατηγορίες αντοχής','Resistance classes')}</strong><span>{tx('Ανθεκτικά στελέχη ανά κατηγορία αντοχής στα θετικά αποτελέσματα.','Resistant isolates by resistance class among positive results.')}</span></div></header><DonutChart rows={resistanceClasses} en={chartLanguage(tx)} centerLabel={tx('στελέχη','isolates')}/></article>}</div>{metrics?<AmrPairs metrics={metrics} compareMetrics={compareMetrics} compareLabel={compareLabel} tx={tx}/>:<AmrByOrganism amr={amr} tx={tx}/>}<article className="analysis-chart-card analysis-wide-card"><header><div><strong>{tx('Μικροοργανισμοί ανά είδος δείγματος','Organisms by specimen type')}</strong><span>{tx('Θετικά ευρήματα κάθε ταυτοποιημένου μικροοργανισμού ανά πραγματικό είδος δείγματος της Βιβλιοθήκης.','Positive findings of each identified organism by the exact specimen type from the central library.')}</span></div></header><MatrixTable cells={organismRows.map(([organism,,,source,count])=>[organism,specimenLabel(source,tx),count])} rowLabel={tx('Μικροοργανισμός','Organism')} en={chartLanguage(tx)}/></article><article className="analysis-chart-card analysis-wide-card"><header><div><strong>{tx('Μικροοργανισμοί ανά τμήμα','Organisms by department')}</strong><span>{tx('Σε ποια τμήματα απομονώνεται κάθε μικροοργανισμός από κλινικά δείγματα (χωρίς περιβαλλοντικά, προσωπικό και ευρήματα χωρίς ταυτοποίηση).','Which departments each organism is isolated in from clinical specimens (excluding environmental, staff and unidentified findings).')}</span></div></header><MatrixTable cells={organismRows.map(([organism,,department,,count])=>[organism,department,count])} rowLabel={tx('Μικροοργανισμός','Organism')} en={chartLanguage(tx)}/></article><article className="analysis-chart-card analysis-wide-card"><header><div><strong>{tx('Ανθεκτικότητα ανά τμήμα','Resistance by department')}</strong><span>{tx('Κατηγορίες αντοχής των θετικών ευρημάτων κάθε τμήματος.','Resistance classes of each department\'s positive findings.')}</span></div></header><MatrixTable cells={nationalRows.filter(([,resistance])=>resistance&&resistance!=='—').map(([,resistance,department,,count])=>[department,resistance,count])} rowLabel={tx('Τμήμα','Department')} en={chartLanguage(tx)}/></article><article className="analysis-chart-card analysis-wide-card"><header><div><strong>{tx('Μικροοργανισμοί ανά τμήμα και είδος δείγματος','Organisms by department and specimen type')}</strong><span>{tx('Αναλυτική καταγραφή ανά μικροοργανισμό, τμήμα, είδος δείγματος και κατηγορία.','Detailed line list by organism, department, specimen type and category.')}</span></div><div className="row-actions"><label className="analysis-resistant-toggle"><input type="checkbox" checked={resistantOnly} onChange={e=>setResistantOnly(e.target.checked)}/>{tx('Μόνο MDR/XDR/PDR','MDR/XDR/PDR only')}</label><ExportCsvButton rows={listRows} tx={tx} filename={resistantOnly?tx('ανθεκτικά_ευρήματα_amr','amr_resistant_findings'):tx('μικροοργανισμοί_εθνική_επιτήρηση','organisms_national_surveillance')}/></div></header>{!showList?<button type="button" className="analysis-list-toggle" onClick={()=>setShowList(true)}>{tx(`Αναλυτική λίστα (${listRows.length})`,`Detailed list (${listRows.length})`)}</button>:<><ModeSwitch ariaLabel={tx('Είδος ευρημάτων','Kind of findings')} value={category} onChange={setCategory} options={FINDING_CATEGORIES.map(([value,el,en])=>({value,label:`${tx(el,en)} · ${counts[value].toLocaleString(tx("el-GR","en-GB"))}`}))}/><NationalRowsTable rows={listRows} tx={tx} emptyText={resistantOnly?tx('Δεν υπάρχουν ανθεκτικά ευρήματα για το ενεργό εύρος.','No resistant findings for the active scope.'):tx('Δεν υπάρχουν καταγραφές για το ενεργό εύρος.','No records for the active scope.')}/></>}</article></>}
export function DomainView({rows,micro,tab,tx,en}: {rows: MetricRow[]; micro: DomainMetrics|null|undefined; tab: string; tx: Translate; en: boolean}){
 const share=numericRows(rows).filter(([,value])=>value>0)
 const monthly=micro?.monthly||[]
 return <div className="analysis-chart-grid">
  {tab==='overview'&&monthly.length>1&&<ChartCard wide title={tx('Θετικές καλλιέργειες ανά μήνα','Positive cultures by month')} subtitle={tx('Επικυρωμένα θετικά αποτελέσματα του ενεργού εύρους · περάστε το ποντίκι πάνω από το γράφημα για τιμές.','Validated positive results in the active scope · hover the chart for values.')}><TrendChart points={monthly} en={en} label={tx('Θετικές καλλιέργειες ανά μήνα','Positive cultures by month')}/></ChartCard>}
  <ChartCard title={tx('Κατανομή τρέχουσας περιόδου','Current-period distribution')} subtitle={tx('Καταγραφές της επιλεγμένης ενότητας.','Records from the selected area.')}><BarList rows={rows} en={en}/></ChartCard>
  {share.length>1&&<ChartCard title={tx('Μερίδιο επί του συνόλου','Share of total')} subtitle={tx('Πώς μοιράζονται οι καταγραφές της ενότητας.','How the section’s records are split.')}><DonutChart rows={share} en={en} centerLabel={tx('σύνολο','total')}/></ChartCard>}
 </div>}
export function ScopeComparison({title,subtitle,currentRows,compareRows,currentLabel,compareLabel,tx}: {title: ReactNode; subtitle?: ReactNode; currentRows: MetricRow[]; compareRows?: MetricRow[]|null; currentLabel: ReactNode; compareLabel: ReactNode; tx: Translate}){if(!compareRows?.length)return null;const comparison=new Map(compareRows.map(row=>[row[0],row[1]]));return <article className="analysis-chart-card analysis-wide-card analysis-comparison-card"><header><div><strong>{title}</strong><span>{subtitle}</span></div></header><div className="analysis-comparison-table"><div className="head"><span>{tx('Δείκτης','Indicator')}</span><span>{currentLabel}</span><span>{compareLabel}</span><span>{tx('Διαφορά','Difference')}</span></div>{currentRows.map(([label,current])=>{const previous=comparison.get(label)??0;const diff=current==='—'||previous==='—'?'—':Math.round((numberValue(current)-numberValue(previous))*10)/10;return <div key={label}><span>{label}</span><span>{current}</span><span>{previous}</span><span>{typeof diff==='number'&&diff>0?'+':''}{diff}</span></div>})}</div></article>}