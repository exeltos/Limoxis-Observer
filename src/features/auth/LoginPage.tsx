import './authPages.css'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { AlertCircle, ArrowRight, Building2, CheckCircle2, Eye, EyeOff, Info, Languages, Lock, ShieldCheck, User } from 'lucide-react'
import { useAuth } from '../../core/auth/AuthContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { userFacingError } from '../../core/feedback/userFacingError'
import { APP_VERSION } from '../../core/version'
import { BrandMark, BrandName } from '../../design-system/BrandMark'
import { currentBrand } from '../../core/brand/brand'
import { loadLoginNotice, type LoginNotice } from './loginNoticeService'
import { AccessBlockedError, AccessBlockNotice, clearAccessBlock, OutsideNetworkNotice, outsideRedirectUrl, readAccessBlock, readOutsideHost, shouldRedirectOutside, type AccessBlock } from '../../core/auth/networkAccess'
import { appAddressNetworkAllowed } from '../../core/auth/authService'

// Decorative product preview for the brand panel (pure CSS/SVG, hidden from assistive technology).
// Set by AuthContext when the Platform Owner ended the session; cleared on the next sign-in.
const readSessionEnded=()=>{try{return window.sessionStorage.getItem('limoxis.sessionEnded')==='1'}catch{return false}}

function LoginPreview({ greek }: { greek: boolean }) {
  return (
    <div className="login-preview" aria-hidden="true">
      <div className="login-preview-window">
        <div className="login-preview-bar"><i/><i/><i/><span/></div>
        <div className="login-preview-body">
          <div className="login-preview-kpis">
            <div><small>{greek?'Λοιμώξεις ‰':'HAI ‰'}</small><b>1,8</b><em>−12%</em></div>
            <div><small>{greek?'Υγιεινή χεριών':'Hand hygiene'}</small><b>92%</b><em>+4%</em></div>
          </div>
          <svg className="login-preview-chart" viewBox="0 0 280 72" preserveAspectRatio="none">
            <defs><linearGradient id="login-preview-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8fc7bd" stopOpacity=".42"/><stop offset="1" stopColor="#8fc7bd" stopOpacity="0"/></linearGradient></defs>
            <path d="M0 50 C30 44 44 56 70 46 S118 22 140 30 S190 44 212 26 S256 14 280 18 V72 H0Z" fill="url(#login-preview-fill)"/>
            <path d="M0 50 C30 44 44 56 70 46 S118 22 140 30 S190 44 212 26 S256 14 280 18" fill="none" stroke="#8fc7bd" strokeWidth="2.2" strokeLinecap="round"/>
            <circle cx="212" cy="26" r="3.6" fill="#ffffff"/>
          </svg>
          <div className="login-preview-rows"><span/><span/><span/></div>
        </div>
      </div>
      <div className="login-preview-float"><CheckCircle2 size={14}/>{greek?'Έλεγχος ολοκληρώθηκε':'Audit completed'}</div>
    </div>
  )
}

export function LoginPage() {
  const { isAuthenticated, loading:authLoading, login, hasSupabaseConfig } = useAuth()
  const { loading:tenantLoading } = useTenant()
  const { language, setLanguage } = useLanguage()
  const location = useLocation()
  const [notice,setNotice]=useState<LoginNotice|null>(null)
  // Outside the hospital's address/network: from the last attempt, or from the app that signed the user out.
  const [accessBlock,setAccessBlock]=useState<AccessBlock|null>(()=>readAccessBlock())
  useEffect(()=>{let live=true;loadLoginNotice().then(value=>{if(live)setNotice(value)});return()=>{live=false}},[])
  // The hospital's own address outside its networks: no form here, straight to the main address (boot screen meanwhile).
  const ownAddress=currentBrand().id==='isowise'
  const [addressChecked,setAddressChecked]=useState(!ownAddress)
  useEffect(()=>{
    if(addressChecked||authLoading)return
    if(isAuthenticated){setAddressChecked(true);return}
    let live=true
    appAddressNetworkAllowed().then(allowed=>{
      if(!live)return
      if(shouldRedirectOutside(currentBrand().id,allowed)){window.location.replace(outsideRedirectUrl(window.location.hostname));return}
      setAddressChecked(true)
    })
    return()=>{live=false}
  },[addressChecked,authLoading,isAuthenticated])
  const [identifier,setIdentifier]=useState(''),[password,setPassword]=useState(''),[showPassword,setShowPassword]=useState(false),[capsLock,setCapsLock]=useState(false),[error,setError]=useState(''),[submitting,setSubmitting]=useState(false)
  const requestedReturnTo = typeof location.state?.from === 'string' && location.state.from.startsWith('/') && !location.state.from.startsWith('//')
    ? location.state.from
    : '/'
  const returnTo = requestedReturnTo.startsWith('/platform') ? '/platform' : requestedReturnTo

  if (authLoading || (isAuthenticated && tenantLoading) || (!isAuthenticated && !addressChecked)) {
    return <div className="boot-screen" role="status" aria-live="polite"><BrandMark size={50}/><span>{currentBrand().name}</span></div>
  }
  if (isAuthenticated) return <Navigate to={returnTo} replace />

  const greek=language==='el'
  const sessionEnded=!accessBlock&&readSessionEnded()
  // Sent here from a hospital's own address outside its networks (main address only).
  const outsideHost=!ownAddress&&!accessBlock?readOutsideHost(location.search):null
  const maintenance=notice?(greek?(notice.noticeEl||notice.noticeEn):(notice.noticeEn||notice.noticeEl)):null
  const passwordDescribedBy=[capsLock&&'login-caps-lock',error&&'login-error'].filter(Boolean).join(' ')||undefined
  async function handleSubmit(event: FormEvent<HTMLFormElement>){
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try{
      await login(identifier.trim(),password)
      try{window.sessionStorage.removeItem('limoxis.sessionEnded')}catch{/* storage unavailable */}
      clearAccessBlock()
    }catch(nextError){
      if(nextError instanceof AccessBlockedError){setAccessBlock(nextError.block);setPassword('');return}
      setError(userFacingError(nextError,{language,context:'login'}))
    }finally{
      setSubmitting(false)
    }
  }
  return (
    <div className="auth-layout login-layout">
      <section className="auth-brand-panel" aria-label={currentBrand().name}>
        <Link className="auth-brand" to="/" title={greek?'Σελίδα παρουσίασης':'Presentation page'}>
          <BrandMark size={42} tone="light" className="auth-logo-mark"/>
          <div>
            <BrandName/>
            <span>{greek?'Πλατφόρμα λειτουργίας νοσοκομείου':'Hospital operations platform'}</span>
          </div>
        </Link>

        <div className="auth-value">
          <span className="login-eyebrow">{greek?'ΕΝΙΑΙΑ ΠΛΑΤΦΟΡΜΑ ΝΟΣΟΚΟΜΕΙΟΥ':'UNIFIED HOSPITAL PLATFORM'}</span>
          <h1>{greek?'Ασφαλής επιτήρηση και καθημερινή λειτουργία, χωρίς περιττή πολυπλοκότητα.':'Secure surveillance and daily operations, without unnecessary complexity.'}</h1>
          <p>{greek?'Επιτήρηση λοιμώξεων, εργαστήριο, πρόληψη, ποιότητα και διακυβέρνηση σε ένα ενιαίο κλινικό περιβάλλον.':'Infection surveillance, laboratory, prevention, quality and governance in one clinical workspace.'}</p>
          <div className="auth-trust">
            <span><ShieldCheck size={15}/>{greek?'Πρόσβαση βάσει ρόλου':'Role-based access'}</span>
            <span><Building2 size={15}/>{greek?'Απομόνωση ανά οργανισμό':'Tenant isolation'}</span>
            <span><CheckCircle2 size={15}/>{greek?'Πλήρης ιχνηλασιμότητα':'Full traceability'}</span>
          </div>
        </div>

        <LoginPreview greek={greek}/>
      </section>

      <section className="auth-form-panel">
        <button type="button" className="auth-language" onClick={()=>setLanguage(greek?'en':'el')} aria-label={greek?'Switch to English':'Αλλαγή σε Ελληνικά'}>
          <Languages size={16}/>{greek?'EN':'EL'}
        </button>

        <div className="auth-form-column">
        <Link className="auth-mobile-brand" to="/" title={greek?'Σελίδα παρουσίασης':'Presentation page'}><BrandMark size={34}/><BrandName tone="light"/></Link>
        {accessBlock&&<AccessBlockNotice block={accessBlock} greek={greek}/>}
        {outsideHost&&<OutsideNetworkNotice greek={greek}/>}
        {sessionEnded&&<div className="login-notice" role="status"><Info size={16}/><div><strong>{greek?'Η σύνδεσή σας τερματίστηκε':'Your session was ended'}</strong><p>{greek?'Για λόγους ασφαλείας η σύνδεση τερματίστηκε από τον Ιδιοκτήτη πλατφόρμας ή έληξε. Συνδεθείτε ξανά.':'For security reasons the session was ended by the Platform Owner or expired. Please sign in again.'}</p></div></div>}
        {maintenance&&<div className="login-notice" role="status"><Info size={16}/><div><strong>{greek?'Ανακοίνωση':'Notice'}</strong><p>{maintenance}</p></div></div>}
        <form className="login-card" onSubmit={handleSubmit} aria-labelledby="login-title">
          <div className="login-heading">
            <span>{greek?'Καλώς ήρθατε':'Welcome back'}</span>
            <h2 id="login-title">{greek?'Σύνδεση':'Sign in'}</h2>
            <p>{greek?`Χρησιμοποιήστε τα στοιχεία του λογαριασμού σας για πρόσβαση στο ${currentBrand().name}.`:`Use your account credentials to access ${currentBrand().name}.`}</p>
          </div>

          <div className="login-field">
            <label className="login-label" htmlFor="login-identifier">{greek?'Όνομα χρήστη':'Username'}</label>
            <div className="login-input-wrap">
              <User size={18} className="login-input-icon" aria-hidden="true"/>
              <input id="login-identifier" className="login-input" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} value={identifier} onChange={e=>setIdentifier(e.target.value)} aria-invalid={error?true:undefined} required />
            </div>
          </div>

          <div className="login-field">
            <div className="login-label-row">
              <label className="login-label" htmlFor="login-password">{greek?'Κωδικός πρόσβασης':'Password'}</label>
              <Link className="login-forgot" to="/forgot-access">{greek?'Ξέχασα τον κωδικό πρόσβασης':'Forgot password'}</Link>
            </div>
            <div className="login-input-wrap">
              <Lock size={18} className="login-input-icon" aria-hidden="true"/>
              <input id="login-password" className="login-input" type={showPassword?'text':'password'} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} onKeyUp={e=>setCapsLock(Boolean(e.getModifierState?.('CapsLock')))} onBlur={()=>setCapsLock(false)} aria-describedby={passwordDescribedBy} aria-invalid={error?true:undefined} required />
              <button type="button" className="login-visibility" onClick={()=>setShowPassword(v=>!v)} aria-controls="login-password" aria-pressed={showPassword} aria-label={showPassword?(greek?'Απόκρυψη κωδικού':'Hide password'):(greek?'Εμφάνιση κωδικού':'Show password')}>
                {showPassword?<EyeOff size={18}/>:<Eye size={18}/>}
              </button>
            </div>
            {capsLock&&<span id="login-caps-lock" className="login-caps" role="status"><AlertCircle size={14} aria-hidden="true"/>{greek?'Το Caps Lock είναι ενεργό.':'Caps Lock is on.'}</span>}
          </div>

          {error&&<div id="login-error" className="login-error" role="alert" aria-live="assertive"><AlertCircle size={17} aria-hidden="true"/><span>{error}</span></div>}
          <button type="submit" className="login-submit" disabled={submitting||!hasSupabaseConfig} aria-busy={submitting||undefined}>
            {submitting?<span className="button-spinner" aria-hidden="true"/>:null}
            <span>{submitting?(greek?'Σύνδεση…':'Signing in…'):(greek?'Σύνδεση':'Sign in')}</span>
            {!submitting&&<ArrowRight size={17} aria-hidden="true"/>}
          </button>
          {!hasSupabaseConfig&&<div className="setup-note login-setup-note" role="note"><Info size={15} aria-hidden="true"/><span>{greek?'Η υπηρεσία σύνδεσης δεν είναι διαθέσιμη σε αυτό το περιβάλλον.':'The sign-in service is not available in this environment.'}</span></div>}
          <p className="login-security-note"><ShieldCheck size={14}/>{greek?'Πρόσβαση μόνο για εξουσιοδοτημένους χρήστες. Οι συνδέσεις και οι ενέργειες καταγράφονται.':'Authorised users only. Sign-ins and actions are logged.'}</p>
        </form>
        <footer className="auth-footer">
          <nav aria-label={greek?'Νομικά και υποστήριξη':'Legal and support'}><Link to="/privacy">{greek?'Πολιτική απορρήτου':'Privacy policy'}</Link><Link to="/terms">{greek?'Όροι χρήσης':'Terms of use'}</Link>{notice?.supportEmail&&<a href={`mailto:${notice.supportEmail}`}>{greek?'Υποστήριξη':'Support'}</a>}</nav>
          <span>© {new Date().getFullYear()} {currentBrand().name} · v{APP_VERSION}</span>
        </footer>
        </div>
      </section>
    </div>
  )

}
