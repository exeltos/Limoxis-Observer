import './account.css'
import { useState } from 'react'
import { Eye, EyeOff, KeyRound, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { Button } from '../../design-system/Button'
import { useAuth } from '../../core/auth/AuthContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { cloudClient } from '../../core/supabase/cloudContext'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { roleLabel } from '../../core/permissions/roleLabels'

export function AccountPage(){
 const {profile}=useAuth(),{tenant,role}=useTenant(),[password,setPassword]=useState(''),[show,setShow]=useState(false),[message,setMessage]=useState(''),{language}=useLanguage(),en=language==='en'
 const email=profile?.contactEmail||profile?.email||(String(profile?.username||'').includes('@')?profile?.username:'')
 const name=profile?.fullName||profile?.username||'—'
 async function changePassword(){if(password.length<12)return setMessage(en?'The password must have at least 12 characters.':'Ο κωδικός πρέπει να έχει τουλάχιστον 12 χαρακτήρες.');const {error}=await cloudClient().auth.updateUser({password});setMessage(error?error.message:(en?'Password updated.':'Ο κωδικός ενημερώθηκε.'));if(!error)setPassword('')}
 return <Page title={en?'My account':'Ο λογαριασμός μου'} subtitle={en?'Account identity and security.':'Ταυτότητα και ασφάλεια λογαριασμού.'}><div className="account-shell">
  <section className="account-identity"><div className="account-avatar"><UserRound size={22}/></div><div className="account-identity-main"><span>{en?'Account':'Λογαριασμός'}</span><h2>{name}</h2><p>{email||(en?'No email provided':'Δεν έχει δηλωθεί email')}</p></div><span className="status-badge active">{en?'Active':'Ενεργός'}</span></section>
  <div className="account-info-grid"><section><Mail size={17}/><div><span>{en?'Username':'Όνομα χρήστη'}</span><strong>{profile?.username||'—'}</strong></div></section><section><ShieldCheck size={17}/><div><span>{en?'Access':'Πρόσβαση'}</span><strong>{tenant?.name||(en?'Platform':'Πλατφόρμα')} · {roleLabel(role,language)}</strong></div></section></div>
  <section className="account-security"><header><KeyRound size={18}/><div><strong>{en?'Security':'Ασφάλεια'}</strong><span>{en?'Change your personal password':'Αλλαγή προσωπικού κωδικού πρόσβασης'}</span></div></header><div className="account-password-row"><label><span>{en?'New password':'Νέος κωδικός'}</span><div className="password-input-wrap"><input className="input" type={show?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/><button type="button" className="password-visibility" onClick={()=>setShow(v=>!v)} aria-label={show?(en?'Hide password':'Απόκρυψη κωδικού'):(en?'Show password':'Εμφάνιση κωδικού')}>{show?<EyeOff size={16}/>:<Eye size={16}/>}</button></div><small>{en?'At least 12 characters.':'Τουλάχιστον 12 χαρακτήρες.'}</small></label><Button onClick={changePassword} disabled={!password}>{en?'Update password':'Ενημέρωση κωδικού'}</Button></div>{message&&<div className="account-message">{message}</div>}</section>
 </div></Page>
}
