import './platformScreens.css'
import './platformDashboard.css'
import { useCallback,useEffect,useMemo,useState,type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { Page } from '../../design-system/Page'
import { FilterBar,FilterSelect } from '../../design-system/FilterBar'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryTable } from '../../design-system/RegistryTable'
import { useSortedPaging } from '../quality/useSortedPaging'
import { ExportMenu } from '../../design-system/ExportMenu'
import { exportRegistry } from '../../core/export/registryExports'
import { roleLabel } from '../../core/permissions/roleLabels'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { listPlatformAuditEvents } from './platformAuditService'
import { athensDateTime } from './platformOverviewShared'
import { describeAuditGroup,entityLabel,eventLabel,groupAuditEvents } from './auditTrailModel'
import { RecordLink } from './RecordLink'
import { useRecordLinks,usePlatformUsers } from './useRecordLinks'
import type { AuditEvent,AuditGroup,PlatformOrganization,UserRef } from './platformTypes'

// dd/mm/yyyy, hh:mm in Athens time, as on every owner list.
export const fmtDate=athensDateTime

export { eventLabel,entityLabel }

export function PlatformAuditSecurityView({organizations=[],language='el',tabs=null}: {organizations?: PlatformOrganization[],language?: string,tabs?: ReactNode}){
  const en=language==='en'
  const tx=(elText: string,enText: string)=>en?enText:elText
  const [rows,setRows]=useState<AuditEvent[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState<unknown>(null)
  const [query,setQuery]=useState('')
  const [organizationId,setOrganizationId]=useState('all')
  const [eventType,setEventType]=useState('all')
  const organizationMap=useMemo(()=>new Map(organizations.map(org=>[org.id,org])),[organizations])
  // The person who acted, the organization and the user or organization an action was about open their records; Back returns here.
  const users=usePlatformUsers()
  const {userOf,openUser,canOpenOrganization,openOrganization}=useRecordLinks({users})
  const userLink=(ref: UserRef,label: string)=>{const person=userOf(ref);return person?<RecordLink title={tx('Άνοιγμα καρτέλας χρήστη','Open user record')} onClick={()=>openUser(person)}>{label}</RecordLink>:label}
  const organizationLink=(id: string,label: string)=>canOpenOrganization(id)?<RecordLink title={tx('Άνοιγμα καρτέλας οργανισμού','Open organization record')} onClick={()=>openOrganization(id)}>{label}</RecordLink>:label
  const names={organization:(id: string)=>organizationMap.get(id)?.name||'',user:(ref: UserRef)=>userOf(ref)?.name||''}
  const entityLink=(row: AuditEvent,label=entityLabel(row.entityType,en))=>{if(row.entityType==='organization')return organizationLink(row.entityId,label);if(row.entityType==='organization_member'||row.entityType==='profile')return userLink({userId:row.entityId,memberId:row.entityId},label);return label}

  const load=useCallback(async()=>{
    setLoading(true);setError(null)
    try{setRows(await listPlatformAuditEvents({limit:750}))}
    catch(err){setRows([]);setError(err)}
    finally{setLoading(false)}
  },[])
  useEffect(()=>{void load()},[load])

  const eventTypes=useMemo(()=>[...new Set(rows.map(row=>row.eventType).filter(Boolean))].sort(),[rows])
  const filtered=useMemo(()=>rows.filter(row=>{
    // Platform-level rows have no organization (including those of deleted organizations).
    if(organizationId==='platform'?Boolean(row.organizationId):organizationId!=='all'&&row.organizationId!==organizationId)return false
    if(eventType!=='all'&&row.eventType!==eventType)return false
    // Everything the row shows (owner, 19/11/2026: the searches find everything), plus the technical names.
    const org=organizationMap.get(row.organizationId)
    return matchesSearch(query,[fmtDate(row.createdAt),org?.name||row.metadata?.organization_name||(row.organizationId?'':(en?'Platform level':'Επίπεδο πλατφόρμας')),org?.code||row.metadata?.organization_code,row.actorName,row.actorRole?roleLabel(row.actorRole,language):'',eventLabel(row.eventType,en),entityLabel(row.entityType,en),row.eventType,row.entityType,row.entityId])
  }),[rows,organizationId,eventType,query,organizationMap,en,language])
  // Identical consecutive actions of one person within 15 minutes are one row with a count.
  const groups=useMemo(()=>groupAuditEvents([...filtered].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))),[filtered])
  // Pages of 15, the headers sort the whole list (owner, 10/12/2026: the same table on every owner screen); newest first until a header is clicked.
  const paging=useSortedPaging(groups,`${query}|${organizationId}|${eventType}`,{date:(group: AuditGroup)=>group.to,organization:(group: AuditGroup)=>organizationMap.get(group.organizationId)?.name||group.metadata?.organization_name||tx('Επίπεδο πλατφόρμας','Platform level'),user:(group: AuditGroup)=>group.actorName,role:(group: AuditGroup)=>group.actorRole?roleLabel(group.actorRole,language):'',action:(group: AuditGroup)=>describeAuditGroup(group,{en,names}).action,entity:(group: AuditGroup)=>describeAuditGroup(group,{en,names}).entity})

  const ownerActions=rows.filter(row=>row.actorRole==='platform_owner').length
  const destructive=rows.filter(row=>/delete|purge|remove|revoke/i.test(row.eventType)).length
  const accessChanges=rows.filter(row=>/member|user|role|admin|invite|access/i.test(`${row.eventType} ${row.entityType}`)).length

  return <Page title={tx('Δραστηριότητα','Activity')} actions={<div className="row-actions"><ExportMenu items={[{id:'audit',label:tx('Excel: ιστορικό ενεργειών','Excel: audit trail'),disabled:!filtered.length,onClick:()=>exportRegistry({name:tx('istoriko-energeion','audit-trail'),headers:[tx('Ημερομηνία / ώρα','Date / time'),tx('Οργανισμός','Organization'),tx('Χρήστης','User'),tx('Ρόλος','Role'),tx('Ενέργεια','Action'),tx('Αντικείμενο','Entity'),tx('Αναγνωριστικό','Identifier')],rows:filtered.map(row=>{const org=organizationMap.get(row.organizationId);return [fmtDate(row.createdAt),org?.name||tx('Επίπεδο πλατφόρμας','Platform level'),row.actorName||'',row.actorRole?roleLabel(row.actorRole,language):'',eventLabel(row.eventType,en),entityLabel(row.entityType,en),row.entityId||'']})})}]}/></div>}>
    {tabs}
    <div className="platform-registry-shell workspace-column">
      <FilterBar query={query} onQueryChange={setQuery} placeholder={tx('Αναζήτηση…','Search…')} end={rows.length?<RegistryTotals label={tx('Σύνολα ιστορικού','History totals')} items={[{key:'all',value:rows.length,always:true,label:tx('ενέργειες','actions')},{key:'owner',value:ownerActions,label:tx('του Ιδιοκτήτη','by the Owner')},{key:'access',value:accessChanges,label:tx('αλλαγές πρόσβασης','access changes')},{key:'destructive',value:destructive,label:tx('διαγραφές','deletions'),tone:'danger'}]}/>:null} activeAdvancedCount={(organizationId!=='all'?1:0)+(eventType!=='all'?1:0)} onClear={()=>{setQuery('');setOrganizationId('all');setEventType('all')}}>
        <FilterSelect label={tx('Οργανισμός','Organization')} value={organizationId} onChange={setOrganizationId}><option value="all">{tx('Όλοι','All')}</option><option value="platform">{tx('Επίπεδο πλατφόρμας','Platform level')}</option>{organizations.map(org=><option key={org.id} value={org.id}>{org.name||org.code}</option>)}</FilterSelect>
        <FilterSelect label={tx('Ενέργεια','Action')} value={eventType} onChange={setEventType}><option value="all">{tx('Όλες','All')}</option>{eventTypes.map(value=><option key={value} value={value}>{eventLabel(value,en)}</option>)}</FilterSelect>
      </FilterBar>
      {loading?<div className="inline-empty">{tx('Φόρτωση ιστορικού ενεργειών…','Loading audit trail…')}</div>:filtered.length?<><RegistryTable wrapperClassName="table-wrap scroll-table diagnostics-table-wrap" className="diagnostics-table" columns={[{key:'date',label:tx('Ημερομηνία / ώρα','Date / time'),sortable:true},{key:'organization',label:tx('Οργανισμός','Organization'),sortable:true},{key:'user',label:tx('Χρήστης','User'),sortable:true},{key:'role',label:tx('Ρόλος','Role'),sortable:true},{key:'action',label:tx('Ενέργεια','Action'),sortable:true},{key:'entity',label:tx('Αντικείμενο','Entity'),sortable:true}]} rows={paging.rows} sort={paging.sort} onSort={paging.onSort} rowKey={(group: AuditGroup)=>group.id} renderRow={(group: AuditGroup)=>{const row=group.rows[0],org=organizationMap.get(group.organizationId),text=describeAuditGroup(group,{en,names});return <><td><strong>{fmtDate(group.to)}</strong>{text.when&&<small>{text.when}</small>}</td><td><strong>{organizationLink(group.organizationId,org?.name||group.metadata?.organization_name||tx('Επίπεδο πλατφόρμας','Platform level'))}</strong><small>{org?.code||group.metadata?.organization_code||'—'}</small></td><td>{group.actorRole==='platform_owner'?(group.actorName||'—'):userLink({userId:group.actorId},group.actorName||'—')}</td><td>{group.actorRole?roleLabel(group.actorRole,language):'—'}</td><td><strong>{text.action}</strong></td><td title={text.technical||undefined}>{group.count===1?entityLink(row,text.entity):text.entity}{text.name&&<small>{text.name}</small>}</td></>}}/><RegistryPagination language={language} {...paging.props}/></>:<div className="registry-empty-state"><strong>{tx('Δεν υπάρχουν εγγραφές για τα επιλεγμένα φίλτρα.','No audit records match the selected filters.')}</strong></div>}
      {Boolean(error)&&!loading&&<div className="data-access-state warning" role="status"><AlertTriangle size={16}/><span>{tx('Δεν ήταν δυνατή η φόρτωση του ιστορικού ενεργειών.','The audit trail could not be loaded.')}</span></div>}
    </div>
  </Page>
}
