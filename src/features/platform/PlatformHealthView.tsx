import './platformScreens.css'
import './platformDashboard.css'
import { useCallback,useEffect,useMemo,useState,type ReactNode } from 'react'
import { Activity,AlertTriangle,CheckCircle2,ShieldAlert,XCircle,type LucideIcon } from 'lucide-react'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { Page } from '../../design-system/Page'
import { FilterBar,FilterSelect } from '../../design-system/FilterBar'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryTable } from '../../design-system/RegistryTable'
import { useSortedPaging } from '../quality/useSortedPaging'
import { ExportMenu } from '../../design-system/ExportMenu'
import { exportRegistry } from '../../core/export/registryExports'
import { listRuntimeEvents } from '../../core/diagnostics/runtimeDiagnosticsService'
import { diagnosticCause, localMessage, localModule, localRoute, routeUnderModule } from './HospitalDiagnosticsPanel'
import { athensDateTime } from './platformOverviewShared'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { RecordLink } from './RecordLink'
import { useRecordLinks, usePlatformUsers } from './useRecordLinks'
import type { OrganizationRuntimeEvent,PlatformOrganization,UserRef } from './platformTypes'

const severityMeta: Record<string,{el: string,en: string,icon: LucideIcon}>={
  error:{el:'Αποτυχία',en:'Error',icon:XCircle},
  blocked:{el:'Αποκλεισμός',en:'Blocked',icon:ShieldAlert},
  warning:{el:'Προειδοποίηση',en:'Warning',icon:AlertTriangle},
  success:{el:'Επιτυχία',en:'Success',icon:CheckCircle2},
  info:{el:'Πληροφορία',en:'Information',icon:Activity},
}

const fmtDate=athensDateTime

export function PlatformHealthView({organizations=[],language='el',tabs=null}: {organizations?: PlatformOrganization[],language?: string,tabs?: ReactNode}){
  const en=language==='en'
  const tx=(elText: string,enText: string)=>en?enText:elText
  const [rows,setRows]=useState<OrganizationRuntimeEvent[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState<unknown>(null)
  const [organizationId,setOrganizationId]=useState('all')
  const [severity,setSeverity]=useState('all')
  const [query,setQuery]=useState('')

  const organizationMap=useMemo(()=>new Map(organizations.map(org=>[org.id,org])),[organizations])
  // The organization and the user of an event open their records; Back returns to these events.
  const users=usePlatformUsers()
  const {userOf,openUser,canOpenOrganization,openOrganization}=useRecordLinks({users,returnTo:'/platform/audit?view=events'})
  const userLink=(ref: UserRef,label: string)=>{const person=userOf(ref);return person?<RecordLink title={tx('Άνοιγμα καρτέλας χρήστη','Open user record')} onClick={()=>openUser(person)}>{label}</RecordLink>:label}
  const organizationLink=(id: string,label: string)=>canOpenOrganization(id)?<RecordLink title={tx('Άνοιγμα καρτέλας οργανισμού','Open organization record')} onClick={()=>openOrganization(id)}>{label}</RecordLink>:label

  const load=useCallback(async()=>{
    setLoading(true)
    setError(null)
    try{
      const settled=await Promise.allSettled(
        organizations.map(async organization=>{
          const events=await listRuntimeEvents(organization.id,{limit:120})
          return events.map(event=>({...event,organizationId:organization.id,organizationName:organization.name||organization.code||'—'}))
        })
      )
      const next=settled.flatMap(result=>result.status==='fulfilled'?result.value:[])
        .sort((a,b)=>String(b.occurredAt||'').localeCompare(String(a.occurredAt||'')))
      setRows(next)
      if(settled.some(result=>result.status==='rejected'))setError(new Error('partial'))
    }catch(err){
      setRows([])
      setError(err)
    }finally{
      setLoading(false)
    }
  },[organizations])

  useEffect(()=>{void load()},[load])

  const filtered=useMemo(()=>rows.filter(row=>{
    if(organizationId!=='all'&&row.organizationId!==organizationId)return false
    if(severity!=='all'&&row.severity!==severity)return false
    // Everything the row shows (owner, 19/11/2026: the searches find everything), plus the technical names.
    const org=organizationMap.get(row.organizationId)
    return matchesSearch(query,[fmtDate(row.occurredAt),org?.name||row.organizationName,org?.code,(severityMeta[row.severity]||severityMeta.info)[en?'en':'el'],localModule(row.module,language),localRoute(row.route,language),localMessage(row.message,language),row.message,diagnosticCause(row.diagnosticCode,language),row.diagnosticCode,row.actorName,row.appVersion,row.module,row.operation])
  }),[rows,organizationId,severity,query,organizationMap,en,language])
  // Pages of 15, the headers sort the whole list (owner, 10/12/2026: the same table on every owner screen); newest first until a header is clicked.
  const paging=useSortedPaging(filtered,`${query}|${organizationId}|${severity}`,{date:(row: OrganizationRuntimeEvent)=>row.occurredAt,organization:(row: OrganizationRuntimeEvent)=>organizationMap.get(row.organizationId)?.name||row.organizationName,status:(row: OrganizationRuntimeEvent)=>(severityMeta[row.severity]||severityMeta.info)[en?'en':'el'],area:(row: OrganizationRuntimeEvent)=>localModule(row.module,language),description:(row: OrganizationRuntimeEvent)=>localMessage(row.message,language),user:(row: OrganizationRuntimeEvent)=>row.actorName})

  const failures=rows.filter(row=>row.severity==='error'||row.severity==='blocked').length
  const warnings=rows.filter(row=>row.severity==='warning').length
  const affectedOrganizations=new Set(rows.filter(row=>['error','blocked','warning'].includes(row.severity)).map(row=>row.organizationId)).size
  const healthLabel=failures>0?tx('Χρειάζεται έλεγχος','Needs review'):warnings>0?tx('Με προειδοποιήσεις','Warnings present'):tx('Ομαλή λειτουργία','Operating normally')

  return <Page
    title={tx('Δραστηριότητα','Activity')}
    actions={<div className="row-actions"><ExportMenu items={[{id:'events',label:tx('Excel: συμβάντα','Excel: events'),disabled:!filtered.length,onClick:()=>exportRegistry({name:tx('symvanta-leitourgias','platform-events'),headers:[tx('Ημερομηνία / ώρα','Date / time'),tx('Οργανισμός','Organization'),tx('Κατάσταση','Status'),tx('Ενότητα','Area'),tx('Οθόνη','Screen'),tx('Περιγραφή','Description'),tx('Αιτία','Cause'),tx('Χρήστης','User'),tx('Έκδοση','Version')],rows:filtered.map(row=>[fmtDate(row.occurredAt),organizationMap.get(row.organizationId)?.name||row.organizationName||'',(severityMeta[row.severity]||severityMeta.info)[en?'en':'el'],localModule(row.module,language),localRoute(row.route,language),localMessage(row.message,language),row.diagnosticCode?`${diagnosticCause(row.diagnosticCode,language)} (${row.diagnosticCode})`:'',row.actorName||'',row.appVersion||''])})}]}/></div>}
  >
    {tabs}
    <div className="platform-registry-shell workspace-column">
      <FilterBar query={query} onQueryChange={setQuery} placeholder={tx('Αναζήτηση…','Search…')} end={<RegistryTotals label={healthLabel} items={[{key:'failures',value:failures,always:true,label:tx('αποτυχίες / αποκλεισμοί','errors / blocked'),tone:failures?'danger':'good',title:healthLabel},{key:'warnings',value:warnings,always:true,label:warnings===1?tx('προειδοποίηση','warning'):tx('προειδοποιήσεις','warnings'),tone:warnings?'warning':undefined},{key:'organizations',value:affectedOrganizations,always:true,label:affectedOrganizations===1?tx('οργανισμός με συμβάντα','organization affected'):tx('οργανισμοί με συμβάντα','organizations affected')}]}/>} activeAdvancedCount={(organizationId!=='all'?1:0)+(severity!=='all'?1:0)} onClear={()=>{setQuery('');setOrganizationId('all');setSeverity('all')}}>
        <FilterSelect label={tx('Οργανισμός','Organization')} value={organizationId} onChange={setOrganizationId}>
          <option value="all">{tx('Όλοι','All')}</option>
          {organizations.map(org=><option key={org.id} value={org.id}>{org.name||org.code}</option>)}
        </FilterSelect>
        <FilterSelect label={tx('Κατάσταση','Status')} value={severity} onChange={setSeverity}>
          <option value="all">{tx('Όλες','All')}</option>
          {Object.entries(severityMeta).map(([value,meta])=><option key={value} value={value}>{meta[en?'en':'el']}</option>)}
        </FilterSelect>
      </FilterBar>
      {loading?<div className="inline-empty">{tx('Φόρτωση λειτουργικής εικόνας…','Loading platform health…')}</div>:filtered.length?<><RegistryTable wrapperClassName="table-wrap scroll-table diagnostics-table-wrap" className="diagnostics-table platform-events-table" columns={[{key:'date',label:tx('Ημερομηνία / ώρα','Date / time'),sortable:true,className:'platform-events-date'},{key:'organization',label:tx('Οργανισμός','Organization'),sortable:true,className:'platform-events-organization'},{key:'status',label:tx('Κατάσταση','Status'),sortable:true,className:'platform-events-status'},{key:'area',label:tx('Ενότητα','Area'),sortable:true,className:'platform-events-area'},{key:'description',label:tx('Περιγραφή','Description'),sortable:true,className:'platform-events-description'},{key:'user',label:tx('Χρήστης','User'),sortable:true,className:'platform-events-user'}]} rows={paging.rows} sort={paging.sort} onSort={paging.onSort} rowKey={(row: OrganizationRuntimeEvent)=>`${row.organizationId}-${row.id}`} renderRow={(row: OrganizationRuntimeEvent)=>{const meta=severityMeta[row.severity]||severityMeta.info;const Icon=meta.icon;return <><td><strong>{fmtDate(row.occurredAt)}</strong></td><td><strong>{organizationLink(row.organizationId,organizationMap.get(row.organizationId)?.name||row.organizationName||'—')}</strong><small>{organizationMap.get(row.organizationId)?.code||'—'}</small></td><td><span className={`status-badge diagnostics-${row.severity}`}><Icon size={13}/>{meta[en?'en':'el']}</span></td><td><strong>{localModule(row.module,language)}</strong>{routeUnderModule(row.route,row.module,language)&&<small title={row.route||undefined}>{routeUnderModule(row.route,row.module,language)}</small>}</td><td><strong>{localMessage(row.message,language)}</strong>{row.diagnosticCode&&<small title={`${tx('Κωδικός','Code')}: ${row.diagnosticCode}`}>{tx('Αιτία','Cause')}: {diagnosticCause(row.diagnosticCode,language)}</small>}</td><td>{userLink({userId:row.actorId},row.actorName||'—')}</td></>}}/><RegistryPagination language={language} {...paging.props}/></>:<div className="inline-empty">{tx('Δεν υπάρχουν συμβάντα που να αντιστοιχούν στα φίλτρα.','No events match the selected filters.')}</div>}
      {Boolean(error)&&!loading&&<div className="data-access-state warning" role="status"><span>{tx('Ορισμένοι οργανισμοί δεν επέστρεψαν λειτουργικά συμβάντα. Τα διαθέσιμα δεδομένα εμφανίζονται κανονικά.','Some organizations did not return operational events. Available data is still shown.')}</span></div>}
    </div>
  </Page>
}
