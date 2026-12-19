import './managementScreens.css'
import { useEffect,useMemo,useState } from 'react'
import { EodyDeadlineFilter,NotifiableDiseasesTable } from './NotifiableDiseasesTable'
import { AlertTriangle,ChevronDown,ChevronRight,Search,Power,PowerOff,Biohazard,BriefcaseMedical,Building2,Tablets,ClipboardCheck,FileText,FlaskConical,LockKeyhole,PackageOpen,Plus,ShieldCheck,Syringe,Trash2,UsersRound,BriefcaseBusiness,Ruler,ListChecks,Pill,Wrench,MapPin,Hand } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { RegistryTable } from '../../design-system/RegistryTable'
import { FilterBar } from '../../design-system/FilterBar'
import { ObserverDialog,DialogActions } from '../../design-system/ObserverDialog'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { LIBRARY_SOURCE_EL,demoLibrarySeed,newLocalLibraryItem } from './managementData'
import { loadSnapshot,saveSnapshot } from '../../core/data/repository'
import { DEPARTMENT_KINDS,oneLaboratory,createGlobalLibraryItem,createManagementLibraryItem,departmentKindValue,loadGlobalLibraryItems,loadManagementLibraries,removeGlobalLibraryItem,removeManagementLibraryItem,saveJobDescription,updateGlobalLibraryItem,updateManagementLibraryItem } from './managementCloudService'
import { isHospitalManagedLibraryKey } from './libraryGovernance'
import { invalidateLibraries } from './useLibraries'
import { JobDescriptionDialog } from '../employees/JobDescriptionViews'
import { nextJobDescription } from '../employees/jobDescription'
import { useAuth } from '../../core/auth/AuthContext'
import { TableSkeleton } from '../../design-system/LoadingSkeleton'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { useSortedPaging } from '../quality/useSortedPaging'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { LibraryMap, LibraryTuple } from './managementCloudService'
import type { RailItem } from './ManagementRail'
import type { LanguageContextValue } from '../../core/i18n/languageTypes'

type LibraryRow = LibraryTuple
type LibraryEditor = { mode: string, row?: LibraryRow }
type RailEntry = { id: string, label: string, icon: LucideIcon, tone?: string, count?: number, render?: () => ReactNode }
export type RailGroup = { id: string, label: string, ids: string[] }
export interface LibrariesPanelProps { global?: boolean, only?: string[] | null, exclude?: string[], leadItems?: RailItem[], extraItems?: RailItem[], groups?: RailGroup[] | null, initial?: string | null, title?: string | null, subtitle?: string | null, readOnlyIds?: string[] }
const categories: [string,string,LucideIcon,string][]=[
 ['departments','libraryDepartments',Building2,'blue'],['microorganisms','libraryMicroorganisms',Biohazard,'red'],
 ['antibiotics','libraryAntibiotics',Tablets,'purple'],['deviceTypes','libraryDeviceTypes',ShieldCheck,'teal'],['surveillanceDefinitions','librarySurveillanceDefinitions',ClipboardCheck,'blue'],['notifiableDiseases','libraryNotifiableDiseases',ClipboardCheck,'orange'],
 ['clinicalSymptoms','signsSymptoms',ClipboardCheck,'blue'],['clinicalRiskFactors','riskFactors',ShieldCheck,'amber'],
 ['sampleTypes','librarySampleTypes',FlaskConical,'teal'],['professionalCategories','libraryProfessionalCategories',UsersRound,'indigo'],['positions','libraryPositions',BriefcaseBusiness,'indigo'],
 ['vaccines','libraryVaccines',Syringe,'green'],['wasteTypes','libraryWasteTypes',PackageOpen,'amber'],
 ['antiseptics','libraryAntiseptics',BriefcaseMedical,'cyan'],['isolationTypes','libraryIsolationTypes',ShieldCheck,'rose'],
 ['controlTypes','libraryControlTypes',ClipboardCheck,'slate'],['controlAnswers','libraryControlAnswers',ListChecks,'green'],['measurementUnits','libraryMeasurementUnits',Ruler,'sky'],
 ['medicinesSupplies','libraryMedicinesSupplies',Pill,'purple'],['itemForms','libraryItemForms',PackageOpen,'indigo'],['equipment','libraryEquipment',Wrench,'orange'],
 ['environmentalLocations','libraryEnvironmentalLocations',MapPin,'teal'],['surfacePoints','librarySurfacePoints',Hand,'cyan'],['documentCategories','libraryDocumentCategories',FileText,'violet'],
 ['incidentCategories','libraryIncidentCategories',AlertTriangle,'rose'],
 ['committeeTopics','libraryCommitteeTopics',ListChecks,'teal'],
]
const cloneSeed=()=>structuredClone(demoLibrarySeed)
function normalizeGovernance(seed: LibraryMap): LibraryMap{const next={...seed};for(const key of Object.keys(next)){if(!isHospitalManagedLibraryKey(key)||!Array.isArray(next[key]))continue;next[key]=next[key].map(row=>[row[0],row[1],{...(row[2]||{}),system:false,locked:false,source:'Hospital',version:'local'}])}return next}
function loadDemoState(){const stored=loadSnapshot('management_libraries',{});return normalizeGovernance({...cloneSeed(),...(stored&&typeof stored==='object'?stored:{})} as LibraryMap)}

// `only`: the library categories to show (all when omitted); `leadItems` / `extraItems`: other screens listed in the
// same left list, before / after the categories ({id,label,icon,tone,render}), so a group of settings is one list.
// `groups`: [{id,label,ids}] — the left list in titled groups that open and close, with a search over the names.
// readOnlyIds: categories shown without add, edit or delete (the departments without «Manage organization», owner 19/12/2026).
export function LibrariesPanel({global=false,only=null,exclude=[],leadItems=[],extraItems=[],groups=null,initial=null,title=null,subtitle=null,readOnlyIds=[]}: LibrariesPanelProps={}){
 const {language,t}=useLanguage();const {profile,user}=useAuth();const {notify,confirm}=useFeedback();const {tenant,isDemo:tenantIsDemo}=useTenant();const isDemo=!global&&tenantIsDemo;const isPlatformOwner=global // system (platform-wide) entries are edited only on the platform screen
 const visibleCategories=useMemo(()=>(global?categories.filter(([id])=>id!=='departments'):categories).filter(([id])=>(!only||only.includes(id))&&!exclude.includes(id)),[global,only,exclude])
 const [active,setActive]=useState(()=>{const ids=[...leadItems.map(item=>item.id),...visibleCategories.map(([id])=>id),...extraItems.map(item=>item.id)];return initial&&ids.includes(initial)?initial:ids[0]});const extra=[...leadItems,...extraItems].find(item=>item.id===active)||null;const activeCategory=categories.find(([id])=>id===active);const [query,setQuery]=useState('');const [eodyDeadline,setEodyDeadline]=useState('all');const [rows,setRows]=useState<LibraryMap>(()=>isDemo?loadDemoState():{});const [loading,setLoading]=useState(!isDemo);const [editor,setEditor]=useState<LibraryEditor|null>(null);const [draft,setDraft]=useState({el:'',en:'',type:'general'})
 useEffect(()=>{if(global){let mounted=true;setLoading(true);loadGlobalLibraryItems().then(data=>{if(mounted)setRows(data as LibraryMap)}).catch(error=>{if(mounted)notify(error?.message||t('loadFailed'),'error')}).finally(()=>{if(mounted)setLoading(false)});return()=>{mounted=false}}if(isDemo){setRows(loadDemoState());setLoading(false);return}if(!tenant?.id){setRows({});setLoading(false);return}let mounted=true;setLoading(true);loadManagementLibraries(tenant.id).then(data=>{if(mounted)setRows(data)}).catch(error=>{if(mounted)notify(error?.message||t('loadFailed'),'error')}).finally(()=>{if(mounted)setLoading(false)});return()=>{mounted=false}},[global,isDemo,tenant?.id,notify,t])
 const [statusFilter,setStatusFilter]=useState('all')
 // The source as the reader's language names it: the Greek abbreviation for WHO, and the platform's own entries (owner, 09/12/2026).
 const sourceLabel=(source?: string)=>!source||source==='Hospital'?t('libraryHospitalSource'):source==='Limoxis System'?t('librariesPanel.systemSource'):language==='el'&&LIBRARY_SOURCE_EL[source]?LIBRARY_SOURCE_EL[source]:source.replace(/\bWHO\b/g,t('librariesPanel.whoAbbreviation'))
 // Everything the row shows (owner, 19/11/2026: the searches find everything): both names, source and version, type, status.
 const librarySearchParts=(x: LibraryRow)=>{const meta=x[2]||{};const departmentType=active==='departments'?departmentKindValue(meta.departmentType):'general';return [x[0],x[1],sourceLabel(meta.source),meta.version&&meta.version!=='current'?(meta.version==='local'?t('libraryLocalVersion'):meta.version):'',departmentType!=='general'?t(`librariesPanel.departmentType_${departmentType}`):'',meta.active===false?t('librariesPanel.inactiveStatus'):t('librariesPanel.statusActive')]}
 const filtered=useMemo(()=>(rows[active]||[]).filter(x=>(statusFilter==='all'||(statusFilter==='inactive')===(x[2]?.active===false))&&matchesSearch(query,librarySearchParts(x))),[active,query,rows,statusFilter]) // eslint-disable-line react-hooks/exhaustive-deps
 // Pages of 15 with the registries' pager, the whole list sorted first (owner, 10/11/2026: the table area keeps its
 // height and the page does not scroll).
 const paging=useSortedPaging(filtered,`${active}|${query}|${statusFilter}`,{name:(row: LibraryRow)=>String(row[language==='el'?0:1]||''),source:(row: LibraryRow)=>String(row[2]?.source||''),status:(row: LibraryRow)=>(row[2]?.active===false?1:0)})
 // Forms read the libraries through a short cache (useLibraries): any change here clears it.
 useEffect(()=>{invalidateLibraries(global?undefined:tenant?.id)},[rows,global,tenant?.id])
 function persistDemo(next: LibraryMap){setRows(next);saveSnapshot('management_libraries',next)}
 const [jobRow,setJobRow]=useState<LibraryRow|null>(null);const [jobSaving,setJobSaving]=useState(false)
 async function saveJob(draft: Record<string, unknown>){
  const jobDescription=nextJobDescription(jobRow?.[2]?.jobDescription,draft,profile?.fullName||user?.email||'')
  setJobSaving(true)
  try{
   if(isDemo)persistDemo({...rows,positions:(rows.positions||[]).map(x=>x===jobRow?[x[0],x[1],{...(x[2]||{}),jobDescription}]:x)})
   else{const saved=await saveJobDescription(tenant!.id,jobRow,jobDescription);setRows(current=>({...current,positions:(current.positions||[]).map(x=>x===jobRow?saved:x)}))}
   setJobRow(null);notify(t('librariesPanel.jobDescriptionSaved').replace('{version}',String(jobDescription.version)),'success')
  }catch(error){notify((error as Error)?.message||t('saveFailed'),'error')}
  finally{setJobSaving(false)}
 }
 const locked=readOnlyIds.includes(active)
 function openEdit(row: LibraryRow){const system=Boolean(row?.[2]?.system);setEditor({mode:(system&&!isPlatformOwner)||locked?'view':'edit',row});setDraft({el:row[0]||'',en:row[1]||'',type:departmentKindValue(row?.[2]?.departmentType)})}
 function openAdd(){setEditor({mode:'add'});setDraft({el:'',en:'',type:'general'})}
 async function saveEditor(){const el=draft.el.trim(),en=(draft.en||draft.el).trim();const departmentType=active==='departments'?departmentKindValue(draft.type):undefined;if(!el||!editor)return;if(editor.row?.[2]?.system&&!isPlatformOwner){notify(t('librariesSystemRecordEditBlocked'),'warning');return}try{if(global){const saved=editor.mode==='add'?await createGlobalLibraryItem(active,{nameEl:el,nameEn:en}):await updateGlobalLibraryItem(editor.row,{nameEl:el,nameEn:en});setRows(current=>({...current,[active]:editor.mode==='add'?[...(current[active]||[]),saved]:(current[active]||[]).map(row=>row===editor.row?saved:row)}))}else if(isDemo){if(editor.mode==='add'){const item=newLocalLibraryItem(el,en);persistDemo({...rows,[active]:oneLaboratory([...(rows[active]||[]),departmentType?[item[0],item[1],{...(item[2]||{}),departmentType}]:item],el,departmentType)})}else persistDemo({...rows,[active]:oneLaboratory((rows[active]||[]).map(x=>x===editor.row?[el,en,{...(x[2]||{}),source:x[2]?.system?'Limoxis System':(x[2]?.source||'Hospital'),...(departmentType?{departmentType}:{})}]:x),el,departmentType)})}else{const saved=editor.mode==='add'?await createManagementLibraryItem(tenant!.id,active,{nameEl:el,nameEn:en,departmentType}):await updateManagementLibraryItem(tenant!.id,active,editor.row,{nameEl:el,nameEn:en,departmentType});setRows(current=>({...current,[active]:oneLaboratory(editor.mode==='add'?[...(current[active]||[]),saved]:(current[active]||[]).map(row=>row===editor.row?saved:row),saved[0],departmentType)}))}notify(editor.mode==='add'?t('libraryItemCreated'):t('librariesPanel.libraryItemUpdated'),'success');setEditor(null)}catch(error){notify((error as Error)?.message||t('saveFailed'),'error')}}
 async function remove(row: LibraryRow){if(row?.[2]?.system&&!isPlatformOwner){notify(t('librariesSystemRecordDeleteBlocked'),'warning');return}const ok=await confirm({title:t('librariesPanel.removeFromLibraryTitle'),message:row[2]?.system?t('librariesPanel.removeSystemLibraryMessage'):t('librariesPanel.removeLocalLibraryMessage'),confirmLabel:t('librariesPanel.removeLabel'),danger:true});if(!ok)return;try{if(global){await removeGlobalLibraryItem(row);setRows(current=>({...current,[active]:(current[active]||[]).filter(x=>x!==row)}))}else if(isDemo)persistDemo({...rows,[active]:(rows[active]||[]).filter(x=>x!==row)});else{await removeManagementLibraryItem(tenant!.id,active,row);setRows(current=>({...current,[active]:(current[active]||[]).filter(x=>x!==row)}))}notify(t('librariesPanel.libraryItemRemoved'),'success')}catch(error){notify((error as Error)?.message||t('deleteFailed'),'error')}}
 async function toggleActive(row: LibraryRow){const next=row?.[2]?.active===false;try{const saved=await updateGlobalLibraryItem(row,{nameEl:row[0],nameEn:row[1],isActive:next});setRows(current=>({...current,[active]:(current[active]||[]).map(x=>x===row?[saved[0],saved[1],{...(saved[2]||{}),active:next}]:x)}));notify(next?t('librariesPanel.itemActivated'):t('librariesPanel.itemDeactivated'),'success')}catch(error){notify((error as Error)?.message||t('saveFailed'),'error')}}
 // The row opens the record (owner, 9/11/2026: a row is clicked, not given «⋯» as well); the record's other actions
 // sit in its «⋯» at the top right of the window.
 const rowMenu=(row: LibraryRow)=>{const meta=row[2]||{};const inactive=meta.active===false;const close=(action: ()=>unknown)=>async()=>{setEditor(null);await action()};return <OverflowMenu items={[
       {id:'job',label:t('librariesPanel.jobDescription'),icon:FileText,onClick:close(()=>setJobRow(row)),hidden:active!=='positions'||global},
       {id:'toggle',label:inactive?t('librariesPanel.activateItem'):t('librariesPanel.deactivateItem'),icon:inactive?Power:PowerOff,onClick:close(()=>toggleActive(row)),hidden:!isPlatformOwner},
       {id:'delete',label:t('delete'),icon:Trash2,tone:'danger',separatorBefore:true,onClick:close(()=>remove(row)),hidden:(meta.system&&!isPlatformOwner)||locked},
     ]}/>}
 const railItems: RailEntry[]=[...leadItems.map(item=>({...item,tone:item.tone||'slate'})),...visibleCategories.map(([id,key,Icon,tone])=>({id,label:t(key),icon:Icon,tone,count:(rows[id]||[]).filter(x=>x[2]?.active!==false).length})),...extraItems.map(item=>({...item,tone:item.tone||'slate'}))]
 const railButton=(id: string,label: string,Icon: RailEntry['icon'],tone?: string,count?: number)=><button key={id} className={active===id?'active':''} onClick={()=>{setActive(id);setQuery('')}}><span className={`library-category-icon tone-${tone}`}><Icon size={16}/></span><span className="library-category-copy"><strong>{label}</strong></span>{count!=null&&<b>{count}</b>}</button>
 return <section className="management-section management-scroll-section library-section">
  <div className="library-layout workspace-fill">
   <aside className="library-categories library-categories-v2 scroll-list">{groups?<GroupedRail groups={groups} items={railItems} active={active} onSelect={(id: string)=>{setActive(id);setQuery('')}} renderItem={(item: RailEntry)=>railButton(item.id,item.label,item.icon,item.tone,item.count)} t={t}/>:railItems.map(item=>railButton(item.id,item.label,item.icon,item.tone,item.count))}</aside>
   {extra?<div className="library-content workspace-column"><div className="library-extra-scroll">{extra.render()}</div></div>:<div className="library-content workspace-column"><div className="section-toolbar"><div><h2>{activeCategory?t(activeCategory[1]):(title||t('libraries'))}{global&&<LockKeyhole size={14} className="library-title-lock" {...{title:`${t('librariesGovernanceStripTitle')}. ${t('librariesPanel.globalLibrariesGovernanceText')}`} as Record<string,string>} aria-label={t('librariesGovernanceStripTitle')}/>}</h2>{!global&&active==='departments'&&subtitle&&<p>{subtitle}</p>}</div>{!locked&&<Button onClick={openAdd}><Plus size={15}/>{active==='departments'?t('librariesPanel.newDepartment'):t('newLibraryItem')}</Button>}</div><FilterBar compact query={query} onQueryChange={setQuery} placeholder={t('searchLibrary')} activeAdvancedCount={active==='notifiableDiseases'&&eodyDeadline!=='all'?1:0} onClear={()=>{setQuery('');setEodyDeadline('all')}}>{global&&<div className="platform-settings-switch" role="group" aria-label={t('status')}>{[['all',t('librariesPanel.statusAll')],['active',t('librariesPanel.statusActive')],['inactive',t('librariesPanel.inactiveStatus')]].map(([id,label])=><button key={id} type="button" className={statusFilter===id?'is-active':''} aria-pressed={statusFilter===id} onClick={()=>setStatusFilter(id)}>{label}</button>)}</div>}{active==='notifiableDiseases'&&<EodyDeadlineFilter value={eodyDeadline} onChange={setEodyDeadline} t={t}/>}</FilterBar>{active==='notifiableDiseases'?<NotifiableDiseasesTable rows={rows.notifiableDiseases||[]} query={query} deadline={eodyDeadline} language={language} t={t} loading={loading} onOpen={openEdit}/>:<RegistryTable
     wrapperClassName="table-wrap scroll-table" className="library-entries-table"
     columns={active==='departments'?[{key:'name',label:t('department')}]:[{key:'name',label:t('libraryEntryLabel'),sortable:true},{key:'source',label:t('librariesPanel.sourceReferenceLabel'),sortable:true},{key:'status',label:t('status'),sortable:true}]}
     rows={paging.rows}
     sort={paging.sort}
     onSort={paging.onSort}
     rowKey={row=>{const meta=row[2]||{};return `${active}-${meta.id||row[0]}-${row[1]}`}}
     rowProps={row=>({className:`registry-row-clickable${row[2]?.active===false?' library-row-inactive':''}`,tabIndex:0,onClick:()=>openEdit(row),onKeyDown:event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openEdit(row)}}})}
     renderRow={row=>{const meta=row[2]||{};const departmentType=active==='departments'?departmentKindValue(meta.departmentType):'general';return <><td><strong>{row[language==='el'?0:1]}{meta.system&&<LockKeyhole size={12} className="library-lock" aria-label={isPlatformOwner?t('librariesPanel.systemOwnerBadge'):t('librariesPanel.systemReadOnlyBadge')}/>}</strong>{meta.active===false&&<span className="status-badge temporary">{t('librariesPanel.inactiveStatus')}</span>}{departmentType!=='general'&&<span className="status-badge temporary department-type-badge">{t(`librariesPanel.departmentType_${departmentType}`)}</span>}{row[0]!==row[1]&&<small>{row[language==='el'?1:0]}</small>}</td>{active==='departments'?null:<><td><span className="library-source">{[sourceLabel(meta.source),meta.version&&meta.version!=='current'?(meta.version==='local'?t('libraryLocalVersion'):meta.version):''].filter(Boolean).join(' · ')}</span></td>{/* The same columns in a hospital as on the platform (owner, 10/11/2026). */}<td>{meta.active===false?<span className="status-badge temporary">{t('librariesPanel.inactiveStatus')}</span>:<span className="status-badge active">{t('librariesPanel.statusActive')}</span>}</td></>}</>}}
   />}{loading&&<TableSkeleton/>}{active!=='notifiableDiseases'&&!loading&&filtered.length===0&&<div className="inline-empty">{t('noData')}</div>}{active!=='notifiableDiseases'&&!loading&&<RegistryPagination language={language} {...paging.props}/>}</div>}
  </div>
  {jobRow&&<JobDescriptionDialog row={jobRow} language={language} saving={jobSaving} onClose={()=>setJobRow(null)} onSave={saveJob}/>}
  {editor&&<ObserverDialog eyebrow={activeCategory?t(activeCategory[1]):t('libraries')} title={active==='departments'&&editor.mode!=='view'?t(editor.mode==='add'?'librariesPanel.newDepartment':'librariesPanel.editDepartmentTitle'):editor.mode==='add'?t('librariesPanel.newLibraryItemTitle'):editor.mode==='view'?t('librariesSystemRecordViewTitle'):t('librariesPanel.editLibraryItemTitle')} subtitle={editor.row?.[2]?.system?t('librariesSystemRecordManagedNote'):undefined} width="standard" onClose={()=>setEditor(null)} headerActions={editor.row?rowMenu(editor.row):null} footer={editor.mode==='view'?null:<DialogActions onCancel={()=>setEditor(null)} onSave={saveEditor} disabled={!draft.el.trim()}/>}><div className="entry-grid compact"><label className="field"><span>{t('librariesPanel.nameElRequired')}</span><input autoFocus={editor.mode!=='view'} disabled={editor.mode==='view'} value={draft.el} onChange={e=>setDraft(x=>({...x,el:e.target.value}))}/></label><label className="field"><span>{t('librariesPanel.nameEnLabel')}</span><input disabled={editor.mode==='view'} value={draft.en} onChange={e=>setDraft(x=>({...x,en:e.target.value}))}/></label>{active==='departments'&&<label className="field"><span>{t('librariesPanel.departmentTypeLabel')}</span><select disabled={editor.mode==='view'} value={draft.type} onChange={e=>setDraft(x=>({...x,type:e.target.value}))}>{DEPARTMENT_KINDS.map(type=><option key={type} value={type}>{t(`librariesPanel.departmentType_${type}`)}</option>)}</select><small>{t('librariesPanel.departmentTypeHint')}</small></label>}</div></ObserverDialog>}
 </section>
}

// The left list in groups: a search over the names, and titled groups that open and close with a click (the group
// of the open list starts open; a search opens every group that matches).
function GroupedRail({groups,items,active,onSelect,renderItem,t}: {groups: RailGroup[],items: RailEntry[],active: string,onSelect?: (id: string)=>void,renderItem: (item: RailEntry)=>ReactNode,t: LanguageContextValue['t']}){
 const [search,setSearch]=useState('')
 const [open,setOpen]=useState(()=>new Set(groups.filter(group=>group.ids.includes(active)).map(group=>group.id)))
 const byId=new Map(items.map(item=>[item.id,item]))
 const q=search.trim()
 const matched=groups.map(group=>({...group,items:group.ids.map(id=>byId.get(id)).filter(Boolean).filter(item=>matchesSearch(q,[item.label]))})).filter(group=>group.items.length)
 // Lists with nothing in them (and not the open one) are gathered in one closed group at the end.
 const isEmpty=(item: RailEntry)=>item.count===0&&item.id!==active
 const shown=[...matched.map(group=>({...group,items:group.items.filter(item=>!isEmpty(item))})).filter(group=>group.items.length),...(matched.flatMap(group=>group.items.filter(isEmpty)).length?[{id:'__empty',label:t('librariesPanel.emptyLists'),items:matched.flatMap(group=>group.items.filter(isEmpty))}]:[])]
 // One group open at a time (owner, 8/11/2026): opening a group closes the one open before and shows its first list,
 // so the list on the right always belongs to the open group.
 const toggle=(id: string)=>{if(open.has(id)){setOpen(new Set());return}setOpen(new Set([id]));const group=shown.find(x=>x.id===id);if(group&&!group.items.some(item=>item.id===active))onSelect?.(group.items[0].id)}
 return <>
  <label className="library-rail-search"><Search size={14} aria-hidden="true"/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder={t('librariesPanel.findList')} aria-label={t('librariesPanel.findList')}/></label>
  {shown.map(group=>{const isOpen=Boolean(q)||open.has(group.id);return <div key={group.id} className="library-rail-group">
   <button type="button" className="library-rail-group-head" aria-expanded={isOpen} onClick={()=>toggle(group.id)}>{isOpen?<ChevronDown size={14} aria-hidden="true"/>:<ChevronRight size={14} aria-hidden="true"/>}<span>{group.label}</span><small>{group.items.length}</small></button>
   {isOpen&&group.items.map(renderItem)}
  </div>})}
  {!shown.length&&<div className="inline-empty">{t('librariesPanel.noListMatches')}</div>}
 </>
}
