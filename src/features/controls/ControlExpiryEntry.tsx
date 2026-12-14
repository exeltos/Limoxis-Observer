import './controlsScreens.css'
import { useMemo } from 'react'
import { PackageX,Plus,Trash2,Undo2 } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { IconButton } from '../../design-system/IconButton'
import { ManualDateField } from '../../design-system/ManualDateField'
import { RegistryTable } from '../../design-system/RegistryTable'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { SectionHeader } from '../../design-system/SectionHeader'
import { SignalBadge } from '../../design-system/StatusBadge'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { libraryOptions } from '../management/useLibraries'
import { ITEM_CATEGORIES,ITEM_FORMS,expiryState,expiryWindow,formKey,formLabel,impliedFinding,noteText,quantityShort } from './controlExpiry'
import { EXPIRY_FINDINGS,expiryFindingCode,expiryFindingLabel } from './controlVocabulary'
import type { ControlExecution, ControlRecord, StructuredRow } from './controlTypes'
import type { LibraryItem } from '../management/useLibraries'
import type { SearchableOption } from '../../design-system/SearchableSelect'

// The libraries the expiry entry reads (medicines and supplies, item forms).
type Libraries = Record<string, LibraryItem[]> | null | undefined

// Options for the item name: the medicines & supplies library, plus what this
// department recorded before (suggested first).
export function useItemOptions(libraries:Libraries,history:ControlExecution[]=[],language='el'){
 return useMemo(()=>{
  const base=libraryOptions(libraries?.medicinesSupplies||[],language)
  const known=new Set(base.map(x=>x.value))
  const used=[...new Set(history.flatMap(h=>(h.structuredData?.rows||[]).map((r:StructuredRow)=>String(r.item||'').trim())).filter(Boolean))]
  return {options:[...base,...used.filter(v=>!known.has(v)).map(v=>({value:v,label:v}))] as SearchableOption[],recent:used}
 },[libraries,history,language])
}
// Item forms: the itemForms library (stored as keys: tablet, vial, …).
export function formOptions(libraries:Libraries,language='el'){
 const items=libraries?.itemForms||[]
 return items.length
  ?items.map((item:LibraryItem)=>({value:formKey(item.code||item.value),label:language==='en'?item.en:item.el}))
  :ITEM_FORMS.map(([key,el,en])=>({value:key,label:language==='en'?en:el}))
}

// The items of an expiry check, always a table (owner, 11/12/2026: no «single item / list» switch): the list's items,
// or one empty row and «+ Προσθήκη υλικού». Each row shows how far it is from its expiry date as soon as the date is
// set, and its finding fills itself in (expired, short, expiring: impliedFinding) unless one is chosen.
interface ControlExpiryEntryProps { record:ControlRecord, rows:StructuredRow[], setRow:(index:number,key:string,value:unknown)=>void, addRow:()=>void, removeRow:(index:number)=>void, libraries:Libraries, history:ControlExecution[], department?:string, language:string }
export function ControlExpiryEntry({record,rows,setRow,addRow,removeRow,libraries,history,language}:ControlExpiryEntryProps){
 const en=language==='en'
 const window=expiryWindow(record)
 const listed=rows.some(row=>row.fromCatalogue)
 const items=useItemOptions(libraries,history,language)
 const forms=formOptions(libraries,language)
 const findingOptions=EXPIRY_FINDINGS.map(code=>({value:code,label:expiryFindingLabel(code,language)}))
 const select={emptyLabel:en?'No match':'Καμία αντιστοιχία',customLabel:(text:string)=>en?`Use «${text}»`:`Χρήση «${text}»`}
 const {confirm}=useFeedback()
 // «Αφαίρεση από τη λίστα» asks first (owner 01/12/2026); «Επαναφορά στη λίστα» does not. Either way it counts only on «Αποθήκευση».
 async function toggleRemoved(row:StructuredRow,index:number){
  if(row.removedAt){setRow(index,'removedAt','');return}
  const name=String(row.item||'').trim()||(en?'this item':'αυτό το υλικό')
  if(!await confirm({title:en?'Remove from the list':'Αφαίρεση από τη λίστα',message:en?`Remove «${name}» from the list (used, withdrawn)? It takes effect when you save.`:`Να αφαιρεθεί το «${name}» από τη λίστα (χρησιμοποιήθηκε, αποσύρθηκε); Ισχύει με την «Αποθήκευση».`,confirmLabel:en?'Remove':'Αφαίρεση',danger:true}))return
  setRow(index,'removedAt',new Date().toISOString())
 }
 // The finding shown: the one chosen, else the one the row implies (saved the same way, ControlExecutionForm payload).
 const findingOf=(row:StructuredRow)=>expiryFindingCode(row.finding)||(row.removedAt?'':impliedFinding(row,window))
 const itemField=(row:StructuredRow,index:number,hideLabel?:boolean)=><SearchableSelect hideLabel={hideLabel} label={en?'Item / Medicine *':'Υλικό / Φάρμακο *'} value={row.item||''} options={items.options} recentValues={items.recent} recentLabel={en?'Recorded before':'Έχουν καταγραφεί'} onChange={v=>setRow(index,'item',v)} allowCustom placeholder={en?'Search the list or type':'Αναζήτηση στη λίστα ή πληκτρολόγηση'} {...select}/>
 const formField=(row:StructuredRow,index:number,hideLabel?:boolean)=><SearchableSelect hideLabel={hideLabel} label={en?'Form':'Είδος'} value={formKey(row.form)} options={forms} onChange={v=>setRow(index,'form',v)} placeholder="—" {...select} clearLabel={en?'Clear':'Καθαρισμός'}/>
 const findingField=(row:StructuredRow,index:number,hideLabel?:boolean)=><div className="control-finding-cell"><SearchableSelect hideLabel={hideLabel} label={en?'Finding':'Εύρημα'} value={findingOf(row)} options={findingOptions} onChange={v=>setRow(index,'finding',v)} placeholder={en?'No finding':'Χωρίς εύρημα'} {...select} clearLabel={en?'Clear':'Καθαρισμός'}/>{findingOf(row)==='other'&&<input className="control-finding-other" aria-label={en?'Describe the finding':'Περιγραφή ευρήματος'} value={row.findingOther||''} onChange={e=>setRow(index,'findingOther',e.target.value)} placeholder={en?'Describe the finding':'Συμπληρώστε το εύρημα'}/>}</div>
 // The status of a date is the colour of its frame (expired red, expiring orange) and its tooltip.
 const dateTone=(row:StructuredRow)=>{const {state}=expiryState(row?.expiry,window);return state==='expired'?'control-expiry-date-expired':state==='expiring'?'control-expiry-date-expiring':''}
 const statusTitle=(row:StructuredRow)=>{const {state,days}=expiryState(row?.expiry,window);return state==='expired'?(en?`Expired ${-days!} days ago`:`Έληξε πριν ${-days!} ημ.`):state==='expiring'?(en?`Expires in ${days} days`:`Λήγει σε ${days} ημ.`):state==='ok'?(en?'In date':'Εντός'):undefined}
 const columns=[
     {key:'item',label:en?'Item / Medicine':'Υλικό / Φάρμακο'},{key:'expected',label:en?'Expected':'Προβλεπ.'},{key:'quantity',label:en?'Found':'Βρέθηκε'},{key:'expiry',label:en?'Expiry date':'Λήξη'},{key:'finding',label:en?'Finding':'Εύρημα'},{key:'note',label:en?'Item note':'Παρατήρηση υλικού'},{key:'actions',label:'',ariaLabel:en?'Actions':'Ενέργειες',className:'control-exec-action-col'},
    ]
 const renderEntry=(row:StructuredRow,index:number)=><>
     <td>{row.fromCatalogue?<strong className="control-catalogue-item">{row.item}</strong>:itemField(row,index,true)}</td>
     {/* «Προβλεπ.»: the quantity with its form («10 Φύσιγγα»), one column instead of two (owner 01/12/2026). */}
     <td className="control-expiry-expected">{row.fromCatalogue?<><strong>{row.expected||'—'}</strong> <span className="control-catalogue-form">{formLabel(row.form,language)||''}</span></>:formField(row,index,true)}</td>
     <td><input type="number" min="0" inputMode="numeric" aria-label={en?'Quantity found':'Ποσότητα που βρέθηκε'} className={quantityShort(row)?'is-out-of-range':undefined} value={row.quantity||''} onChange={e=>setRow(index,'quantity',e.target.value)}/></td>
     <td title={statusTitle(row)}><ManualDateField className={`table-date-field ${dateTone(row)}`} value={row.expiry||''} onChange={v=>setRow(index,'expiry',v)}/></td>
     <td>{findingField(row,index,true)}</td>
     <td><input aria-label={en?'Item note':'Παρατήρηση υλικού'} value={noteText(row,language)} onChange={e=>{setRow(index,'note',e.target.value);setRow(index,'noteEn','')}}/></td>
     <td className="control-exec-action-col">{row.fromCatalogue
      ?<IconButton size="sm" tone={row.removedAt?'primary':'neutral'} label={row.removedAt?(en?'Keep on the list':'Επαναφορά στη λίστα'):(en?'Removed from the list (used, withdrawn)':'Αφαίρεση από τη λίστα (χρησιμοποιήθηκε, αποσύρθηκε)')} onClick={()=>toggleRemoved(row,index)}>{row.removedAt?<Undo2 size={14}/>:<PackageX size={14}/>}</IconButton>
      :<IconButton size="sm" tone="danger" label={en?'Remove row':'Αφαίρεση γραμμής'} onClick={()=>removeRow(index)}><Trash2 size={14}/></IconButton>}</td>
    </>
 // Medicines and supplies each get their own table once the list says which is which.
 const entries=rows.map((row,index)=>({row,index}))
 const groups:[string,{row:StructuredRow,index:number}[]][]=entries.some(entry=>entry.row.category)
  ?([...ITEM_CATEGORIES.map(([key])=>[key,entries.filter(entry=>entry.row.category===key)]),['other',entries.filter(entry=>!ITEM_CATEGORIES.some(([key])=>key===entry.row.category))]] as [string,{row:StructuredRow,index:number}[]][]).filter(([,list])=>list.length)
  :[['',entries]]
 // «3 ευρήματα σε 14 υλικά» under the tables: the items still on the list with a name.
 const counted=rows.filter(row=>!row.removedAt&&String(row.item||'').trim())
 const withFinding=counted.filter(row=>findingOf(row)).length
 return <section className="control-expiry-entry">
  <SectionHeader
   title={en?'Medicines and supplies':'Φάρμακα και υλικά'}
   subtitle={en?`Alerts start ${window.before} days before expiry and continue for ${window.after} days after it.`:`Η ειδοποίηση ξεκινά ${window.before} ημέρες πριν τη λήξη και συνεχίζει ${window.after} ημέρες μετά.`}
   actions={<Button variant="secondary" onClick={addRow}><Plus size={15}/>{listed?(en?' Item not on the list':' Έκτακτο υλικό'):(en?' Add item':' Προσθήκη υλικού')}</Button>}
  />
  <div className="control-expiry-groups">{groups.map(([key,entries])=><div key={key||'all'} className="control-expiry-group">
     {key&&<h4 className="control-expiry-group-title">{categoryLabel(key,language)} <small>{entries.length}</small></h4>}
     <RegistryTable className="control-exec-table control-expiry-table" wrapperClassName="control-exec-table-wrap" columns={columns} rows={entries} rowKey={entry=>entry.index} rowProps={entry=>({className:entry.row.removedAt?'is-removed':findingOf(entry.row)?'has-finding':undefined})} renderRow={entry=>renderEntry(entry.row,entry.index)}/>
    </div>)}</div>
  {counted.length>0&&<p className="control-expiry-summary" role="status">{withFinding?(en?`${withFinding} ${withFinding===1?'finding':'findings'} in ${counted.length} items`:`${withFinding} ${withFinding===1?'εύρημα':'ευρήματα'} σε ${counted.length} υλικά`):(en?`No finding in ${counted.length} items`:`Κανένα εύρημα σε ${counted.length} υλικά`)}</p>}
 </section>
}

export const categoryLabel=(key:string,language='el')=>{const match=ITEM_CATEGORIES.find(([k])=>k===key);return match?(language==='en'?match[2]:match[1]):(language==='en'?'Other items':'Λοιπά')}

export function ExpiryBadge({row,window,language,now}:{row:StructuredRow|null|undefined,window:{before:number,after:number},language:string,now?:Date}){
 const en=language==='en'
 const {state,days}=expiryState(row?.expiry,window,now)
 if(state==='unknown')return <SignalBadge className="control-expiry-badge">—</SignalBadge>
 if(state==='expired')return <SignalBadge tone="danger" className="control-expiry-badge">{days===-1?(en?'Expired yesterday':'Έληξε χθες'):(en?`Expired ${-days!} days ago`:`Έληξε πριν ${-days!} ημ.`)}</SignalBadge>
 if(state==='expiring')return <SignalBadge tone="warning" className="control-expiry-badge">{days===0?(en?'Expires today':'Λήγει σήμερα'):(en?`Expires in ${days} days`:`Λήγει σε ${days} ημ.`)}</SignalBadge>
 return <SignalBadge tone="success" className="control-expiry-badge">{en?'In date':'Εντός'}</SignalBadge>
}
