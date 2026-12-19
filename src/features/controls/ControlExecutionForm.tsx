import './controlsScreens.css'
import { useEffect,useMemo,useRef,useState } from 'react'
import { ExportMenu } from '../../design-system/ExportMenu'
import { CheckCircle2, FileWarning, History, Info, ListChecks, MessageSquareText, Paperclip, Plus, Save, Trash2, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../core/auth/AuthContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { formatDateTime } from '../../core/i18n/formatDay'

import { Button } from '../../design-system/Button'
import { ChecklistAnswers, type ChecklistRow } from '../../design-system/ChecklistAnswers'
import { ChoiceChips } from '../../design-system/ChoiceChips'
import { Field } from '../../design-system/Field'
import { IconButton } from '../../design-system/IconButton'
import { ModeSwitch } from '../../design-system/ModeSwitch'
import { DialogActions,ObserverDialog } from '../../design-system/ObserverDialog'
import { RegistryTable } from '../../design-system/RegistryTable'
import { SaveButton } from '../../design-system/SaveButton'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { SectionHeader } from '../../design-system/SectionHeader'
import { SignalBadge } from '../../design-system/StatusBadge'
import { useLibraries } from '../management/useLibraries'
import { assignmentFrequency,assignmentNextDue,assignmentProgress,getAssignment,frequencyLabel } from './controlScheduling'
import { progressCompleteMessage,progressText,deadlineText } from './controlProgress'
import { controlActorFromAuth } from './controlActor'
import { checklistRows,emptyStructuredRow,listHasFinding,printControlForm } from './controlStructured'
import { saveControlDraft } from './controlCloudService'
import { deviationActions,requiresEvidence } from './controlCriticality'
import { assignmentResponse } from './controlResponse'
import { expiryItemWords,expiryListKind,expiryState,expiryWindow,impliedFinding,isExpiryControl,prefilledExpiryRows,quantityShort } from './controlExpiry'
import { answerLabel,canonicalAnswer,checklistSummary,choiceOptions,isFindingAnswer } from './controlVocabulary'
import { ControlExpiryEntry,expiryEntryCounts,categoryLabel } from './ControlExpiryEntry'
import { ControlDeviationActions,ControlDeviationLine,ControlEvidenceLinks,ControlEvidencePicker } from './ControlEvidence'
import { ownerText,personLabel } from '../employees/peopleOptions'
import './controlExecution.css'
import type { ControlExecution, ControlRecord, PeriodProgress, SavedDraft, StructuredRow } from './controlTypes'
import type { ExportItem } from '../../design-system/ExportMenu'
import type { ExecutionPayload } from './controlCloudService'
import type { LibrariesData } from '../management/useLibraries'

// One way to record a control, as a page (a new entry) or a dialog (correcting
// an entry): the same fields, findings and checks either way.
interface ControlExecutionOptions { organizationId:string|null|undefined, record:ControlRecord, department:string, initialExecution?:ControlExecution|null, onDraftSaved?:(draft:SavedDraft)=>void }
function useControlExecution({organizationId,record,department,initialExecution,onDraftSaved}:ControlExecutionOptions){
 const {profile,user}=useAuth()
 const {language}=useLanguage();const en=language==='en'
 const {confirm,notify}=useFeedback()
 // useLibraries (Management) is still JavaScript: its libraries are read by name here.
 const {libraries}=useLibraries() as unknown as Pick<LibrariesData,'libraries'>
 const actor=useMemo(()=>controlActorFromAuth({profile,user}),[profile,user])
 const assignment=getAssignment(record,department)
 const response=assignmentResponse(record,department)||{mode:'text',label:'Αποτέλεσμα'}
 const mode=response.mode||'text'
 const expiryControl=isExpiryControl(record)
 const answers=libraries.controlAnswers||[]
 const isEditing=Boolean(initialExecution)
 const savedDraft=isEditing?null:assignment?.draft||null
 const [value,setValue]=useState(()=>{const v=initialExecution?.value??savedDraft?.value??'';return mode==='choice'?canonicalAnswer(v):v})
 const [notes,setNotes]=useState(initialExecution?.notes||savedDraft?.notes||'')
 const [resultText,setResultText]=useState(initialExecution?.resultText||savedDraft?.resultText||'')
 const [checkedPoints,setCheckedPoints]=useState(initialExecution?.checkedPoints||savedDraft?.checkedPoints||'')
 const [rows,setRows]=useState<StructuredRow[]>(()=>{
  // A saved entry keeps its own rows, even none: only a new entry starts from the list.
  if(Array.isArray(initialExecution?.structuredData?.rows))return initialExecution.structuredData.rows
  const stored=savedDraft?.rows
  if(stored?.length)return stored
  if(mode==='checklist')return checklistRows(record)
  const listed=expiryControl?prefilledExpiryRows(record,department):[]
  return listed.length?listed:[emptyStructuredRow(response.template)]
 })
 // A medicines/supplies check with nothing expired or short: «All in order», saved without filling the items.
 const [allOk,setAllOk]=useState(()=>expiryControl&&(initialExecution?.structuredData?.allOk===true||savedDraft?.allOk===true))
 const [draftSaved,setDraftSaved]=useState(Boolean(savedDraft))
 const [draftSaving,setDraftSaving]=useState(false)
 const [evidence,setEvidence]=useState<File[]>([])
 const evidenceRequired=!isEditing&&requiresEvidence(record)
 const numeric=Number(String(value).replace(',','.'))
 const outOfRange=mode==='numeric'&&String(value).trim()!==''&&Number.isFinite(numeric)&&((response.min!==''&&response.min!=null&&numeric<Number(response.min))||(response.max!==''&&response.max!=null&&numeric>Number(response.max)))
 const choiceFinding=mode==='choice'&&isFindingAnswer(response,value,answers)
 const expiryRowAlerts=expiryControl&&rows.some(row=>!row.removedAt&&(expiryState(row.expiry,expiryWindow(record)).alert||quantityShort(row)))
 const structured=mode==='list'||mode==='checklist'
 const hasFinding=!(expiryControl&&allOk)&&(outOfRange||choiceFinding||(structured&&listHasFinding(rows))||expiryRowAlerts)
 const expiryRowsValid=!expiryControl||allOk||rows.every(row=>row.fromCatalogue||!String(row.item||'').trim()||String(row.expiry||'').trim())
 const checklistValid=mode!=='checklist'||rows.every(row=>row.required===false||row.answer)
 const valid=(structured?true:String(value).trim().length>0)&&expiryRowsValid&&checklistValid&&(!evidenceRequired||evidence.length>0)
 // Earlier entries of this department, latest first: what was recorded last.
 const history:ControlExecution[]=(assignment?.history||[]).filter((h:ControlExecution)=>h.status!=='cancelled'&&h.id!==initialExecution?.id)
 const setRow=(index:number,key:string,next:unknown)=>setRows(current=>current.map((r,i)=>i===index?{...r,[key]:next}:r))
 const addRow=()=>setRows(current=>[...current,emptyStructuredRow(response.template)])
 async function removeRow(index:number){
  const ok=await confirm({title:en?'Remove row':'Αφαίρεση γραμμής',message:en?'The row will be removed from this entry. Continue?':'Η γραμμή θα αφαιρεθεί από την καταχώριση. Θέλετε να συνεχίσετε;',confirmLabel:en?'Remove':'Αφαίρεση',danger:true})
  if(!ok)return
  setRows(current=>current.length===1?[emptyStructuredRow(response.template)]:current.filter((_,i)=>i!==index))
 }
 async function persistDraft(){
  if(draftSaving)return null
  setDraftSaving(true)
  try{const draft=await saveControlDraft(organizationId,record,department,{value,notes,resultText,checkedPoints,rows,...(allOk?{allOk:true}:{})});setDraftSaved(true);onDraftSaved?.(draft);notify(en?'Draft saved.':'Η προσωρινή καταχώριση αποθηκεύτηκε.','success');return draft}
  catch{notify(en?'The draft could not be saved.':'Δεν ήταν δυνατή η προσωρινή αποθήκευση.','error');return null}
  finally{setDraftSaving(false)}
 }
 const template=mode==='checklist'?'checklist':response.template
 function payload(){
  // «All in order»: the list as it stands (its items stay listed), no finding.
  if(expiryControl&&allOk)return {value:en?'Full compliance':'Πλήρης συμμόρφωση',resultText,checkedPoints,notes,structuredData:{template,rows:rows.filter(r=>r.fromCatalogue),allOk:true},hasFinding:false,actor,evidenceFiles:evidence}
  const cleanRows=mode==='checklist'?rows:mode==='list'?rows.filter(r=>Object.values(r||{}).some(v=>String(v??'').trim())).map(r=>expiryControl&&!r.finding?{...r,finding:impliedFinding(r,expiryWindow(record))}:r):null
  const storedValue=mode==='checklist'?checklistSummary(rows):value
  return {value:storedValue,resultText,checkedPoints,notes,structuredData:structured?{template,rows:cleanRows}:null,hasFinding,actor,evidenceFiles:evidence}
 }
 const printDraft=()=>printControlForm({record,department,execution:{at:initialExecution?.at||new Date().toISOString(),value,resultText,checkedPoints,notes,structuredData:structured?{template,rows}:null,by:actor.name},actorName:actor.name})
 return {en,language,actor,assignment,response,mode,answers,libraries,expiryControl,allOk,setAllOk,structured,isEditing,value,setValue,notes,setNotes,resultText,setResultText,checkedPoints,setCheckedPoints,rows,setRows,setRow,addRow,removeRow,evidence,setEvidence,evidenceRequired,outOfRange,hasFinding,valid,history,draftSaved,draftSaving,persistDraft,payload,printDraft}
}

type ExecutionState = ReturnType<typeof useControlExecution>

function LastEntry({state,record}:{state:ExecutionState,record:ControlRecord}){
 const {en,language,history,mode,response}=state
 const last=history[0]
 if(!last||mode==='list')return null
 const shown=mode==='choice'?answerLabel(last.value,language,state.answers):mode==='checklist'?(last.structuredData?.rows?checklistSummary(last.structuredData.rows,language):last.value):`${last.value}${mode==='numeric'&&response.unit?` ${response.unit}`:''}`
 const recent=mode==='numeric'?history.slice(0,5).map(h=>h.value).filter((v:unknown)=>String(v).trim()):[]
 return <div className="control-exec-last"><History size={15}/><span>{en?'Last entry':'Τελευταία καταχώριση'}</span><strong>{shown||'—'}</strong>{last.hasFinding&&<SignalBadge tone="danger">{en?'Finding':'Εύρημα'}</SignalBadge>}<small>{formatDateTime(last.at,language)}{last.by?` · ${last.by}`:''}</small>{recent.length>1&&<small className="control-exec-trend">{en?'Recent':'Πρόσφατες'}: {recent.join(' · ')}{response.unit?` ${response.unit}`:''}</small>}{record.equipment&&<small>{record.equipment}</small>}</div>
}

function ResultField({state}:{state:ExecutionState}){
 const {en,language,mode,response,value,setValue,outOfRange,answers,history}=state
 const label=(en&&response.label==='Αποτέλεσμα'?'Result':response.label)||(en?'Result':'Αποτέλεσμα')
 if(mode==='choice'){
  const options=choiceOptions(response,answers)
  return <div className="field control-exec-result"><SearchableSelect className="control-exec-choice" label={`${label} *`} value={value} onChange={next=>next&&setValue(next)} options={options.map(option=>({value:option.value,label:answerLabel(option.value,language,answers)}))}/>{isFindingAnswer(response,value,answers)&&<small className="control-exec-alert">{en?'This answer is a finding.':'Η απάντηση αυτή είναι εύρημα.'}</small>}</div>
 }
 if(mode==='numeric')return <div className="control-exec-result control-exec-numeric">
  <Field label={`${label}${response.unit?` (${response.unit})`:''} *`}><input autoFocus inputMode="decimal" type="number" step="any" value={value} onChange={e=>setValue(e.target.value)} placeholder={en?'Enter value':'Καταχωρίστε τιμή'} className={outOfRange?'is-out-of-range':''}/></Field>
  {(response.min!==''&&response.min!=null||response.max!==''&&response.max!=null)&&<div className={`control-exec-range${outOfRange?' danger':''}`}><span>{en?'Acceptable range':'Αποδεκτά όρια'}</span><strong>{response.min??'—'} – {response.max??'—'} {response.unit||''}</strong>{outOfRange&&<SignalBadge tone="danger">{en?'Out of range':'Εκτός ορίων'}</SignalBadge>}</div>}
 </div>
 // Free text: what earlier entries recorded is one click away.
 const recent=[...new Set<string>(history.map(h=>String(h.value||'').trim()).filter(Boolean))].slice(0,8)
 return <SearchableSelect className="control-exec-result" label={`${label} *`} value={value} options={recent.map(v=>({value:v,label:v}))} recentValues={recent} recentLabel={en?'Recorded before':'Έχουν καταχωριστεί'} onChange={setValue} allowCustom placeholder={en?'Enter result':'Καταχωρίστε αποτέλεσμα'} customLabel={text=>text} emptyLabel=""/>
}

function ChecklistEntry({state}:{state:ExecutionState}){
 const {language,rows,setRow,setRows}=state
 return <ChecklistAnswers rows={rows as ChecklistRow[]} language={language} onRowChange={setRow} onRowsChange={next=>setRows(()=>next as StructuredRow[])} compact/>
}

function FindingsList({state}:{state:ExecutionState}){
 const {en,rows,setRow,addRow,removeRow,history}=state
 // Items recorded before in this department are suggested first.
 const known=[...new Set<string>(history.flatMap(h=>(h.structuredData?.rows||[]).map((r:StructuredRow)=>String(r.item||'').trim())).filter(Boolean))]
 return <section className="control-exec-findings">
  <SectionHeader title={en?'Findings list':'Λίστα ευρημάτων'} subtitle={en?'Add a row only when there is something to record.':'Προσθέστε γραμμή μόνο όταν υπάρχει κάτι προς καταγραφή.'} actions={<Button variant="secondary" onClick={addRow}><Plus size={15}/> {en?'Add row':'Προσθήκη γραμμής'}</Button>}/>
  <RegistryTable className="control-exec-table" wrapperClassName="control-exec-table-wrap" columns={[{key:'item',label:en?'Item':'Στοιχείο'},{key:'finding',label:en?'Finding':'Εύρημα'},{key:'action',label:en?'Action':'Ενέργεια'},{key:'remove',label:'',ariaLabel:en?'Actions':'Ενέργειες',className:'control-exec-action-col'}]} rows={rows} rowKey={(_,i)=>i} renderRow={(r,i)=><>
   <td><SearchableSelect hideLabel label={en?'Item':'Στοιχείο'} value={r.item||''} options={known.map(v=>({value:v,label:v}))} onChange={v=>setRow(i,'item',v)} allowCustom customLabel={t=>t} placeholder={en?'Item':'Στοιχείο'} emptyLabel=""/></td>
   <td><input aria-label={en?'Finding':'Εύρημα'} value={r.finding||''} onChange={e=>setRow(i,'finding',e.target.value)} placeholder={en?'Finding':'Εύρημα'}/></td>
   <td><input aria-label={en?'Action':'Ενέργεια'} value={r.action||''} onChange={e=>setRow(i,'action',e.target.value)} placeholder={en?'Action':'Ενέργεια'}/></td>
   <td className="control-exec-action-col"><IconButton size="sm" tone="danger" label={en?'Remove row':'Αφαίρεση γραμμής'} onClick={()=>removeRow(i)}><Trash2 size={14}/></IconButton></td>
  </>}/>
  <small className="control-exec-hint">{en?'You can finish the check with no rows.':'Μπορείτε να ολοκληρώσετε τον έλεγχο χωρίς γραμμές.'}</small>
 </section>
}

// The header line of an entry: deadline · progress · person responsible, «Έκτακτη · reason ✕» and «Οδηγίες», which
// opens the goal, criteria and instructions (owner, 18/12/2026: one line instead of three boxes above the list).
export interface ControlHeaderMeta { deadline:string, progress:string, responsible:string, extraReason:string, onCancelExtra:()=>void, guidance:[string,string][] }
export function ControlEntryMeta({meta,language}:{meta:ControlHeaderMeta|null,language:string}){
 const [open,setOpen]=useState(false)
 const [at,setAt]=useState<{top:number,left:number}|null>(null)
 const buttonRef=useRef<HTMLButtonElement|null>(null)
 // The panel floats over the page (the header clips what overflows it); a click outside or Escape closes it.
 useEffect(()=>{
  if(!open)return undefined
  const close=(event:Event)=>{const target=event.target as Node|null;if(event instanceof KeyboardEvent?event.key==='Escape':!(buttonRef.current?.parentElement?.contains(target)||document.querySelector('.control-entry-meta-guide-panel')?.contains(target)))setOpen(false)}
  document.addEventListener('mousedown',close);document.addEventListener('keydown',close)
  return()=>{document.removeEventListener('mousedown',close);document.removeEventListener('keydown',close)}
 },[open])
 function toggle(){const rect=buttonRef.current?.getBoundingClientRect();if(rect)setAt({top:rect.bottom+6,left:Math.max(8,Math.min(rect.left,window.innerWidth-540))});setOpen(value=>!value)}
 if(!meta)return null
 const en=language==='en'
 const parts=([[en?'Deadline':'Προθεσμία',meta.deadline],meta.progress&&[en?'Done':'Πρόοδος',meta.progress],meta.responsible&&[en?'Responsible':'Υπεύθυνος',meta.responsible]].filter(Boolean) as [string,string][])
 return <span className="control-entry-meta">
  {parts.map(([label,value])=><span key={label} className="control-entry-meta-part">{label} <strong>{value||'—'}</strong></span>)}
  {meta.extraReason&&<span className="control-entry-meta-extra" role="status"><strong>{en?'Extra':'Έκτακτη'}</strong> · <span title={meta.extraReason}>{meta.extraReason}</span><button type="button" aria-label={en?'Cancel the extra entry':'Ακύρωση έκτακτης καταχώρισης'} title={en?'Cancel':'Ακύρωση'} onClick={meta.onCancelExtra}><X size={12}/></button></span>}
  {meta.guidance.length>0&&<span className="control-entry-meta-guide-wrap"><button ref={buttonRef} type="button" className="control-entry-meta-guide" aria-expanded={open} onClick={toggle}><Info size={13}/>{en?'Guidance':'Οδηγίες'}</button>
   {open&&at&&createPortal(<div className="control-entry-meta-guide-panel" role="note" style={{top:at.top,left:at.left}}>{meta.guidance.map(([label,text])=><p key={label}><strong>{label}:</strong> {text}</p>)}</div>,document.body)}</span>}
 </span>
}

// «4 ευρήματα σε 10 · Φάρμακα 9 · Υλικά 1 · ειδοποίηση 30 ημ. πριν τη λήξη»: the counts of an expiry check in its
// result row, where the list's titles and the line under it were (owner, 18/12/2026).
function ExpirySummary({rows,record,language,words}:{rows:StructuredRow[],record:ControlRecord,language:string,words:{one:string,many:string,record:string}}){
 const en=language==='en'
 const window=expiryWindow(record)
 const {counted,withFinding,groups}=expiryEntryCounts(rows,window)
 const findings=withFinding?(en?`${withFinding} ${withFinding===1?'finding':'findings'}`:`${withFinding} ${withFinding===1?'εύρημα':'ευρήματα'}`):(en?'No finding':'Κανένα εύρημα')
 const tip=en?`«All in order»: no ${words.one} expired, expiring or missing. «${words.record}» only when something must be noted. Alerts from ${window.before} days before expiry to ${window.after} days after.`:`«Όλα εντάξει»: δεν βρέθηκε ληγμένο, κοντόληκτο ή ελλιπές ${words.one}. «${words.record}» μόνο όταν κάτι πρέπει να σημειωθεί. Ειδοποίηση από ${window.before} ημέρες πριν τη λήξη ως ${window.after} μετά.`
 return <span className="control-expiry-summary-line" title={tip}>
  {counted>0&&<><strong className={withFinding?'has-finding':undefined}>{findings}</strong> {en?'in':'σε'} {counted} · </>}
  {groups.length>1&&groups.map(([key,count])=><span key={key}>{categoryLabel(key,language)} {count} · </span>)}
  <span>{en?`alert ${window.before} days before expiry`:`ειδοποίηση ${window.before} ημ. πριν τη λήξη`}</span>
 </span>
}

// Goal, criteria, instructions and notes of the check: the lines of its guidance.
function controlGuidance(record:ControlRecord,en:boolean){
 return [[en?'Goal':'Στόχος',record.goal],[en?'Acceptance criteria':'Κριτήρια αποδοχής',record.acceptanceCriteria],[en?'Instructions':'Οδηγίες',record.description],[en?'Guidance notes':'Σημειώσεις καθοδήγησης',record.guideNotes]].filter(([,text])=>text) as [string,string][]
}

function ExecutionFields({state,record,department}:{state:ExecutionState,record:ControlRecord,department:string}){
 const {en,language,mode,expiryControl,allOk,setAllOk,rows,setRow,addRow,removeRow,libraries,history,notes,setNotes,resultText,setResultText,checkedPoints,setCheckedPoints,hasFinding,isEditing,evidence,setEvidence,evidenceRequired}=state
 const [notesOpen,setNotesOpen]=useState(false),[evidenceOpen,setEvidenceOpen]=useState(false)
 const notesShown=notesOpen||Boolean(String(notes||'').trim()),evidenceShown=evidenceOpen||evidenceRequired||evidence.length>0
 const guidance=controlGuidance(record,en)
 const words=expiryItemWords(expiryListKind(rows),language)
 // Notes and evidence: two small buttons; a medicines/supplies check has them in its result row (owner, 17/12/2026).
 const extraButtons=<>
  <Button variant="quiet" aria-expanded={notesShown} onClick={()=>setNotesOpen(open=>!open)}><MessageSquareText size={15}/>{expiryControl?(en?' Notes on the check':' Σημειώσεις ελέγχου'):(en?' Notes':' Σημειώσεις')}{notes.trim()?' ✓':''}</Button>
  {!isEditing&&<Button variant="quiet" aria-expanded={evidenceShown} onClick={()=>setEvidenceOpen(open=>!open)}><Paperclip size={15}/>{en?' Evidence':' Τεκμήρια'}{evidence.length?` · ${evidence.length}`:''}{evidenceRequired?' *':''}</Button>}
 </>
 return <>
  {/* Goal, criteria and instructions in one small box, a line each (owner 01/12/2026): the list below gets the room. */}
  {/* A medicines/supplies check has its guidance in the line above (owner, 17/12/2026: the list gets the room). */}
  {/* On the page the guidance sits behind «Οδηγίες» in the header (owner, 18/12/2026: the list gets the room). */}
  {isEditing&&!expiryControl&&guidance.length>0&&<div className="control-exec-instructions control-exec-guidance">{guidance.map(([label,text])=><p key={label}><strong>{label}:</strong> {text}</p>)}</div>}
  <LastEntry state={state} record={record}/>
  {expiryControl&&<div className="control-expiry-outcome"><ModeSwitch ariaLabel={en?'Result':'Αποτέλεσμα'} value={allOk?'ok':'items'} onChange={value=>setAllOk(value==='ok')} options={[{value:'ok',label:en?'All in order':'Όλα εντάξει',icon:CheckCircle2},{value:'items',label:words.record,icon:ListChecks}]}/><ExpirySummary rows={rows} record={record} language={language} words={words}/><span className="control-expiry-outcome-tools">{extraButtons}{!allOk&&<Button variant="secondary" onClick={addRow}><Plus size={15}/>{' '}{rows.some(row=>row.fromCatalogue)?words.extra:words.add}</Button>}</span></div>}
  {expiryControl&&allOk
   ?<div className="governance-banner control-expiry-all-ok" role="status"><CheckCircle2 size={17}/><span><strong>{en?'Full compliance':'Πλήρης συμμόρφωση'}</strong> · {en?`No expired, expiring or missing ${words.one}. Save the entry; print the list from «Export» to sign it.`:`Κανένα ληγμένο, κοντόληκτο ή ελλιπές ${words.one}. Πατήστε «Αποθήκευση»· τη λίστα για υπογραφές την τυπώνετε από την «Εξαγωγή».`}</span></div>
   :expiryControl
   ?<ControlExpiryEntry record={record} rows={rows} setRow={setRow} addRow={addRow} removeRow={removeRow} libraries={libraries} history={history} department={department} language={language}/>
   :mode==='checklist'?<ChecklistEntry state={state}/>
   :mode==='list'?<FindingsList state={state}/>
   :<ResultField state={state}/>}
  {!expiryControl&&<div className="control-exec-bottom">
   {/* A medicines/supplies check records each item in its table: no result or points boxes. */}
   {!expiryControl&&<Field label={en?'Result details':'Αναλυτικό αποτέλεσμα'}><textarea value={resultText} onChange={e=>setResultText(e.target.value)} rows={2} placeholder={en?'Optional, the result in words…':'Προαιρετικό, το αποτέλεσμα αναλυτικά…'}/></Field>}
   {!expiryControl&&<Field label={en?'Points checked':'Σημεία ελέγχου'}><textarea value={checkedPoints} onChange={e=>setCheckedPoints(e.target.value)} rows={2} placeholder={en?'Optional, which points were checked…':'Προαιρετικό, ποια σημεία ελέγχθηκαν…'}/></Field>}
  </div>}
  {/* Notes and evidence (owner, 11/12/2026): two small buttons that open their box; open from the start when they
      already hold something or the evidence is required. */}
  <div className="control-exec-extras">
   {!expiryControl&&<div className="control-exec-extras-buttons">{extraButtons}</div>}
   {notesShown&&<Field label={expiryControl?(en?'Notes on the check':'Σημειώσεις ελέγχου'):(en?'Notes':'Σημειώσεις')}><textarea autoFocus={notesOpen&&!notes} value={notes} onChange={e=>setNotes(e.target.value)} rows={2} placeholder={en?'Optional notes…':'Προαιρετικές παρατηρήσεις…'}/></Field>}
   {!isEditing&&evidenceShown&&<ControlEvidencePicker files={evidence} onChange={setEvidence} required={evidenceRequired} language={language}/>}
  </div>
  {/* The page shows the actions as one line beside the save buttons; the correction dialog keeps the box. */}
  {hasFinding&&isEditing&&<ControlDeviationActions text={deviationActions(record,department,language)} language={language}/>}
 </>
}

// The period's required entries are done (owner, 11/12/2026): one card with the latest entry (time, who, result)
// and «Έκτακτη καταχώριση»; the form opens only for an extra entry, with its reason.
function CompletedEntry({state,progress,onExtra}:{state:ExecutionState,progress:PeriodProgress|null,onExtra:()=>void}){
 const {en,language,history,mode,response,answers}=state
 const last=history[0]
 const allOk=last?.structuredData?.allOk===true
 const findings=(last?.structuredData?.rows||[]).filter((row:StructuredRow)=>!row.removedAt&&String(row.finding||'').trim()).length
 const result=!last?'':allOk?(en?'All in order':'Όλα εντάξει'):findings?(en?`${findings} ${findings===1?'finding':'findings'}`:`${findings} ${findings===1?'εύρημα':'ευρήματα'}`):mode==='choice'?answerLabel(last.value,language,answers):mode==='checklist'&&last.structuredData?.rows?checklistSummary(last.structuredData.rows,language):`${last.value||''}${mode==='numeric'&&response.unit?` ${response.unit}`:''}`
 return <div className="governance-banner control-period-complete" role="status"><CheckCircle2 size={17}/><span><strong>{progressCompleteMessage(progress,language)}</strong>{last&&<small className="control-period-last">{formatDateTime(last.at,language)}{last.by?` · ${last.by}`:''}{result?` · ${result}`:''}{last.hasFinding&&!findings?` · ${en?'finding':'εύρημα'}`:''}</small>}</span><Button variant="secondary" onClick={onExtra}>{en?'Extra entry':'Έκτακτη καταχώριση'}</Button></div>
}

// An extra entry («Έκτακτη καταχώριση») once the period's required entries
// are done: only with its reason, recorded as such and not counted.
export function ControlExtraEntryDialog({language,progress,onClose,onConfirm}:{language:string,progress:PeriodProgress|null,onClose:()=>void,onConfirm:(reason:string)=>void}){
 const en=language==='en'
 const [reason,setReason]=useState('')
 return <ObserverDialog width="compact" className="control-extra-card" eyebrow={en?'Extra entry':'Έκτακτη καταχώριση'} title={en?'Record an extra entry':'Καταχώριση πέρα από τις απαιτούμενες'} subtitle={progressCompleteMessage(progress,language)} onClose={onClose} footer={<DialogActions onSave={()=>{if(reason.trim())onConfirm(reason.trim())}} disabled={!reason.trim()} saveLabel={en?'Continue':'Συνέχεια'}/>}>
  <div className="governance-banner warning"><FileWarning size={17}/><span>{en?'An extra entry is kept with its reason and shown as extra. It does not count towards the required entries or the adherence.':'Η έκτακτη καταχώριση φυλάσσεται με την αιτιολογία της και εμφανίζεται ως έκτακτη. Δεν μετρά στις απαιτούμενες καταχωρίσεις ούτε στην τήρηση.'}</span></div>
  <label className="field"><span>{en?'Reason *':'Αιτιολογία *'}</span><textarea autoFocus rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder={en?'e.g. repeat measurement after a deviation':'π.χ. επαναληπτική μέτρηση μετά από απόκλιση'}/></label>
 </ObserverDialog>
}

interface ControlExecutionEditorProps { organizationId:string|null|undefined, record:ControlRecord, department:string, onSave?:(payload:ExecutionPayload)=>unknown, onDraftSaved?:(draft:SavedDraft)=>void, onExportChange?:((items:ExportItem[]|null)=>void)|null, onHeaderMeta?:((meta:ControlHeaderMeta|null)=>void)|null }
export function ControlExecutionEditor({organizationId,record,department,onSave,onDraftSaved,onExportChange,onHeaderMeta}:ControlExecutionEditorProps){
 const state=useControlExecution({organizationId,record,department,onDraftSaved})
 const {en,language,assignment,structured,expiryControl,hasFinding,valid,draftSaved,draftSaving,persistDraft,payload,printDraft,value,notes,rows}=state
 const navigate=useNavigate()
 const [saving,setSaving]=useState(false)
 // The over-entry guard: with the period's entries complete only an extra
 // entry, with its reason, can be saved (the database refuses the rest too).
 const progress=assignmentProgress(record,department)
 const [extraReason,setExtraReason]=useState('')
 const [askExtra,setAskExtra]=useState(false)
 const blocked=Boolean(progress?.complete)&&!extraReason
 async function submit(){if(!valid||saving||blocked)return;setSaving(true);try{await onSave?.(extraReason?{...payload(),extra:{reason:extraReason}}:payload())}finally{setSaving(false)}}
 async function report(){
  const draft=await persistDraft();if(!draft)return
  navigate('/quality/report',{state:{controlSource:{controlId:record.id,controlTitle:record.title,department,scheduledAt:assignment?.nextDueAt,value,notes,hasFinding,rows},limoxisFrom:{path:`/controls/${record.id}?department=${encodeURIComponent(department)}&execute=1`,label:record.title}}})
 }
 const responsible=personLabel(record.assignees?.[department],language)||ownerText(record,language)
 // Deadline, progress, person responsible, the extra entry and the guidance go to the page header (owner, 18/12/2026).
 const deadline=deadlineText(assignment?.nextDueAt?assignmentNextDue(record,department):null,language)
 const progressLine=progress?progressText(progress,language):''
 const guidance=controlGuidance(record,en)
 const guidanceKey=JSON.stringify(guidance)
 const headerMeta=useMemo<ControlHeaderMeta>(()=>({deadline,progress:progressLine,responsible,extraReason,onCancelExtra:()=>setExtraReason(''),guidance:JSON.parse(guidanceKey)}),[deadline,progressLine,responsible,extraReason,guidanceKey])
 useEffect(()=>{if(!onHeaderMeta)return undefined;onHeaderMeta(headerMeta);return()=>onHeaderMeta(null)},[onHeaderMeta,headerMeta])
 // The entry form's print goes to the page header when the page takes it (owner, 7/11/2026).
 const printRef=useRef(printDraft);printRef.current=printDraft
 const exportLabel=expiryControl?(en?'Change form':'Έντυπο αλλαγών'):(en?'Entry form':'Έντυπο καταχώρισης')
 useEffect(()=>{
  if(!onExportChange)return undefined
  onExportChange(structured?[{id:'form',kind:'print',label:exportLabel,onClick:()=>printRef.current()}]:null)
  return()=>onExportChange(null)
 },[onExportChange,structured,exportLabel])
 return <div className="control-execution-page-editor">
  {/* One line: the department and the frequency are already under the title. */}
  {!onHeaderMeta&&<p className="control-exec-meta-line"><ControlEntryMeta meta={headerMeta} language={language}/></p>}
  {blocked&&<CompletedEntry state={state} progress={progress} onExtra={()=>setAskExtra(true)}/>}
  {askExtra&&<ControlExtraEntryDialog language={language} progress={progress} onClose={()=>setAskExtra(false)} onConfirm={reason=>{setExtraReason(reason);setAskExtra(false)}}/>}
  {!blocked&&<><div className="control-exec-main"><ExecutionFields state={state} record={record} department={department}/></div>
  {hasFinding&&!expiryControl&&<div className="governance-banner warning control-finding-banner"><FileWarning size={17}/><span>{en?'This entry contains a finding or an out-of-range value. You can create a related incident report.':'Η καταχώριση περιλαμβάνει εύρημα ή τιμή εκτός ορίων. Μπορείτε να δημιουργήσετε σχετική αναφορά.'}</span></div>}
  <div className="control-execution-page-tools">
   <div className="control-execution-page-secondary-actions">
    <Button variant="quiet" disabled={draftSaving} onClick={persistDraft}><Save size={15}/>{draftSaving?(en?' Saving…':' Αποθήκευση…'):(en?' Save draft':' Αποθήκευση προσωρινά')}</Button>
    {structured&&!onExportChange&&<ExportMenu items={[{id:'form',kind:'print',label:exportLabel,onClick:printDraft}]}/>}
    {hasFinding&&<Button variant="quiet" onClick={report}><FileWarning size={15}/>{en?' Create incident report':' Δημιουργία αναφοράς'}</Button>}
    {draftSaved&&<SignalBadge tone="info">{en?'Draft saved':'Αποθηκευμένο προσωρινά'}</SignalBadge>}
   </div>
   {hasFinding&&<ControlDeviationLine text={deviationActions(record,department,language)} language={language}/>}
   <SaveButton disabled={!valid||saving||blocked} onClick={submit}>{saving?(en?'Saving…':'Αποθήκευση…'):extraReason?(en?'Save extra entry':'Αποθήκευση έκτακτης'):(en?'Save entry':'Αποθήκευση')}</SaveButton>
  </div></>}
 </div>
}

// Correcting a saved entry: the same fields in a dialog, with a confirmation.
interface ControlExecutionModalProps { organizationId:string|null|undefined, record:ControlRecord, department:string, onClose:()=>void, onSave:(payload:ExecutionPayload)=>unknown, initialExecution:ControlExecution }
export function ControlExecutionModal({organizationId,record,department,onClose,onSave,initialExecution}:ControlExecutionModalProps){
 const state=useControlExecution({organizationId,record,department,initialExecution})
 const {en,language,actor,structured,valid,payload,printDraft}=state
 const [confirmed,setConfirmed]=useState(false)
 return <ObserverDialog width={structured?'workspace':'wide'} className="control-execution-card" eyebrow={en?'Edit entry':'Επεξεργασία καταχώρισης'} title={en?(record.titleEn||record.title):record.title} subtitle={`${department} · ${frequencyLabel(assignmentFrequency(record,department),language)} · ${en?'original entry':'αρχική καταχώριση'} ${formatDateTime(initialExecution?.at,language)}`} onClose={onClose} headerActions={structured?<ExportMenu items={[{id:'form',kind:'print',label:en?'Entry form':'Έντυπο καταχώρισης',onClick:printDraft}]}/>:null} footer={<>
  <ChoiceChips className="control-exec-confirm" options={[{value:'confirmed',label:en?'I confirm the corrections are accurate':'Επιβεβαιώνω ότι οι διορθώσεις είναι σωστές'}]} selected={confirmed?['confirmed']:[]} onToggle={()=>setConfirmed(x=>!x)}/>
  <DialogActions onCancel={onClose} onSave={()=>{if(valid&&confirmed)onSave(payload())}} disabled={!confirmed||!valid} saveLabel={en?'Save changes':'Αποθήκευση αλλαγών'}/>
 </>}>
  <div className="control-exec-main"><ExecutionFields state={state} record={record} department={department}/></div>
  {(initialExecution?.evidence?.length as number)>0&&<div className="control-evidence-existing"><span className="lo-field-label">{en?'Evidence':'Τεκμήρια'}</span><ControlEvidenceLinks evidence={initialExecution.evidence} language={language}/></div>}
  <small className="control-exec-hint">{en?`Edited by ${actor.name}`:`Επεξεργασία από ${actor.name}`}</small>
 </ObserverDialog>
}
