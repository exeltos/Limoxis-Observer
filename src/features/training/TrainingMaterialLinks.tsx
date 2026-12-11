import { useState } from 'react'
import { ExternalLink,Link2,Trash2 } from 'lucide-react'
import { Field } from '../../design-system/Field'
import { FormSubmit,useFormValidation } from '../../design-system/FormValidation'
import { ObserverDialog } from '../../design-system/ObserverDialog'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { ActionButton } from '../../design-system/ActionButton'
import { MATERIAL_LINK_MAX_LENGTH,MATERIAL_TITLE_MAX_LENGTH,materialLinkValid,normalizeMaterialLink } from './trainingMaterialLinks'
import type { TrainingMaterial } from './trainingTypes'

// «Προσθήκη συνδέσμου» (owner, 11/12/2026): the small window with Τίτλος and Σύνδεσμος, the button beside the upload
// and a link's line in «Εκπαιδευτικό υλικό». The link opens in a new tab for everyone who sees the programme.
interface LinkDialogProps { en: boolean, busy?: boolean, material?: TrainingMaterial|null, onClose: ()=>void, onSave: (value: {title: string,url: string})=>void }
export function TrainingMaterialLinkDialog({en,busy=false,material=null,onClose,onSave}: LinkDialogProps){
 const tr=(el: string,enText: string)=>en?enText:el
 const [title,setTitle]=useState(''),[url,setUrl]=useState('')
 // A FileMaker material keeps its title: only its link is asked.
 const form=useFormValidation([
  !material&&{key:'title',label:tr('Τίτλος','Title'),valid:Boolean(title.trim())},
  {key:'url',label:tr('Σύνδεσμος','Link'),valid:materialLinkValid(url),message:url.trim()?tr('Ο σύνδεσμος πρέπει να ξεκινά με http:// ή https://, χωρίς κενά.','The link must start with http:// or https://, without spaces.'):undefined},
 ])
 const save=()=>onSave({title:title.trim(),url:normalizeMaterialLink(url)})
 return <ObserverDialog width="compact" className="training-material-link-dialog" eyebrow={tr('Εκπαιδευτικό υλικό','Training material')} title={material?tr('Σύνδεσμος υλικού','Material link'):tr('Προσθήκη συνδέσμου','Add link')} subtitle={tr('Για βίντεο ή μεγάλα αρχεία: ανεβάστε τα στο OneDrive ή στο YouTube και επικολλήστε εδώ τον σύνδεσμο.','For videos or large files: upload them to OneDrive or YouTube and paste the link here.')} onClose={onClose}
  footer={<FormSubmit form={form} icon={false} disabled={busy} loading={busy} onSubmit={save}>{tr('Προσθήκη','Add')}</FormSubmit>}>
  <div ref={form.scopeRef} className="training-material-link-fields">
   {material?<div className="field"><span className="field-label lo-field-label">{tr('Υλικό','Material')}</span><strong>{material.title}</strong></div>
   :<Field label={tr('Τίτλος','Title')} {...form.field('title')}><input autoFocus value={title} maxLength={MATERIAL_TITLE_MAX_LENGTH} onChange={event=>setTitle(event.target.value)} placeholder={tr('π.χ. Βίντεο υγιεινής χεριών','e.g. Hand hygiene video')}/></Field>}
   <Field label={tr('Σύνδεσμος','Link')} hint={tr('Ξεκινά με https:// (OneDrive, YouTube ή άλλη σελίδα).','Starts with https:// (OneDrive, YouTube or another page).')} {...form.field('url')}><input type="url" inputMode="url" autoFocus={Boolean(material)} value={url} maxLength={MATERIAL_LINK_MAX_LENGTH} onChange={event=>setUrl(event.target.value)} placeholder="https://"/></Field>
  </div>
 </ObserverDialog>
}

// The button beside «Προσθήκη συνημμένου».
export function AddMaterialLinkButton({en,disabled=false,onClick}: {en: boolean,disabled?: boolean,onClick: ()=>void}){
 const label=en?'Add link':'Προσθήκη συνδέσμου'
 return <ActionButton tone="neutral" label={label} disabled={disabled} onClick={onClick}><Link2 size={15}/><span>{label}</span></ActionButton>
}

// A link's line: its title, «Άνοιγμα» in a new tab and, for who can add links, «⋯» › «Αφαίρεση συνδέσμου».
export function MaterialLinkItem({en,item,busy=false,onRemove}: {en: boolean,item: TrainingMaterial,busy?: boolean,onRemove?: (item: TrainingMaterial)=>void}){
 const url=normalizeMaterialLink(item.url)
 return <li className="training-material-link-item"><Link2 size={14} aria-hidden="true"/><strong title={item.title||url}>{item.title||url}</strong>
  <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} aria-hidden="true"/>{en?'Open':'Άνοιγμα'}</a>
  {onRemove&&<OverflowMenu label={en?'Link actions':'Ενέργειες συνδέσμου'} items={[{id:'remove',label:en?'Remove link':'Αφαίρεση συνδέσμου',icon:Trash2,tone:'danger',disabled:busy,onClick:()=>onRemove(item)}]}/>}
 </li>
}
