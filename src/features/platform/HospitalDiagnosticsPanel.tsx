import './platformScreens.css'
import { useCallback,useEffect,useMemo,useState } from 'react'
import { AlertTriangle,CheckCircle2,Info,RefreshCw,ShieldAlert,XCircle,type LucideIcon } from 'lucide-react'
import { IconButton } from '../../design-system/IconButton'
import { FilterBar,FilterSelect } from '../../design-system/FilterBar'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryTable } from '../../design-system/RegistryTable'
import { useSortedPaging } from '../quality/useSortedPaging'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { ModeSwitch } from '../../design-system/ModeSwitch'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { listRuntimeEvents } from '../../core/diagnostics/runtimeDiagnosticsService'
import { roleLabel } from '../../core/permissions/roleLabels'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { deviceLabel,durationText,sessionStatus } from './loginSessionsModel'
import { useEndLoginSessions } from './useEndLoginSessions'
import { athensDateTime } from './platformOverviewShared'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { textInLanguage } from '../../core/i18n/LanguageContext'
import { RecordLink } from './RecordLink'
import './loginSessions.css'
import type { LoginSession,RuntimeEventRow } from './platformTypes'

type Labels = Record<string,{el: string,en: string}>

const severityMeta: Record<string,{el: string,en: string,icon: LucideIcon}>={error:{el:'Αποτυχία',en:'Error',icon:XCircle},blocked:{el:'Μη επιτρεπτή ενέργεια',en:'Blocked action',icon:ShieldAlert},warning:{el:'Προειδοποίηση',en:'Warning',icon:AlertTriangle},success:{el:'Επιτυχία',en:'Success',icon:CheckCircle2},info:{el:'Πληροφορία',en:'Information',icon:Info}}
const moduleLabels: Labels={indicators:{el:'Δείκτες',en:'Indicators'},laboratory:{el:'Εργαστήριο',en:'Laboratory'},management:{el:'Κέντρο Διαχείρισης',en:'Management Centre'},surveillance:{el:'Επιτήρηση',en:'Surveillance'},quality:{el:'Ποιότητα',en:'Quality'},prevention:{el:'Πρόληψη',en:'Prevention'},controls:{el:'Έλεγχοι',en:'Checks'},employees:{el:'Εργαζόμενοι',en:'Employees'},patients:{el:'Ασθενείς',en:'Patients'},training:{el:'Εκπαίδευση',en:'Training'},committees:{el:'Επιτροπές',en:'Committees'},documents:{el:'Έγγραφα',en:'Documents'},platform:{el:'Πλατφόρμα',en:'Platform'},auth:{el:'Πρόσβαση',en:'Access'}}
const operationLabels: Labels={platform_organization_create:{el:'Δημιουργία οργανισμού',en:'Create organization'},platform_organization_update:{el:'Ενημέρωση οργανισμού',en:'Update organization'},platform_organization_delete:{el:'Διαγραφή οργανισμού',en:'Delete organization'},platform_organization_status:{el:'Αλλαγή κατάστασης οργανισμού',en:'Change organization status'},platform_users_load:{el:'Φόρτωση χρηστών',en:'Load users'},platform_diagnostics_load:{el:'Φόρτωση καταγραφής λειτουργίας',en:'Load activity log'}}
const messageLabels: Labels={'indicator access denied':{el:'Δεν επιτρέπεται η πρόσβαση στους δείκτες.',en:'Indicator access denied.'},'access denied':{el:'Δεν επιτρέπεται η πρόσβαση.',en:'Access denied.'},'permission denied':{el:'Δεν υπάρχουν τα απαιτούμενα δικαιώματα.',en:'Permission denied.'},'η αποθήκευση απέτυχε: λήξη χρόνου σύνδεσης.':{el:'Η αποθήκευση απέτυχε: λήξη χρόνου σύνδεσης.',en:'Saving failed: the connection timed out.'},'ο έλεγχος δεν φόρτωσε τα συνημμένα.':{el:'Ο έλεγχος δεν φόρτωσε τα συνημμένα.',en:'The check did not load its attachments.'},'αποστολή προσκλήσεων εκπαίδευσης (12).':{el:'Αποστολή προσκλήσεων εκπαίδευσης (12).',en:'Training invitations sent (12).'}}
function humanize(value: unknown){return String(value||'').replaceAll('_',' ').replace(/\b\w/g,ch=>ch.toUpperCase())}
export function localModule(value: string,language: string){return moduleLabels[value]?.[language==='en'?'en':'el']||humanize(value)||'—'}
const routeLabels: Labels={dashboard:{el:'Αρχική',en:'Home'},'my-department':{el:'Το τμήμα μου',en:'My department'},analysis:{el:'Αναφορές',en:'Reports'},executive:{el:'Διοικητική εικόνα',en:'Executive view'},kitchen:{el:'Κουζίνα',en:'Kitchen'},pharmacy:{el:'Φαρμακείο',en:'Pharmacy'},calendar:{el:'Ημερολόγιο',en:'Calendar'},library:{el:'Βιβλιοθήκη',en:'Library'},legislation:{el:'Νομοθεσία',en:'Legislation'},meetings:{el:'Συνεδριάσεις',en:'Meetings'},registers:{el:'Μητρώα',en:'Registers'},about:{el:'Σχετικά',en:'About'},login:{el:'Σύνδεση',en:'Sign in'},activate:{el:'Ενεργοποίηση',en:'Activation'},settings:{el:'Ρυθμίσεις',en:'Settings'}}
// The screen a route belongs to, by name (never the raw path): «Επιτήρηση · Νέα εγγραφή». Unknown screens read «—».
export function localRoute(route: unknown,language: string){const en=language==='en',parts=String(route||'').split('?')[0].split('#')[0].split('/').filter(Boolean);if(!parts.length)return '—';const key=parts[0],name=(routeLabels[key]||moduleLabels[key])?.[en?'en':'el'];if(!name)return '—';return parts[1]==='new'?`${name} · ${en?'New record':'Νέα εγγραφή'}`:name}
// Under the area, only what the screen adds to it: «Νέα εγγραφή» under «Επιτήρηση», not «Επιτήρηση · Νέα εγγραφή» (owner, 09/12/2026).
export function routeUnderModule(route: unknown,module: string,language: string){const screen=localRoute(route,language),area=localModule(module,language);if(screen===area)return '';return screen.startsWith(`${area} · `)?screen.slice(area.length+3):screen}
function localOperation(value: string,language: string){return operationLabels[value]?.[language==='en'?'en':'el']||humanize(value)||'—'}
// The message in the reader's language: a known message, or the screen text it was recorded with, in the other language.
export function localMessage(value: unknown,language: string){const raw=String(value||'').trim(),localized=messageLabels[raw.toLowerCase()];return localized?.[language==='en'?'en':'el']||(raw?textInLanguage(raw,language):'')||'—'}
// The cause of a diagnostic code in plain words (owner, 9/12/2026): the code itself only in the tooltip, for support.
const causeLabels: [RegExp,string,string][]=[
 [/TIMEOUT|57014|TIMED?_?OUT/i,'Η βάση δεν απάντησε εγκαίρως','The database did not respond in time'],
 [/STORAGE/i,'Δεν επιτράπηκε η πρόσβαση στα αρχεία','Access to the files was not allowed'],
 [/42501|PERMISSION|ACCESS|DENIED|403|PGRST301/i,'Δεν υπάρχουν τα απαιτούμενα δικαιώματα','The required permissions are missing'],
 [/AUTH|JWT|401|SESSION/i,'Η σύνδεση του χρήστη έληξε ή δεν ισχύει','The user’s sign-in expired or is not valid'],
 [/NETWORK|FETCH|OFFLINE/i,'Πρόβλημα σύνδεσης στο δίκτυο','Network connection problem'],
 [/23505|DUPLICATE/i,'Η εγγραφή υπάρχει ήδη','The record already exists'],
 [/23503/,'Η εγγραφή συνδέεται με άλλες εγγραφές','The record is linked to other records'],
 [/23502|23514|^22/,'Μη έγκυρα στοιχεία','Invalid data'],
]
export function diagnosticCause(code: unknown,language: string){const value=String(code||'').trim();if(!value)return '';const found=causeLabels.find(([pattern])=>pattern.test(value));return found?found[language==='en'?2:1]:language==='en'?'Technical error':'Τεχνικό σφάλμα'}
// dd/mm/yyyy, hh:mm in Athens time, as on every owner list.
const fmtDate=(value: unknown,_language?: string)=>athensDateTime(value)

const shortTime=athensDateTime

// «Δραστηριότητα» of an organization record (owner, 9/11/2026): Συμβάντα (technical and operational events, no
// clinical content) or Συνδέσεις (the sign-ins of its users, with the same «⋯» as Δραστηριότητα › Συνδέσεις).
export function HospitalDiagnosticsPanel({organization,language='el',sessions=[],loadingSessions=false,onReloadSessions,knownUserIds=null,onOpenUser}: {organization: {id?: string | null}|null,language?: string,sessions?: Partial<LoginSession>[],loadingSessions?: boolean,onReloadSessions?: ()=>unknown,knownUserIds?: Set<string>|null,onOpenUser?: (userId: string)=>void}){
 const en=language==='en',tx=(elText: string,enText: string)=>en?enText:elText,{notifyError}=useFeedback()
 // A user of this organization opens that user's record; Back returns to this tab.
 const userLink=(userId: string | null | undefined,label: string)=>userId&&onOpenUser&&knownUserIds?.has(userId)?<RecordLink title={tx('Άνοιγμα καρτέλας χρήστη','Open user record')} onClick={()=>onOpenUser(userId)}>{label}</RecordLink>:label
 const [rows,setRows]=useState<RuntimeEventRow[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState<unknown>(null),[severity,setSeverity]=useState('all'),[module,setModule]=useState('all'),[query,setQuery]=useState('')
 const [mode,setMode]=useState('events'),[sessionStatusFilter,setSessionStatusFilter]=useState('all'),[now,setNow]=useState(()=>Date.now())
 const {menuItems:sessionMenuItems}=useEndLoginSessions({tx,en,onDone:async()=>{await onReloadSessions?.();setNow(Date.now())}})
 const load=useCallback(async()=>{if(!organization?.id){setRows([]);setLoading(false);return}setLoading(true);setError(null);try{setRows(await listRuntimeEvents(organization.id,{limit:500}))}catch(err){setError(err);notifyError(err,'load',{operation:'platform_diagnostics_load'})}finally{setLoading(false)}},[organization?.id,notifyError])
 useEffect(()=>{void load()},[load])
 const modules=useMemo(()=>[...new Set(rows.map(x=>x.module).filter(Boolean))].sort(),[rows])
 const filtered=useMemo(()=>rows.filter(row=>{if(severity!=='all'&&row.severity!==severity)return false;if(module!=='all'&&row.module!==module)return false;const meta=severityMeta[row.severity]||severityMeta.info;return matchesSearch(query,[fmtDate(row.occurredAt,language),meta[language==='en'?'en':'el']||meta.el,localModule(row.module,language),localRoute(row.route,language),localMessage(row.message,language),row.message,diagnosticCause(row.diagnosticCode,language),row.diagnosticCode,row.actorName,roleLabel(row.role,language),localOperation(row.operation,language),row.appVersion,row.module,row.operation])}),[rows,severity,module,query,language])
 // Both lists find a row by everything it shows (owner, 19/11/2026: the searches find everything).
 const filteredSessions=useMemo(()=>sessions.filter(row=>{if(sessionStatusFilter==='online'&&!row.online)return false;if(sessionStatusFilter==='active'&&!row.active)return false;if(sessionStatusFilter==='ended'&&row.active)return false;return matchesSearch(query,[row.fullName,row.username,row.email,row.ip,row.lastIp,deviceLabel(row.userAgent,en),shortTime(row.startedAt),shortTime(row.endedAt||row.lastSeenAt),sessionStatus(row,en).label])}).sort((a,b)=>String(b.startedAt||'').localeCompare(String(a.startedAt||''))),[sessions,sessionStatusFilter,query,en])
 // Pages of 15, the headers sort the whole list (owner, 10/12/2026: the same table on every owner screen); newest first until a header is clicked.
 const eventPaging=useSortedPaging(filtered,`${query}|${severity}|${module}`,{date:(row: RuntimeEventRow)=>row.occurredAt,status:(row: RuntimeEventRow)=>{const meta=severityMeta[row.severity]||severityMeta.info;return meta[language==='en'?'en':'el']||meta.el},area:(row: RuntimeEventRow)=>localModule(row.module,language),description:(row: RuntimeEventRow)=>localMessage(row.message,language),user:(row: RuntimeEventRow)=>row.actorName,action:(row: RuntimeEventRow)=>localOperation(row.operation,language),version:(row: RuntimeEventRow)=>row.appVersion})
 const sessionPaging=useSortedPaging(filteredSessions,`${query}|${sessionStatusFilter}`,{user:(row: Partial<LoginSession>)=>row.fullName||row.username,ip:(row: Partial<LoginSession>)=>row.ip,device:(row: Partial<LoginSession>)=>deviceLabel(row.userAgent,en),start:(row: Partial<LoginSession>)=>row.startedAt,last:(row: Partial<LoginSession>)=>row.endedAt||row.lastSeenAt,duration:(row: Partial<LoginSession>)=>{const value=new Date(row.endedAt||(row.online?now:row.lastSeenAt)||'').getTime()-new Date(row.startedAt||'').getTime();return Number.isFinite(value)?value:null},status:(row: Partial<LoginSession>)=>sessionStatus(row,en).label})
 const count=(key: string)=>rows.filter(x=>x.severity===key).length,errorCount=count('error'),blockedCount=count('blocked'),warningCount=count('warning')
 const online=sessions.filter(row=>row.online).length,activeSessions=sessions.filter(row=>row.active).length
 const toggleSeverity=(key: string)=>setSeverity(current=>current===key?'all':key),toggleSession=(key: string)=>setSessionStatusFilter(current=>current===key?'all':key)
 const totals=mode==='sessions'?[
  {key:'online',value:online,always:true,label:tx('συνδεδεμένοι τώρα','online now'),tone:online?'good':undefined,active:sessionStatusFilter==='online',onClick:()=>toggleSession('online')},
  {key:'active',value:activeSessions,label:tx('ενεργές συνδέσεις','active sessions'),active:sessionStatusFilter==='active',onClick:()=>toggleSession('active')},
  {key:'all',value:sessions.length,always:true,label:tx('συνδέσεις 90 ημερών','sessions, 90 days')},
 ]:[
  {key:'all',value:rows.length,always:true,label:rows.length===1?tx('συμβάν','event'):tx('συμβάντα','events')},
  {key:'error',value:errorCount,label:errorCount===1?tx('αποτυχία','error'):tx('αποτυχίες','errors'),tone:'danger',active:severity==='error',onClick:()=>toggleSeverity('error')},
  {key:'blocked',value:blockedCount,label:blockedCount===1?tx('αποκλεισμός','blocked'):tx('αποκλεισμοί','blocked'),tone:'danger',active:severity==='blocked',onClick:()=>toggleSeverity('blocked')},
  {key:'warning',value:warningCount,label:warningCount===1?tx('προειδοποίηση','warning'):tx('προειδοποιήσεις','warnings'),tone:'warning',active:severity==='warning',onClick:()=>toggleSeverity('warning')},
 ]
 const refresh=()=>{if(mode==='sessions'){setNow(Date.now());void onReloadSessions?.()}else void load()}

 let registryContent
 if(mode==='sessions'){
  registryContent=loadingSessions&&!sessions.length?<div className="inline-empty">{tx('Φόρτωση συνδέσεων…','Loading sign-ins…')}</div>:filteredSessions.length?<><RegistryTable wrapperClassName="scroll-table diagnostics-table-wrap" className="diagnostics-table login-sessions-table" columns={[{key:'user',label:tx('Χρήστης','User'),sortable:true},{key:'ip',label:'IP',sortable:true},{key:'device',label:tx('Συσκευή','Device'),sortable:true},{key:'start',label:tx('Έναρξη','Start'),sortable:true},{key:'last',label:tx('Τελευταία κίνηση','Last seen'),sortable:true},{key:'duration',label:tx('Διάρκεια','Duration'),sortable:true},{key:'status',label:tx('Κατάσταση','Status'),sortable:true,className:'login-status-col'},{key:'actions',label:<span className="lo-visually-hidden">{tx('Ενέργειες','Actions')}</span>,className:'login-actions'}]} rows={sessionPaging.rows} sort={sessionPaging.sort} onSort={sessionPaging.onSort} rowKey={(row: Partial<LoginSession>)=>String(row.sessionId)}
   renderRow={(row: Partial<LoginSession>)=>{const state=sessionStatus(row,en);return <><td><strong>{userLink(row.userId,row.fullName||row.username||'—')}</strong><small>{row.username||'—'}</small></td><td><span className="login-ip">{row.ip||'—'}</span>{row.lastIp&&row.lastIp!==row.ip&&<small>{tx('τώρα','now')} {row.lastIp}</small>}</td><td>{deviceLabel(row.userAgent,en)}</td><td className="login-when">{shortTime(row.startedAt)}</td><td className="login-when">{shortTime(row.endedAt||row.lastSeenAt)}</td><td className="login-when">{durationText(row,now,en)}</td><td><span className={`login-status is-${state.tone}`}>{state.label}</span></td><td className="login-actions">{row.active&&<OverflowMenu label={tx('Ενέργειες σύνδεσης','Session actions')} items={sessionMenuItems(row)}/>}</td></>}}/><RegistryPagination language={language} {...sessionPaging.props}/></>
   :<div className="registry-empty-state"><strong>{sessions.length?tx('Δεν υπάρχουν συνδέσεις για τα επιλεγμένα φίλτρα.','No sessions match the selected filters.'):tx('Κανένας χρήστης του οργανισμού δεν συνδέθηκε τις τελευταίες 90 ημέρες.','No user of this organization signed in during the last 90 days.')}</strong></div>
 }else if(loading){
  registryContent=<div className="inline-empty">{tx('Φόρτωση καταγραφής…','Loading activity log…')}</div>
 }else if(error){
  registryContent=<div className="data-access-state error" role="alert"><span>{tx('Δεν ήταν δυνατή η φόρτωση της καταγραφής.','Activity log could not be loaded.')}</span><button type="button" onClick={load}>{tx('Επανάληψη','Retry')}</button></div>
 }else{
  registryContent=<><RegistryTable wrapperClassName="scroll-table diagnostics-table-wrap" className="diagnostics-table" columns={[{key:'date',label:tx('Ημερομηνία / ώρα','Date / time'),sortable:true},{key:'status',label:tx('Κατάσταση','Status'),sortable:true},{key:'area',label:tx('Ενότητα','Area'),sortable:true},{key:'description',label:tx('Περιγραφή','Description'),sortable:true},{key:'user',label:tx('Χρήστης','User'),sortable:true},{key:'action',label:tx('Ενέργεια','Action'),sortable:true},{key:'version',label:tx('Έκδοση','Version'),sortable:true}]} rows={eventPaging.rows} sort={eventPaging.sort} onSort={eventPaging.onSort} rowKey={(row: RuntimeEventRow)=>String(row.id)} emptyTitle={tx('Δεν υπάρχουν συμβάντα που να αντιστοιχούν στα φίλτρα.','No events match the selected filters.')} renderRow={(row: RuntimeEventRow)=>{const meta=severityMeta[row.severity]||severityMeta.info,Icon=meta.icon;return <><td><strong>{fmtDate(row.occurredAt,language)}</strong></td><td><span className={`status-badge diagnostics-${row.severity}`}><Icon size={13}/>{meta[language==='en'?'en':'el']||meta.el}</span></td><td><strong>{localModule(row.module,language)}</strong>{routeUnderModule(row.route,row.module,language)&&<small title={row.route||undefined}>{routeUnderModule(row.route,row.module,language)}</small>}</td><td><strong>{localMessage(row.message,language)}</strong>{row.diagnosticCode&&<small title={`${tx('Κωδικός','Code')}: ${row.diagnosticCode}`}>{tx('Αιτία','Cause')}: {diagnosticCause(row.diagnosticCode,language)}</small>}</td><td><strong>{userLink(row.actorId,row.actorName)}</strong><small>{roleLabel(row.role,language)}</small></td><td>{localOperation(row.operation,language)}</td><td>{row.appVersion||'—'}</td></>}}/><RegistryPagination language={language} {...eventPaging.props}/></>
 }

 // Clinical record content is never shown here: only technical and operational events and sign-ins.
 return <div className="platform-diagnostics-view workspace-column workspace-fill">
  <section className="surface registry-workspace workspace-column workspace-fill platform-diagnostics-registry">
   <FilterBar query={query} onQueryChange={setQuery} placeholder={tx('Αναζήτηση…','Search…')} activeAdvancedCount={mode==='sessions'?(sessionStatusFilter!=='all'?1:0):(severity!=='all'?1:0)+(module!=='all'?1:0)} onClear={()=>{setQuery('');setSeverity('all');setModule('all');setSessionStatusFilter('all')}}
    end={<div className="login-sessions-end"><ModeSwitch ariaLabel={tx('Προβολή','View')} value={mode} onChange={setMode} options={[{value:'events',label:tx('Συμβάντα','Events')},{value:'sessions',label:tx('Συνδέσεις','Sign-ins')}]}/><RegistryTotals label={mode==='sessions'?tx('Σύνολα συνδέσεων','Sign-in totals'):tx('Σύνολα συμβάντων','Event totals')} items={totals}/><IconButton label={tx('Ανανέωση','Refresh')} onClick={refresh} disabled={mode==='sessions'?loadingSessions:loading}><RefreshCw size={16}/></IconButton></div>}>
    {mode==='sessions'
     ?<FilterSelect label={tx('Κατάσταση','Status')} value={sessionStatusFilter} onChange={setSessionStatusFilter}><option value="all">{tx('Όλες','All')}</option><option value="online">{tx('Συνδεδεμένοι τώρα','Online now')}</option><option value="active">{tx('Ενεργές','Active')}</option><option value="ended">{tx('Έληξαν','Ended')}</option></FilterSelect>
     :<><FilterSelect label={tx('Κατάσταση','Status')} value={severity} onChange={setSeverity}><option value="all">{tx('Όλες','All')}</option>{Object.entries(severityMeta).map(([value,meta])=><option key={value} value={value}>{meta[language==='en'?'en':'el']||meta.el}</option>)}</FilterSelect><FilterSelect label={tx('Ενότητα','Area')} value={module} onChange={setModule}><option value="all">{tx('Όλες','All')}</option>{modules.map(value=><option key={value} value={value}>{localModule(value,language)}</option>)}</FilterSelect></>}
   </FilterBar>
   {registryContent}
  </section>
 </div>
}
