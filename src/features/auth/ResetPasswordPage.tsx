import './authPages.css'
import { useState, type FormEvent } from 'react'
import { Languages } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../design-system/Button'
import { cloudClient } from '../../core/supabase/cloudContext'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { BrandMark, BrandName } from '../../design-system/BrandMark'
import { PasswordFields } from './PasswordFields'
import { passwordRules } from './passwordStrength'

export function ResetPasswordPage(){
 const nav=useNavigate(),{language,setLanguage}=useLanguage(),greek=language==='el'
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false)
 const rules=passwordRules(password,confirm),valid=Object.values(rules).every(Boolean)
 async function submit(e: FormEvent<HTMLFormElement>){e.preventDefault();if(!valid||saving)return;setSaving(true);setError('');try{const supabase=cloudClient();const {data:sessionData}=await supabase.auth.getSession();if(!sessionData?.session)throw new Error('RECOVERY_SESSION_MISSING');const {error:updateError}=await supabase.auth.updateUser({password});if(updateError)throw updateError;await supabase.auth.signOut();nav('/login',{replace:true})}catch(err){const missing=String((err as Error|null)?.message||'').includes('RECOVERY_SESSION_MISSING');setError(missing?(greek?'Ο σύνδεσμος επαναφοράς δεν είναι πλέον ενεργός. Ζητήστε νέο email επαναφοράς.':'This reset link is no longer active. Request a new password reset email.'):(greek?'Δεν ήταν δυνατή η αλλαγή του κωδικού. Ζητήστε νέο σύνδεσμο επαναφοράς και δοκιμάστε ξανά.':'The password could not be changed. Request a new reset link and try again.'))}finally{setSaving(false)}}
 return <div className="auth-layout"><section className="auth-brand-panel"><div className="auth-brand"><BrandMark size={42} tone="light" className="auth-logo-mark"/><div><BrandName/><span>{greek?'Ασφαλής επαναφορά κωδικού':'Secure password reset'}</span></div></div><div className="auth-value"><span className="eyebrow">{greek?'ΝΕΟΣ ΚΩΔΙΚΟΣ':'NEW PASSWORD'}</span><h1>{greek?'Ορισμός νέου κωδικού πρόσβασης.':'Set a new password.'}</h1><p>{greek?'Ο νέος κωδικός αποθηκεύεται απευθείας στον λογαριασμό σας και δεν είναι ορατός στους διαχειριστές.':'Your new password is stored directly on your account and is never visible to administrators.'}</p></div></section><section className="auth-form-panel"><button type="button" className="auth-language" onClick={()=>setLanguage(greek?'en':'el')}><Languages size={16}/>{greek?'EN':'EL'}</button><form className="login-card" onSubmit={submit}><div className="login-heading"><span>{greek?'Επαναφορά πρόσβασης':'Access recovery'}</span><h2>{greek?'Νέος κωδικός πρόσβασης':'New password'}</h2><p>{greek?'Ο κωδικός πρέπει να πληροί όλες τις απαιτήσεις ασφαλείας.':'Your password must meet all security requirements.'}</p></div><PasswordFields en={!greek} password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm}/>{error&&<div className="form-error" role="alert">{error}</div>}<Button type="submit" disabled={!valid||saving}>{saving?(greek?'Αποθήκευση…':'Saving…'):(greek?'Αλλαγή κωδικού':'Change password')}</Button><Link className="auth-back-link" to="/forgot-access">{greek?'Ζητήστε νέο σύνδεσμο επαναφοράς':'Request a new reset link'}</Link></form></section></div>
}
