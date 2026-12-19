// Expiry tracking for medicines and supplies (controls with the
// 'medication_expiry' list template). Every completed entry adds the items it
// lists; an item stays on the department's list until someone marks it as
// removed or replaced. The control definition sets how many days before expiry
// an item starts to alert, and for how many days after expiry it keeps alerting.

import type { ControlExecution, ControlRecord, ControlResponseConfig, ExpiryCatalogueItem, StructuredRow } from './controlTypes'

// A control as the expiry lists read it: its settings and its departments' entries.
// The entries are read only for their date, status and rows.
type ExpiryEntry = Pick<ControlExecution, 'id'> & Partial<Pick<ControlExecution, 'at' | 'status' | 'structuredData'>>
type Rec<E extends ExpiryEntry = ExpiryEntry> = { responseConfig?: ControlResponseConfig | null, assignments?: Record<string, { history?: E[] }> } | null | undefined
// A row of an entry, or an item of the control's list.
type Row = StructuredRow | null | undefined
// An item on a department's expiry list (expiryItems): its row, the entry it
// came from (none for an item of the list), its state and whether it alerts.
export interface ExpiryItem<E extends ExpiryEntry = ControlExecution> { key: string, department: string, execution: E | null, index: number, row: StructuredRow, source: string, state: string, days: number | null, alert: boolean }
// A bell item for a control and department (expiryAlerts).
export interface ExpiryAlert { id: string, type: string, title: string, message: string, to: string, count: number }

export const DEFAULT_EXPIRY_BEFORE_DAYS=30
export const DEFAULT_EXPIRY_AFTER_DAYS=7
const DAY=86_400_000

export function isExpiryControl(record:Rec){
 const response:ControlResponseConfig=record?.responseConfig||{}
 return response.mode==='list'&&response.template==='medication_expiry'
}

export function expiryWindow(record:Rec){
 const response:ControlResponseConfig=record?.responseConfig||{}
 const days=(value:unknown,fallback:number)=>{const n=Number(value);return value!==''&&value!=null&&Number.isFinite(n)&&n>=0?Math.round(n):fallback}
 return {before:days(response.expiryBeforeDays,DEFAULT_EXPIRY_BEFORE_DAYS),after:days(response.expiryAfterDays,DEFAULT_EXPIRY_AFTER_DAYS)}
}

function startOfDay(value:Date|string|number){const d=new Date(value);d.setHours(0,0,0,0);return d}
function parseDay(value:unknown){
 const text=String(value||'').trim()
 const iso=text.match(/^(\d{4})-(\d{2})-(\d{2})/)
 if(iso)return new Date(Number(iso[1]),Number(iso[2])-1,Number(iso[3]))
 const local=text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
 if(local)return new Date(Number(local[3]),Number(local[2])-1,Number(local[1]))
 return null
}

// Days from today to the expiry date: negative once the item has expired.
export function daysToExpiry(expiry:unknown,now:Date|string|number=new Date()){
 const day=parseDay(expiry)
 return day?Math.round((day.getTime()-startOfDay(now).getTime())/DAY):null
}

// 'expired' | 'expiring' | 'ok' | 'unknown', plus whether it alerts today.
export function expiryState(expiry:unknown,{before,after}:{before:number,after:number},now:Date|string|number=new Date()){
 const days=daysToExpiry(expiry,now)
 if(days==null)return {state:'unknown',days:null,alert:false}
 if(days<0)return {state:'expired',days,alert:-days<=after}
 if(days<=before)return {state:'expiring',days,alert:true}
 return {state:'ok',days,alert:false}
}

const hasItem=(row:Row)=>String(row?.item||'').trim()&&String(row?.expiry||'').trim()
const itemKey=(row:Row)=>String(row?.item||'').trim().toLocaleLowerCase('el')

// What a listed item is: tablet, ampoule, vial, … (stored as the key).
export const ITEM_FORMS=[
 ['tablet','Ταμπλέτα','Tablet'],['capsule','Καψάκιο','Capsule'],['ampoule','Φύσιγγα','Ampoule'],['vial','Φιαλίδιο','Vial'],
 ['flacon','Φλακόν','Flacon'],['bottle','Φιάλη','Bottle'],['bag','Ασκός','Bag'],['tube','Σωληνάριο','Tube'],['piece','Τεμάχιο','Piece'],['pack','Συσκευασία','Pack'],['other','Άλλο','Other'],
]
// A form stored as a key (tablet) or as an itemForms library code (FORM-TABLET).
export const formKey=(value:unknown)=>String(value||'').replace(/^FORM-/,'').toLowerCase()
export function formLabel(form:unknown,language='el'){
 const match=ITEM_FORMS.find(([key])=>key===formKey(form))
 return match?(language==='en'?match[2]:match[1]):String(form||'')
}

// The items on each department's list, soonest expiry first. An item's latest
// entry replaces the earlier ones (a check re-records every item it covers); an
// item stays until someone marks it as removed or replaced. Listed items that no
// entry has recorded yet show with the expiry the list gives them.
// A department without a list records only what each check found (expired or
// short-dated items): those rows are findings of that day, listed check by check
// (state 'finding'). They are not stock on a list: they never count as expired or
// expiring, never alert, and the next check does not start from them.
export function expiryItems<E extends ExpiryEntry>(record:Rec<E>,departments:string[]|null|undefined,now:Date|string|number=new Date()){
 const window=expiryWindow(record)
 const items:ExpiryItem<E>[]=[]
 for(const department of departments||[]){
  const history:E[]=[...(record?.assignments?.[department]?.history||[])].sort((a,b)=>new Date(b.at||0).getTime()-new Date(a.at||0).getTime())
  if(recordsFindingsOnly(record,department)){
   for(const execution of history){
    if(execution.status==='cancelled')continue
    ;(execution.structuredData?.rows||[]).forEach((row:StructuredRow,index:number)=>{
     if(!String(row?.item||'').trim())return
     items.push({key:`${department}|${execution.id}|${index}`,department,execution,index,row,source:'finding',state:'finding',days:daysToExpiry(row.expiry,now),alert:false})
    })
   }
   continue
  }
  const recorded=new Set<string>()
  for(const execution of history){
   if(execution.status==='cancelled')continue
   const rows:StructuredRow[]=execution.structuredData?.rows||[]
   rows.forEach((row,index)=>{
    if(!hasItem(row)||row.removedAt||recorded.has(itemKey(row)))return
    items.push({key:`${department}|${execution.id}|${index}`,department,execution,index,row,source:'entry',...expiryState(row.expiry,window,now)})
   })
   for(const row of rows)if(itemKey(row))recorded.add(itemKey(row))
  }
  for(const entry of catalogueForDepartment(record,department)){
   if(recorded.has(itemKey(entry))||!hasItem(entry))continue
   items.push({key:`${department}|list|${entry.id}`,department,execution:null,index:-1,row:{item:entry.item,quantity:entry.quantity||'',form:entry.form||'',expiry:entry.expiry,note:entry.note||'',noteEn:entry.noteEn||'',lot:''},source:'list',...expiryState(entry.expiry,window,now)})
  }
 }
 return items.sort(compareExpiryItems)
}

// Items on lists first, soonest expiry first; then the findings, latest check first.
export function compareExpiryItems(a:ExpiryItem<ExpiryEntry>,b:ExpiryItem<ExpiryEntry>){
 const finding=(x:ExpiryItem<ExpiryEntry>)=>x.state==='finding'?1:0
 return finding(a)-finding(b)||(finding(a)?new Date(b.execution?.at||0).getTime()-new Date(a.execution?.at||0).getTime():(a.days??Infinity)-(b.days??Infinity))
}

// What the rows of an expiry check hold: only medicines, only supplies, or both (or not said). The words of the
// form follow it (owner, 17/12/2026: a medicines check should not say «Καταγραφή υλικών»).
export type ExpiryListKind='medicine'|'supply'|'mixed'
export function expiryListKind(rows:{category?:unknown,removedAt?:unknown}[]=[]):ExpiryListKind{
 const kinds=new Set(rows.map(row=>String(row?.category||'')))
 return kinds.size===1&&kinds.has('medicine')?'medicine':kinds.size===1&&kinds.has('supply')?'supply':'mixed'
}
// The item word for the kind: [singular, plural, genitive singular] in Greek or English.
export function expiryItemWords(kind:ExpiryListKind,language='el'){
 const en=language==='en'
 if(kind==='medicine')return en?{one:'medicine',many:'medicines',column:'Medicine',record:'Record medicines',add:'Add medicine',extra:'Medicine not on the list',this:'this medicine'}:{one:'φάρμακο',many:'φάρμακα',column:'Φάρμακο',record:'Καταγραφή φαρμάκων',add:'Προσθήκη φαρμάκου',extra:'Έκτακτο φάρμακο',this:'αυτό το φάρμακο'}
 if(kind==='supply')return en?{one:'supply',many:'supplies',column:'Supply',record:'Record supplies',add:'Add supply',extra:'Supply not on the list',this:'this supply'}:{one:'υλικό',many:'υλικά',column:'Υλικό',record:'Καταγραφή υλικών',add:'Προσθήκη υλικού',extra:'Έκτακτο υλικό',this:'αυτό το υλικό'}
 return en?{one:'item',many:'items',column:'Item / Medicine',record:'Record findings',add:'Add item',extra:'Item not on the list',this:'this item'}:{one:'φάρμακο ή υλικό',many:'φάρμακα και υλικά',column:'Υλικό / Φάρμακο',record:'Καταγραφή ευρημάτων',add:'Προσθήκη υλικού',extra:'Έκτακτο υλικό',this:'αυτό το υλικό'}
}

// The control's list of medicines and supplies:
// [{id,item,quantity,form,expiry,note,departments,category,ingredient}], where an
// empty departments list means every department of the control, quantity is the
// expected quantity, category is 'medicine' | 'supply' and ingredient the active substance.
export const ITEM_CATEGORIES=[['medicine','Φάρμακα','Medicines'],['supply','Υλικά','Supplies']]
export function catalogueItem({item='',quantity='',form='',expiry='',note='',noteEn='',departments=[],category='',ingredient=''}:{item?:string,quantity?:string,form?:string,expiry?:string,note?:string,noteEn?:string,departments?:string[],category?:string,ingredient?:string}={}){
 return {id:`cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`,item:String(item).trim(),quantity:String(quantity??'').trim(),form:String(form||''),expiry:String(expiry||''),note:String(note||''),noteEn:String(noteEn||''),departments:[...departments],category:String(category||''),ingredient:String(ingredient||'').trim()}
}
// Fewer than expected were found: both numbers are known and the count is short.
export function quantityShort(row:Row){
 const expected=Number(String(row?.expected??'').replace(',','.')),found=Number(String(row?.quantity??'').replace(',','.'))
 return String(row?.expected??'').trim()!==''&&String(row?.quantity??'').trim()!==''&&Number.isFinite(expected)&&Number.isFinite(found)&&found<expected
}
export function expiryCatalogue(record:Rec):ExpiryCatalogueItem[]{
 const list=record?.responseConfig?.expiryCatalogue
 return Array.isArray(list)?list.filter((entry:ExpiryCatalogueItem)=>String(entry?.item||'').trim()).map((entry:ExpiryCatalogueItem)=>({...entry,form:entry.form||entry.unit||''})):[]
}
export function catalogueForDepartment(record:Rec,department:string){
 return expiryCatalogue(record).filter(entry=>!entry.departments?.length||entry.departments.includes(department))
}
// No list for this department: its checks record findings only (see expiryItems).
export const recordsFindingsOnly=(record:Rec,department:string)=>catalogueForDepartment(record,department).length===0

// Lines pasted from a spreadsheet: name, quantity, form, expiry (dd/mm/yyyy or
// yyyy-mm-dd), note, category (medicine / supply) and active substance,
// separated by tabs or semicolons; only the name is needed.
export function parseCatalogueLines(text:unknown){
 const toIso=(value:unknown)=>{const v=String(value||'').trim();const local=v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);if(local)return `${local[3]}-${local[2].padStart(2,'0')}-${local[1].padStart(2,'0')}`;return /^\d{4}-\d{2}-\d{2}$/.test(v)?v:''}
 const toForm=(value:unknown)=>{const v=String(value||'').trim().toLocaleLowerCase('el');if(!v)return '';const match=ITEM_FORMS.find(([key,el,en])=>[key,el.toLocaleLowerCase('el'),en.toLowerCase()].includes(v));return match?match[0]:'other'}
 const toCategory=(value:unknown)=>{const v=String(value||'').trim().toLocaleLowerCase('el');if(!v)return '';if(/^(φάρμακ|medicine|drug)/.test(v))return 'medicine';if(/^(υλικ|supply|supplies)/.test(v))return 'supply';return ''}
 return String(text||'').split(/\r?\n/).map(line=>line.split(/\t|;/).map(cell=>cell.trim())).filter(cells=>cells[0]).map(([item,quantity='',form='',expiry='',note='',category='',ingredient=''])=>({item,quantity,form:toForm(form),expiry:toIso(expiry),note,category:toCategory(category),ingredient}))
}

// The rows a new entry starts with: the department's current list, i.e. every
// listed item plus the items earlier entries added and nobody removed, with what
// their latest entry recorded (or, before any entry, what the list gives).
// Each check therefore updates the list the next check opens with.
export function prefilledExpiryRows(record:Rec,department:string){
 // Without a list each check starts empty: the last check's findings are not carried over.
 if(recordsFindingsOnly(record,department))return []
 const latest=new Map<string,StructuredRow>()
 const history:ExpiryEntry[]=[...(record?.assignments?.[department]?.history||[])].sort((a,b)=>new Date(b.at||0).getTime()-new Date(a.at||0).getTime())
 for(const execution of history){
  if(execution.status==='cancelled')continue
  for(const row of execution.structuredData?.rows||[]){const key=itemKey(row);if(key&&!latest.has(key))latest.set(key,row)}
 }
 const listed=catalogueForDepartment(record,department)
 const listedKeys=new Set(listed.map(itemKey))
 const added=[...latest.values()].filter(row=>!row.removedAt&&!listedKeys.has(itemKey(row)))
 const toRow=(base:StructuredRow|ExpiryCatalogueItem,last:StructuredRow|undefined,expected:unknown)=>{
  const from:StructuredRow=last?(last.removedAt?{}:last):base
  const values={quantity:String(from.quantity||''),lot:String(from.lot||''),expiry:String(from.expiry||'')}
  // previous: what the row held when the entry opened, for the change form.
  // expected: the list's quantity, which the found quantity is compared with.
  return {item:base.item,form:base.form||last?.form||'',category:base.category||last?.category||'',ingredient:base.ingredient||last?.ingredient||'',expected:String(expected||''),...values,note:String(from.note||''),noteEn:String(from.noteEn||''),finding:'',findingOther:'',fromCatalogue:true,previous:values}
 }
 return [...listed.map(entry=>toRow(entry,latest.get(itemKey(entry)),entry.quantity)),...added.map(row=>toRow(row,row,row.expected))]
}

export function expiryCounts(items:Pick<ExpiryItem,'state'|'alert'>[]){
 return {
  expired:items.filter(item=>item.state==='expired').length,
  expiring:items.filter(item=>item.state==='expiring').length,
  alerting:items.filter(item=>item.alert).length,
 }
}

// The finding an item's expiry date implies, for rows left without one: a code
// ('expired' | 'expiring'), shown in the screen's language (controlVocabulary).
export function impliedFinding(row:Row,window:{before:number,after:number},now:Date|string|number=new Date()){
 const {state}=expiryState(row?.expiry,window,now)
 if(state==='expired')return state
 if(quantityShort(row))return 'shortage'
 if(state==='expiring')return state
 return ''
}

// The entry's structured data with one row marked as removed or replaced.
export function markRowRemoved(execution:Pick<ControlExecution,'structuredData'>,index:number,{actorName='',at=new Date().toISOString()}:{actorName?:string,at?:string}={}){
 const structured=execution.structuredData||{rows:[]}
 return {...structured,rows:(structured.rows||[]).map((row:StructuredRow,i:number)=>i===index?{...row,removedAt:at,removedBy:actorName}:row)}
}

// One bell item per control and department with items that alert today.
export function expiryAlerts<R extends NonNullable<Rec> & Pick<ControlRecord,'id'|'departments'>>(programme:R[]|null|undefined,{canSee=()=>true,language='el',now=new Date()}:{canSee?:(record:R,department:string)=>boolean,language?:string,now?:Date}={}){
 const en=language==='en'
 const alerts:ExpiryAlert[]=[]
 for(const record of programme||[]){
  if(!isExpiryControl(record))continue
  const visible:string[]=(record.departments||[]).filter((dep:string)=>canSee(record,dep))
  for(const department of visible){
   const items=expiryItems(record,[department],now).filter(item=>item.alert)
   if(!items.length)continue
   const {expired,expiring}=expiryCounts(items)
   const parts=[expired?`${expired} ${en?'expired':(expired===1?'ληγμένο':'ληγμένα')}`:'',expiring?`${expiring} ${en?'expiring soon':(expiring===1?'λήγει σύντομα':'λήγουν σύντομα')}`:''].filter(Boolean)
   alerts.push({
    id:`EXPIRY-${record.id}-${department}-${expired}-${expiring}`,
    type:'expiry',
    title:en?'Medicine and supply expiry':'Λήξεις φαρμάκων και υλικών',
    message:`${department} · ${parts.join(' · ')}`,
    to:`/controls/${record.id}?tab=expiry`,
    count:items.length,
   })
  }
 }
 return alerts
}

// A note in the screen's language: the standard template notes also carry an English text,
// which stays until someone edits the note.
export const noteText=(row:Row,language:string)=>language==='en'&&row?.noteEn?row.noteEn:String(row?.note||'')
