import './helpCenter.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, GraduationCap, Info, Rocket, Search, ShieldCheck, Sparkles, Users, X } from 'lucide-react'
import { APP_VERSION, BUILD_ID } from '../version'
import { useLocation } from 'react-router-dom'
import { glossary } from './helpContent'
import { helpManual } from './helpManual'
import { helpManualEn } from './helpManualEn'
import { helpExtras } from './helpExtras'
import { guideContent, pickGuide } from './helpGuide'
import { HelpGuideView } from './HelpGuideView'
import { HelpRolesView } from './HelpRolesView'
import { platformHelp, platformHelpNavigation } from './helpPlatform'
import { useLanguage } from '../i18n/LanguageContext'
import { useTenant } from '../tenant/TenantContext'
import { navigationFor } from '../../app/navigation'
import type { HelpBook, HelpNavigationItem } from './helpTypes'

const APP_ORIGIN='https://www.limoxis.com'
const APP_HOSTS=['www.limoxis.com','limoxis-observer.netlify.app']
const netlifyPreviewUrl=(path: string,role: string | null,language: string)=>{
 const base=typeof window!=='undefined'&&APP_HOSTS.includes(window.location.hostname)?window.location.origin:APP_ORIGIN
 const url=new URL(path||'/',base)
 url.searchParams.set('helpPreview','1')
 if(role)url.searchParams.set('helpRole',role)
 if(language)url.searchParams.set('helpLang',language)
 return url.toString()
}
const resolveManual=(path: string,book: HelpBook)=>book[path]||book[Object.keys(book).find(k=>k!=='/'&&path.startsWith(k)) as string]||book['/']||Object.values(book)[0]

const uiText={
 el:{
  center:'Κέντρο Βοήθειας & Πληροφοριών',guide:'Οδηγός χρήσης Limoxis Observer',
  searchGuide:'Αναζήτηση στο εγχειρίδιο...',searchGlossary:'Αναζήτηση ορολογίας...',
  roleGuide:'Εγχειρίδιο προσαρμοσμένο στον ρόλο σας',sectionsForRole:'ΕΝΟΤΗΤΕΣ ΓΙΑ ΤΟΝ ΡΟΛΟ ΣΑΣ',
  start:'Οδηγός έναρξης',glossary:'Ορολογία',about:'Σχετικά / Έκδοση',version:'Έκδοση',
  currentScreen:'ΤΡΕΧΟΥΣΑ ΟΘΟΝΗ',userGuide:'ΟΔΗΓΟΣ ΧΡΗΣΗΣ',forRole:'Αφορά',
  chapter:'ΚΕΦΑΛΑΙΟ',howTo:'Πώς το χρησιμοποιώ',beforeFinish:'Έλεγχος πριν ολοκληρώσετε',
  goodPractice:'Καλή πρακτική',roleAware:'Προσαρμοσμένο στον λογαριασμό σας',
  roleAwareBody:'Βλέπετε μόνο κεφάλαια και ενότητες στις οποίες ο πραγματικός ρόλος, το εύρος ή οι πρόσθετες αρμοδιότητές σας δίνουν πρόσβαση.',
  previous:'Προηγούμενο',next:'Επόμενο',related:'Σχετικές ενότητες',
  liveScreen:'ΖΩΝΤΑΝΗ ΠΡΟΕΠΙΣΚΟΠΗΣΗ · DEMO',previewLabel:'ΠΡΟΕΠΙΣΚΟΠΗΣΗ',zoom:'Μεγέθυνση',closeZoom:'Κλείσιμο μεγέθυνσης',
  realScreen:'Πώς λειτουργεί η προεπισκόπηση',liveTitle:'Μόνο δεδομένα demo',previewFrameTitle:'Προεπισκόπηση',platformPreviewTitle:'Χωρίς ζωντανή προεπισκόπηση',platformPreviewBody:'Οι οθόνες πλατφόρμας περιέχουν πραγματικούς οργανισμούς, γι’ αυτό δεν εμφανίζονται σε προεπισκόπηση. Χρησιμοποιήστε τα κεφάλαια και τα βήματα αριστερά.',
  liveBody:'Η προεπισκόπηση ανοίγει την πραγματική οθόνη με συνθετικά δεδομένα demo. Δεν εμφανίζονται ποτέ στοιχεία ασθενών ή εργαζομένων του οργανισμού σας.',
  updatedTitle:'Πάντα ενημερωμένη',updatedBody:'Η προεπισκόπηση ακολουθεί πάντα την τρέχουσα έκδοση της εφαρμογής.',
  glossaryEyebrow:'ΟΡΟΛΟΓΙΑ',glossaryTitle:'Κλινικοί & λειτουργικοί όροι',glossaryBody:'Οι όροι που χρησιμοποιούνται μέσα στο Limoxis Observer.',
  aboutTitle:'Σχετικά με την εφαρμογή',currentVersion:'ΤΡΕΧΟΥΣΑ ΕΚΔΟΣΗ',access:'ΠΡΟΣΒΑΣΗ',languages:'ΓΛΩΣΣΕΣ',governance:'ΔΙΑΚΥΒΕΡΝΗΣΗ',
  purpose:'Σκοπός',purposeBody:'Το Limoxis Observer οργανώνει την καθημερινή εργασία πρόληψης και ελέγχου λοιμώξεων σε ένα ενιαίο περιβάλλον. Η εμπειρία προσαρμόζεται στον πραγματικό χρήστη: μενού, οθόνες, ενέργειες, ειδοποιήσεις και εγχειρίδιο ακολουθούν τον ίδιο μηχανισμό πρόσβασης.',
  noResults:'Δεν βρέθηκε ενότητα με αυτόν τον όρο.',searchResults:'ΑΠΟΤΕΛΕΣΜΑΤΑ ΑΝΑΖΗΤΗΣΗΣ',
  aboutTagline:'Πλατφόρμα πρόληψης λοιμώξεων, επιτήρησης και διακυβέρνησης νοσοκομείων.',accessValue:'Ρόλος και εύρος',accessNote:'Δικαιώματα και αναθέσεις',languagesNote:'Ενιαίο περιβάλλον',governanceValue:'Ιχνηλασιμότητα',governanceNote:'Κάθε ενέργεια καταγράφεται'
 },
 en:{
  center:'Help & Information Center',guide:'Limoxis Observer User Guide',
  searchGuide:'Search the user guide...',searchGlossary:'Search terminology...',
  roleGuide:'User guide tailored to your role',sectionsForRole:'SECTIONS AVAILABLE TO YOUR ROLE',
  start:'Getting started',glossary:'Glossary',about:'About / Version',version:'Version',
  currentScreen:'CURRENT SCREEN',userGuide:'USER GUIDE',forRole:'For',
  chapter:'CHAPTER',howTo:'How to use it',beforeFinish:'Check before you finish',
  goodPractice:'Good practice',roleAware:'Tailored to your account',
  roleAwareBody:'You see only chapters and modules available to your actual role, organizational scope and additional capabilities.',
  previous:'Previous',next:'Next',related:'Related sections',
  liveScreen:'LIVE PREVIEW · DEMO',previewLabel:'PREVIEW',zoom:'Enlarge',closeZoom:'Close enlarged preview',
  realScreen:'How the preview works',liveTitle:'Demo data only',previewFrameTitle:'Preview',platformPreviewTitle:'No live preview',platformPreviewBody:'Platform screens contain real organizations, so they are not shown as a preview. Use the chapters and steps on the left.',
  liveBody:'The preview opens the real screen with synthetic demo data. Patient or employee records of your organization are never shown.',
  updatedTitle:'Always current',updatedBody:'The preview always follows the current application version.',
  glossaryEyebrow:'GLOSSARY',glossaryTitle:'Clinical & operational terminology',glossaryBody:'Terms used throughout Limoxis Observer.',
  aboutTitle:'About the application',currentVersion:'CURRENT VERSION',access:'ACCESS',languages:'LANGUAGES',governance:'GOVERNANCE',
  purpose:'Purpose',purposeBody:'Limoxis Observer organizes day-to-day infection prevention and surveillance work in one environment. Menus, screens, actions, notifications and this guide follow the same role-aware access model.',
  noResults:'No section matches this search.',searchResults:'SEARCH RESULTS',
  aboutTagline:'Hospital infection prevention, surveillance and governance platform.',accessValue:'Role and scope',accessNote:'Permissions and assignments',languagesNote:'Unified interface',governanceValue:'Traceability',governanceNote:'Every action is recorded'
 }
}

interface HelpCenterProps {
  open: boolean
  onClose: () => void
  onResetScreenGuides?: (() => Promise<unknown>) | null
}

export function HelpCenter({open,onClose,onResetScreenGuides=null}: HelpCenterProps){
 const {pathname,hash}=useLocation()
 const {language}=useLanguage()
 const {role,membership,actualRole,tenant,moduleEnabled,operatingProfile,isDemo}=useTenant()
 const platformMode=actualRole==='platform_owner'&&!tenant
 const searchRef=useRef<HTMLInputElement | null>(null)
 const [query,setQuery]=useState('')
 const [selected,setSelected]=useState(pathname)
 const [chapter,setChapter]=useState(0)
 const [imageOpen,setImageOpen]=useState(false)
 const [mode,setMode]=useState('manual')
 const [guidesReset,setGuidesReset]=useState(false)

 const book: HelpBook=platformMode?platformHelp[language==='en'?'en':'el']:(language==='en'?helpManualEn:helpManual)
 const tx=uiText[language==='en'?'en':'el']
 const nav=navigationFor({role,addOns:membership?.capabilities??[],customCapabilities:membership?.customCapabilities??[],hasAssignments:Boolean(membership?.assignments?.length),dialysisUnit:Boolean(membership?.dialysisUnit)})
 const visible=((platformMode?platformHelpNavigation:nav) as HelpNavigationItem[]).map(x=>({...x,manual:book[x.to]})).filter(x=>x.manual)
 const normalizedQuery=query.trim().toLowerCase()
 const filtered=visible.filter(x=>`${x.manual.title} ${x.manual.summary} ${x.manual.chapters.flat().join(' ')}`.toLowerCase().includes(normalizedQuery))
 const current=resolveManual(selected,book)
 // Search: every chapter whose title or text has the words, and the matching terms (owner, 08/12/2026).
 const searching=mode==='manual'&&normalizedQuery.length>=2
 const hits=searching?visible.flatMap(x=>x.manual.chapters.map((c,i)=>({to:x.to,section:x.manual.title,index:i,title:c[0],text:c[1]})).filter(c=>`${c.title} ${c.text}`.toLowerCase().includes(normalizedQuery))).slice(0,40):[]
 const snippet=(text: string)=>{const at=text.toLowerCase().indexOf(normalizedQuery);if(at<0)return text.slice(0,160);const from=Math.max(0,at-60);return `${from?'…':''}${text.slice(from,at+100)}${at+100<text.length?'…':''}`}
 const hashKey=hash.replace(/^#/,'').split('?')[0]
 // The owner's «Legislation & sources» spans the legislation, the Library's guides and the external sources (#management?group=sources); LIRA & AI is #management?group=lira.
 const managementGroup=hashKey==='management'?new URLSearchParams(hash.split('?')[1]||'').get('group'):null
 const platformKey=pathname.startsWith('/platform/legislation')||pathname.startsWith('/platform/library')||managementGroup==='sources'?'/platform/legislation':managementGroup==='lira'?'/platform#management?group=lira':`${pathname}#${hashKey}`
 const currentSection=platformMode?(book[platformKey]?platformKey:(book[pathname]?pathname:'/platform')):(visible.find(x=>pathname===x.to||(x.to!=='/'&&pathname.startsWith(`${x.to}/`)))?.to??'/')
 const extras=platformMode?null:(helpExtras[selected]||helpExtras['/'])
 const checks=extras?.checks?.[language==='en'?'en':'el']||[]
 const tip=extras?.tip?.[language==='en'?'en':'el']||''
 const related=(extras?.related||[]).map(path=>visible.find(x=>x.to===path)).filter(Boolean).slice(0,3)
 const platformTerms=useMemo(()=>(pickGuide(guideContent.terms,language==='en'?'en':'el') as Array<{ term: string, def: string }>).map(x=>({term:x.term,el:x.def,en:x.def})),[language])
 const terms=useMemo(()=>[...platformTerms,...glossary].filter(g=>`${g.term} ${g.el} ${g.en}`.toLowerCase().includes(normalizedQuery)),[normalizedQuery,platformTerms])
 const currentChapter=current.chapters[Math.min(chapter,current.chapters.length-1)]||current.chapters[0]
 const isCurrent=selected===currentSection

 useEffect(()=>{
   if(open){
     setMode('manual')
     setSelected(currentSection)
     setChapter(0)
     setImageOpen(false)
     setQuery('')
   }
 },[open,pathname,currentSection])

 useEffect(()=>{
   if(!open)return undefined
   const onKeyDown=(event: KeyboardEvent)=>{
     if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
       event.preventDefault()
       searchRef.current?.focus()
     }
     if(event.key==='Escape'){
       if(imageOpen)setImageOpen(false)
       else onClose()
     }
   }
   window.addEventListener('keydown',onKeyDown)
   return()=>window.removeEventListener('keydown',onKeyDown)
 },[open,imageOpen,onClose])

 const selectModule=(path: string)=>{setMode('manual');setSelected(path);setChapter(0);setQuery('')}
 const prevChapter=()=>setChapter(i=>Math.max(0,i-1))
 const nextChapter=()=>setChapter(i=>Math.min(current.chapters.length-1,i+1))

 if(!open)return null

 return <aside className="help-panel-shell" role="dialog" aria-modal="false" aria-label={tx.center}>
  <section className="manual-center">
   <header className="manual-topbar">
    <div className="manual-brand"><span>L</span><p><strong>LIMOXIS OBSERVER</strong><small>{tx.guide}</small></p></div>
    <label className="manual-search"><Search size={15}/><input ref={searchRef} value={query} onChange={e=>{setQuery(e.target.value);if(mode!=='glossary'&&mode!=='manual')setMode('manual')}} placeholder={mode==='glossary'?tx.searchGlossary:tx.searchGuide}/><kbd>Ctrl K</kbd></label>
    <div className="manual-actions manual-actions-clean"><span>{tx.roleGuide}</span><button className="manual-close" aria-label={language==='en'?'Close Help Center':'Κλείσιμο Κέντρου Βοήθειας'} onClick={onClose}><X size={19}/></button></div>
   </header>

   <div className="manual-body">
    <aside className="manual-sidebar">
     <div className="manual-side-label">{tx.sectionsForRole}</div>
     <div className="manual-nav">
      {filtered.length?filtered.map((x)=>{const Icon=x.icon||BookOpen;return <button key={x.to} className={selected===x.to&&mode==='manual'?'active':''} onClick={()=>selectModule(x.to)}><Icon size={15}/><span>{x.manual.title}</span><ChevronRight size={13}/></button>}):<div className="manual-nav-empty">{tx.noResults}</div>}
     </div>
     <div className="manual-side-bottom">
      <button className={mode==='start'?'active':''} onClick={()=>{setMode('start');setQuery('')}}><Rocket size={15}/><span>{tx.start}</span></button>
      <button className={mode==='roles'?'active':''} onClick={()=>{setMode('roles');setQuery('')}}><Users size={15}/><span>{language==='en'?'Who is who':'Ποιος είναι ποιος'}</span></button>
      <button className={mode==='glossary'?'active':''} onClick={()=>{setMode('glossary');setQuery('')}}><BookOpen size={15}/><span>{tx.glossary}</span></button>
      <button className={mode==='about'?'active':''} onClick={()=>{setMode('about');setQuery('')}}><Info size={15}/><span>{tx.about}</span></button>
      {onResetScreenGuides&&<button className="manual-guides-reset" disabled={guidesReset} onClick={async()=>{try{await onResetScreenGuides();setGuidesReset(true)}catch{setGuidesReset(false)}}}><GraduationCap size={15}/><span>{guidesReset?(language==='en'?'Screen guides will show again':'Οι οδηγοί οθόνης θα εμφανιστούν ξανά'):(language==='en'?'Show screen guides again':'Εμφάνιση ξανά των οδηγών οθόνης')}</span></button>}
      <div className="manual-version">{tx.version} v{APP_VERSION}<span>Build {BUILD_ID}</span></div>
     </div>
    </aside>

    {searching&&<main className="manual-article manual-search-results">
      <span className="manual-step-label">{tx.searchResults}</span>
      <h1>«{query.trim()}»</h1>
      {hits.length===0&&terms.length===0&&<p className="manual-summary">{tx.noResults}</p>}
      {hits.length>0&&<section className="manual-hit-list">{hits.map(hit=><button key={`${hit.to}-${hit.index}`} onClick={()=>{setMode('manual');setSelected(hit.to);setChapter(hit.index);setQuery('')}}><small>{hit.section}</small><strong>{hit.index+1}. {hit.title}</strong><span>{snippet(hit.text)}</span></button>)}</section>}
      {terms.length>0&&<section className="manual-hit-terms"><h3>{tx.glossary}</h3><div className="manual-glossary">{terms.slice(0,8).map(g=><div key={g.term}><strong>{g.term}</strong><span>{language==='el'?g.el:g.en}</span></div>)}</div></section>}
    </main>}

    {mode==='manual'&&!searching&&<main className="manual-article">
      <div className="manual-breadcrumb">{tx.userGuide}<ChevronRight size={12}/><span>{current.title}</span>{isCurrent&&<em>{tx.currentScreen}</em>}</div>
      <h1>{current.title}</h1>
      <p className="manual-summary">{current.summary}</p>
      <div className="manual-audience"><ShieldCheck size={15}/><span><b>{tx.forRole}:</b> {current.audience}</span></div>

      <div className="manual-chapter-tabs" role="tablist" aria-label={current.title}>{current.chapters.map((c,i)=><button role="tab" aria-selected={chapter===i} className={chapter===i?'active':''} key={c[0]} onClick={()=>setChapter(i)}><span>{i+1}</span>{c[0]}</button>)}</div>

      <article className="manual-copy manual-copy-v2">
       <span className="manual-step-label">{tx.chapter} {chapter+1} / {current.chapters.length}</span>
       <h2>{currentChapter[0]}</h2>
       <p>{currentChapter[1]}</p>

       <section className="manual-detail-section">
        <h3>{tx.howTo}</h3>
        <ol>{current.steps.map((step,i)=><li key={step}><b>{i+1}</b><span>{step}</span></li>)}</ol>
       </section>

       {checks.length>0&&<section className="manual-check-section">
        <h3><CheckCircle2 size={15}/>{tx.beforeFinish}</h3>
        <ul>{checks.map(item=><li key={item}><CheckCircle2 size={14}/><span>{item}</span></li>)}</ul>
       </section>}

       {tip&&<div className="manual-good-practice"><Sparkles size={16}/><p><b>{tx.goodPractice}</b><span>{tip}</span></p></div>}

       <div className="manual-role-note"><ShieldCheck size={17}/><p><b>{tx.roleAware}</b><span>{tx.roleAwareBody}</span></p></div>

       <footer className="manual-chapter-footer">
        <button disabled={chapter===0} onClick={prevChapter}><ChevronLeft size={14}/>{tx.previous}</button>
        <span>{chapter+1} / {current.chapters.length}</span>
        <button disabled={chapter===current.chapters.length-1} onClick={nextChapter}>{tx.next}<ChevronRight size={14}/></button>
       </footer>
      </article>
    </main>}

    {mode==='manual'&&!searching&&<aside className="manual-preview-pane real-screen-pane">
      <header><span>{platformMode?tx.previewLabel:tx.liveScreen}</span><b>{current.title}</b></header>
      {platformMode?<div className="manual-preview-unavailable"><ShieldCheck size={20}/><strong>{tx.platformPreviewTitle}</strong><span>{tx.platformPreviewBody}</span></div>:<button className="real-screen-thumb netlify-screen-thumb" onClick={()=>setImageOpen(true)} title={tx.zoom} aria-label={`${tx.zoom}: ${current.title}`}><iframe src={netlifyPreviewUrl(selected,role,language)} title={`${tx.previewFrameTitle} ${current.title}`} tabIndex={-1}/></button>}
      {!platformMode&&<section className="manual-explain"><h3>{tx.realScreen}</h3><div><b>1</b><p><strong>{tx.liveTitle}</strong><span>{tx.liveBody}</span></p></div><div><b>2</b><p><strong>{tx.updatedTitle}</strong><span>{tx.updatedBody}</span></p></div></section>}
      {related.length>0&&<section className="manual-related"><h3>{tx.related}</h3>{related.map(item=>{const Icon=item.icon||BookOpen;return <button key={item.to} onClick={()=>selectModule(item.to)}><Icon size={14}/><span>{item.manual.title}</span><ChevronRight size={13}/></button>})}</section>}
    </aside>}

    {imageOpen&&!platformMode&&<div className="manual-image-lightbox manual-image-lightbox-floating" onMouseDown={e=>e.target===e.currentTarget&&setImageOpen(false)}>
      <div className="manual-preview-floating-card" onMouseDown={e=>e.stopPropagation()}>
        <div className="manual-live-floating"><iframe src={netlifyPreviewUrl(selected,role,language)} title={`${tx.previewFrameTitle} ${current.title}`} tabIndex={-1}/></div>
        <button className="manual-lightbox-close" aria-label={tx.closeZoom} title={tx.closeZoom} onClick={()=>setImageOpen(false)}><X size={21}/></button>
      </div>
    </div>}

    {mode==='start'&&<HelpGuideView language={language} hospitalMode={Boolean(tenant)&&!platformMode} moduleEnabled={moduleEnabled} currentProfile={operatingProfile?.profile}/>}

    {mode==='roles'&&<HelpRolesView showDemo={isDemo||platformMode}/>}
    {mode==='glossary'&&<main className="manual-special"><span className="manual-step-label">{tx.glossaryEyebrow}</span><h1>{tx.glossaryTitle}</h1><p>{tx.glossaryBody}</p><div className="manual-glossary">{terms.map(g=><div key={g.term}><strong>{g.term}</strong><span>{language==='el'?g.el:g.en}</span></div>)}</div></main>}

    {mode==='about'&&<main className="manual-special manual-about"><span className="manual-step-label">LIMOXIS OBSERVER</span><h1>{tx.aboutTitle}</h1><p>{tx.aboutTagline}</p><div className="manual-about-grid"><section><small>{tx.currentVersion}</small><strong>v{APP_VERSION}</strong><span>Build {BUILD_ID}</span></section><section><small>{tx.access}</small><strong>{tx.accessValue}</strong><span>{tx.accessNote}</span></section><section><small>{tx.languages}</small><strong>EL / EN</strong><span>{tx.languagesNote}</span></section><section><small>{tx.governance}</small><strong>{tx.governanceValue}</strong><span>{tx.governanceNote}</span></section></div><div className="manual-about-text"><h2>{tx.purpose}</h2><p>{tx.purposeBody}</p></div></main>}
   </div>
  </section>
 </aside>
}
