import './notificationShell.css'
import './notificationCenter.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, ChevronRight } from 'lucide-react'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { Button } from '../../design-system/Button'
import { useLanguage } from '../i18n/LanguageContext'
import { readSessionJson, writeSessionJson } from '../storage/browserStorage'
import { useNotifications } from './NotificationContext'
import type { NotificationItem } from './notificationTypes'

// A new notification of the bell as a message (owner 02/12/2026): once each, never while someone types in a form.
// «Θα το δω αργότερα» (and ×) keeps it unread in the bell and shows it again at the next sign-in (the morning briefing);
// «Ολοκληρώθηκε» marks it read. What was already there at sign-in is the briefing's, not repeated here. Several
// together are one message with a list.
const BASELINE_DELAY_MS = 4000
const CHECK_MS = 3000
// Live messages have their own cards (LiveMessageCards).
// What needs an answer (a membership, minutes to approve, an announcement to confirm) is answered in the bell.
const needsAnswer = (item: NotificationItem) => ['committee_membership', 'committee_minutes_approval'].includes(item.type) || (item.type === 'announcement' && item.requiresAck && !item.acknowledged)
const typing = () => { const el = document.activeElement as HTMLElement | null; return Boolean(el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) }

export function NotificationPopup({ userKey, hold }: { userKey: string, hold: boolean }) {
  const n = useNotifications()
  const navigate = useNavigate()
  const { language } = useLanguage()
  const en = language === 'en'
  const storeKey = `limoxis.popup.seen.${userKey}`
  const [seen, setSeen] = useState<string[] | null>(() => readSessionJson(storeKey, null))
  const [ready, setReady] = useState(false)
  const unread = useRef(n.unreadItems)
  unread.current = n.unreadItems
  // The first notifications of the session belong to the briefing: they become the baseline.
  useEffect(() => {
    const id = window.setTimeout(() => {
      setSeen(current => { if (current) return current; const base = unread.current.map(item => String(item.id)); writeSessionJson(storeKey, base); return base })
      setReady(true)
    }, BASELINE_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [storeKey])
  // The day's counters («Έλεγχοι για σήμερα», «Εκπρόθεσμοι έλεγχοι») are not news: the briefing and the bell show them.
  const counters = useMemo(() => new Set((n.operational || []).map(item => String(item.id))), [n.operational])
  const fresh = useMemo(() => (ready && seen ? n.unreadItems.filter(item => !seen.includes(String(item.id)) && !counters.has(String(item.id)) && item.type !== 'operational' && item.type !== 'lab_proposal' && item.type !== 'live' && !n.liveEntityIds?.has(String(item.id))) : []), [ready, seen, n.unreadItems, counters, n.liveEntityIds])
  // Not while typing: look again a little later.
  const [free, setFree] = useState(() => !typing())
  useEffect(() => { if (!fresh.length) return undefined; const id = window.setInterval(() => setFree(!typing()), CHECK_MS); setFree(!typing()); return () => window.clearInterval(id) }, [fresh.length])
  const remember = (items: NotificationItem[]) => setSeen(current => { const next = [...new Set([...(current || []), ...items.map(item => String(item.id))])]; writeSessionJson(storeKey, next); return next })
  if (hold || !free || !fresh.length) return null
  const later = () => remember(fresh)
  const done = () => { for (const item of fresh) if (!needsAnswer(item)) n.markRead(item.id); remember(fresh) }
  const open = (item: NotificationItem) => { if (!needsAnswer(item)) n.markRead(item.id); remember(fresh); if (item.to) navigate(item.to) }
  const single = fresh.length === 1
  return <ObserverDialog width="compact" className="login-briefing-dialog notification-popup" eyebrow={en ? 'New notification' : 'Νέα ειδοποίηση'} title={single ? String(fresh[0].title || '') : (en ? `${fresh.length} new notifications` : `${fresh.length} νέες ειδοποιήσεις`)} onClose={later}
    footer={<DialogActions><Button variant="secondary" onClick={later}>{en ? 'Remind me later' : 'Θα το δω αργότερα'}</Button><Button onClick={done}>{en ? 'Done' : 'Ολοκληρώθηκε'}</Button></DialogActions>}>
    <div className="notification-popup-list">
      {fresh.map(item => <button key={item.id} type="button" className="briefing-navigation-row" onClick={() => open(item)}>
        <span><strong>{item.title}</strong>{(item.message || item.description) && <small>{String(item.message || item.description)}</small>}</span>{item.count ? <b>{item.count}</b> : null}<ChevronRight size={15} aria-hidden="true" />
      </button>)}
    </div>
    <p className="notification-popup-hint"><Bell size={13} aria-hidden="true" />{en ? 'They stay in the bell until you mark them done.' : 'Μένουν στο καμπανάκι μέχρι να τις ολοκληρώσετε.'}</p>
  </ObserverDialog>
}
