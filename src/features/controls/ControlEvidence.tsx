import { previewFile } from '../../design-system/printPreview'
import './controlsScreens.css'
import { useRef,useState } from 'react'
import { FilePlus2,ListChecks,Paperclip,Trash2 } from 'lucide-react'
import { getAttachmentUrl } from '../../core/attachments/attachmentService'
import { prepareUploadFiles } from '../../core/attachments/uploadLimits'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { Button } from '../../design-system/Button'
import { IconButton } from '../../design-system/IconButton'
import './controlEvidence.css'
import type { EvidenceItem } from './controlTypes'

const ACCEPT='image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt'
const MAX_BYTES=15*1024*1024
const fmtSize=(bytes:number)=>bytes>=1024*1024?`${(bytes/1024/1024).toFixed(1)} MB`:`${Math.max(1,Math.round((bytes||0)/1024))} KB`

// Files chosen while recording a control. They are uploaded only when the
// entry is saved, so a cancelled entry leaves nothing behind.
interface ControlEvidencePickerProps { files:File[], onChange:(files:File[])=>void, required?:boolean, language?:string }
export function ControlEvidencePicker({files,onChange,required=false,language='el'}:ControlEvidencePickerProps){
 const en=language==='en'
 const inputRef=useRef<HTMLInputElement>(null)
 const {notify}=useFeedback()
 // Photos are made smaller first; a file still over 15 MB is skipped with its size and a tip (uploadLimits).
 async function add(list:File[]){
  const {accepted,message}=await prepareUploadFiles(list,MAX_BYTES,language)
  if(message)notify(message,'error')
  onChange([...files,...accepted])
 }
 return <section className={`control-evidence-section ${required&&!files.length?'missing':''}`.trim()}>
  <div className="control-evidence-heading">
   <div><strong><Paperclip size={15} aria-hidden="true"/>{en?'Evidence':'Τεκμήρια'}{required&&' *'}</strong><small>{required?(en?'This check needs a photo or file as proof, e.g. the sterilizer printout or the logger strip.':'Ο έλεγχος χρειάζεται φωτογραφία ή αρχείο ως απόδειξη, π.χ. εκτύπωση αποστειρωτή ή ταινία καταγραφικού.'):(en?'Optional photo or file attached to this entry.':'Προαιρετική φωτογραφία ή αρχείο για την καταχώριση.')}</small></div>
   <Button variant="quiet" onClick={()=>inputRef.current?.click()}><FilePlus2 size={15}/>{en?' Add file':' Προσθήκη αρχείου'}</Button>
   <input ref={inputRef} type="file" multiple accept={ACCEPT} hidden onChange={e=>{void add([...(e.target.files||[])]);e.target.value=''}}/>
  </div>
  {files.length>0
   ? <ul className="control-evidence-list">{files.map((file,index)=><li key={`${file.name}-${index}`}><Paperclip size={14} aria-hidden="true"/><span>{file.name}</span><small>{fmtSize(file.size)}</small><IconButton size="sm" label={en?`Remove ${file.name}`:`Αφαίρεση ${file.name}`} onClick={()=>onChange(files.filter((_,i)=>i!==index))}><Trash2 size={14}/></IconButton></li>)}</ul>
   : required&&<div className="control-evidence-missing">{en?'Add at least one file to save the entry.':'Προσθέστε τουλάχιστον ένα αρχείο για να αποθηκευτεί η καταχώριση.'}</div>}
 </section>
}

// What to do when the result deviates, as set on the control definition.
export function ControlDeviationActions({text,language='el'}:{text:string,language?:string}){
 if(!text)return null
 const en=language==='en'
 return <div className="governance-banner danger control-deviation-actions" role="note"><ListChecks size={17} aria-hidden="true"/><div><strong>{en?'Actions on deviation':'Ενέργειες σε απόκλιση'}</strong><p>{text}</p></div></div>
}

// The same actions as one short line beside the save buttons (owner, 17/12/2026: the box took room from the list);
// a click shows the whole text, the tooltip shows it too.
export function ControlDeviationLine({text,language='el'}:{text:string,language?:string}){
 const [open,setOpen]=useState(false)
 if(!text)return null
 const en=language==='en'
 return <button type="button" className={`control-deviation-line${open?' is-open':''}`} aria-expanded={open} title={open?undefined:text} onClick={()=>setOpen(value=>!value)}><ListChecks size={15} aria-hidden="true"/><strong>{en?'On deviation:':'Σε απόκλιση:'}</strong><span>{text}</span></button>
}

// Evidence saved with an execution: opens a fresh signed link on click.
export function ControlEvidenceLinks({evidence=[],language='el'}:{evidence?:EvidenceItem[],language?:string}){
 const {notify}=useFeedback()
 if(!evidence.length)return null
 const en=language==='en'
 // The file opens in the preview inside the app (owner, 13/12/2026).
 function open(item:EvidenceItem){
  const path=item.storagePath
  if(!path)return
  previewFile({name:item.name||path.split('/').pop()||'file',load:()=>getAttachmentUrl(path)},{onError:()=>notify(en?'The file could not be opened.':'Δεν ήταν δυνατό το άνοιγμα του αρχείου.','error')})
 }
 return <span className="control-evidence-links">{evidence.map((item,index)=>item.storagePath
  ? <button key={index} type="button" className="control-evidence-link" onClick={event=>{event.stopPropagation();void open(item)}} title={item.name}><Paperclip size={12} aria-hidden="true"/>{item.name}</button>
  : <span key={index} className="control-evidence-link" title={item.name}><Paperclip size={12} aria-hidden="true"/>{item.name}</span>)}</span>
}
