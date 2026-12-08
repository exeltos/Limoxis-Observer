import './managementScreens.css'
import { useMemo,useState } from 'react'
import { ArrowDown,ArrowUp,ClipboardList,Eye,Pencil,Plus,Trash2 } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { IconButton } from '../../design-system/IconButton'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { RegistryTable } from '../../design-system/RegistryTable'
import { EntityRecordShell } from '../../design-system/EntityRecordShell'
import { ObserverDialog,DialogActions } from '../../design-system/ObserverDialog'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { loadSnapshot,saveSnapshot } from '../../core/data/repository'
import { DEFAULT_TRAINER_FEEDBACK_TEMPLATE } from '../training/trainingFeedbackTemplate'
import { EpiQuestionnaireRegistryCells,EpiQuestionnaireSettings,useEpiSettings } from './EpiQuestionnaireSettings'

type Question = { id: string, label: string, type: string, required: boolean, options: string[] }
type Questionnaire = { id: string, title: string, category: string, status: string, questions: Question[] }
// A questionnaire as stored by an older version (titles and labels per language).
type StoredQuestion = Partial<Question> & { labelEl?: string, labelEn?: string }
type StoredQuestionnaire = Partial<Omit<Questionnaire, 'questions'>> & { titleEl?: string, titleEn?: string, questions?: StoredQuestion[] }
type Editor = { kind: 'questionnaire', mode: string, draft: Questionnaire } | { kind: 'question', mode: string, questionnaireId: string, draft: Question }
const EPI_ROW: Questionnaire={id:'epi-system',title:'',category:'surveillance',status:'active',questions:[]}
const STORE='management_questionnaires_v1'
const types: Record<string,{el: string,en: string}>={rating:{el:'Κλίμακα 1–5',en:'Rating 1–5'},yesno:{el:'Ναι / Όχι',en:'Yes / No'},single:{el:'Μία επιλογή',en:'Single choice'},multiple:{el:'Πολλαπλή επιλογή',en:'Multiple choice'},text:{el:'Ελεύθερο κείμενο',en:'Free text'}}
const id=(prefix: string)=>`${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,7)}`
export const PERFORMANCE_EVALUATION_QUESTIONNAIRE: Questionnaire={id:'employee-performance-evaluation',title:'Αξιολόγηση απόδοσης εργαζομένου',category:'evaluation',status:'active',questions:[{id:'professional-competence',label:'Επαγγελματική επάρκεια',type:'rating',required:true,options:[]},{id:'quality-accuracy',label:'Ποιότητα & ακρίβεια εργασίας',type:'rating',required:true,options:[]},{id:'procedures-protocols',label:'Τήρηση διαδικασιών / πρωτοκόλλων',type:'rating',required:true,options:[]},{id:'patient-safety-ipc',label:'Ασφάλεια ασθενών & πρόληψη λοιμώξεων',type:'rating',required:true,options:[]},{id:'teamwork',label:'Συνεργασία / ομαδικότητα',type:'rating',required:true,options:[]},{id:'communication',label:'Επικοινωνία',type:'rating',required:true,options:[]},{id:'responsibility',label:'Υπευθυνότητα / συνέπεια',type:'rating',required:true,options:[]},{id:'professional-development',label:'Επαγγελματική ανάπτυξη',type:'rating',required:true,options:[]}]}
const SEED_TITLES_EN: Record<string,string>={'employee-performance-evaluation':'Employee performance evaluation','trainer-evaluation':'Trainer evaluation','hand-hygiene-audit':'Hand hygiene audit','quality-incident-review':'Quality incident review','staff-satisfaction':'Staff satisfaction survey'}
const SEED_TITLES_EL: Record<string,string>={'employee-performance-evaluation':'Αξιολόγηση απόδοσης εργαζομένου','trainer-evaluation':'Αξιολόγηση εκπαιδευτή','hand-hygiene-audit':'Έλεγχος υγιεινής χεριών','quality-incident-review':'Ανασκόπηση συμβάντος ποιότητας','staff-satisfaction':'Έρευνα ικανοποίησης προσωπικού'}
const displayTitle=(row: Questionnaire,en: boolean)=>en&&SEED_TITLES_EL[row.id]===row.title?SEED_TITLES_EN[row.id]:row.title
const seed=(): Questionnaire[]=>[
 PERFORMANCE_EVALUATION_QUESTIONNAIRE,
 {id:'trainer-evaluation',title:'Αξιολόγηση εκπαιδευτή',category:'training',status:'active',questions:(DEFAULT_TRAINER_FEEDBACK_TEMPLATE.questions||[]).map(q=>({id:q.id,label:q.labelEl,type:'rating',required:true,options:[]}))},
 {id:'hand-hygiene-audit',title:'Έλεγχος υγιεινής χεριών',category:'audit',status:'active',questions:[
  {id:'hha-q1',label:'Είναι διαθέσιμο αλκοολούχο αντισηπτικό σε κάθε σημείο φροντίδας;',type:'yesno',required:true,options:[]},
  {id:'hha-q2',label:'Το προσωπικό εφαρμόζει τις 5 στιγμές υγιεινής χεριών του ΠΟΥ;',type:'yesno',required:true,options:[]},
  {id:'hha-q3',label:'Βαθμολογήστε τη γενική συμμόρφωση του τμήματος',type:'rating',required:true,options:[]},
  {id:'hha-q4',label:'Παρατηρήσεις / διορθωτικές ενέργειες',type:'text',required:false,options:[]},
 ]},
 {id:'quality-incident-review',title:'Ανασκόπηση συμβάντος ποιότητας',category:'quality',status:'active',questions:[
  {id:'qir-q1',label:'Τύπος συμβάντος',type:'single',required:true,options:['Κλινικό','Διοικητικό','Υποδομών','Άλλο']},
  {id:'qir-q2',label:'Το συμβάν οδήγησε σε βλάβη ασθενούς;',type:'yesno',required:true,options:[]},
  {id:'qir-q3',label:'Βαθμολογήστε τη σοβαρότητα του συμβάντος',type:'rating',required:true,options:[]},
  {id:'qir-q4',label:'Ποιες διορθωτικές/προληπτικές ενέργειες προτείνονται;',type:'text',required:true,options:[]},
 ]},
 {id:'staff-satisfaction',title:'Έρευνα ικανοποίησης προσωπικού',category:'general',status:'active',questions:[
  {id:'ss-q1',label:'Πόσο ικανοποιημένοι είστε από το εργασιακό περιβάλλον;',type:'rating',required:true,options:[]},
  {id:'ss-q2',label:'Έχετε λάβει επαρκή εκπαίδευση για τον ρόλο σας;',type:'yesno',required:true,options:[]},
  {id:'ss-q3',label:'Ποιοι τομείς χρειάζονται βελτίωση;',type:'multiple',required:false,options:['Επικοινωνία','Εξοπλισμός','Στελέχωση','Εκπαίδευση','Άλλο']},
  {id:'ss-q4',label:'Σχόλια / προτάσεις',type:'text',required:false,options:[]},
 ]},
]
function normalizeRow(row: StoredQuestionnaire): Questionnaire{return {...row,id:row.id,category:row.category,status:row.status,title:row.title||row.titleEl||row.titleEn||'',questions:(row.questions||[]).map(q=>({...q,label:q.label||q.labelEl||q.labelEn||'',options:Array.isArray(q.options)?q.options:[]}) as Question)} as Questionnaire}
function load(){const rows=loadSnapshot(STORE,null);return Array.isArray(rows)&&rows.length?rows.map(normalizeRow):seed()}
function categoryLabel(value: string,en: boolean){if(value==='training')return en?'Training':'Εκπαίδευση';if(value==='audit')return en?'Audit':'Επιθεώρηση';if(value==='quality')return en?'Quality':'Ποιότητα';if(value==='evaluation')return en?'Evaluation':'Αξιολόγηση';return en?'General':'Γενικό'}

export function QuestionnairesPanel(){
 const {language}=useLanguage(),en=language==='en';const {confirm}=useFeedback();const [rows,setRows]=useState(load);const [selectedId,setSelectedId]=useState<string|null>(null);const [editor,setEditor]=useState<Editor|null>(null);const [previewOpen,setPreviewOpen]=useState(false);const [epiOpen,setEpiOpen]=useState(false);const epi=useEpiSettings();const selected=useMemo(()=>rows.find(x=>x.id===selectedId)||null,[rows,selectedId])
 function persist(next: Questionnaire[]){setRows(next);saveSnapshot(STORE,next)}
 function newQuestionnaire(){setEditor({kind:'questionnaire',mode:'new',draft:{id:id('questionnaire'),title:'',category:'general',status:'active',questions:[]}})}
 function editQuestionnaire(){if(selected)setEditor({kind:'questionnaire',mode:'edit',draft:{...selected}})}
 function saveQuestionnaire(draft: Questionnaire){const normalized={...draft,title:draft.title.trim()};if(!normalized.title)return;persist(editor!.mode==='new'?[...rows,normalized]:rows.map(x=>x.id===normalized.id?normalized:x));setSelectedId(normalized.id);setEditor(null)}
 async function removeQuestionnaire(row: Questionnaire){const ok=await confirm({title:en?'Delete questionnaire':'Διαγραφή ερωτηματολογίου',message:en?'Delete this questionnaire template? Existing completed forms are not affected.':'Να διαγραφεί αυτό το πρότυπο ερωτηματολογίου; Οι ήδη συμπληρωμένες φόρμες δεν επηρεάζονται.',confirmLabel:en?'Delete':'Διαγραφή',danger:true});if(!ok)return;persist(rows.filter(x=>x.id!==row.id));if(selectedId===row.id)setSelectedId(null)}
 function newQuestion(){setEditor({kind:'question',mode:'new',questionnaireId:selected!.id,draft:{id:id('question'),label:'',type:'rating',required:true,options:[]}})}
 function editQuestion(question: Question){setEditor({kind:'question',mode:'edit',questionnaireId:selected!.id,draft:{...question,options:Array.isArray(question.options)?question.options:[]}})}
 function saveQuestion(draft: Question){const q={...draft,label:draft.label.trim(),options:(draft.options||[]).map(x=>String(x).trim()).filter(Boolean)};if(!q.label||editor?.kind!=='question')return;persist(rows.map(row=>row.id!==editor.questionnaireId?row:{...row,questions:editor.mode==='new'?[...row.questions,q]:row.questions.map(x=>x.id===q.id?q:x)}));setEditor(null)}
 async function removeQuestion(question: Question){const ok=await confirm({title:en?'Delete question':'Διαγραφή ερώτησης',message:en?'Remove this question from the questionnaire?':'Να αφαιρεθεί η ερώτηση από το ερωτηματολόγιο;',confirmLabel:en?'Delete':'Διαγραφή',danger:true});if(ok)persist(rows.map(row=>row.id!==selected!.id?row:{...row,questions:row.questions.filter(x=>x.id!==question.id)}))}
 function move(index: number,delta: number){if(!selected)return;const target=index+delta;if(target<0||target>=selected.questions.length)return;const questions=[...selected.questions];[questions[index],questions[target]]=[questions[target],questions[index]];persist(rows.map(row=>row.id===selected.id?{...row,questions}:row))}

 if(epiOpen)return <EpiQuestionnaireSettings onBack={()=>setEpiOpen(false)}/>
 return <div className="questionnaires-panel workspace-column workspace-fill">
  {!selected?<><div className="section-toolbar"><div><h2>{en?'Questionnaires':'Ερωτηματολόγια'}</h2><p>{en?'Reusable questionnaires for training, audits, evaluations and other workflows.':'Επαναχρησιμοποιήσιμα ερωτηματολόγια για εκπαίδευση, επιθεωρήσεις, αξιολογήσεις και άλλες ροές.'}</p></div><Button onClick={newQuestionnaire}><Plus size={15}/>{en?'New questionnaire':'Νέο ερωτηματολόγιο'}</Button></div><RegistryTable
    wrapperClassName="table-wrap scroll-table questionnaires-registry"
    columns={[{key:'title',label:en?'Questionnaire':'Ερωτηματολόγιο'},{key:'category',label:en?'Category':'Κατηγορία'},{key:'questions',label:en?'Questions':'Ερωτήσεις'}]}
    rows={[EPI_ROW,...rows]}
    rowKey={row=>row.id}
    rowProps={row=>({className:'clickable-row',onClick:()=>row.id===EPI_ROW.id?setEpiOpen(true):setSelectedId(row.id)})}
    renderRow={row=>row.id===EPI_ROW.id?<EpiQuestionnaireRegistryCells version={epi.version}/>:<><td><strong>{displayTitle(row,en)}</strong>{row.status!=='active'&&<span className="status-badge temporary">{en?'Inactive':'Ανενεργό'}</span>}</td><td>{categoryLabel(row.category,en)}</td><td>{row.questions.length}</td></>}
  /></>:<EntityRecordShell className="questionnaire-record-shell workspace-fill" avatar={<ClipboardList size={19}/>} eyebrow={en?'QUESTIONNAIRE':'ΕΡΩΤΗΜΑΤΟΛΟΓΙΟ'} title={selected.title} subtitle={`${selected.questions.length} ${en?'questions':'ερωτήσεις'} · ${categoryLabel(selected.category,en)}`} status={<span className={`status-badge ${selected.status==='active'?'active':''}`}>{selected.status==='active'?(en?'Active':'Ενεργό'):(en?'Inactive':'Ανενεργό')}</span>} onBack={()=>setSelectedId(null)} backLabel={en?'Back to questionnaires':'Επιστροφή στα ερωτηματολόγια'}>
    <div className="record-section workspace-column workspace-fill questionnaire-questions-section"><div className="record-section-header"><div><span className="eyebrow">{en?'QUESTIONS':'ΕΡΩΤΗΣΕΙΣ'}</span><h3>{en?'Questionnaire questions':'Ερωτήσεις ερωτηματολογίου'}</h3><p>{en?'Select the answer type, required status and order for each question.':'Ορίστε τον τύπο απάντησης, αν είναι υποχρεωτική και τη σειρά κάθε ερώτησης.'}</p></div><div className="questionnaire-record-actions"><Button onClick={newQuestion}><Plus size={15}/>{en?'New question':'Νέα ερώτηση'}</Button><OverflowMenu items={[
    {id:'preview',label:en?'Preview':'Προεπισκόπηση',icon:Eye,onClick:()=>setPreviewOpen(true)},
    {id:'edit',label:en?'Edit questionnaire':'Επεξεργασία ερωτηματολογίου',icon:Pencil,onClick:editQuestionnaire},
    {id:'delete',label:en?'Delete questionnaire':'Διαγραφή ερωτηματολογίου',icon:Trash2,tone:'danger',separatorBefore:true,onClick:()=>removeQuestionnaire(selected)},
  ]}/></div></div><RegistryTable
      wrapperClassName="table-wrap scroll-table questionnaire-questions-table"
      columns={[{key:'index',label:'#'},{key:'question',label:en?'Question':'Ερώτηση'},{key:'type',label:en?'Type':'Τύπος'},{key:'required',label:en?'Required':'Υποχρεωτική'},{key:'actions',label:en?'Actions':'Ενέργειες'}]}
      rows={selected.questions}
      rowKey={q=>q.id}
      renderRow={(q,index)=><><td>{index+1}</td><td><strong>{q.label}</strong></td><td>{types[q.type]?.[en?'en':'el']||q.type}</td><td>{q.required?(en?'Yes':'Ναι'):(en?'No':'Όχι')}</td><td className="open-record-cell"><OverflowMenu items={[
        {id:'up',label:en?'Move question up':'Μετακίνηση ερώτησης πάνω',icon:ArrowUp,disabled:index===0,onClick:()=>move(index,-1)},
        {id:'down',label:en?'Move question down':'Μετακίνηση ερώτησης κάτω',icon:ArrowDown,disabled:index===selected.questions.length-1,onClick:()=>move(index,1)},
        {id:'edit',label:en?'Edit question':'Επεξεργασία ερώτησης',icon:Pencil,onClick:()=>editQuestion(q)},
        {id:'delete',label:en?'Delete question':'Διαγραφή ερώτησης',icon:Trash2,tone:'danger',separatorBefore:true,onClick:()=>removeQuestion(q)},
      ]}/></td></>}
    />{!selected.questions.length&&<div className="inline-empty">{en?'No questions yet.':'Δεν υπάρχουν ακόμη ερωτήσεις.'}</div>}</div>
   </EntityRecordShell>}
  {editor?.kind==='questionnaire'&&<QuestionnaireDialog en={en} value={editor.draft} onClose={()=>setEditor(null)} onSave={saveQuestionnaire}/>} {editor?.kind==='question'&&<QuestionDialog en={en} value={editor.draft} onClose={()=>setEditor(null)} onSave={saveQuestion}/>} {previewOpen&&selected&&<QuestionnairePreview en={en} questionnaire={selected} onClose={()=>setPreviewOpen(false)}/>} 
 </div>
}
function QuestionnaireDialog({en,value,onClose,onSave}: {en: boolean,value: Questionnaire,onClose: ()=>void,onSave: (value: Questionnaire)=>void}){const [d,setD]=useState(value);return <ObserverDialog width="standard" title={en?'Questionnaire':'Ερωτηματολόγιο'} onClose={onClose} footer={<DialogActions onCancel={onClose} onSave={()=>onSave(d)} disabled={!d.title.trim()}/>}><div className="entry-grid"><label><span>{en?'Title *':'Τίτλος *'}</span><input autoFocus value={d.title} onChange={e=>setD(x=>({...x,title:e.target.value}))}/></label><label><span>{en?'Category':'Κατηγορία'}</span><select value={d.category} onChange={e=>setD(x=>({...x,category:e.target.value}))}><option value="general">{en?'General':'Γενικό'}</option><option value="training">{en?'Training':'Εκπαίδευση'}</option><option value="audit">{en?'Audit':'Επιθεώρηση'}</option><option value="quality">{en?'Quality':'Ποιότητα'}</option><option value="evaluation">{en?'Evaluation':'Αξιολόγηση'}</option></select></label><label><span>{en?'Status':'Κατάσταση'}</span><select value={d.status} onChange={e=>setD(x=>({...x,status:e.target.value}))}><option value="active">{en?'Active':'Ενεργό'}</option><option value="inactive">{en?'Inactive':'Ανενεργό'}</option></select></label></div></ObserverDialog>}
function QuestionDialog({en,value,onClose,onSave}: {en: boolean,value: Question,onClose: ()=>void,onSave: (value: Question)=>void}){const [d,setD]=useState<Question>({...value,options:Array.isArray(value.options)?value.options:[]});const choice=d.type==='single'||d.type==='multiple';function addOption(){setD(x=>({...x,options:[...(x.options||[]),'']}))}function updateOption(index: number,text: string){setD(x=>({...x,options:x.options.map((item,i)=>i===index?text:item)}))}function removeOption(index: number){setD(x=>({...x,options:x.options.filter((_,i)=>i!==index)}))}return <ObserverDialog width="standard" title={en?'Question':'Ερώτηση'} subtitle={en?'Set the question, answer type and options.':'Ορίστε την ερώτηση, τον τύπο απάντησης και τις επιλογές της.'} onClose={onClose} footer={<DialogActions onCancel={onClose} onSave={()=>onSave(d)} disabled={!d.label.trim()||(choice&&!d.options.some(x=>x.trim()))}/>}><div className="question-editor"><label className="question-editor-main"><span>{en?'Question *':'Ερώτηση *'}</span><textarea autoFocus rows={3} value={d.label} onChange={e=>setD(x=>({...x,label:e.target.value}))} placeholder={en?'Write the question as the user will see it…':'Γράψτε την ερώτηση όπως θα τη βλέπει ο χρήστης…'}/></label><div className="question-response-settings"><label className="question-setting-field"><span>{en?'Answer type':'Τύπος απάντησης'}</span><select value={d.type} onChange={e=>setD(x=>({...x,type:e.target.value,options:(e.target.value==='single'||e.target.value==='multiple')?(x.options?.length?x.options:['','']):[]}))}>{Object.entries(types).map(([key,label])=><option key={key} value={key}>{label[en?'en':'el']}</option>)}</select></label><label className="question-required-control"><input type="checkbox" checked={d.required} onChange={e=>setD(x=>({...x,required:e.target.checked}))}/><span>{en?'Required':'Υποχρεωτική'}</span></label></div>{choice&&<section className="question-options-editor"><div className="question-options-heading"><div><strong>{en?'Answer options':'Επιλογές απάντησης'}</strong><small>{en?'Add the options shown to the user.':'Προσθέστε τις επιλογές που θα εμφανίζονται στον χρήστη.'}</small></div><Button variant="secondary" onClick={addOption}><Plus size={14}/>{en?'Add option':'Προσθήκη επιλογής'}</Button></div><div className="question-options-list">{d.options.map((option,index)=><div className="question-option-row" key={index}><span>{index+1}</span><input value={option} onChange={e=>updateOption(index,e.target.value)} placeholder={`${en?'Option':'Επιλογή'} ${index+1}`}/><IconButton tone="danger" size="sm" onClick={()=>removeOption(index)} label={en?'Remove option':'Αφαίρεση επιλογής'}><Trash2 size={15}/></IconButton></div>)}{!d.options.length&&<div className="inline-empty">{en?'No options yet.':'Δεν υπάρχουν ακόμη επιλογές.'}</div>}</div></section>}</div></ObserverDialog>}
function QuestionnairePreview({en,questionnaire,onClose}: {en: boolean,questionnaire: Questionnaire,onClose: ()=>void}){return <ObserverDialog width="wide" title={en?'Questionnaire preview':'Προεπισκόπηση ερωτηματολογίου'} subtitle={en?'This is how the questionnaire will appear to the respondent.':'Έτσι θα εμφανίζεται το ερωτηματολόγιο στον χρήστη.'} onClose={onClose}><div className="questionnaire-preview"><header><span>{categoryLabel(questionnaire.category,en)}</span><h3>{questionnaire.title}</h3><p>{questionnaire.questions.length} {en?'questions':'ερωτήσεις'}</p></header><div className="questionnaire-preview-list">{questionnaire.questions.map((q,index)=><div className="questionnaire-preview-question" key={q.id}><div className="questionnaire-preview-label"><span>{index+1}</span><strong>{q.label}{q.required&&<b>*</b>}</strong></div><PreviewControl q={q} en={en}/></div>)}</div>{!questionnaire.questions.length&&<div className="inline-empty">{en?'No questions yet.':'Δεν υπάρχουν ακόμη ερωτήσεις.'}</div>}</div></ObserverDialog>}
function PreviewControl({q,en}: {q: Question,en: boolean}){if(q.type==='rating')return <div className="preview-rating">{[1,2,3,4,5].map(n=><label key={n}><input type="radio" disabled/>{n}</label>)}</div>;if(q.type==='yesno')return <div className="preview-options"><label><input type="radio" disabled/>{en?'Yes':'Ναι'}</label><label><input type="radio" disabled/>{en?'No':'Όχι'}</label></div>;if(q.type==='single'||q.type==='multiple')return <div className="preview-options">{(q.options||[]).map((option,index)=><label key={index}><input type={q.type==='multiple'?'checkbox':'radio'} disabled/>{option}</label>)}</div>;return <textarea className="preview-text" rows={3} disabled placeholder={en?'Response…':'Απάντηση…'}/>}
