import './qualityScreens.css'
import type { AuditActor } from '../../core/audit/actor'
import type { FeedbackContextValue } from '../../core/feedback/feedbackTypes'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { RouteLoading } from '../../design-system/RouteLoading'
import { AlertOctagon, AlertTriangle, CheckSquare2, Scale, ChevronRight, ClipboardCheck, FileClock, Link2, ListChecks, Paperclip, Pencil, RotateCcw, ShieldCheck, Trash2, GitBranch } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { Button } from '../../design-system/Button'
import { PrintOptionsDialog } from '../../design-system/PrintOptionsDialog'
import { SaveButton } from '../../design-system/SaveButton'
import { EntityRecordShell, type RecordNavigation } from '../../design-system/EntityRecordShell'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { ExportMenu } from '../../design-system/ExportMenu'
import { printReport } from '../../core/export/reportDocument'
import { QualityRecordDocument } from './QualityRecordDocument'
import { AttachmentField } from '../../design-system/AttachmentField'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { can, CAPABILITIES, ROLES } from '../../core/permissions/roles'
import { DetailList } from '../../design-system/DetailList'
import { HistoryTimeline } from '../../design-system/HistoryTimeline'
import { useEmployeesData } from '../employees/useEmployeesData'
import { InvolvedPeopleField, involvedPeopleList } from './InvolvedPeopleField'
import { incidentDetailFacts } from './incidentDetails'
import { roleTitleText } from '../../core/i18n/roleTitles'
import { formatDateTime, formatDay } from '../../core/i18n/formatDay'
import { StatusBadge } from '../../design-system/StatusBadge'
import { Field } from '../../design-system/Field'
import { ChoiceField } from '../../design-system/ChoiceField'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { TimeField } from '../../design-system/TimeField'
import { useLibraries } from '../management/useLibraries'
import { AFFECTS,isOdipyCategory,odipyGroupOf,odipyGroupOptions,odipyItem,odipyItemOptions } from './odipyCategories'
import { suggestedReportKind, CAPA_TYPES, CAUSE_CATEGORIES, DEVIATION_KINDS, EFFECTIVENESS, NEVER_EVENTS, NEVER_EVENT_GROUPS, PATIENT_INFORMED, neverEventGroupOf, causeCategoriesText, FINDING_SOURCES, IMPACTS, INCIDENT_CLASSES, REPORT_KINDS, harmLevel, incidentCategoryLabel, qualityCode, incidentCategoryOptions, qualityStatusTone, rcaDueDate, reportKindOf, reporterText, severityOptions, concernsPerson, isLegacyRecordNumber, visibleSourceId, vocabularyLabel, vocabularyOptions } from './qualityVocabulary'
import { CheckboxField } from '../../design-system/CheckboxField'
import { QualityDepartmentField, QualityOwnerField, departmentRef } from './QualityFields'
import { loadQualityRecord, loadQualityRecords, qualityTable, removeQualityRecordLocal, saveQualityRecord } from './qualityService'
import { useRecordDelete } from '../recycle-bin/useRecordDelete'
import { ManualDateField } from '../../design-system/ManualDateField'
import { useContextualNavigation } from '../../core/navigation/useContextualNavigation'
import { useAuth } from '../../core/auth/AuthContext'
import { auditActorFromAuth, auditEvent } from '../../core/audit/actor'
import { openCorrection, voidRecord as applyGovernedVoid } from '../../core/audit/governedLifecycle'
import { GovernedReasonDialog } from '../../design-system/GovernedReasonDialog'
import { useRecordSequenceNavigation } from '../../core/navigation/useRecordSequenceNavigation'
import { QualityCapaSteps } from './QualityCapaSteps'
import { IncidentFlowPanel } from './IncidentFlowBar'
import { CapaFlowPanel } from './CapaFlowPanel'
import { QualityGlance } from './QualityGlance'
import { AuditRunTab } from './audits/AuditRunTab'
import { AuditPlanPanel } from './audits/AuditPlanPanel'
import { AuditPlanFields } from './audits/AuditPlanFields'
import { useAuditTemplates,useAuditorCompetence } from './audits/useAuditTemplates'
import { independenceBlocks } from './audits/auditModel'
import { auditAnswersExport, auditReportDocument } from './audits/auditReport'
import { FINDING_CLASSES, splitClauseTitle, standardLabel } from './audits/auditStandards'
import { exportRegistry } from '../../core/export/registryExports'
import { auditCompliance } from './qualityAudit'
import { QualityCapaRootCause } from './QualityCapaRootCause'
import { QualityCapaProgress } from './QualityCapaProgress'
import { QualityFilesRow } from './QualityFiles'
import { IncidentEventFields, IncidentEventSummary, IncidentEventTypeField } from './IncidentEventDetails'
import { analysisProgress } from './rootCauseAnalysis'
import { capaSourceFor,findingSourceFor,subActionProgress } from './qualityDeviations'
import { capaSourceInfo,sourceKindLabel } from './capaSources'
import { findingFlow,incidentFlow,incidentStage,isFinalizedQualityRecord,openStepsBlockingCapa,recordOwners,statusOptions,withHarm,withIncidentClass } from './qualityRecordRules'
import { stageLabel } from './QualityReportRegister'
import { MultiSelect } from '../../design-system/MultiSelect'
import './quality.css'
import type { AnyRecord } from '../../types/featureTypes'
import type { DetailItemData } from '../../design-system/DetailList'
import type { CategoryItem, QualityDraft, QualityHistoryEntry, QualityRecord, RecordLink } from './qualityTypes'
import type { IconType } from '../../design-system/types'
import { loadIncidentActions, type IncidentAction } from './incidentActionsService'
import { IncidentActionsSection } from './IncidentActionsSection'

const iconMap: Record<string, IconType>={incidents:AlertTriangle,findings:ShieldCheck,capas:CheckSquare2,audits:ClipboardCheck}

const RECORD_KIND: Record<string, string[]>={incidents:['Συμβάν','Incident'],findings:['Απόκλιση','Deviation'],capas:['Διορθωτική ενέργεια','Corrective action'],audits:['Επιθεώρηση','Audit']}

export function QualityRecordPage(){
  const {recordType,recordId}=useParams() as {recordType: string,recordId: string}
  const recordNavigation=useRecordSequenceNavigation({registry:`quality.${recordType}`,currentId:recordId,pathForId:id=>`/quality/${recordType}/${id}`})
  const {restored,goBack,goTo}=useContextualNavigation('/quality')
  const {t,language,locale}=useLanguage()
  const {role,membership,tenant,canAccessRecord,actualRole,isRolePreview}=useTenant()
  const {notify}=useFeedback()
  const {profile,user}=useAuth()
  const actor=useMemo(()=>auditActorFromAuth({profile,user}),[profile,user])
  const organizationId=tenant?.id
  const [record,setRecord]=useState<QualityRecord | null>(null)
  const [loading,setLoading]=useState(true)
  const [tab,setTab]=useState(()=>restored?.tab||'details')
  // A tab opened by the flow's next step can open straight in edit mode.
  const [autoEdit,setAutoEdit]=useState(false)
  const openTab=(id: string,edit=false)=>{setAutoEdit(edit);setTab(id)}
  // «Download» is the record as a PDF document (QualityRecordDocument, off screen).
  const documentRef=useRef<HTMLDivElement>(null)
  // «Δράσεις μετά το συμβάν» (owner 02/12/2026): shown and printed with each author.
  const [incidentActions,setIncidentActions]=useState<IncidentAction[]>([])
  useEffect(()=>{let alive=true;if(recordType!=='incidents'||!record?.dbId){setIncidentActions([]);return()=>{alive=false}}loadIncidentActions(record.dbId,{isDemo:Boolean(tenant?.is_demo)}).then(rows=>{if(alive)setIncidentActions(rows)}).catch(()=>{if(alive)setIncidentActions([])});return()=>{alive=false}},[recordType,record?.dbId,tenant?.is_demo])
  // Printed on the shared document layout (hospital band, page X / Y, DEMO mark): real text, not a picture.
  // «Έλαβε γνώση»: a third box for the person a report refers to (shown at once when the record is about a person, else asked).
  const [printAsk,setPrintAsk]=useState<{pdf: boolean} | null>(null)
  function startPrint(pdf: boolean){
    if(!record)return
    if(recordType==='audits'||concernsPerson(record))downloadPdf(pdf,concernsPerson(record))
    else setPrintAsk({pdf})
  }
  function downloadPdf(pdf: boolean,acknowledged=false){
    if(!documentRef.current||!record)return
    const en=language==='en'
    // An incident prints as the ΟΔΙΠΥ «Αναφορά Συμβάντος»: signed by the reporter, the head of the department and Quality.
    const incident=recordType==='incidents'
    const signatures: (string | {role: string,name?: string})[]=incident?[{role:en?'Reported by':'Αναφέρων το συμβάν',name:reporterText(record,en)||''},{role:en?'Head of department / sector':'Προϊστάμενος / Τομεάρχης'},{role:en?'Quality manager':'Υπεύθυνος Ποιότητας',name:recordOwners(record).join(', ')}]:[en?'Prepared by':'Συντάχθηκε',en?'Approved by':'Εγκρίθηκε']
    if(acknowledged)signatures.push({role:en?'Acknowledged':'Έλαβε γνώση'})
    const ok=printReport({language,kind:incident?(en?'Incident report':'Αναφορά συμβάντος'):{findings:en?'Deviation':'Απόκλιση',capas:en?'Corrective action':'Διορθωτική ενέργεια',audits:en?'Audit':'Επιθεώρηση'}[recordType],code:record.displayId||record.id,title:en?(record.titleEn||record.title):record.title,
     body:`<div class="rd-html">${documentRef.current.innerHTML}</div>`,signatures,filename:record.displayId||record.id}, { pdf: pdf === true })
    if(!ok)notify(en?'Allow pop-ups to print.':'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.','error')
  }
  function printAudit(pdf: boolean){
    if(!record)return
    if(!printReport(auditReportDocument(record,linked,{language}),{pdf}))notify(language==='en'?'Allow pop-ups to print.':'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.','error')
  }
  const addOns=membership?.capabilities??[];const custom=membership?.customCapabilities??[]
  // The Platform Owner has full access here, as on the other Quality pages.
  const ownerFullAccess=!isRolePreview&&actualRole===ROLES.PLATFORM_OWNER
  const canManage=ownerFullAccess||can(role,CAPABILITIES.MANAGE_QUALITY,addOns,custom)
  const canAttach=ownerFullAccess||can(role,CAPABILITIES.ATTACH_FILES,addOns,custom)
  const canPrint=ownerFullAccess||can(role,CAPABILITIES.PRINT_RECORDS,addOns,custom)
  // The record on hand belongs to loadedFor: moving to the next record never shows one frame of the previous one.
  const recordKey=`${recordType}:${recordId}`
  const [loadedFor,setLoadedFor]=useState('')
  useEffect(()=>{let active=true;setLoading(true);loadQualityRecord(recordType,organizationId,recordId).then(data=>{if(active)setRecord(data)}).catch(()=>{if(active)setRecord(null)}).finally(()=>{if(active){setLoadedFor(`${recordType}:${recordId}`);setLoading(false)}});return()=>{active=false}},[recordType,recordId,organizationId])
  // What follows the record: an incident's or a finding's CAPAs, an audit's
  // findings. The incident flow and the «at a glance» figures read them.
  const [linked,setLinked]=useState<QualityRecord[]>([])
  const linkedSection=recordType==='audits'?'findings':['incidents','findings'].includes(recordType)?'capas':null
  // Reloads when the record changes too: an audit that just created its findings lists them.
  useEffect(()=>{let active=true;if(!linkedSection||!record?.id){setLinked([]);return()=>{active=false}};loadQualityRecords(linkedSection,organizationId).then(rows=>{if(active)setLinked(rows.filter((x: QualityRecord)=>x.sourceId===record.id))}).catch(()=>{if(active)setLinked([])});return()=>{active=false}},[linkedSection,record?.id,record?.updatedAt,record?.history?.length,organizationId])
  const linkedCapas=recordType==='incidents'?linked:[]
  // Whether a deviation was already opened from this incident: «Προτείνεται απόκλιση» is shown only until then.
  const [hasDeviation,setHasDeviation]=useState(false)
  useEffect(()=>{let active=true;if(recordType!=='incidents'||!record?.id){setHasDeviation(false);return()=>{active=false}};loadQualityRecords('findings',organizationId).then(rows=>{if(active)setHasDeviation(rows.some((x: QualityRecord)=>x.sourceId===record.id))}).catch(()=>{if(active)setHasDeviation(false)});return()=>{active=false}},[recordType,record?.id,organizationId])
  const finalized=isFinalizedQualityRecord(record)
  const recordInScope=!record||canAccessRecord({...record,department:record.department})
  if(loading||loadedFor!==recordKey)return <RouteLoading/>
  if(!record)return <Page title={t('quality')}><div className="inline-empty">{t('noData')}</div></Page>
  if(!recordInScope)return <Page title={t('quality')}><div className="inline-empty">{language==='en'?'You do not have access to this record.':'Δεν έχετε πρόσβαση σε αυτή την εγγραφή.'}</div></Page>
  const Icon=iconMap[recordType]||ShieldCheck
  const title=language==='el'?record.title:record.titleEn
  const steps=subActionProgress(record.subActions||[])
  const incident=recordType==='incidents'
  const finding=recordType==='findings'
  const audit=recordType==='audits'
  const auditScore=audit?auditCompliance(record):null
  const tabs=[{id:'details',label:t('details'),icon:Icon},...(audit?[{id:'checklist',label:`${language==='en'?'Questionnaire':'Ερωτηματολόγιο'}${record.checklist?.length?` ${auditScore?.rate!=null?`${auditScore?.rate}%`:`0/${record.checklist.length}`}`:''}`,icon:ListChecks}]:[]),...(incident||recordType==='findings'?[{id:'assessment',label:language==='en'?`Assessment${record.sentinel?' ⚠':''}`:`Αξιολόγηση${record.sentinel?' ⚠':''}`,icon:Scale,sheet:true}]:[]),...(recordType==='capas'?[{id:'steps',label:language==='en'?`Steps & progress${steps.total?` ${steps.done}/${steps.total}`:''}`:`Βήματα και πρόοδος${steps.total?` ${steps.done}/${steps.total}`:''}`,icon:ListChecks},{id:'rootCause',label:language==='en'?`Root causes${analysisProgress(record.rootCauseAnalysis).concluded?' ✓':''}`:`Αιτίες${analysisProgress(record.rootCauseAnalysis).concluded?' ✓':''}`,icon:GitBranch}]:[]),...(incident&&!hasRecordLinks(record)?[]:[{id:'links',label:incident||recordType==='findings'?(language==='en'?'Links':'Συνδέσεις'):(recordType==='capas'?(language==='en'?'Linked records & documents':'Συνδεδεμένα και έγγραφα'):t('qualityRecords.linkedRecords')),icon:Link2}]),...(recordType==='capas'?[]:[{id:'documents',label:t('documents'),icon:Paperclip}]),{id:'history',label:t('history'),icon:FileClock}]
  return <Page fill><EntityRecordShell
    className="quality-record-shell workspace-fill"
    avatar={<Icon size={19}/>}
    eyebrow={qualityCode(record,language)}
    title={recordType==='findings'?splitClauseTitle(title).text:title}
    subtitle={[RECORD_KIND[recordType]?.[language==='en'?1:0],language==='en'?record.departmentEn||record.department:record.department,recordType==='findings'?splitClauseTitle(title).clause:''].filter(Boolean).join(' · ')||undefined}
    status={incident?<StatusBadge tone={STAGE_TONE[incidentStage(record,linkedCapas)]||'neutral'}>{stageLabel(incidentStage(record,linkedCapas),language)}</StatusBadge>:<StatusBadge tone={qualityStatusTone(record.status)}>{t(record.status)}</StatusBadge>}
    recordNavigation={recordNavigation as RecordNavigation}
    headerActions={canPrint&&(audit
      // The audit report on the shared layout, and its answers as Excel.
      ?<ExportMenu onPrint={()=>printAudit(false)} onPdf={()=>printAudit(true)} onExcel={record.checklist?.length?()=>exportRegistry(auditAnswersExport(record,language)):undefined}/>
      :<ExportMenu onPrint={()=>startPrint(false)} onPdf={()=>startPrint(true)} />)}
    tabs={tabs} activeTab={tab} onTabChange={id=>openTab(id)}>
      {(incident||finding)&&(tab==='details'||tab==='assessment')?<div className="quality-record-layout">
        <QualityDetails key={`${tab}:${autoEdit}`} autoEdit={autoEdit} view={tab} recordType={recordType} record={record} linked={linked} setRecord={setRecord} t={t} language={language} canManage={canManage} notify={notify} actor={actor} finalized={finalized} onDeleted={goBack} organizationId={organizationId}/>
        <IncidentFlowPanel kind={finding?'finding':'incident'} steps={finding?findingFlow(record,linked):incidentFlow(record,linkedCapas)} record={record} capas={finding?linked:linkedCapas} language={language} t={t} activeTab={tab} canAct={canManage&&!finalized}
          onSelect={(id: string)=>openTab(id)} onOpenCapa={capa=>goTo(`/quality/capas/${capa.id}`,{returnTo:`/quality/${recordType}/${record.id}`,returnTab:tab})}
          hasDeviation={hasDeviation} onDeviation={incident?()=>goTo('/quality/findings/new',{returnTo:`/quality/incidents/${record.id}`,returnTab:'details',state:{qualitySource:findingSourceFor(record,language)}}):null}
          onStep={next=>{if(next.id==='assess'||next.id==='close')openTab('assessment',true);else if(next.id==='capa')goTo('/quality/capas/new',{returnTo:`/quality/${recordType}/${record.id}`,returnTab:'details',state:{qualitySource:capaSourceFor(recordType,record,language)}});else if(next.capa)goTo(`/quality/capas/${next.capa.id}`,{returnTo:`/quality/${recordType}/${record.id}`,returnTab:'details'})}}/>
      </div>:recordType==='capas'&&tab==='details'?<div className="quality-record-layout">
        <QualityDetails key={`${tab}:${autoEdit}`} autoEdit={autoEdit} view={tab} recordType={recordType} record={record} linked={linked} setRecord={setRecord} t={t} language={language} canManage={canManage} notify={notify} actor={actor} finalized={finalized} onDeleted={goBack} organizationId={organizationId}/>
        <CapaFlowPanel record={record} language={language} activeTab={tab} canAct={canManage&&!finalized} onOpen={(id: string,edit=false)=>openTab(id,edit)}/>
      </div>:(tab==='details'||tab==='assessment')&&<QualityDetails key={tab} view={tab} recordType={recordType} record={record} linked={linked} setRecord={setRecord} t={t} language={language} canManage={canManage} notify={notify} actor={actor} finalized={finalized} onDeleted={goBack} organizationId={organizationId} extra={audit?<AuditPlanPanel record={record} setRecord={setRecord} organizationId={organizationId} canManage={canManage} finalized={finalized} language={language} notify={notify} actor={actor}/>:null}/>}
      {tab==='details'&&incident&&record.dbId&&<div className="record-section"><IncidentActionsSection incidentId={record.dbId} language={language} isDemo={Boolean(tenant?.is_demo)} canWrite={canManage&&!finalized} demoAuthor={{name:profile?.fullName||'',role:String(role||''),department:''}}/></div>}
      {tab==='details'&&(incident||recordType==='findings'||recordType==='capas')&&<QualityFilesRow record={record} recordType={recordType} organizationId={organizationId} canAdd={!finalized&&(canAttach||canManage)} onOpen={()=>openTab(recordType==='capas'?'links':'documents')} en={language==='en'}/>}
      {tab==='rootCause'&&recordType==='capas'&&<div className="quality-record-stack"><QualityCapaRootCause record={record} setRecord={setRecord} canManage={canManage} finalized={finalized} organizationId={organizationId} actor={actor} notify={notify} language={language} locale={locale}/></div>}
      {tab==='steps'&&recordType==='capas'&&<div className="quality-record-stack"><QualityCapaSteps record={record} setRecord={setRecord} canManage={canManage} finalized={finalized} organizationId={organizationId} actor={actor} notify={notify} language={language} locale={locale}/>
        <QualityCapaProgress record={record} setRecord={setRecord} canManage={canManage} finalized={finalized} organizationId={organizationId} actor={actor} notify={notify} language={language}/></div>}
      {tab==='checklist'&&audit&&<AuditRunTab record={record} setRecord={setRecord as Parameters<typeof AuditRunTab>[0]['setRecord']} organizationId={organizationId} canManage={canManage} finalized={finalized} language={language} actor={actor} notify={notify} userId={profile?.id||user?.id}/>}
      {tab==='links'&&<div className="quality-record-stack"><QualityLinks recordType={recordType} record={record} t={t} language={language} organizationId={organizationId}/>
      {recordType==='capas'&&<QualityDocuments recordType={recordType} record={record} setRecord={setRecord} t={t} finalized={finalized} canAttach={canAttach} canManage={canManage} organizationId={organizationId}/>}</div>}
      {tab==='documents'&&<QualityDocuments recordType={recordType} record={record} setRecord={setRecord} t={t} finalized={finalized} canAttach={canAttach} canManage={canManage} organizationId={organizationId}/>}
      {tab==='history'&&<QualityHistory record={record} t={t} language={language}/>}
  {printAsk&&<PrintOptionsDialog storageKey="limoxis.quality.record.print" title={language==='en'?'Print the record':'Εκτύπωση εγγραφής'} options={[{key:'acknowledged',label:language==='en'?'«Acknowledged» box (report about a third person)':'Πεδίο «Έλαβε γνώση» (αναφορά σε τρίτο πρόσωπο)',initial:'no',choices:[{value:'no',label:language==='en'?'No':'Όχι'},{value:'yes',label:language==='en'?'Yes':'Ναι'}]}]} onClose={()=>setPrintAsk(null)} onConfirm={values=>{const pdf=printAsk.pdf;setPrintAsk(null);downloadPdf(pdf,values.acknowledged==='yes')}}/>}
  </EntityRecordShell>
  {canPrint&&<QualityRecordDocument recordType={recordType} record={record} linked={linked} actions={incidentActions} language={language} t={t} documentRef={documentRef}/>}
  </Page>
}

// What an incident links to besides its corrective actions (those are in the panel beside it).
const hasRecordLinks=(record: QualityRecord)=>Boolean((record.linkedPatient&&!/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(record.linkedPatient))||record.linkedSurveillance||(record.sourceId&&!isLegacyRecordNumber(record.sourceId))||record.findingIds?.length)
const STAGE_TONE={toAssess:'warning',investigating:'info',action:'info',effectiveness:'info',toClose:'success',closed:'neutral',voided:'neutral'}

// An incident as the platform's one list of values (sections, no boxes): what happened, who reported and owns it, and what was filled in.
function IncidentReadDetails({record,categories,language,t}: { record: QualityRecord, categories: CategoryItem[], language: string, t: (key: string) => string }){
  const en=language==='en'
  const {data:employeeRows}=useEmployeesData()
  const kind=reportKindOf(record)
  const text=(value: string | undefined,valueEn?: string)=>language==='en'?(valueEn||value):value
  const facts=['clinical','nonClinical'].includes(kind)&&record.eventType?incidentDetailFacts(record,language,employeeRows||[]):[]
  return <DetailList className="quality-incident-details" sections={[
    {title:en?'Incident':'Συμβάν',items:[
      {label:t('department'),value:en?record.departmentEn||record.department:record.department},
      {label:en?'Kind':'Είδος',value:kind==='report'?`${vocabularyLabel(REPORT_KINDS,kind,language)} · ${en?'suggested':'πρόταση'}: ${vocabularyLabel(REPORT_KINDS,suggestedReportKind(record),language)}`:vocabularyLabel(REPORT_KINDS,kind,language)},
      {label:en?'Category':'Κατηγορία συμβάντος',value:incidentCategoryLabel(record.category||'clinical',categories,language)},
      record.affects?{label:en?'Concerns':'Αφορά σε',value:vocabularyLabel(AFFECTS,record.affects,language)}:null,
      {label:en?'Description':'Περιγραφή',value:text(record.description,record.descriptionEn),wide:true},
      record.immediateActions||record.immediateActionsEn?{label:en?'Immediate actions taken':'Άμεσες ενέργειες που πραγματοποιήθηκαν',value:text(record.immediateActions,record.immediateActionsEn),wide:true}:null,
      record.patientReference?{label:en?'Patient record no.':'Κωδικός ασθενή',value:record.patientReference}:null,
      record.room?{label:en?'Room':'Θάλαμος',value:record.room}:null,
      record.involvedPeople?{label:en?'People involved':'Εμπλεκόμενοι',value:involvedPeopleList(record.involvedPeople).join(' · '),wide:true}:null,
      record.rootCause?{label:en?'Causes':'Αίτια',value:record.rootCause,wide:true}:null,
      record.notes?{label:en?'Notes':'Σημειώσεις',value:record.notes,wide:true}:null,
    ]},
    facts.length?{title:en?'Incident details':'Στοιχεία συμβάντος',items:facts.map(([label,value])=>({label,value}))}:null,
    {title:en?'Report and ownership':'Αναφορά και ιδιοκτησία',items:[
      {label:t('qualityRecords.reportedBy'),value:reporterText(record,en)||(en?'No reporter name':'Χωρίς όνομα αναφέροντα')},
      {label:en?'Responsible person(s)':'Υπεύθυνος / Υπεύθυνοι',value:recordOwners(record).map((name: string)=>roleTitleText(name,language)).join(', ')},
      {label:t('date'),value:formatDay(record.date,language)},
      {label:en?'Time':'Ώρα',value:record.eventTime},
    ]},
  ]}/>
}

const VERIFICATION_OPTIONS=(en: boolean)=>[{value:'pending',label:en?'Pending':'Εκκρεμεί'},{value:'effective',label:en?'Effective':'Αποτελεσματική'},{value:'not_effective',label:en?'Not effective':'Μη αποτελεσματική'}]

// A finding as the platform's one list of values (sections, no boxes); what is not filled in is not shown.
function FindingReadDetails({record,language,t}: { record: QualityRecord, language: string, t: (key: string) => string, linked?: QualityRecord[] }){
  const en=language==='en'
  const text=(value: string | undefined,valueEn?: string)=>language==='en'?(valueEn||value):value
  const audit=record.source==='audit'||Boolean(record.findingClass)
  const verification=VERIFICATION_OPTIONS(en).find(item=>item.value===(record.verificationStatus||'pending'))?.label
  const some=(items: DetailItemData[])=>items.filter((item: DetailItemData)=>item&&item.value)
  return <DetailList className="quality-incident-details" sections={[
    {title:en?'Deviation':'Απόκλιση',items:some([
      {label:t('department'),value:en?record.departmentEn||record.department:record.department},
      {label:t('owner'),value:recordOwners(record).map((name: string)=>roleTitleText(name,language)).join(', ')},
      {label:en?'Found on':'Εντοπίστηκε',value:record.date?formatDay(record.date,language):''},
      {label:en?'Kind of deviation':'Είδος απόκλισης',value:record.deviationKind?vocabularyLabel(DEVIATION_KINDS,record.deviationKind,language):''},
      {label:en?'Reported by':'Αναφέρθηκε από',value:record.reportedBy},
      {label:en?'Recurring':'Επαναλαμβανόμενη',value:record.recurring==null?'':record.recurring?(en?'Yes':'Ναι'):(en?'No':'Όχι')},
      {label:en?'Audit finding class':'Κατάταξη ευρήματος',value:record.findingClass?vocabularyLabel(FINDING_CLASSES,record.findingClass,language):''},
      {label:en?'Description':'Περιγραφή',value:text(record.description,record.descriptionEn),wide:true},
    ])},
    // The assessment (is an action needed, why not) is on the «Assessment» tab and in «Flow»: not repeated here.
    {title:en?'Causes':'Αιτίες',items:some([
      {label:en?'Categories':'Κατηγορίες',value:causeCategoriesText(record.causeCategories||[],language),wide:true},
      {label:en?'Analysis of the causes':'Ανάλυση αιτιών',value:record.rootCause,wide:true},
    ])},
    audit?{title:en?'Standard and deadlines':'Πρότυπο και προθεσμίες',items:some([
      {label:en?'Standard / clause':'Πρότυπο / άρθρο',value:record.clauseRef?[standardLabel(record.standard as string,language),record.clauseRef].filter(Boolean).join(' · '):''},
      {label:t('dueDate'),value:record.dueDate?formatDay(record.dueDate,language):''},
      {label:en?'Effectiveness verified':'Επαλήθευση αποτελεσματικότητας',value:verification},
      {label:en?'Verified on':'Επαληθεύτηκε στις',value:record.verifiedOn?formatDay(record.verifiedOn,language):''},
      {label:en?'Verified by':'Επαλήθευσε',value:record.verifiedBy},
      {label:en?'Verification evidence':'Τεκμήρια επαλήθευσης',value:record.verificationNote,wide:true},
      {label:en?'Follow-up audit':'Επαναληπτική επιθεώρηση',value:record.followUpAuditId},
    ])}:null,
  ]}/>
}

// A corrective action as the platform's one list of values; what is not filled in is not shown.
function CapaReadDetails({record,language,t,onOpenSource}: { record: QualityRecord, language: string, t: (key: string) => string, onOpenSource: (path: string) => void }){
  const en=language==='en'
  // Where it came from, opening the source (a deviation, a report, a committee decision, a meeting…).
  const source=record.sourceId?capaSourceInfo(record.sourceId,record.sourceType):null
  const sourceText=source&&[sourceKindLabel(source.kind,language),source.code].filter(Boolean).join(' · ')
  const origin=!source||source.kind==='manual'?'':source.path?<button type="button" className="lo-detail-missing-link" onClick={()=>onOpenSource(source.path)}>{sourceText}</button>:sourceText
  const text=(value: string | undefined,valueEn?: string)=>language==='en'?(valueEn||value):value
  const some=(items: DetailItemData[])=>items.filter((item: DetailItemData)=>item&&item.value)
  const checked=(record.effectivenessStatus||'pending')!=='pending'
  return <DetailList className="quality-incident-details" sections={[
    {title:en?'Action':'Ενέργεια',items:some([
      {label:en?'Came from':'Προέλευση',value:origin},
      {label:t('department'),value:en?record.departmentEn||record.department:record.department},
      {label:t('actionType'),value:vocabularyLabel(CAPA_TYPES,record.actionType||'corrective',language)},
      {label:t('priority'),value:record.priority?t(record.priority):''},
      {label:t('owner'),value:recordOwners(record).map((name: string)=>roleTitleText(name,language)).join(', ')},
      {label:en?'Description':'Περιγραφή',value:text(record.description,record.descriptionEn),wide:true},
    ])},
    {title:checked?(en?'Deadlines and effectiveness':'Προθεσμίες και αποτελεσματικότητα'):(en?'Deadlines':'Προθεσμίες'),items:some([
      {label:t('dueDate'),value:record.dueDate?formatDay(record.dueDate,language):''},
      // While pending, the effectiveness is in the line above and in «Flow»; its result is kept here.
      {label:t('qualityRecords.effectivenessDue'),value:record.effectivenessDue&&checked?formatDay(record.effectivenessDue,language):''},
      {label:t('qualityRecords.effectiveness'),value:checked?vocabularyLabel(EFFECTIVENESS,record.effectivenessStatus as string,language):''},
    ])},
  ]}/>
}

// An audit as the platform's one list of values; the planning follows in the same card (AuditPlanPanel).
function AuditReadDetails({record,language,t}: { record: QualityRecord, language: string, t: (key: string) => string }){
  const en=language==='en'
  const text=(value: string | undefined,valueEn?: string)=>language==='en'?(valueEn||value):value
  return <DetailList className="quality-incident-details" sections={[
    {title:en?'Audit':'Επιθεώρηση',items:[
      {label:t('department'),value:en?record.departmentEn||record.department:record.department},
      {label:t('leadAuditor'),value:roleTitleText(record.leadAuditor,language) as string},
      {label:t('qualityRecords.auditScope'),value:text(record.scope,record.scopeEn),wide:true},
    ].filter(item=>item.value)},
  ]}/>
}

// The kind of record as the Recycle Bin names it.
const QUALITY_KIND_LABEL: Record<string, [string, string]>={incidents:['Συμβάν','Incident'],findings:['Απόκλιση','Deviation'],capas:['Διορθωτική ενέργεια','Corrective action'],audits:['Επιθεώρηση','Audit']}
function QualityDetails({extra=null,autoEdit=false,view='details',recordType,record,linked=[],setRecord,t,language,canManage,notify,actor,finalized,onDeleted,organizationId}: { extra?: ReactNode, autoEdit?: boolean, view?: string, recordType: string, record: QualityRecord, linked?: QualityRecord[], setRecord: Dispatch<SetStateAction<QualityRecord | null>>, t: (key: string) => string, language: string, canManage: boolean, notify: FeedbackContextValue['notify'], actor: AuditActor, finalized: boolean, onDeleted: () => void, organizationId: string | null | undefined }){
  const {goTo}=useContextualNavigation('/quality')
  const en=language==='en'
  const {data:staffRows}=useEmployeesData()
  const recordDelete=useRecordDelete()
  const assessment=view==='assessment'
  const [editing,setEditing]=useState(()=>autoEdit&&canManage&&!finalized)
  const incidentRead=recordType==='incidents'&&view==='details'&&!editing
  const findingRead=recordType==='findings'&&view==='details'&&!editing
  const capaRead=recordType==='capas'&&view==='details'&&!editing
  const auditRead=recordType==='audits'&&view==='details'&&!editing
  const [draft,setDraft]=useState<AnyRecord>({...record})
  // An audit is edited with the whole of its planning (questionnaire, date, team, auditor, execution), as on the planning page.
  const auditPlanEdit=recordType==='audits'&&editing&&!assessment
  const {templates:auditTemplates}=useAuditTemplates(auditPlanEdit?organizationId:false)
  const auditCompetence=useAuditorCompetence(auditPlanEdit?organizationId:false)
  const auditTeamBlocked=auditPlanEdit&&independenceBlocks(draft.team||[],{id:draft.departmentId,name:draft.department})
  const [governedAction,setGovernedAction]=useState<string | null>(null)
  const [correctionReason,setCorrectionReason]=useState('')
  const [saving,setSaving]=useState(false)
  const {libraries}=useLibraries()
  const categories=libraries.incidentCategories||[]
  // The English text follows the written one while it is only its fallback copy.
  const set=(k: string,v: unknown)=>setDraft((x: AnyRecord)=>({...x,[k]:v,...((k==='title'||k==='description')&&x[`${k}En`]===x[k]?{[`${k}En`]:v}:{})}))
  const patch=(next: QualityDraft)=>setDraft(x=>({...x,...next}))

  async function persist(next: QualityDraft){
    setSaving(true)
    try{
      const saved=await saveQualityRecord(recordType,organizationId,next)
      setRecord({...saved})
      return saved
    }catch(error){
      console.error(error)
      notify(en?'The change could not be saved.':'Δεν ήταν δυνατή η αποθήκευση της αλλαγής.','error')
      throw error
    }finally{
      setSaving(false)
    }
  }
  function beginEdit(){
    if(!canManage)return
    if(finalized){setGovernedAction('correct');return}
    // A new report opens already classified with the kind the system gave it (owner, 12/12/2026): Quality confirms or changes it.
    setDraft(recordType==='incidents'&&reportKindOf(record)==='report'?classify({...record},suggestedReportKind(record)):{...record});setEditing(true)
  }
  async function save(){
    const openSteps=openStepsBlockingCapa(recordType,draft,record)
    if(openSteps>0){
      notify(en?`${openSteps} step(s) are still open. Complete them in the Steps tab before moving the corrective action to verification or closing it.`:`Υπάρχουν ${openSteps} ανοιχτά βήματα. Ολοκληρώστε τα στην καρτέλα «Βήματα» πριν η διορθωτική ενέργεια περάσει σε επαλήθευση ή κλείσει.`,'error')
      return
    }
    if(recordType==='findings'&&draft.correctiveActionNeeded===false&&!String(draft.noActionReason||'').trim()){
      notify(en?'Say why no corrective action is needed.':'Γράψτε γιατί δεν χρειάζεται διορθωτική ενέργεια.','error')
      return
    }
    // Assessing a report classifies it (owner, 02/12/2026): past «Reported», it needs its kind and moves to «Incidents».
    if(recordType==='incidents'&&draft.status!=='reported'&&reportKindOf(draft)==='report'){
      notify(en?'Choose the kind of the report (clinical, non-clinical, complaint, suggestion): it then moves to «Incidents».':'Επιλέξτε το Είδος της αναφοράς (κλινικό, μη κλινικό, παράπονο, πρόταση): μετά περνά στα «Συμβάντα».','error')
      return
    }
    const now=new Date().toISOString()
    const event=auditEvent(finalized?'recordCorrected':'recordUpdated',{actor,reason:correctionReason})
    // The decision on a corrective action is the assessment: who made it and when stays with the record.
    const assessedNow=recordType==='findings'&&typeof draft.correctiveActionNeeded==='boolean'
    const next={...draft,...(assessedNow?{assessedAt:record.assessedAt||now,assessedBy:record.assessedBy||actor.name}:{}),lifecycleStatus:'active',updatedAt:now,updatedBy:actor.name,updatedById:actor.id,history:[event,...(draft.history||record.history||[])]}
    try{
      await persist(next)
      setEditing(false);setCorrectionReason('');notify(t('recordUpdated'),'success')
    }catch{
      // persist() already reported the failure to the user
    }
  }
  function requestVoid(){if(canManage)setGovernedAction('void')}
  async function governedConfirm(reason: string){
    if(governedAction==='correct'){
      setCorrectionReason(reason);setDraft(openCorrection(record,{actor,reason}));setEditing(true);setGovernedAction(null);return
    }
    if(governedAction==='void'){
      const next=applyGovernedVoid(record,{actor,reason})
      try{
        await persist(next)
        setGovernedAction(null);notify(en?'Record voided and retained in the audit trail.':'Η εγγραφή ακυρώθηκε και διατηρήθηκε στο ιστορικό ενεργειών.','success');onDeleted?.()
      }catch{setGovernedAction(null)}
    }
  }
  // «⋯»: the record as a PDF for anyone who may print; editing and voiding for Quality.
  const actionItems=editing?[]:[
    canManage&&{id:'edit',label:finalized?(en?'Correct record':'Διόρθωση εγγραφής'):t('edit'),icon:finalized?RotateCcw:Pencil,onClick:beginEdit},
    canManage&&{id:'void',label:en?'Void record':'Ακύρωση εγγραφής',icon:Trash2,tone:'danger',separatorBefore:true,onClick:requestVoid},
    // «Διαγραφή» (owner, 18/11): to the Recycle Bin with what hangs from it, 30 days to restore; Quality only (bin_delete checks the same).
    recordDelete({allowed:canManage,table:qualityTable(recordType),id:record.dbId,label:[record.displayId,en?record.titleEn||record.title:record.title].filter(Boolean).join(' · '),detail:(QUALITY_KIND_LABEL[recordType]||['',''])[en?1:0],demo:()=>removeQualityRecordLocal(recordType,record.id),onDone:onDeleted}),
  ].filter(Boolean)
  return <div className={`record-section quality-record-details ${editing?'is-editing':'is-viewing'}`}>
    <div className="record-section-header"><h3>{assessment?(en?'Assessment':'Αξιολόγηση'):t('details')}</h3>{actionItems.length>0&&<OverflowMenu items={actionItems}/>}</div>
    {!assessment&&!editing&&<QualityGlance recordType={recordType} record={record} language={language} t={t} linked={linked}/>}
    {incidentRead?<IncidentReadDetails record={record} categories={categories} language={language} t={t}/>:findingRead?<FindingReadDetails record={record} language={language} t={t} linked={linked}/>:capaRead?<CapaReadDetails record={record} language={language} t={t} onOpenSource={(path: string)=>goTo(path,{returnTo:`/quality/capas/${record.id}`})}/>:auditRead?<AuditReadDetails record={record} language={language} t={t}/>:<div className={`detail-grid quality-detail-grid ${editing?'employee-inline-edit':''}`}>
      {assessment&&recordType==='findings'?<>
        <EditChoice editing={editing} label={t('status')} value={draft.status} onChange={v=>set('status',v)} options={statusOptions(recordType).map(value=>({value,label:t(value)}))}/>
        <EditChoice editing={editing} label={t('severity')} value={draft.severity} onChange={v=>set('severity',v)} options={severityOptions(t)}/>
        <EditChoice editing={editing} label={en?'Kind of deviation':'Είδος απόκλισης'} value={draft.deviationKind||''} onChange={v=>set('deviationKind',v)} options={vocabularyOptions(DEVIATION_KINDS,language)}/>
        <EditChoice editing={editing} label={en?'Recurring':'Επαναλαμβανόμενη'} value={draft.recurring==null?'':draft.recurring?'yes':'no'} onChange={v=>set('recurring',v==='yes'?true:v==='no'?false:null)} options={[{value:'yes',label:en?'Yes':'Ναι'},{value:'no',label:en?'No':'Όχι'}]} display={draft.recurring==null?'':draft.recurring?(en?'Yes':'Ναι'):(en?'No':'Όχι')}/>
        <EditChoice editing={editing} label={en?'Is a corrective action needed?':'Χρειάζεται διορθωτική ενέργεια;'} value={draft.correctiveActionNeeded==null?'':draft.correctiveActionNeeded?'yes':'no'} onChange={v=>set('correctiveActionNeeded',v==='yes'?true:v==='no'?false:null)} options={[{value:'yes',label:en?'Yes':'Ναι'},{value:'no',label:en?'No':'Όχι'}]} display={draft.correctiveActionNeeded==null?(linked.length?(en?'Yes':'Ναι'):(en?'Not decided yet':'Δεν έχει αποφασιστεί')):draft.correctiveActionNeeded?(en?'Yes':'Ναι'):(en?'No':'Όχι')}/>
        {draft.correctiveActionNeeded===false&&(editing?<EditArea label={en?'Why no action is needed':'Γιατί δεν χρειάζεται ενέργεια'} value={draft.noActionReason} onChange={v=>set('noActionReason',v)}/>:<Detail label={en?'Why no action is needed':'Γιατί δεν χρειάζεται ενέργεια'} value={draft.noActionReason}/>)}
        {editing?<div className="detail-item editable quality-edit-wide"><MultiSelect label={en?'Categories of the causes':'Κατηγορίες αιτιών'} tags options={vocabularyOptions(CAUSE_CATEGORIES,language)} selected={draft.causeCategories||[]} onChange={v=>set('causeCategories',v)} placeholder={en?'Choose one or more':'Επιλέξτε μία ή περισσότερες'} searchPlaceholder={en?'Search':'Αναζήτηση'} emptyLabel={en?'Nothing found':'Δεν βρέθηκε'}/></div>:<Detail label={en?'Categories of the causes':'Κατηγορίες αιτιών'} value={causeCategoriesText(draft.causeCategories||[],language)}/>}
        {editing?<EditArea label={en?'Analysis of the causes':'Ανάλυση αιτιών'} value={draft.rootCause} onChange={v=>set('rootCause',v)}/>:<Detail label={en?'Analysis of the causes':'Ανάλυση αιτιών'} value={draft.rootCause}/>}
        {!editing&&draft.assessedAt&&<Detail label={en?'Assessed':'Αξιολογήθηκε'} value={[draft.assessedBy,formatDay(draft.assessedAt.slice(0,10),language)].filter(Boolean).join(' · ')}/>}
      </>:assessment?<>
        <EditChoice editing={editing} label={t('status')} value={draft.status} onChange={v=>set('status',v)} options={statusOptions(recordType).map(value=>({value,label:t(value)}))}/>
        {recordType==='incidents'&&editing&&reportKindOf(record)==='report'&&<EditChoice editing label={en?'Kind':'Είδος'} value={reportKindOf(draft)} onChange={v=>setDraft(x=>classify(x,v))} options={vocabularyOptions(REPORT_KINDS,language)}/>}
        <EditChoice editing={editing} label={t('severity')} value={draft.severity} onChange={v=>set('severity',v)} options={severityOptions(t)}/>
        {draft.incidentClass==='harmful'?<EditChoice editing={editing} label={en?'Harm to the patient':'Βλάβη στον ασθενή'} value={harmLevel(draft.impact)} onChange={v=>setDraft(x=>withHarm(x,v))} options={vocabularyOptions(IMPACTS.filter(item=>item.value!=='none'),language)}/>:<Detail label={en?'Harm to the patient':'Βλάβη στον ασθενή'} value={vocabularyLabel(IMPACTS,'none',language)}/>}
        {editing?<div className="detail-item editable quality-edit-wide"><CheckboxField label={en?'Serious adverse event':'Σοβαρό ανεπιθύμητο συμβάν'} checked={Boolean(draft.sentinel)} onChange={v=>setDraft((x: AnyRecord)=>({...x,sentinel:v,rcaDueDate:v?(x.rcaDueDate||rcaDueDate(x.date)):''}))}/></div>:<Detail label={en?'Serious adverse event':'Σοβαρό ανεπιθύμητο συμβάν'} value={draft.sentinel?(en?'Yes':'Ναι'):(en?'No':'Όχι')}/>}
        {draft.sentinel&&<EditDate editing={editing} label={en?'Root cause analysis due':'Προθεσμία ανάλυσης βασικής αιτίας'} value={draft.rcaDueDate} onChange={v=>set('rcaDueDate',v)} language={language}/>}
        {/* EN 15224 (owner, 02/12/2026): which «never event» it is, and whether the patient or the family was told. */}
        {draft.sentinel&&<>
          {editing&&<EditChoice editing label={en?'Never event: group':'Απευκταίο συμβάν: ομάδα'} value={neverEventGroupOf(draft.neverEvent)?.value||''} onChange={v=>set('neverEvent',NEVER_EVENTS.find(item=>item.value.charAt(0)===v)?.value||'')} options={vocabularyOptions(NEVER_EVENT_GROUPS,language)}/>}
          <EditChoice editing={editing} label={en?'Never event':'Απευκταίο συμβάν'} value={draft.neverEvent||''} onChange={v=>set('neverEvent',v)} options={vocabularyOptions(NEVER_EVENTS.filter(item=>!draft.neverEvent||item.value.charAt(0)===String(draft.neverEvent).charAt(0)),language)}/>
        </>}
        {['clinical','nonClinical'].includes(reportKindOf(draft))&&<EditChoice editing={editing} label={en?'Patient or family informed':'Ενημερώθηκε ο ασθενής ή η οικογένεια'} value={draft.patientInformed||''} onChange={v=>set('patientInformed',v)} options={vocabularyOptions(PATIENT_INFORMED,language)}/>}
        {draft.patientInformed==='yes'&&<EditDate editing={editing} label={en?'Informed on':'Ημερομηνία ενημέρωσης'} value={draft.patientInformedOn} onChange={v=>set('patientInformedOn',v)} language={language}/>}
      </>:<>
      {/* Code, title and status are in the record's header; the form edits them. */}
      {editing&&<div className="quality-edit-wide"><EditText editing={editing} label={t('title')} value={language==='el'?draft.title:draft.titleEn} onChange={v=>set(language==='el'?'title':'titleEn',v)}/></div>}
      {editing&&recordType!=='audits'?<div className="detail-item editable"><QualityDepartmentField value={departmentRef(draft)} onChange={patch}/></div>:recordType==='audits'&&editing?null:<Detail label={t('department')} value={en?draft.departmentEn||draft.department:draft.department}/>}
      {!['incidents','findings'].includes(recordType)&&editing&&<EditChoice editing={editing} label={t('status')} value={draft.status} onChange={v=>set('status',v)} options={statusOptions(recordType).map(value=>({value,label:t(value)}))}/>}
      {recordType==='incidents'&&<>
        <EditChoice editing={editing} label={en?'Kind':'Είδος'} value={reportKindOf(draft)} onChange={v=>setDraft(x=>classify(x,v))} options={vocabularyOptions(REPORT_KINDS,language)}/>
        {editing&&['clinical','nonClinical'].includes(reportKindOf(draft))&&<EditChoice editing={editing} label={en?'Reached the patient':'Έφτασε στον ασθενή'} value={draft.incidentClass||''} onChange={v=>setDraft(x=>withIncidentClass(x,v))} options={vocabularyOptions(INCIDENT_CLASSES,language)}/>}
        {/* Clinical and non-clinical incidents use the categories of the ΟΔΙΠΥ form: the group first, then the item. */}
        {['clinical','nonClinical'].includes(reportKindOf(draft))&&editing?<>
          <EditChoice editing label={en?'Category group':'Ομάδα κατηγορίας'} value={odipyGroupOf(draft.category)?.key||''} onChange={v=>set('category',odipyItemOptions(v,language).at(-1)?.value||'')} options={odipyGroupOptions(language)}/>
          <EditChoice editing label={en?'Category':'Κατηγορία συμβάντος'} value={isOdipyCategory(draft.category)?draft.category:odipyItem(draft.category)?.key||''} onChange={v=>set('category',v)} options={odipyItemOptions(odipyGroupOf(draft.category)?.key,language)}/>
        </>:<EditChoice editing={editing} label={en?'Category':'Κατηγορία συμβάντος'} value={draft.category||'clinical'} onChange={v=>set('category',v)} options={incidentCategoryOptions(categories,language,reportKindOf(draft)==='suggestion'?null:reportKindOf(draft))} display={incidentCategoryLabel(draft.category||'clinical',categories,language)}/>}
        <EditChoice editing={editing} label={en?'Concerns':'Αφορά σε'} value={draft.affects||''} onChange={v=>set('affects',v)} options={vocabularyOptions(AFFECTS,language)} display={vocabularyLabel(AFFECTS,draft.affects,language)||'—'}/>
        <div className="detail-item editable"><TimeField label={en?'Time':'Ώρα'} value={draft.eventTime||''} onChange={v=>set('eventTime',v)}/></div>
        <EditOwners editing={editing} draft={draft} patch={patch} en={en}/>
        {editing&&<>
          <EditText editing label={en?'Patient record no.':'Κωδικός ασθενή'} value={draft.patientReference} onChange={v=>set('patientReference',v)}/>
          <EditText editing label={en?'Room':'Θάλαμος'} value={draft.room} onChange={v=>set('room',v)}/>
          <div className="detail-item editable quality-edit-wide"><InvolvedPeopleField label={en?'People involved':'Εμπλεκόμενοι'} value={draft.involvedPeople} onChange={v=>set('involvedPeople',v)} employees={staffRows||[]} en={en}/></div>
          <EditArea label={en?'Causes':'Αίτια'} value={draft.rootCause} onChange={v=>set('rootCause',v)}/>
          <EditArea label={en?'Notes':'Σημειώσεις'} value={draft.notes} onChange={v=>set('notes',v)}/>
        </>}
        <p className="quality-edit-note">{en?'Reported by':'Αναφέρθηκε από'} <strong>{reporterText(draft,en)||'—'}</strong> · {formatDay(draft.date,language)}</p>
      </>}
      </>}
      {!assessment&&recordType==='findings'&&editing&&<>
        {(draft.source==='audit'||draft.findingClass)&&<>
          <EditChoice editing={editing} label={en?'Audit finding class':'Κατάταξη ευρήματος'} value={draft.findingClass||''} onChange={v=>set('findingClass',v)} options={vocabularyOptions(FINDING_CLASSES,language)}/>
          <EditDate editing={editing} label={t('dueDate')} value={draft.dueDate} onChange={v=>set('dueDate',v)} language={language}/>
          <EditText editing={editing} label={en?'Follow-up audit (code)':'Επαναληπτική επιθεώρηση (κωδικός)'} value={draft.followUpAuditId} onChange={(v: string)=>set('followUpAuditId',v.trim())}/>
        </>}
        <EditOwners editing={editing} draft={draft} patch={patch} en={en} label={t('owner')}/>
        <EditText editing={editing} label={en?'Reported by':'Αναφέρθηκε από'} value={draft.reportedBy} onChange={v=>set('reportedBy',v)}/>
        <p className="quality-edit-note">{en?'Found':'Εντοπίστηκε'} <strong>{formatDay(draft.date,language)}</strong> · {en?'Source':'Πηγή'} <strong>{[vocabularyLabel(FINDING_SOURCES,draft.source||'manual',language),visibleSourceId(draft.sourceId)].filter(Boolean).join(' ')}</strong>{draft.clauseRef&&<> · <strong>{[standardLabel(draft.standard,language),draft.clauseRef].filter(Boolean).join(' · ')}</strong></>}</p>
        {(draft.source==='audit'||draft.findingClass)&&<>
          <EditChoice editing={editing} label={en?'Effectiveness verified':'Επαλήθευση αποτελεσματικότητας'} value={draft.verificationStatus||'pending'} onChange={v=>set('verificationStatus',v)} options={VERIFICATION_OPTIONS(en)}/>
          {(draft.verificationStatus||'pending')!=='pending'&&<>
            <EditDate editing={editing} label={en?'Verified on':'Επαληθεύτηκε στις'} value={draft.verifiedOn} onChange={v=>set('verifiedOn',v)} language={language}/>
            <EditText editing={editing} label={en?'Verified by':'Επαλήθευσε'} value={draft.verifiedBy} onChange={v=>set('verifiedBy',v)}/>
            <EditText editing={editing} label={en?'Verification evidence':'Τεκμήρια επαλήθευσης'} value={draft.verificationNote} onChange={v=>set('verificationNote',v)}/>
          </>}
        </>}
      </>}
      {!assessment&&recordType==='capas'&&<>
        <EditChoice editing={editing} label={t('actionType')} value={draft.actionType} onChange={v=>set('actionType',v)} options={vocabularyOptions(CAPA_TYPES,language)}/>
        <EditChoice editing={editing} label={t('priority')} value={draft.priority} onChange={v=>set('priority',v)} options={severityOptions(t)}/>
        {editing&&<EditDate editing={editing} label={t('dueDate')} value={draft.dueDate} onChange={v=>set('dueDate',v)} language={language}/>}
        {editing&&<EditDate editing={editing} label={t('qualityRecords.effectivenessDue')} value={draft.effectivenessDue} onChange={v=>set('effectivenessDue',v)} language={language}/>}
        {editing&&<EditChoice editing={editing} label={t('qualityRecords.effectiveness')} value={draft.effectivenessStatus} onChange={v=>set('effectivenessStatus',v)} options={vocabularyOptions(EFFECTIVENESS,language)}/>}
        <EditOwners editing={editing} draft={draft} patch={patch} en={en} label={t('owner')}/>
      </>}
      {/* An audit's kind, date, standard and team are its planning (AuditPlanPanel, below; edited with AuditPlanFields). */}
    </div>}
    {auditPlanEdit&&<AuditPlanFields flat draft={draft} setDraft={setDraft} templates={auditTemplates} competence={auditCompetence} language={language} titleField={false}/>}
    {!assessment&&recordType==='incidents'&&['clinical','nonClinical'].includes(reportKindOf(draft))&&editing&&(editing||draft.eventType)&&<div className="quality-event-section">
      <div className="quality-subsection-heading"><div><strong>{en?'Incident details':'Στοιχεία συμβάντος'}</strong></div></div>
      {editing?<div className="quality-event-type"><IncidentEventTypeField value={draft.eventType} onChange={v=>set('eventType',v)} language={language}/></div>:null}
      {editing?<IncidentEventFields record={draft} onChange={setDraft} language={language}/>:<IncidentEventSummary record={draft} language={language}/>}
    </div>}
    {!assessment&&!incidentRead&&!findingRead&&!capaRead&&!auditRead&&<div className={recordType==='incidents'?'quality-incident-narrative':'quality-record-narrative'}><div className="quality-description"><span>{t(recordType==='audits'?'qualityRecords.auditScope':'description')}</span>{editing?<textarea rows={3} value={language==='el'?(draft.description??draft.scope??''):(draft.descriptionEn??draft.scopeEn??'')} onChange={e=>set(language==='el'?(recordType==='audits'?'scope':'description'):(recordType==='audits'?'scopeEn':'descriptionEn'),e.target.value)}/>:<p>{language==='el'?(record.description??record.scope??'—'):(record.descriptionEn??record.scopeEn??'—')}</p>}</div>{recordType==='incidents'&&(editing||record.immediateActions||record.immediateActionsEn)&&<div className="quality-description quality-readonly-text"><span>{en?'Immediate actions taken':'Άμεσες ενέργειες που πραγματοποιήθηκαν'}</span>{editing?<textarea rows={2} value={language==='el'?(draft.immediateActions||''):(draft.immediateActionsEn||'')} onChange={e=>set(language==='el'?'immediateActions':'immediateActionsEn',e.target.value)}/>:<p>{language==='el'?(record.immediateActions||'—'):(record.immediateActionsEn||record.immediateActions||'—')}</p>}</div>}</div>}{assessment&&recordType==='incidents'&&(draft.sentinel||editing||record.rootCause||record.contributingFactors)&&<div className="quality-investigation-card">{draft.sentinel&&<div className="governance-banner warning quality-sentinel-banner"><AlertOctagon size={17}/><span>{en?`Serious adverse event: a root cause analysis is required${draft.rcaDueDate?` by ${formatDay(draft.rcaDueDate,language)}`:''}.`:`Σοβαρό ανεπιθύμητο συμβάν: απαιτείται ανάλυση βασικής αιτίας${draft.rcaDueDate?` έως ${formatDay(draft.rcaDueDate,language)}`:''}.`}</span>{canManage&&!finalized&&!editing&&<Button variant="primary" onClick={()=>linked.length?goTo(`/quality/capas/${linked[0].id}`,{returnTo:`/quality/incidents/${record.id}`,returnTab:'assessment'}):goTo('/quality/capas/new',{returnTo:`/quality/incidents/${record.id}`,returnTab:'assessment',state:{qualitySource:capaSourceFor('incidents',record,language)}})}><CheckSquare2 size={15}/>{linked.length?(en?'Open the root cause analysis':'Άνοιγμα ανάλυσης βασικής αιτίας'):(en?'Start the root cause analysis':'Έναρξη ανάλυσης βασικής αιτίας')}</Button>}</div>}{(editing||record.rootCause||record.contributingFactors)&&<><div className="quality-subsection-heading"><div><strong>{en?'Investigation & root cause':'Διερεύνηση & βασική αιτία'}</strong><span>{en?'Document the analysis before closing the incident.':'Καταγραφή της ανάλυσης πριν από την ολοκλήρωση του συμβάντος.'}</span></div></div><div className="quality-investigation-grid"><div className="quality-description quality-readonly-text"><span>{en?'Root cause':'Βασική αιτία'}</span>{editing?<textarea rows={2} value={language==='el'?(draft.rootCause||''):(draft.rootCauseEn||'')} onChange={e=>set(language==='el'?'rootCause':'rootCauseEn',e.target.value)}/>:<p>{language==='el'?(record.rootCause||'—'):(record.rootCauseEn||record.rootCause||'—')}</p>}</div><div className="quality-description quality-readonly-text"><span>{en?'Contributing factors':'Συνεισφέροντες παράγοντες'}</span>{editing?<textarea rows={2} value={language==='el'?(draft.contributingFactors||''):(draft.contributingFactorsEn||'')} onChange={e=>set(language==='el'?'contributingFactors':'contributingFactorsEn',e.target.value)}/>:<p>{language==='el'?(record.contributingFactors||'—'):(record.contributingFactorsEn||record.contributingFactors||'—')}</p>}</div></div></>}</div>}
    {auditRead&&extra}
    {editing&&<div className="inline-edit-footer"><Button variant="secondary" disabled={saving} onClick={()=>{setDraft({...record});setEditing(false);setCorrectionReason('')}}>{t('cancel')}</Button><SaveButton loading={saving} disabled={auditTeamBlocked} onClick={save}>{t('save')}</SaveButton></div>}
    <GovernedReasonDialog open={Boolean(governedAction)} title={governedAction==='correct'?(en?'Correct finalized record':'Διόρθωση ολοκληρωμένης εγγραφής'):(en?'Void record':'Ακύρωση εγγραφής')} description={governedAction==='correct'?(en?'The original record remains in history. Enter the reason for the correction.':'Η αρχική εγγραφή παραμένει στο ιστορικό. Καταγράψτε τον λόγο της διόρθωσης.'):(en?'The record will not be physically deleted. It will be marked as voided and retained in the audit trail.':'Η εγγραφή δεν θα διαγραφεί φυσικά. Θα χαρακτηριστεί ως ακυρωμένη και θα παραμείνει στο ιστορικό ενεργειών.')} confirmLabel={governedAction==='correct'?(en?'Start correction':'Έναρξη διόρθωσης'):(en?'Void record':'Ακύρωση εγγραφής')} danger={governedAction==='void'} onCancel={()=>setGovernedAction(null)} onConfirm={governedConfirm}/>
  </div>
}

function QualityLinks({recordType,record,t,language,organizationId}: { recordType: string, record: QualityRecord, t: (key: string) => string, language: string, organizationId: string | null | undefined }){
  const {goTo}=useContextualNavigation('/quality')
  const [related,setRelated]=useState<(QualityRecord & { kind: string })[]>([])
  const [sourceRecord,setSourceRecord]=useState<QualityRecord | null>(null)
  useEffect(()=>{
    let active=true
    if(recordType==='findings'){
      loadQualityRecords('capas',organizationId).then(rows=>{if(active)setRelated(rows.filter((x: QualityRecord)=>x.sourceId===record.id).map(x=>({...x,kind:'capas'})))}).catch(()=>{if(active)setRelated([])})
    }else if(recordType==='audits'){
      // Its deviations, and any action opened from the audit itself.
      Promise.all(['findings','capas'].map(section=>loadQualityRecords(section,organizationId).catch(()=>[]))).then(([findings,capas])=>{if(active)setRelated([...findings.filter((x: QualityRecord)=>x.sourceId===record.id).map(x=>({...x,kind:'findings'})),...capas.filter((x: QualityRecord)=>x.sourceId===record.id&&x.lifecycleStatus!=='voided').map(x=>({...x,kind:'capas'}))])})
    }else{
      setRelated([])
    }
    return()=>{active=false}
  },[recordType,record.id,organizationId])
  useEffect(()=>{
    let active=true
    setSourceRecord(null)
    if(!record.sourceId)return()=>{active=false}
    const section=record.sourceId.startsWith('INC-')?'incidents':record.sourceId.startsWith('FND-')?'findings':record.sourceId.startsWith('AUD-')?'audits':null
    if(section)loadQualityRecords(section,organizationId).then(rows=>{if(active)setSourceRecord(rows.find((x: QualityRecord)=>x.id===record.sourceId)||null)}).catch(()=>{if(active)setSourceRecord(null)})
    return()=>{active=false}
  },[record.sourceId,organizationId])
  const sourceLabel=record.sourceId?.startsWith('INC-')?t('incident'):record.sourceId?.startsWith('FND-')?t('qualityRecords.finding'):record.sourceId?.startsWith('AUD-')?t('audit'):t('source')
  const links: RecordLink[]=[]
  // A production link holds the patient's record id, which has no page of its own (the patient page opens by code).
  if(record.linkedPatient&&!/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(record.linkedPatient))links.push({label:t('patient'),id:record.linkedPatient,path:`/patients/${record.linkedPatient}`})
  if(record.linkedSurveillance)links.push({label:t('surveillance'),id:record.linkedSurveillance,path:`/surveillance/${record.linkedSurveillance}`})
  // The record it came from (one map for every kind of source): ours open with their title, the others on their page.
  const source=record.sourceId?capaSourceInfo(record.sourceId,record.sourceType):null
  if(source&&/^(AUD|FND|INC)-/.test(record.sourceId as string))links.push({label:sourceLabel,id:record.sourceId as string,source:true,title:sourceRecord?(language==='el'?sourceRecord.title:sourceRecord.titleEn):''})
  else if(source?.path)links.push({label:sourceKindLabel(source.kind,language),id:source.code||record.sourceId as string,path:source.path})
  // A committee decision brought over without its meeting has no page to open.
  else if(source?.kind==='committee')links.push({label:sourceKindLabel('committee',language),id:language==='en'?'Committee decision (brought over without its meeting)':'Απόφαση επιτροπής (μεταφέρθηκε χωρίς τη συνεδρίαση)',external:true})
  // A bare number is the reference of an older record: nothing to open and nothing shown (owner, 04/12/2026).
  if(record.findingIds?.length)record.findingIds.forEach((id: string)=>links.push({label:t('qualityRecords.finding'),id,path:`/quality/findings/${id}`}))
  const navigationOptions={returnTo:`/quality/${recordType}/${record.id||record.code}`,returnTab:'links'}
  const openLinked=(path: string)=>goTo(path,navigationOptions)
  const openSource=(id: string)=>goTo(sourceRecordPath(id),navigationOptions)
  const en=language==='en'
  return <div className="record-section"><div className="record-section-header"><h3>{recordType==='incidents'||recordType==='findings'?(en?'Links':'Συνδέσεις'):t('qualityRecords.linkedRecords')}</h3></div><div className="quality-link-list">
    {links.filter(link=>link.external).map(link=><div className="quality-link-static" key={`${link.label}-${link.id}`}><span className="quality-link-kind">{link.label}</span><span className="quality-link-main"><strong>{link.id}</strong></span></div>)}
    {links.filter(link=>!link.external).map(link=><button type="button" key={`${link.label}-${link.id}`} onClick={()=>link.source?openSource(link.id):openLinked(link.path as string)}><span className="quality-link-kind">{link.label}</span><span className="quality-link-main"><strong>{link.id}</strong>{link.title&&<small>{link.title}</small>}</span><ChevronRight size={16}/></button>)}
    {related.map(x=><button type="button" key={x.id} onClick={()=>goTo(`/quality/${x.kind}/${x.id}`,{returnTo:`/quality/${recordType}/${record.id||record.code}`,returnTab:'links'})}><span className="quality-link-kind">{t(x.kind==='findings'?'qualityRecords.finding':'qualityRecords.capa')}</span><span className="quality-link-main"><strong>{qualityCode(x,language)}</strong><small>{language==='el'?x.title:x.titleEn}</small></span><ChevronRight size={16}/></button>)}
    {!links.length&&!related.length&&<div className="inline-empty">{t('qualityRecords.noLinkedRecords')}</div>}
  </div></div>
}

function QualityDocuments({record,recordType,setRecord,t,finalized,canAttach,canManage,organizationId}: { record: QualityRecord, recordType: string, setRecord: Dispatch<SetStateAction<QualityRecord | null>>, t: (key: string) => string, finalized: boolean, canAttach: boolean, canManage: boolean, organizationId: string | null | undefined }){
  return <div className="record-section"><div className="record-section-header"><h3>{t('documents')}</h3></div><AttachmentField disabled={finalized||(!canAttach&&!canManage)} value={record.attachments||[]} onChange={attachments=>setRecord(r=>({...r,attachments}) as QualityRecord)} organizationId={organizationId} entityType={`quality_${recordType}`} entityId={record.dbId||record.id}/></div>
}

// Where a source code (AUD-, FND-, INC-) opens.
function sourceRecordPath(id: string){
  if(id.startsWith('AUD-'))return `/quality/audits/${id}`
  if(id.startsWith('FND-'))return `/quality/findings/${id}`
  if(id.startsWith('INC-'))return `/quality/incidents/${id}`
  return '/quality'
}
// The history of a record: the action in words (imported records carry codes such as «source_reconciled»), and the actor
// or the system note beside it in the language of the screen.
const HISTORY_LABELS: Record<string, string[]>={source_reconciled:['Συμφωνία με το αρχείο πηγής','Reconciled with the source file'],recordImported:['Εισαγωγή εγγραφής','Record imported'],recordUpdated:['Ενημέρωση εγγραφής','Record updated'],recordCreated:['Δημιουργία εγγραφής','Record created']}
const historyTitle=(entry: QualityHistoryEntry,t: (key: string) => string,en: boolean)=>{const text=entry.action?t(entry.action):'';return text&&text!==entry.action?text:(HISTORY_LABELS[entry.action as string]?.[en?1:0]||(en?'Change':'Αλλαγή'))}
const historyActor=(actor: unknown,en: boolean)=>String(actor||'').replace(/^Reconciliation (?:από|from)\s+/i,en?'Reconciled with the file ':'Συμφωνήθηκε με το αρχείο ')
// Classifying a report starts its assessment: «Reported» becomes «Under review» (owner, 02/12/2026).
function classify(record: AnyRecord,kind: string){return {...record,reportKind:kind,status:kind!=='report'&&record.status==='reported'?'underReview':record.status}}
function QualityHistory({record,t,language}: { record: QualityRecord, t: (key: string) => string, language: string }){const en=language==='en';const imported=isLegacyRecordNumber(record.sourceId)&&record.createdAt?[{at:record.createdAt,title:en?`Record no. ${String(record.sourceId).trim()}`:`Καταχώριση αρ. ${String(record.sourceId).trim()}`,meta:[]}]:[];const events=[...(record.history||[])].sort((a,b)=>new Date(b.at as string).getTime()-new Date(a.at as string).getTime()).map(x=>({at:x.at,title:historyTitle(x,t,en),detail:[x.note,x.detail].find(value=>typeof value==='string'),meta:[historyActor(x.actor,en)]}));return <HistoryTimeline title={t('history')} subtitle={en?'Who changed the record and when.':'Ποιος άλλαξε την εγγραφή και πότε.'} events={[...events,...imported]} when={value=>formatDateTime(value,language)} emptyText={t('noData')}/>}
function Detail({label,value}: { label: string, value?: ReactNode }){if(!value&&value!==0)return null;return <div className="detail-item"><span className="lo-field-label">{label}</span><strong>{value||'—'}</strong></div>}
// A longer text (people involved, causes, notes): a few lines, the full width of the form.
function EditArea({label,value,onChange}: { label: string, value: string, onChange: (value: string) => void }){return <div className="detail-item editable quality-edit-wide"><Field label={label}><textarea rows={3} value={value||''} onChange={e=>onChange(e.target.value)}/></Field></div>}
function EditText({editing,label,value,onChange}: { editing: boolean, label: string, value: string, onChange: (value: string) => void }){return editing?<div className="detail-item editable"><Field label={label}><input value={value||''} onChange={e=>onChange(e.target.value)}/></Field></div>:<Detail label={label} value={value}/>}
function EditDate({editing,label,value,onChange,language}: { editing: boolean, label: string, value: string, onChange: (value: string) => void, language: string }){return editing?<div className="detail-item editable"><ManualDateField label={label} value={value||''} onChange={onChange}/></div>:<Detail label={label} value={formatDay(value,language)}/>}
// Up to three answers: the mode switch; a longer list: a searchable list.
function EditChoice({editing,label,value,onChange,options,display}: { editing: boolean, label: string, value: string, onChange: (value: string) => void, options: { value: string, label: string }[], display?: ReactNode }){
  if(!editing)return <Detail label={label} value={display||options.find(x=>x.value===value)?.label||value}/>
  return <div className="detail-item editable">{options.length<=3?<ChoiceField label={label} value={value} options={options} onChange={onChange}/>:<SearchableSelect label={label} value={value||''} options={options} onChange={v=>v&&onChange(v)} clearLabel=""/>}</div>
}
function EditOwners({editing,draft,patch,en,label}: { editing: boolean, draft: QualityDraft, patch: (next: QualityDraft) => void, en: boolean, label?: string }){const text=label||(en?'Responsible person(s)':'Υπεύθυνος / Υπεύθυνοι');return editing?<div className="detail-item editable quality-detail-owner"><QualityOwnerField record={draft} onChange={patch} label={text}/></div>:<Detail label={text} value={recordOwners(draft).join(', ')}/>}
