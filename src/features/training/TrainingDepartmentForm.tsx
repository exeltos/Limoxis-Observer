import './trainingProgramView.css'
import { useState } from 'react'
import { GraduationCap } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { Button } from '../../design-system/Button'
import { SaveButton } from '../../design-system/SaveButton'
import { AttachmentField,type AttachmentFile } from '../../design-system/AttachmentField'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { TrainingProgramForm,trainingDeliveryKindLabel } from './TrainingProgramForm'
import { amendmentReasonValid,DEPARTMENT_TRAINING_KIND,departmentProgramLocked,departmentTrainingDraft,departmentTrainingIsValid } from './trainingDepartmentPrograms'
import { saveDepartmentTrainingAsync,uploadQueuedProgramFilesAsync } from './trainingDepartmentService'
import type { TrainingState } from './trainingData'
import type { TrainingDepartment } from './trainingMyView'
import type { TrainingEmployee, TrainingProgram, TrainingProgramDraft } from './trainingTypes'

// «Νέα εκπαίδευση τμήματος» and its «Επεξεργασία» (owner, 21/11/2026; 11/12/2026 for every department head): the
// training of the head's own department. The programme form without what the department does not choose: the type is
// «Ενδοτμηματική», the organiser the department, no cost and no knowledge test (TrainingProgramForm departmentMode).
// A head with two departments chooses «Τμήμα εκπαίδευσης»; a new training takes its material already here (the files
// wait in the page and are uploaded right after the save); a completed or cancelled training is changed only with
// «Αιτιολογία τροποποίησης» (kept in the programme's history). Saved through saveDepartmentTrainingAsync (the database
// checks the role, the department, the dates and the reason again).
interface TrainingDepartmentFormProps { language: string, organizationId: string|null, department: TrainingDepartment, departments?: TrainingDepartment[], employees?: TrainingEmployee[], program?: TrainingProgram|null, initialReason?: string, onCancel: ()=>void, onSaved: (state: TrainingState,key: string)=>void }
export function TrainingDepartmentForm({language,organizationId,department,departments=[],employees=[],program=null,initialReason='',onCancel,onSaved}: TrainingDepartmentFormProps){
 const en=language==='en',tr=(el: string,enText: string)=>en?enText:el
 const {notify,notifyError}=useFeedback()
 const choices=departments.length?departments:[department]
 const [departmentId,setDepartmentId]=useState(department.id)
 const chosen=choices.find(item=>item.id===departmentId)||department
 const [draft,setDraft]=useState<TrainingProgramDraft>(()=>program?{...program,durationHours:program.durationHours??'',validMonths:program.validMonths??'',passScore:''}:departmentTrainingDraft(department,language))
 const [queued,setQueued]=useState<AttachmentFile[]>([]),[reason,setReason]=useState(initialReason)
 const [saving,setSaving]=useState(false)
 const locked=departmentProgramLocked(program)
 const valid=departmentTrainingIsValid(draft)&&(!locked||amendmentReasonValid(reason))
 const nameOf=(item: TrainingDepartment)=>en&&item.nameEn?item.nameEn:item.name
 const departmentName=nameOf(chosen)
 // Another department: the audience follows it while it is still the previous department's name.
 function chooseDepartment(id: string){
  const next=choices.find(item=>item.id===id)
  if(!next)return
  setDraft(current=>({...current,owner:next.name,audience:!current.audience||current.audience===chosen.name||current.audience===chosen.nameEn?(en&&next.nameEn?next.nameEn:next.name):current.audience}))
  setDepartmentId(id)
 }
 async function save(){
  if(!valid||saving)return
  setSaving(true)
  try{
   const {state,key,dbId}=await saveDepartmentTrainingAsync(organizationId,draft,chosen,{reason})
   const uploaded=await uploadQueuedProgramFilesAsync(organizationId,{id:key,dbId:dbId||state.programs.find(item=>item.id===key)?.dbId||null},queued)
   notify(program?(locked?tr('Η τροποποίηση καταχωρίστηκε με την αιτιολογία της.','The amendment was recorded with its reason.'):tr('Η εκπαίδευση τμήματος ενημερώθηκε.','The department training was updated.')):tr('Η εκπαίδευση τμήματος δημιουργήθηκε. Επιλέξτε τους συμμετέχοντες.','The department training was created. Choose the participants.'),'success')
   if(uploaded.failed)notify(en?`${uploaded.failed} file(s) could not be uploaded; add them from the training’s page.`:`${uploaded.failed} ${uploaded.failed===1?'αρχείο δεν ανέβηκε':'αρχεία δεν ανέβηκαν'}· προσθέστε τα από τη σελίδα της εκπαίδευσης.`,'warning')
   onSaved(uploaded.state||state,key)
  }
  catch(error){notifyError(error,'save',{operation:'training_department_save'})}
  finally{setSaving(false)}
 }
 // A training imported from FileMaker keeps its own type (e.g. «Εσωτερική»): the subtitle says it.
 const ownKind=program?.deliveryKind&&program.deliveryKind!==DEPARTMENT_TRAINING_KIND?trainingDeliveryKindLabel(program.deliveryKind,language):''
 const title=program?(locked?tr('Τροποποίηση με αιτιολογία','Amend with a reason'):tr('Επεξεργασία εκπαίδευσης τμήματος','Edit department training')):tr('Νέα εκπαίδευση τμήματος','New department training')
 return <Page><EntityRecordShell className="training-create-shell training-department-form" avatar={<GraduationCap size={19}/>} eyebrow={departmentName} title={title} subtitle={ownKind?`${ownKind} · ${tr(`διοργάνωση: ${chosen.name}`,`organised by ${departmentName}`)}`:tr(`Ενδοτμηματική εκπαίδευση · διοργάνωση: ${chosen.name}`,`Intra-departmental training · organised by ${departmentName}`)} tabs={[]} activeTab="" onTabChange={()=>{}} onBack={onCancel} backLabel={tr('Πίσω','Back')}>
  <div className="record-section training-create-form">
   {choices.length>1&&<div className="entry-grid"><label><span>{tr('Τμήμα εκπαίδευσης *','Department of the training *')}</span><select value={departmentId} disabled={saving} onChange={event=>chooseDepartment(event.target.value)}>{choices.map(item=><option key={item.id} value={item.id}>{nameOf(item)}</option>)}</select></label></div>}
   <TrainingProgramForm departmentMode value={draft} onChange={setDraft} language={language} employees={employees} departments={[{name:chosen.name}]}/>
   {!program&&<div className="training-program-view-block"><h4>{tr('Εκπαιδευτικό υλικό','Training material')}</h4><AttachmentField value={queued} onChange={setQueued} disabled={saving}/></div>}
   {locked&&<div className="entry-grid"><label className="entry-span-2"><span>{tr('Αιτιολογία τροποποίησης *','Reason for the amendment *')}</span><textarea rows={3} maxLength={2000} value={reason} disabled={saving} onChange={event=>setReason(event.target.value)} placeholder={tr('Γιατί αλλάζει μια εκπαίδευση που έχει ολοκληρωθεί ή ακυρωθεί (καταγράφεται στο ιστορικό).','Why a completed or cancelled training changes (kept in its history).')}/></label></div>}
   <div className="inline-edit-footer"><Button variant="secondary" onClick={onCancel} disabled={saving}>{tr('Ακύρωση','Cancel')}</Button><SaveButton loading={saving} disabled={!valid||saving} onClick={save}>{program?tr('Αποθήκευση','Save'):tr('Αποθήκευση και συμμετέχοντες','Save and choose participants')}</SaveButton></div>
  </div>
 </EntityRecordShell></Page>
}
