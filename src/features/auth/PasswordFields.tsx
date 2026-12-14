import { useState } from 'react'
import { Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { passwordRuleLabels, passwordRules } from './passwordStrength'

type Props = {
  en: boolean
  password: string
  confirm: string
  onPassword: (value: string) => void
  onConfirm: (value: string) => void
  autoFocus?: boolean
}

// A new password and its repetition, as in SurgiTrack: one eye button shows or hides both, and the
// rules (with the match) are ticked off as the person types. Used on every screen that sets a password.
export function PasswordFields({ en, password, confirm, onPassword, onConfirm, autoFocus }: Props) {
  const [show, setShow] = useState(false)
  const rules = passwordRules(password, confirm)
  const labels = passwordRuleLabels(en)
  const type = show ? 'text' : 'password'
  return (
    <>
      <label className="field">
        <span>{en ? 'New password' : 'Νέος κωδικός'}</span>
        <div className="password-input-wrap">
          <input className="input" type={type} autoComplete="new-password" autoFocus={autoFocus} value={password} onChange={e => onPassword(e.target.value)} />
          <button type="button" className="password-visibility" onClick={() => setShow(v => !v)} aria-pressed={show} aria-label={show ? (en ? 'Hide password' : 'Απόκρυψη κωδικού') : (en ? 'Show password' : 'Εμφάνιση κωδικού')}>
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
      </label>
      <label className="field">
        <span>{en ? 'Repeat password' : 'Επανάληψη κωδικού'}</span>
        <input className="input" type={type} autoComplete="new-password" value={confirm} onChange={e => onConfirm(e.target.value)} />
      </label>
      <div className="password-policy" aria-live="polite">
        <ShieldCheck size={17} />
        <div>
          <strong>{en ? 'Password policy' : 'Πολιτική κωδικού'}</strong>
          {(Object.keys(labels) as Array<keyof typeof labels>).map(key => (
            <span key={key} className={rules[key] ? 'ok' : ''}>{labels[key]}</span>
          ))}
        </div>
      </div>
    </>
  )
}
