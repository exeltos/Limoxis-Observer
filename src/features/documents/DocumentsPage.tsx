import { formatDay } from '../../core/i18n/formatDay'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { useEffect,useMemo,useState,type RefObject } from 'react'
import { Files,Plus } from 'lucide-react'
import './documentsList.css'
import { useNavigate } from 'react-router-dom'
import { Page } from '../../design-system/Page'
import { RecordActions } from '../../design-system/RecordActions'
import { FilterBar,FilterSelect } from '../../design-system/FilterBar'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryEmptyState } from '../../design-system/RegistryEmptyState'
import { Button } from '../../design-system/Button'
import { UI_ACTIONS } from '../../core/actions/actionPolicy'
import { useTenant } from '../../core/tenant/TenantContext'
import { can,CAPABILITIES } from '../../core/permissions/roles'
import { useDocumentsData } from './useDocumentsData'
import { compareDocumentVersions, groupDocumentFamilies } from './documentService'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { RouteLoading } from '../../design-system/RouteLoading'
import { useRegistryMemory } from '../../core/navigation/useRegistryMemory'
import { ExportMenu } from '../../design-system/ExportMenu'
import { documentsExport,exportRegistry,printRegistry } from '../../core/export/registryExports'
import { documentTypeSummary } from './licenceFields'
import { ProtocolSuggestionFilter,ProtocolSuggestionMarker,useOpenSuggestionKeys } from './protocolReview/ProtocolSuggestionFilter'
import { familyHasOpenSuggestion } from './protocolReview/protocolReviewModel'
import { hospitalDate } from '../../core/dates/hospitalDate'
import type { DocumentRecord } from './documentTypes'
import { DepartmentDocumentsView } from './DepartmentDocumentsView'
import { documentDepartmentLabel } from './documentDepartment'
import { useDepartments } from '../management/useLibraries'
import { ROLES } from '../../core/permissions/roles'

const departmentRoles=new Set<string>([ROLES.DEPARTMENT_MANAGER,ROLES.DEPARTMENT_USER,ROLES.LINK_NURSE])

type Family=ReturnType<typeof groupDocumentFamilies>[number]

const labels: Record<string, {types: Record<string, string>, statuses: Record<string, string>}>={el:{types:{policy:'Πολιτική',procedure:'Διαδικασία',instruction:'Οδηγία',form:'Έντυπο',protocol:'Πρωτόκολλο',licence:'Άδεια / Πιστοποιητικό',other:'Άλλο'},statuses:{draft:'Πρόχειρο',review:'Σε έλεγχο',approved:'Εγκεκριμένο',published:'Δημοσιευμένο',superseded:'Αντικαταστάθηκε',archived:'Αρχειοθετημένο'}},en:{types:{policy:'Policy',procedure:'Procedure',instruction:'Instruction',form:'Form',protocol:'Protocol',licence:'Licence / certificate',other:'Other'},statuses:{draft:'Draft',review:'In review',approved:'Approved',published:'Published',superseded:'Superseded',archived:'Archived'}}}

export function DocumentsPage(){
 const navigate=useNavigate(),registry=useRegistryMemory('documents'),{role,actualRole,isRolePreview,membership}=useTenant(),{language}=useLanguage(),{notify}=useFeedback();const en=language==='en',typeLabels=labels[language].types,statusLabels=labels[language].statuses
 const {departments}=useDepartments()
 // The Director only reads: at first only the documents in force; drafts and those in review through «Φίλτρα» (owner, 13/12/2026).
 // The Division Director too (owner, 15/12/2026).
 const defaultStatus=['hospital_director','division_director'].includes(String(isRolePreview?role:(actualRole||role)))?'inForce':'current'
 const {data:rows,loading,error,reload}=useDocumentsData();const [query,setQuery]=useState(''),[status,setStatus]=useState(defaultStatus),[type,setType]=useState('all'),[reviewDueOnly,setReviewDueOnly]=useState(false),[sort,setSort]=useState({key:'updatedAt',dir:'desc'}),[page,setPage]=useState(1),[pageSize,setPageSize]=useState(15)
 const addOns=membership?.capabilities??[],custom=membership?.customCapabilities??[],permissionRole=isRolePreview?role:(actualRole||role);const canManage=can(permissionRole,CAPABILITIES.MANAGE_DOCUMENTS,addOns,custom)
 const families=useMemo(()=>groupDocumentFamilies(rows),[rows])
 const [suggested,setSuggested]=useState('all'),suggestionKeys=useOpenSuggestionKeys()
 const reviewCutoff=useMemo(()=>hospitalDate(new Date(Date.now()+30*86400000)),[])
 const isReviewDue=useMemo(()=>(family: Family)=>{const x=family.activePublished;return Boolean(x?.reviewDate&&x.reviewDate<=reviewCutoff)},[reviewCutoff])
 const filtered=useMemo(()=>families.filter(family=>{const x=family.current;return (status==='all'||(status==='current'?!['archived','superseded'].includes(x?.status):status==='inForce'?['published','approved'].includes(x?.status):x?.status===status))&&(type==='all'||x?.type===type)&&(!reviewDueOnly||isReviewDue(family))&&(suggested==='all'||familyHasOpenSuggestion(family,suggestionKeys))&&matchesSearch(query,[family.root?.id,...family.versions.map((v: DocumentRecord)=>v.id),x?.title,x?.owner,x?.department,x?.clinicalArea,labels[language].types[x?.type]||x?.type,documentTypeSummary(x,language),x?.version,formatDay((family.activePublished||x)?.reviewDate,language),labels[language].statuses[x?.status]||x?.status])}),[families,query,status,type,reviewDueOnly,isReviewDue,suggested,suggestionKeys,language])
 const sortAccessors=useMemo((): Record<string, (family: Family)=>unknown>=>({code:family=>family.root?.id||family.current?.id||'',title:family=>family.current?.title||'',type:family=>typeLabels[family.current?.type]||family.current?.type||'',owner:family=>family.current?.owner||'',department:family=>documentDepartmentLabel(family.current,departments,language),review:family=>(family.activePublished||family.current)?.reviewDate||'',status:family=>statusLabels[family.current?.status]||family.current?.status||'',updatedAt:family=>family.current?.updatedAt||''}),[typeLabels,statusLabels,departments,language])
 const sorted=useMemo(()=>{const list=[...filtered];if(sort.key==='version'){list.sort((a,b)=>compareDocumentVersions(a.current,b.current));if(sort.dir==='desc')list.reverse();return list}const get=sortAccessors[sort.key]||sortAccessors.updatedAt;list.sort((a,b)=>String(get(a)).localeCompare(String(get(b)),language));if(sort.dir==='desc')list.reverse();return list},[filtered,sort,language,sortAccessors])
 function toggleSort(key: string){setSort(current=>current.key===key?{key,dir:current.dir==='asc'?'desc':'asc'}:{key,dir:'asc'})}
 function sortIndicator(key: string){return sort.key===key?(sort.dir==='asc'?' ▲':' ▼'):''}
 useEffect(()=>setPage(1),[query,status,type,reviewDueOnly,suggested,pageSize]);const totalPages=Math.max(1,Math.ceil(filtered.length/pageSize)),safePage=Math.min(page,totalPages),pagedRows=sorted.slice((safePage-1)*pageSize,safePage*pageSize)
 const reviewDue=families.filter(isReviewDue).length
 function clearFilters(){setQuery('');setStatus(defaultStatus);setType('all');setReviewDueOnly(false);setSuggested('all')}
 function action(a: string){if(a===UI_ACTIONS.CREATE)navigate('/documents/new')}
 function openDocument(family: Family){const target=family.current;registry.openRecord(navigate,`/documents/${target.id}`,family.key,filtered.map(x=>x.key))}
 if(loading)return <RouteLoading/>
 if(error)return <Page title={en?'Documents':'Έγγραφα'}><div className="data-access-state error" role="alert"><span>{en?'Could not load documents.':'Δεν ήταν δυνατή η φόρτωση των εγγράφων.'}</span><Button variant="secondary" onClick={()=>reload()}>{en?'Retry':'Επανάληψη'}</Button></div></Page>
 // The department's roles see only what is in force for them (owner 02/12/2026): DepartmentDocumentsView.
 if(!canManage&&departmentRoles.has(String(permissionRole)))return <DepartmentDocumentsView rows={rows||[]} typeLabels={typeLabels}/>
 return <Page fill title={en?'Documents':'Έγγραφα'} subtitle={permissionRole==='division_director'?(en?'The documents of the departments in your division and those in force for the whole hospital.':'Τα έγγραφα των τμημάτων της Διεύθυνσής σας και όσα ισχύουν για όλο το νοσοκομείο.'):en?'Central library of controlled documents, versions and distributions.':'Κεντρική βιβλιοθήκη ελεγχόμενων εγγράφων, εκδόσεων και κοινοποιήσεων.'} actions={<div className="row-actions"><ExportMenu disabled={!sorted.length} onPrint={()=>{if(!printRegistry(documentsExport(sorted,{en,typeLabels,statusLabels}),{language,kind:en?'Documents':'Έγγραφα',title:en?'Documents':'Έγγραφα'}))notify(en?'Allow pop-ups to print.':'Επιτρέψτε τα αναδυόμενα παράθυρα για την εκτύπωση.','error')}} onExcel={()=>exportRegistry(documentsExport(sorted,{en,typeLabels,statusLabels}))}/><RecordActions actions={canManage?[UI_ACTIONS.CREATE]:[]} resourceCapability={CAPABILITIES.VIEW_DOCUMENTS} actionCapabilities={{[UI_ACTIONS.CREATE]:CAPABILITIES.MANAGE_DOCUMENTS}} onAction={action}/></div>}>
  <section className="surface registry-workspace workspace-column workspace-fill"><FilterBar query={query} onQueryChange={setQuery} placeholder={en?'Search...':'Αναζήτηση...'} activeAdvancedCount={(status!==defaultStatus?1:0)+(type!=='all'?1:0)+(reviewDueOnly?1:0)+(suggested!=='all'?1:0)} onClear={clearFilters}><FilterSelect label={en?'Type':'Τύπος'} value={type} onChange={setType}><option value="all">{en?'All':'Όλοι'}</option>{Object.entries(typeLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</FilterSelect><FilterSelect label={en?'Status':'Κατάσταση'} value={status} onChange={setStatus}><option value="current">{en?'In use (archived hidden)':'Σε χρήση (χωρίς αρχειοθετημένα)'}</option>{defaultStatus==='inForce'&&<option value="inForce">{en?'In force (published, approved)':'Ισχύοντα (δημοσιευμένα, εγκεκριμένα)'}</option>}<option value="all">{en?'All':'Όλες'}</option>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</FilterSelect><FilterSelect label={en?'Review':'Αναθεώρηση'} value={reviewDueOnly?'due':'all'} onChange={value=>setReviewDueOnly(value==='due')}><option value="all">{en?'All':'Όλες'}</option><option value="due">{en?`Within 30 days (${reviewDue})`:`Εντός 30 ημερών (${reviewDue})`}</option></FilterSelect><ProtocolSuggestionFilter value={suggested} onChange={setSuggested} language={language}/></FilterBar>
   <div className="scroll-table" ref={registry.scrollRef as RefObject<HTMLDivElement>}><table className="data-table sticky-table record-table-clickable"><thead><tr><th style={{cursor:'pointer'}} onClick={()=>toggleSort('code')}>{en?'Code':'Κωδικός'}{sortIndicator('code')}</th><th style={{cursor:'pointer'}} onClick={()=>toggleSort('title')}>{en?'Document':'Έγγραφο'}{sortIndicator('title')}</th><th style={{cursor:'pointer'}} onClick={()=>toggleSort('type')}>{en?'Type':'Τύπος'}{sortIndicator('type')}</th><th style={{cursor:'pointer'}} onClick={()=>toggleSort('version')}>{en?'Version':'Έκδοση'}{sortIndicator('version')}</th><th style={{cursor:'pointer'}} onClick={()=>toggleSort('owner')}>{en?'Owner':'Υπεύθυνος'}{sortIndicator('owner')}</th><th style={{cursor:'pointer'}} onClick={()=>toggleSort('department')}>{en?'Department / audience':'Τμήμα / κοινό'}{sortIndicator('department')}</th><th style={{cursor:'pointer'}} onClick={()=>toggleSort('review')}>{en?'Review':'Αναθεώρηση'}{sortIndicator('review')}</th><th style={{cursor:'pointer'}} onClick={()=>toggleSort('status')}>{en?'Status':'Κατάσταση'}{sortIndicator('status')}</th></tr></thead><tbody>{pagedRows.map(family=>{const x=family.current;return <tr key={family.key} {...registry.rowProps(family.key,()=>openDocument(family))}><td className="nowrap-cell"><strong>{family.root?.id||x.id}</strong></td><td className="documents-title-cell" title={x.description||undefined}><strong>{x.title}</strong></td><td className="documents-type-cell">{typeLabels[x.type]||x.type}{documentTypeSummary(x,language)&&<small>{documentTypeSummary(x,language)}</small>}{familyHasOpenSuggestion(family,suggestionKeys)&&<small><ProtocolSuggestionMarker language={language}/></small>}</td><td><strong>{x.version||'—'}</strong>{family.versionCount>1&&<small>{family.versionCount} {en?'versions':'εκδόσεις'}</small>}</td><td className="documents-clip-cell" title={x.owner||undefined}>{x.owner||'—'}</td><td className="documents-clip-cell" title={documentDepartmentLabel(x,departments,language)||undefined}>{documentDepartmentLabel(x,departments,language)||'—'}</td><td>{formatDay((family.activePublished||x).reviewDate,language)}</td><td><span className={`status-badge ${x.status==='published'?'active':x.status==='draft'?'temporary':''}`}>{statusLabels[x.status]||x.status}</span></td></tr>})}</tbody></table>{filtered.length===0&&(families.length?<RegistryEmptyState filtered onClearFilters={clearFilters}/>:<RegistryEmptyState icon={Files} title={en?'No documents yet':'Δεν υπάρχουν ακόμη έγγραφα'} text={en?'Policies, procedures, protocols and forms live here with their versions and read acknowledgements.':'Εδώ φυλάσσονται πολιτικές, διαδικασίες, πρωτόκολλα και έντυπα, με τις εκδόσεις και τις επιβεβαιώσεις ανάγνωσης.'} action={canManage?{label:en?'New document':'Νέο έγγραφο',icon:Plus,onClick:()=>action(UI_ACTIONS.CREATE)}:null}/>)}</div>
   <RegistryPagination language={language} page={safePage} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize}/>
  </section>
 </Page>
}

