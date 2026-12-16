import { readSessionValue, removeSessionValue, writeSessionValue } from '../storage/browserStorage'

// The record the user opened last (owner, 16/12/2026): every record page (EntityRecordShell) remembers its address,
// whether it was opened from a list or just created; back in the list, the row that leads to that address is
// marked (registry-row-returned), so the user sees where they were and which one they just added.
const KEY = 'limoxis.lastRecordPath'
const normal = (path: string | null | undefined) => { const text = String(path || '').split(/[?#]/)[0].replace(/\/+$/, ''); try { return decodeURIComponent(text) } catch { return text } }

export function rememberRecordPath(path: string | null | undefined) { const value = normal(path); if (value) writeSessionValue(KEY, value) }
export const lastRecordPath = () => normal(readSessionValue(KEY, '') || '')
// True when the row's record address is the one opened last.
export const isLastRecord = (path: string | null | undefined) => { const value = normal(path); return Boolean(value) && value === lastRecordPath() }
// The class a list row adds when it is the record opened last ('' otherwise).
export const lastRecordClass = (path: string | null | undefined) => isLastRecord(path) ? 'registry-row-returned' : ''
// The address's parts: a list row whose id is one of them is the record opened last (/training/<id>, /patients/<id>/journey).
export const lastRecordParts = (): Set<string> => new Set(lastRecordPath().split('/').slice(2).filter(Boolean))
// A record page that opens forgets the rows the lists had kept as «opened last» (limoxis.registry.<list>.selected):
// the newest record, kept by its address, is the only one marked.
export function forgetSelectedRows() {
  try {
    const keys: string[] = []
    for (let index = 0; index < window.sessionStorage.length; index += 1) { const key = window.sessionStorage.key(index); if (key?.startsWith('limoxis.registry.') && key.endsWith('.selected')) keys.push(key) }
    keys.forEach(key => removeSessionValue(key))
  } catch { /* nothing was kept */ }
}
