import './analysisScreens.css'
import { useEffect,useRef,useState,type ReactNode } from 'react'
import './AnalysisCharts.css'
import type { DomainMetrics } from './analysisTypes'

// A chart row: [label, value, detail?] (the value can be '—' or a '3/12' ratio).
export type ChartRow=readonly unknown[]
// A trend point: [month (yyyy-mm), value].
export type TrendPoint=readonly unknown[]
// A column of the Scoreboard.
export interface ScoreColumn { key: string; label: string; shade?: boolean; tone?: string; format?: (value: never)=>ReactNode }

// Validated categorical order (identity) and a single magnitude hue.
// Colour follows the entity's position in the data, never its rank on screen.
export const SERIES_COLORS=['#2a78d6','#eb6834','#1baf7a','#eda100','#e87ba4','#008300','#4a3aa7','#e34948']
const MAGNITUDE='#2a78d6'
const MONTHS: Record<string,string[]>={el:['Ιαν','Φεβ','Μαρ','Απρ','Μάι','Ιούν','Ιούλ','Αύγ','Σεπ','Οκτ','Νοε','Δεκ'],en:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']}

const toNumber=(value: unknown)=>{const n=Number(String(value??'').split('/')[0].replace(',','.'));return Number.isFinite(n)?n:0}
export function numericRows(rows: readonly ChartRow[]|null|undefined): [string,number][]{return ((rows||[]).filter(([,value])=>value!=='—'&&value!=null).map(([label,value])=>[String(label),toNumber(value)]) as [string,number][]).filter(([,value])=>value>=0)}
const fmt=(value: number,en: boolean)=>new Intl.NumberFormat(en?'en-GB':'el-GR').format(value)

function monthLabel(key: unknown,en: boolean){const [y,m]=String(key).split('-');const name=MONTHS[en?'en':'el'][Number(m)-1];return name?`${name} ${String(y).slice(2)}`:String(key)}

export function ChartCard({title,subtitle,wide=false,children}: {title?: ReactNode; subtitle?: ReactNode; wide?: boolean; children?: ReactNode}){
 return <article className={`analysis-chart-card analysis-viz-card ${wide?'analysis-wide-card':''}`}><header><div><strong>{title}</strong>{subtitle&&<span>{subtitle}</span>}</div></header>{children}</article>
}

function EmptyChart({en}: {en: boolean}){return <div className="analysis-chart-empty">{en?'Not calculated yet: no records in the selected scope.':'Ο υπολογισμός δεν έχει ξεκινήσει: δεν υπάρχουν ακόμη καταγραφές στο επιλεγμένο εύρος.'}</div>}

// Horizontal magnitude bars: one hue, value right-aligned, hover names the mark.
// scale fixes the axis (e.g. 100 for percentages); suffix is appended to values.
// Bars largest first (keepOrder keeps the given order); a row's third item is a detail beside the value («12/263»).
// With `compare` (the other period's rows): a thin line where each bar was then, and the difference beside the value.
export function BarList({rows,en,max:limit=8,scale,suffix='',keepOrder=false,compare=null,compareLabel=''}: {rows?: readonly ChartRow[]|null; en: boolean; max?: number; scale?: number; suffix?: string; keepOrder?: boolean; compare?: readonly ChartRow[]|null; compareLabel?: string}){
 const before=compare?new Map(numericRows(compare).map(([label,value])=>[label,value])):null
 const details=new Map((rows||[]).filter(row=>row?.[2]!=null).map(row=>[String(row[0]),row[2] as ReactNode]))
 const sorted=numericRows(rows),data=(keepOrder?sorted:[...sorted].sort((a,b)=>b[1]-a[1])).slice(0,limit)
 if(!data.length)return <EmptyChart en={en}/>
 // One scale for both periods: a comparison value larger than every bar of the period still reads where it was.
 const max=scale||Math.max(1,...data.map(([label,v])=>Math.max(v,before?.get(label)??0)))
 return <div className={`viz-bars${details.size?' has-detail':''}`} role="list">{data.map(([label,value])=><div className="viz-bar-row" role="listitem" key={label} title={`${label}: ${fmt(value,en)}${suffix}${details.has(label)?` · ${details.get(label)}`:''}`}>
  <span className="viz-bar-label">{label}</span>
  <span className="viz-bar-track"><i style={{width:`${Math.min(100,Math.max(value>0?2:0,value/max*100))}%`,background:MAGNITUDE}}/>{before?.has(label)&&<s className="viz-bar-before" title={`${compareLabel}: ${fmt(before.get(label) as number,en)}${suffix}`} style={{left:`${Math.min(100,(before.get(label) as number)/max*100)}%`}}/>}</span>
  <strong className="viz-bar-value">{fmt(value,en)}{suffix}{details.has(label)&&<small className="viz-bar-detail"> · {details.get(label)}</small>}{before?.has(label)&&<small className="viz-bar-change">{barChange(value-(before.get(label) as number),suffix,en)}</small>}</strong>
 </div>)}</div>
}

function barChange(diff: number,suffix: string,en: boolean){const rounded=Math.round(diff*10)/10;if(!rounded)return ' · 0';return ` · ${rounded>0?'+':'−'}${fmt(Math.abs(rounded),en)}${suffix==='%'?(en?' pts':' μον.'):''}`}

// Donut for part-to-whole: fixed categorical order, 2px surface gaps, legend
// with value and share; hovering a slice or legend row shows it in the centre.
export function DonutChart({rows,en,centerLabel,max:limit=6,colors}: {rows?: readonly ChartRow[]|null; en: boolean; centerLabel?: string; max?: number; colors?: Readonly<Record<string, string>>|null}){
 // A slice may carry its own colour (a death red); the others keep the series order.
 const colorOf=(label: string,index: number)=>colors?.[label]||SERIES_COLORS[index%SERIES_COLORS.length]
 const [active,setActive]=useState<number|null>(null)
 let data=numericRows(rows).filter(([,v])=>v>0)
 if(data.length>limit){const rest=data.slice(limit-1).reduce((s,[,v])=>s+v,0);data=[...data.slice(0,limit-1),[en?'Other':'Λοιπά',rest]]}
 const total=data.reduce((s,[,v])=>s+v,0)
 if(!total)return <EmptyChart en={en}/>
 const size=180,r=70,stroke=26,c=2*Math.PI*r,gap=data.length>1?2:0
 let offset=0
 const slices=data.map(([label,value],index)=>{const len=value/total*c;const slice={label,value,index,dash:Math.max(0,len-gap),offset};offset+=len;return slice})
 const shown=active==null?null:slices[active]
 return <div className="viz-donut">
  <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={centerLabel}>
   <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#eef2f5" strokeWidth={stroke}/>
   <g transform={`rotate(-90 ${size/2} ${size/2})`}>{slices.map(s=><circle key={s.label} cx={size/2} cy={size/2} r={r} fill="none" stroke={colorOf(s.label,s.index)} strokeWidth={active===s.index?stroke+6:stroke} strokeDasharray={`${s.dash} ${c-s.dash}`} strokeDashoffset={-s.offset} opacity={active==null||active===s.index?1:.35} onMouseEnter={()=>setActive(s.index)} onMouseLeave={()=>setActive(null)} style={{cursor:'pointer',transition:'opacity .12s, stroke-width .12s'}}><title>{`${s.label}: ${fmt(s.value,en)} (${Math.round(s.value/total*100)}%)`}</title></circle>)}</g>
   <text x="50%" y="47%" textAnchor="middle" className="viz-donut-value">{fmt(shown?shown.value:total,en)}</text>
   <text x="50%" y="59%" textAnchor="middle" className="viz-donut-caption">{shown?`${Math.round(shown.value/total*100)}%`:centerLabel}</text>
  </svg>
  <ul className="viz-legend">{slices.map(s=><li key={s.label} className={active===s.index?'is-active':''} onMouseEnter={()=>setActive(s.index)} onMouseLeave={()=>setActive(null)}>
   <i style={{background:colorOf(s.label,s.index)}}/><span>{s.label}</span><strong>{fmt(s.value,en)}</strong><em>{Math.round(s.value/total*100)}%</em>
  </li>)}</ul>
 </div>
}

// Monthly trend: 2px line over a soft area, >=8px markers, recessive grid,
// crosshair + tooltip on hover (the whole column is the hit target).
// few: the months (keys) whose value rests on too few observations — a grey point and «λίγες παρατηρήσεις» on hover.
// percent: a share of 100, so the axis runs 0–100 in even steps (not 0, 23, 46, 69, 92).
export function TrendChart({points,en,label,few=null,percent=false,compare=null,compareLabel=''}: {points?: readonly TrendPoint[]|null; en: boolean; label?: string; few?: readonly string[]|null; percent?: boolean; compare?: readonly TrendPoint[]|null; compareLabel?: string}){
 const fewKeys=new Set(few||[])
 const [hover,setHover]=useState<number|null>(null)
 const wrapRef=useRef<HTMLDivElement>(null),[width,setWidth]=useState(640)
 useEffect(()=>{const el=wrapRef.current;if(!el||typeof ResizeObserver==='undefined')return undefined;const ro=new ResizeObserver(([entry])=>{const next=Math.round(entry.contentRect.width);if(next>0)setWidth(next)});ro.observe(el);return()=>ro.disconnect()},[])
 const data: [string,number][]=(points||[]).map(([key,value])=>[key as string,toNumber(value)])
 if(data.length<2)return <EmptyChart en={en}/>
 const w=Math.max(320,width),h=220,pl=34,pr=26,pt=14,pb=28
 // compare: the other period's months, in order, beside these (owner, 7/11/2026: «φέτος / πέρσι» on one chart).
 const other: [string,number][]=(compare||[]).map(([key,value])=>[key as string,toNumber(value)] as [string,number]).slice(-data.length)
 const max=Math.max(1,...data.map(([,v])=>v),...other.map(([,v])=>v)),niceMax=percent?Math.max(100,Math.ceil(max/25)*25):Math.ceil(max/4)*4||4
 const x=(i: number)=>pl+i*(w-pl-pr)/(data.length-1),y=(v: number)=>pt+(1-v/niceMax)*(h-pt-pb)
 const line=data.map(([,v],i)=>`${i?'L':'M'}${x(i)},${y(v)}`).join(' ')
 // The month still running (the last point is this month): its segment dashed and «έως 2/11», so a few days do not read as a drop.
 const now=new Date(),thisMonth=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`
 const partial=String(data[data.length-1][0]).slice(0,7)===thisMonth
 const solid=data.slice(0,-1).map(([,v],i)=>`${i?'L':'M'}${x(i)},${y(v)}`).join(' ')
 const partialLabel=en?`to ${now.getDate()}/${now.getMonth()+1}`:`έως ${now.getDate()}/${now.getMonth()+1}`
 const area=`${line} L${x(data.length-1)},${y(0)} L${x(0)},${y(0)} Z`
 const ticks=[0,1,2,3,4].map(k=>niceMax*k/4)
 const step=(w-pl-pr)/(data.length-1)
 const labelEvery=Math.max(1,Math.ceil(data.length/Math.max(2,Math.floor(w/70))))
 return <div className="viz-trend" ref={wrapRef}>
  <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} onMouseLeave={()=>setHover(null)}>
   <defs><linearGradient id="vizTrendFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={MAGNITUDE} stopOpacity=".22"/><stop offset="100%" stopColor={MAGNITUDE} stopOpacity="0"/></linearGradient></defs>
   {ticks.map(t=><g key={t}><line x1={pl} x2={w-pr} y1={y(t)} y2={y(t)} className="viz-grid"/><text x={pl-8} y={y(t)+4} textAnchor="end" className="viz-axis">{fmt(t,en)}</text></g>)}
   {data.map(([key],i)=>i%labelEvery===0&&<text key={key} x={x(i)} y={h-8} textAnchor={i===data.length-1?'end':i===0?'start':'middle'} className="viz-axis">{monthLabel(key,en)}</text>)}
   <path d={area} fill="url(#vizTrendFill)"/>
   {other.length>1&&<path className="viz-compare-line" d={other.map(([,v],i)=>`${i?'L':'M'}${x(i+data.length-other.length)},${y(v)}`).join(' ')} fill="none"/>}
   <path d={partial?solid:line} fill="none" stroke={MAGNITUDE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
   {partial&&<path d={`M${x(data.length-2)},${y(data[data.length-2][1])} L${x(data.length-1)},${y(data[data.length-1][1])}`} fill="none" stroke={MAGNITUDE} strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round"/>}
   {partial&&<text x={x(data.length-1)} y={Math.max(pt+10,y(data[data.length-1][1])-10)} textAnchor="end" className="viz-axis">{partialLabel}</text>}
   {hover!=null&&<line x1={x(hover)} x2={x(hover)} y1={pt} y2={h-pb} className="viz-crosshair"/>}
   {data.map(([key,v],i)=><circle key={i} cx={x(i)} cy={y(v)} r={hover===i?6:4} fill="#fff" stroke={fewKeys.has(key)?'#9aa8b5':MAGNITUDE} strokeWidth="2" strokeDasharray={fewKeys.has(key)?'2 2':undefined}/>)}
   {data.map(([key],i)=><rect key={`hit-${key}`} x={x(i)-step/2} y={pt} width={step} height={h-pt-pb} fill="transparent" onMouseEnter={()=>setHover(i)}/>)}
  </svg>
  {other.length>1&&<p className="viz-compare-legend"><span className="is-now">{en?'This period':'Φέτος'}</span><span className="is-other">{compareLabel||(en?'Comparison':'Σύγκριση')}</span></p>}
  {hover!=null&&<div className="viz-tooltip" style={{left:`${x(hover)/w*100}%`}}><span>{monthLabel(data[hover][0],en)}</span><strong>{fmt(data[hover][1],en)}</strong>{other.length>1&&other[hover-(data.length-other.length)]&&<small>{compareLabel||(en?'Comparison':'Σύγκριση')}: {fmt(other[hover-(data.length-other.length)][1],en)}</small>}{fewKeys.has(data[hover][0])&&<small>{en?'few observations':'λίγες παρατηρήσεις'}</small>}</div>}
 </div>
}

// Cross-tabulation: rows × columns of counts ([rowKey, columnKey, count]),
// most frequent rows and columns first, each cell shaded by its share of the
// largest one, with totals. `percent` shows each row's cells as % of its total.
// columnOrder: columns in a fixed order (severity low → critical) instead of by their totals.
export function MatrixTable({cells=[],rowLabel,en,maxRows=12,maxColumns=8,totalLabel,columnOrder=null,shown=6}: {cells?: readonly ChartRow[]; rowLabel?: string; en: boolean; maxRows?: number; maxColumns?: number; totalLabel?: string; columnOrder?: readonly string[]|null; shown?: number}){
  const [all,setAll]=useState(false)
  const rowTotals=new Map<string,number>(),columnTotals=new Map<string,number>(),values=new Map<string,number>()
  for(const [row,column,count] of cells as [string,string,unknown][]){const n=Number(count)||0;if(!n||row==null||column==null)continue;rowTotals.set(row,(rowTotals.get(row)||0)+n);columnTotals.set(column,(columnTotals.get(column)||0)+n);values.set(`${row}\u0000${column}`,(values.get(`${row}\u0000${column}`)||0)+n)}
  if(!rowTotals.size)return <div className="analysis-chart-empty">{en?'Not calculated yet: no records in the period.':'Ο υπολογισμός δεν έχει ξεκινήσει: δεν υπάρχουν ακόμη καταγραφές στην περίοδο.'}</div>
  const rows=[...rowTotals].sort((a,b)=>b[1]-a[1]).slice(0,maxRows).map(([key])=>key)
  // The first rows on screen (owner, 7/11/2026: no long half-empty tables); the rest on «+N more», and always on paper.
  const hidden=all?0:Math.max(0,rows.length-shown)
  const rank=(key: string)=>{const at=columnOrder?columnOrder.indexOf(key):-1;return at<0?Infinity:at}
  const columns=[...columnTotals].sort((a,b)=>(rank(a[0])-rank(b[0]))||(b[1]-a[1])).slice(0,maxColumns).map(([key])=>key)
  const peak=Math.max(...[...values.values()])
  const total=en?'Total':'Σύνολο'
  return <div className="analysis-matrix-wrap"><table className="analysis-matrix"><thead><tr><th scope="col">{rowLabel}</th>{columns.map(column=><th key={column} scope="col">{column}</th>)}<th scope="col">{totalLabel||total}</th></tr></thead>
    <tbody>{rows.map((row,index)=><tr key={row} className={hidden&&index>=shown?'analysis-matrix-extra':undefined}><th scope="row">{row}</th>{columns.map(column=>{const n=values.get(`${row}\u0000${column}`)||0;return <td key={column} className={n?'':'is-zero'} style={n?{'--cell-heat':(0.08+0.34*n/peak).toFixed(2)}:undefined}>{n||'·'}</td>})}<td className="analysis-matrix-total">{rowTotals.get(row)}</td></tr>)}</tbody>
    <tfoot><tr><th scope="row">{total}</th>{columns.map(column=><td key={column}>{columnTotals.get(column)}</td>)}<td className="analysis-matrix-total">{[...rowTotals.values()].reduce((sum,n)=>sum+n,0)}</td></tr></tfoot></table>{hidden>0&&<button type="button" className="analysis-matrix-more" data-pdf-ignore="" onClick={()=>setAll(true)}>{en?`Show all (${hidden} more)`:`Εμφάνιση όλων (${hidden} ακόμα)`}</button>}</div>
}

// One row per department (or hospital, `rowLabel`) with the headline figures
// of every area, so units can be compared side by side; cells are shaded
// within their column.
export function Scoreboard({rows=[],columns:allColumns=[],rowLabel,en}: {rows?: DomainMetrics[]; columns?: ScoreColumn[]; rowLabel?: string; en: boolean}){
  if(!rows.length)return <div className="analysis-chart-empty">{en?'Not calculated yet: no records in the period.':'Ο υπολογισμός δεν έχει ξεκινήσει: δεν υπάρχουν ακόμη καταγραφές στην περίοδο.'}</div>
  const columns=allColumns.filter(column=>rows.some(row=>row[column.key]!=null&&row[column.key]!==''&&!Number.isNaN(Number(row[column.key]))))
  const peaks=columns.map(column=>Math.max(0,...rows.map(row=>Number(row[column.key])||0)))
  return <div className="analysis-matrix-wrap"><table className="analysis-matrix analysis-scoreboard"><thead><tr><th scope="col">{rowLabel||(en?'Department':'Τμήμα')}</th>{columns.map(column=><th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
    <tbody>{rows.map(row=><tr key={row.key||row.name}><th scope="row">{row.name}</th>{columns.map((column,index)=>{const value=row[column.key];const n=Number(value);const shade=column.shade!==false&&Number.isFinite(n)&&peaks[index]>0&&n>0;return <td key={column.key} className={`${column.tone?`tone-${column.tone}`:''}${value==null?' is-zero':''}`} style={shade?{'--cell-heat':(0.06+0.3*n/peaks[index]).toFixed(2)}:undefined}>{value==null?'—':column.format?column.format(value as never):value}</td>})}</tr>)}</tbody></table></div>
}
