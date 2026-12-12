import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react'
import { Eye, FilePlus2, LoaderCircle, Paperclip, Pencil, Trash2 } from 'lucide-react'
import { useLanguage,translate} from '../core/i18n/LanguageContext'
import { useFeedback } from '../core/feedback/FeedbackContext'
import { cloudAttachmentsEnabled, loadAttachments, uploadAttachment, updateAttachmentMetadata, deleteAttachment, getAttachmentUrl } from '../core/attachments/attachmentService'
import { ATTACHMENT_MAX_BYTES, fileTooLargeErrorMessage, isFileTooLargeError, prepareUploadFile, uploadContextOf, uploadLimitHint, type UploadContext } from '../core/attachments/uploadLimits'
import { ActionButton } from './ActionButton'
import { OverflowMenu } from './OverflowMenu'
import { ObserverDialog, DialogActions } from './ObserverDialog'
import './AttachmentField.css'

// A file of a record: in the cloud (storagePath) or held in the page (objectUrl / dataUrl).
export interface AttachmentFile {
  id: string
  name?: string
  size?: number
  type?: string
  objectUrl?: string
  dataUrl?: string
  url?: string
  storagePath?: string
  category?: string
  description?: string
}

// [code, label] — the label is a translation key, or the text itself for employee documents.
export type CategoryList = Array<[code: string, label: string]>

// The file being added or edited in the dialog.
interface AttachmentEditor {
  mode: 'add' | 'edit'
  id: string | null
  file: File | null
  name: string
  category: string
  description: string
  stagedAttachment: AttachmentFile | null
  dataUrl?: string
  // A file over the limit: the message stays in the dialog (and as a toast) until another file is chosen.
  sizeError?: string
}

const defaultCategories: CategoryList=[
  ['generalDocument','generalDocument'],
  ['medicalReport','medicalReport'],
  ['laboratoryDocument','laboratoryDocument'],
  ['correspondence','correspondence'],
  ['photo','photo'],
  ['other','other'],
]

export const employeeDocumentCategories: Record<'el' | 'en', CategoryList>={
  el:[
    ['certification','Πιστοποίηση'],
    ['employmentCertificate','Βεβαίωση εργασίας'],
    ['professionalLicense','Άδεια άσκησης επαγγέλματος'],
    ['degree','Πτυχίο / τίτλος σπουδών'],
    ['trainingCertificate','Πιστοποιητικό εκπαίδευσης'],
    ['identityDocument','Έγγραφο ταυτοποίησης'],
    ['medicalDocument','Ιατρικό έγγραφο'],
    ['other','Άλλο έγγραφο'],
  ],
  en:[
    ['certification','Certification'],
    ['employmentCertificate','Employment certificate'],
    ['professionalLicense','Professional licence'],
    ['degree','Degree / qualification'],
    ['trainingCertificate','Training certificate'],
    ['identityDocument','Identity document'],
    ['medicalDocument','Medical document'],
    ['other','Other document'],
  ],
}

interface AttachmentFieldProps {
  disabled?: boolean
  value?: AttachmentFile[]
  onChange?: (files: AttachmentFile[]) => void
  accept?: string
  categories?: CategoryList
  organizationId?: string | null
  entityType?: string | null
  entityId?: string | null
  // Beside the add-file button (e.g. the training material's add-link button).
  extraActions?: ReactNode
  // Where the files go, for the advice of a file over the limit (the training material points to its add-link button).
  uploadContext?: UploadContext
}

export function AttachmentField({
  disabled=false,
  value=[],
  onChange=()=>{},
  accept,
  categories=defaultCategories,
  organizationId=null,
  entityType=null,
  entityId=null,
  extraActions=null,
  uploadContext,
}: AttachmentFieldProps){
  const {t,language}=useLanguage()
  const {confirm,notify}=useFeedback()
  const employeeDocumentMode=entityType==='employee-certificate'
  const effectiveCategories=employeeDocumentMode?employeeDocumentCategories[language==='en'?'en':'el']:categories
  const employeeDocumentTypeLabel=translate('copy.attachmentCopy.documentType',language==='en'?'en':'el')
  const cloudMode = cloudAttachmentsEnabled() && Boolean(organizationId) && Boolean(entityType) && Boolean(entityId)
  const [files,setFiles]=useState<AttachmentFile[]>(value)
  const [cloudLoading,setCloudLoading]=useState(cloudMode)
  const [cloudError,setCloudError]=useState<Error|null>(null)
  const [editor,setEditor]=useState<AttachmentEditor|null>(null)
  const [busy,setBusy]=useState(false)

  useEffect(()=>{ if(!cloudMode) setFiles(value) },[value,cloudMode])

  useEffect(()=>{
    if(!cloudMode)return
    let cancelled=false
    setCloudLoading(true); setCloudError(null)
    loadAttachments(organizationId,entityType,entityId)
      .then(rows=>{ if(!cancelled)setFiles(rows) })
      .catch(err=>{ if(!cancelled)setCloudError(err) })
      .finally(()=>{ if(!cancelled)setCloudLoading(false) })
    return ()=>{ cancelled=true }
  },[cloudMode,organizationId,entityType,entityId])

  function beginAdd(){
    setEditor({mode:'add',id:null,file:null,name:'',category:effectiveCategories[0]?.[0]||'other',description:'',stagedAttachment:null,dataUrl:''})
  }
  function beginEdit(file: AttachmentFile){
    setEditor({
      mode:'edit',
      id:file.id,
      file:null,
      name:file.name||'',
      category:file.category||effectiveCategories[0]?.[0]||'other',
      description:file.description||'',
      stagedAttachment:null,
    })
  }
  // A file over the limit (50 MB, uploadLimits): said at once, in the dialog and as a toast, with how to make it fit.
  const sizeContext=uploadContext||uploadContextOf(entityType)
  function rejectLarge(error: unknown){
    const message=isFileTooLargeError(error)?fileTooLargeErrorMessage(error,language,sizeContext):''
    setEditor(current=>current?{...current,file:null,name:'',dataUrl:'',stagedAttachment:null,sizeError:message}:current)
    notify(message||t('actionFailed')||'Upload failed.','danger')
  }
  async function chooseFile(event: ChangeEvent<HTMLInputElement>){
    const picked=event.target.files?.[0]||null
    event.target.value=''
    if(!picked||busy)return
    setEditor(current=>current?{...current,file:picked,name:picked.name,dataUrl:'',stagedAttachment:null,sizeError:''}:current)
    if(cloudMode){
      setBusy(true)
      try{
        const snapshot=editor
        const file=picked
        const added=await uploadAttachment(organizationId,entityType,entityId,file,{category:snapshot?.category||effectiveCategories[0]?.[0]||'other',description:(snapshot?.description||'').trim()})
        setEditor(current=>current?{...current,file:null,id:added.id,name:added.name||file.name,stagedAttachment:added}:current)
      }catch(error){
        rejectLarge(error)
      }finally{
        setBusy(false)
      }
      return
    }
    // Kept in the page (the demo, a form before its record exists): the same photo compression and limit.
    let file=picked
    setBusy(true)
    try{file=await prepareUploadFile(picked)}catch(error){setBusy(false);rejectLarge(error);return}
    setBusy(false)
    setEditor(current=>current?{...current,file,name:file.name}:current)
    if(file.size<=4*1024*1024){
      setBusy(true)
      const reader=new FileReader()
      reader.onload=()=>{setEditor(current=>current?{...current,dataUrl:String(reader.result||'')}:current);setBusy(false)}
      reader.onerror=()=>setBusy(false)
      reader.readAsDataURL(file)
    }
  }
  async function closeEditor(){
    if(busy)return
    if(cloudMode&&editor?.mode==='add'&&editor?.stagedAttachment?.id){
      setBusy(true)
      try{await deleteAttachment(editor.stagedAttachment.id)}catch(error){void error}finally{setBusy(false);setEditor(null)}
      return
    }
    setEditor(null)
  }
  async function saveEditor(){
    if(!editor||busy)return
    if(editor.mode==='add'&&cloudMode&&!editor.stagedAttachment)return
    if(editor.mode==='add'&&!cloudMode&&!editor.file)return
    if(cloudMode){
      setBusy(true)
      try{
        if(editor.mode==='add'){
          const updated=await updateAttachmentMetadata(editor.stagedAttachment!.id,{category:editor.category,description:editor.description.trim()})
          const next=[...files,updated]
          setFiles(next); onChange(next)
        }else{
          const updated=await updateAttachmentMetadata(editor.id,{category:editor.category,description:editor.description.trim()})
          const next=files.map(f=>f.id===editor.id?updated:f)
          setFiles(next); onChange(next)
        }
        setEditor(null)
      }catch{
        notify(t('actionFailed')||(editor.mode==='add'?'Upload failed.':'Update failed.'),'danger')
      }finally{
        setBusy(false)
      }
      return
    }
    let next: AttachmentFile[]
    if(editor.mode==='add'){
      const file=editor.file as File
      const added={
        id:`${file.name}-${file.lastModified}-${file.size}-${Date.now()}`,
        name:file.name,
        size:file.size,
        type:file.type,
        objectUrl:URL.createObjectURL(file),
        dataUrl:editor.dataUrl||'',
        category:editor.category,
        description:editor.description.trim(),
      }
      next=[...files,added]
    }else{
      next=files.map(file=>file.id===editor.id?{
        ...file,
        category:editor.category,
        description:editor.description.trim(),
      }:file)
    }
    setFiles(next)
    onChange(next)
    setEditor(null)
  }
  async function remove(id: string){
    const ok=await confirm({title:t('delete'),message:t('deleteConfirm'),confirmLabel:t('delete'),danger:true})
    if(!ok)return
    if(cloudMode){
      setBusy(true)
      try{
        await deleteAttachment(id)
        const next=files.filter(file=>file.id!==id)
        setFiles(next); onChange(next)
        notify(t('actionCompleted'),'success')
      }catch{
        notify(t('actionFailed')||'Could not delete the file.','danger')
      }finally{
        setBusy(false)
      }
      return
    }
    const target=files.find(file=>file.id===id)
    if(target?.objectUrl)URL.revokeObjectURL(target.objectUrl)
    const next=files.filter(file=>file.id!==id)
    setFiles(next)
    onChange(next)
    notify(t('actionCompleted'),'success')
  }
  async function view(file: AttachmentFile){
    if(cloudMode&&file.storagePath){
      const previewWindow=window.open('about:blank','_blank')
      try{
        const url=await getAttachmentUrl(file.storagePath)
        if(!url){previewWindow?.close();return}
        if(previewWindow){
          previewWindow.opener=null
          previewWindow.location.href=url
        }else{
          window.location.assign(url)
        }
      }catch{
        previewWindow?.close()
        notify(t('actionFailed')||'Could not open the file.','danger')
      }
      return
    }
    if(file.dataUrl||file.objectUrl||file.url)window.open(file.dataUrl||file.objectUrl||file.url,'_blank','noopener,noreferrer')
  }
  const categoryLabel=(code?: string)=>{
    const row=effectiveCategories.find(([value])=>value===code)
    if(employeeDocumentMode)return row?.[1]||code||'—'
    return t(row?.[1]||code||'other')
  }
  const canView=(file: AttachmentFile)=>cloudMode?Boolean(file.storagePath):Boolean(file.dataUrl||file.objectUrl||file.url)
  const addReady=editor?.mode==='add'?(cloudMode?Boolean(editor.stagedAttachment):Boolean(editor.file)):true

  return <div className="attachment-field attachment-field-v2">
    {(files.length>0||cloudLoading)&&<div className="attachment-heading"><Paperclip size={16}/><strong>{employeeDocumentMode?(translate('copy.attachmentCopy.documentsCertifications',language==='en'?'en':'el')):t('attachments')}</strong><span>{files.length}</span></div>}

    {cloudMode&&cloudLoading&&<div className="inline-empty">{t('loading')||'…'}</div>}
    {cloudMode&&cloudError&&<div className="data-access-state error" role="alert">{t('loadFailed')||'Could not load attachments.'}</div>}

    {/* Nothing attached: one quiet line with the button beside it, not a heading, a count and a grey box. */}
    {!cloudLoading&&!cloudError&&files.length===0&&<div className="attachment-empty-row"><Paperclip size={16} aria-hidden="true"/><span>{t('noAttachments')}</span>{!disabled&&<ActionButton tone="neutral" label={t('addAttachment')} disabled={busy} onClick={beginAdd}><FilePlus2 size={15}/><span>{employeeDocumentMode?(translate('copy.attachmentCopy.addDocument',language==='en'?'en':'el')):t('addAttachment')}</span></ActionButton>}{!disabled&&extraActions}</div>}

    {!cloudLoading&&files.length>0&&<div className="attachment-list">
      {files.map(file=><div key={file.id} className="attachment-row attachment-row-v2">
        <div className="attachment-file-info">
          <strong className={canView(file)?'attachment-open-target':''} title={file.name} role={canView(file)?'button':undefined} tabIndex={canView(file)?0:undefined} onClick={()=>canView(file)&&view(file)} onKeyDown={event=>{if(canView(file)&&(event.key==='Enter'||event.key===' ')){event.preventDefault();view(file)}}}>{file.name}</strong>
          <div><span className="attachment-category">{categoryLabel(file.category)}</span>{file.description&&<small>{file.description}</small>}</div>
        </div>
        <div className="attachment-actions">
          <OverflowMenu label={t('attachmentActionsLabel')} items={[
            {id:'view',label:t('viewAttachment'),icon:Eye,disabled:busy||!canView(file),onClick:()=>view(file)},
            !disabled&&{id:'edit',label:t('edit'),icon:Pencil,disabled:busy,onClick:()=>beginEdit(file)},
            !disabled&&{id:'delete',label:t('delete'),icon:Trash2,tone:'danger',separatorBefore:true,disabled:busy,onClick:()=>remove(file.id)},
          ]}/>
        </div>
      </div>)}
    </div>}

    {!disabled&&!cloudLoading&&files.length>0&&<div className="attachment-add-row"><ActionButton tone="neutral" label={t('addAttachment')} disabled={busy} onClick={beginAdd}><FilePlus2 size={15}/><span>{employeeDocumentMode?(translate('copy.attachmentCopy.addDocument',language==='en'?'en':'el')):t('addAttachment')}</span></ActionButton>{extraActions}</div>}

    {editor&&<ObserverDialog
      eyebrow={employeeDocumentMode?(translate('copy.attachmentCopy.employeeDocuments',language==='en'?'en':'el')):t('attachments')}
      title={editor.mode==='add'?(employeeDocumentMode?(translate('copy.attachmentCopy.newDocument',language==='en'?'en':'el')):t('newAttachment')):t('editAttachment')}
      onClose={closeEditor}
      width="standard"
      className="attachment-editor-dialog"
      footer={<DialogActions onSave={saveEditor} saveLabel={t('save')} disabled={busy||!addReady}/>}>
      <div className="attachment-editor-grid">
        {editor.mode==='add'&&<label className="attachment-file-picker field">
          <span>{t('file')}</span>
          <input type="file" accept={accept} disabled={busy} onChange={chooseFile}/>
          <div className={(editor.file||editor.stagedAttachment)?'has-file':''}>{busy?<LoaderCircle className="lo-inline-spinner" size={16}/>:<FilePlus2 size={16}/>}<strong>{editor.name||t('selectFile')}</strong></div>
        </label>}
        {editor.mode==='edit'&&<div className="attachment-current-file"><span>{t('file')}</span><strong>{editor.name}</strong></div>}
        <label className="field"><span>{employeeDocumentMode?employeeDocumentTypeLabel:t('documentCategory')}</span><select disabled={busy} value={editor.category} onChange={e=>setEditor(x=>x&&({...x,category:e.target.value}))}>{effectiveCategories.map(([value,label])=><option key={value} value={value}>{employeeDocumentMode?label:t(label)}</option>)}</select></label>
        {editor.mode==='add'&&(editor.sizeError?<p className="attachment-size-error" role="alert">{editor.sizeError}</p>:<p className="attachment-size-hint">{uploadLimitHint(ATTACHMENT_MAX_BYTES,language)}</p>)}
        <label className="attachment-editor-description field"><span>{t('description')}</span><textarea disabled={busy} rows={3} value={editor.description} onChange={e=>setEditor(x=>x&&({...x,description:e.target.value}))} placeholder={employeeDocumentMode?(translate('copy.attachmentCopy.optionalTitleIssuerOrNote',language==='en'?'en':'el')):t('attachmentDescriptionPlaceholder')}/></label>
        {busy&&<div className="attachment-upload-progress" role="status" aria-live="polite"><LoaderCircle size={22}/><span>{editor.mode==='add'?t('uploading'):t('saving')}</span></div>}
      </div>
    </ObserverDialog>}
  </div>
}
