import { ShieldAlert } from 'lucide-react'
import type { BrandId } from '../brand/brand'

// A hospital that opens only from its own address and its own networks (Platform Owner › organization › Access).
// The database refuses everything outside them; here only what the user is told and where to go.
export type AccessBlock = { kind: 'network' | 'origin', appOrigin: string | null }

export class AccessBlockedError extends Error {
  block: AccessBlock
  constructor(block: AccessBlock) {
    super(block.kind === 'origin' ? 'ORIGIN_BLOCKED' : 'NETWORK_BLOCKED')
    this.block = block
  }
}

const KEY = 'limoxis.accessBlocked'
const cleanOrigin = (value: unknown) => {
  const origin = String(value || '').trim().toLowerCase().replace(/\/+$/, '')
  return /^https:\/\/[a-z0-9.-]+$/.test(origin) ? origin : null
}

// The answer of username-login (403) or of current_network_access(): { block|error, app_origin }.
export function accessBlockFrom(value: unknown): AccessBlock | null {
  const row = (value || {}) as { block?: unknown, error?: unknown, app_origin?: unknown }
  const kind = row.block === 'origin' || row.error === 'ORIGIN_BLOCKED' ? 'origin' : row.block === 'network' || row.error === 'NETWORK_BLOCKED' ? 'network' : null
  return kind ? { kind, appOrigin: cleanOrigin(row.app_origin) } : null
}

// Kept for the sign-in page after the app signs the user out (one tab, until the next sign-in).
export function rememberAccessBlock(block: AccessBlock) {
  try { window.sessionStorage.setItem(KEY, JSON.stringify(block)) } catch { /* storage unavailable */ }
}
export function readAccessBlock(): AccessBlock | null {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(KEY) || 'null') as { kind?: unknown, appOrigin?: unknown } | null
    return accessBlockFrom(stored ? { block: stored.kind, app_origin: stored.appOrigin } : null)
  } catch { return null }
}
export function clearAccessBlock() {
  try { window.sessionStorage.removeItem(KEY) } catch { /* storage unavailable */ }
}

export function AccessBlockNotice({ block, greek }: { block: AccessBlock, greek: boolean }) {
  const address = block.appOrigin ? block.appOrigin.replace(/^https:\/\//, '') : null
  const title = block.kind === 'origin'
    ? (greek ? 'Συνδεθείτε από τη διεύθυνση του νοσοκομείου σας' : 'Sign in from your hospital’s address')
    : (greek ? 'Η σύνδεση επιτρέπεται μόνο από το δίκτυο του νοσοκομείου' : 'Sign-in is allowed only from the hospital network')
  const text = block.kind === 'origin'
    ? (greek ? 'Το νοσοκομείο σας ανοίγει μόνο από τη δική του διεύθυνση.' : 'Your hospital opens only from its own address.')
    : (greek ? 'Συνδεθείτε από υπολογιστή μέσα στο νοσοκομείο. Για πρόσβαση από αλλού, απευθυνθείτε στον υπεύθυνο της πλατφόρμας.' : 'Sign in from a computer inside the hospital. For access from elsewhere, contact the platform administrator.')
  return <div className="login-notice" role="alert" data-access-block={block.kind}><ShieldAlert size={16}/><div><strong>{title}</strong><p>{text}{address&&block.kind==='origin'&&<> <a href={block.appOrigin || undefined}>{address}</a></>}</p></div></div>
}

// The hospital's own address opened outside its networks: no sign-in form there, straight to the main address.
// Only that address and only on a clear «no» (allowed === false); an error or no answer shows the sign-in.
export const MAIN_LOGIN_URL = 'https://www.limoxis.com/login'
export function shouldRedirectOutside(brand: BrandId, allowed: boolean | null): boolean {
  return brand === 'isowise' && allowed === false
}
export function outsideRedirectUrl(hostname: string): string {
  return `${MAIN_LOGIN_URL}?outside=${encodeURIComponent(String(hostname || '').toLowerCase())}`
}
// On the main address: «?outside=isowise-iaso.limoxis.gr» → the host the visitor came from.
export function readOutsideHost(search: string): string | null {
  const host = String(new URLSearchParams(search || '').get('outside') || '').trim().toLowerCase()
  return /^[a-z0-9.-]{1,253}$/.test(host) ? host : null
}

export function OutsideNetworkNotice({ greek }: { greek: boolean }) {
  return <div className="login-notice" role="status" data-access-block="outside"><ShieldAlert size={16}/><div><strong>{greek ? 'Είστε εκτός δικτύου του νοσοκομείου σας.' : 'You are outside your hospital’s network.'}</strong><p>{greek ? 'Αν έχετε «Πρόσβαση από παντού», συνδεθείτε εδώ.' : 'If you have “Access from anywhere”, sign in here.'}</p></div></div>
}
