import './authPages.css'
import { useState, type FormEvent } from 'react'
import { Languages } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { cloudClient } from '../../core/supabase/cloudContext'
import { useAuth } from '../../core/auth/AuthContext'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { BrandMark, BrandName } from '../../design-system/BrandMark'
import { PasswordFields } from './PasswordFields'
import { passwordRules } from './passwordStrength'

// First sign-in of an account the Platform Owner created active with a temporary
// password (profiles.must_change_password): nothing else opens until the user sets
// their own password. In the style of ResetPasswordPage.
export function ForcePasswordChangePage(){
 const {language,setLanguage}=useLanguage(),greek=language==='el'
 const {profile,markPasswordChanged,logout}=useAuth()
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false)
 const rules=passwordRules(password,confirm),valid=Object.values(rules).every(Boolean)
 async function submit(e: FormEvent<HTMLFormElement>){e.preventDefault();if(!valid||saving)return;setSaving(true);setError('');try{const supabase=cloudClient();const {error:updateError}=await supabase.auth.updateUser({password});if(updateError)throw updateError;const {error:flagError}=await supabase.rpc('complete_password_change');if(flagError)throw flagError;markPasswordChanged()}catch(err){const same=/different|same/i.test(String((err as Error|null)?.message||''));setError(same?(greek?'Ο νέος κωδικός πρέπει να διαφέρει από τον προσωρινό.':'The new password must differ from the temporary one.'):(greek?'Δεν ήταν δυνατή η αλλαγή του κωδικού. Δοκιμάστε ξανά.':'The password could not be changed. Try again.'))}finally{setSaving(false)}}
 return <div className="auth-layout"><section className="auth-brand-panel"><div className="auth-brand"><BrandMark size={42} tone="light" className="auth-logo-mark"/><div><BrandName/><span>{greek?'Πρώτη σύνδεση':'First sign-in'}</span></div></div><div className="auth-value"><span className="eyebrow">{greek?'ΝΕΟΣ ΚΩΔΙΚΟΣ':'NEW PASSWORD'}</span><h1>{greek?'Ορίστε τον δικό σας κωδικό.':'Set your own password.'}</h1><p>{greek?'Συνδεθήκατε με προσωρινό κωδικό. Για την ασφάλεια του λογαριασμού σας ορίστε τώρα προσωπικό κωδικό· ο προσωρινός παύει να ισχύει.':'You signed in with a temporary password. To keep your account safe, set a personal password now; the temporary one stops working.'}</p></div></section><section className="auth-form-panel"><button type="button" className="auth-language" onClick={()=>setLanguage(greek?'en':'el')}><Languages size={16}/>{greek?'EN':'EL'}</button><form className="login-card" onSubmit={submit}><div className="login-heading"><span>{profile?.username||profile?.fullName||''}</span><h2>{greek?'Αλλαγή προσωρινού κωδικού':'Change the temporary password'}</h2><p>{greek?'Ο κωδικός πρέπει να πληροί όλες τις απαιτήσεις ασφαλείας.':'Your password must meet all security requirements.'}</p></div><PasswordFields en={!greek} password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} autoFocus/>{error&&<div className="form-error" role="alert">{error}</div>}<Button type="submit" disabled={!valid||saving}>{saving?(greek?'Αποθήκευση…':'Saving…'):(greek?'Ορισμός κωδικού και συνέχεια':'Set password and continue')}</Button><button type="button" className="auth-back-link" onClick={()=>void logout()}>{greek?'Αποσύνδεση':'Sign out'}</button></form></section></div>
}
