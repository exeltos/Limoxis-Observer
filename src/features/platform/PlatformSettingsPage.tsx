import './platformScreens.css'
import { useEffect,useState,type Dispatch,type SetStateAction } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Page } from '../../design-system/Page'
import { SaveButton } from '../../design-system/SaveButton'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { getPlatformSettings,updatePlatformSettings,type PlatformSettings } from './platformSettingsService'
import { PLATFORM_SETTINGS_KEYS,PlatformSettingsForm,platformSettingsValid,type PlatformSettingsKind,type SettingsForm } from './PlatformSettingsForm'
import './platformSettings.css'

// Ρυθμίσεις (owner, 21/11/2026): the platform's own settings on one screen that fills the page —
// Οργανισμοί and Demo side by side, Σελίδα παρουσίασης across under them — and one «Αποθήκευση» for the whole page,
// at the header's top right (owner, 09/12/2026).
const KINDS: PlatformSettingsKind[]=['organizations','demo','presentation']

export function PlatformSettingsPage(){
  const {language}=useLanguage()
  const en=language==='en'
  const tx=(elText: string,enText: string)=>en?enText:elText
  const [settings,setSettings]=useState<PlatformSettings|null>(null)
  const [draft,setDraft]=useState<SettingsForm|null>(null)
  const [error,setError]=useState(false)
  const [saving,setSaving]=useState(false)
  const {notify,notifyError}=useFeedback()
  useEffect(()=>{let active=true;getPlatformSettings().then(value=>{if(active){setSettings(value);setDraft(value)}}).catch(()=>{if(active)setError(true)});return()=>{active=false}},[])
  const changed=Boolean(settings&&draft&&PLATFORM_SETTINGS_KEYS.some(key=>String(draft[key]??'')!==String(settings[key]??'')))
  const canSave=changed&&Boolean(draft&&platformSettingsValid(draft))&&!saving
  async function save(){
    if(!canSave||!settings||!draft)return
    setSaving(true)
    try{
      const value=await updatePlatformSettings({...settings,...Object.fromEntries(PLATFORM_SETTINGS_KEYS.map(key=>[key,draft[key]]))})
      notify(tx('Οι ρυθμίσεις αποθηκεύτηκαν.','Settings saved.'),'success',{operation:'platform_settings_update'})
      setSettings(value)
      setDraft(value)
    }catch(err){notifyError(err,'save',{operation:'platform_settings_update'})}
    finally{setSaving(false)}
  }
  return <Page title={tx('Ρυθμίσεις','Settings')} subtitle={tx('Ισχύουν για όλη την εγκατάσταση· κάθε αλλαγή καταγράφεται στη Δραστηριότητα.','They apply to the whole installation; every change is recorded in Activity.')} actions={settings?<SaveButton onClick={save} disabled={!canSave} loading={saving} savingLabel={tx('Αποθήκευση…','Saving…')}>{tx('Αποθήκευση','Save')}</SaveButton>:null}>
    <div className="platform-settings-screen">
      {error?<div className="data-access-state warning"><AlertTriangle size={16}/><span>{tx('Δεν ήταν δυνατή η φόρτωση των ρυθμίσεων.','The settings could not be loaded.')}</span></div>
      :!settings||!draft?<div className="inline-empty">{tx('Φόρτωση…','Loading…')}</div>
      :KINDS.map(kind=><PlatformSettingsForm key={kind} kind={kind} draft={draft} setDraft={setDraft as Dispatch<SetStateAction<SettingsForm>>} language={language}/>)}
    </div>
  </Page>
}
