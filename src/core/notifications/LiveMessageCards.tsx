import './liveMessages.css'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertOctagon, AlertTriangle, Bell, CheckCircle2, X } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { useLanguage } from '../i18n/LanguageContext'
import { useNotifications } from './NotificationContext'
import type { NotificationItem } from './notificationTypes'

// Live messages as cards at the bottom right (owner, 13/12/2026): they do not close on their own; «Open» goes to the
// record and marks it read, «Later» keeps it unread in the bell. Several stack (three at a time, the oldest first).
// Never while someone types in a form: they wait and come a little later.
const SHOWN = 3
const CHECK_MS = 3000
const typing = () => { const el = document.activeElement as HTMLElement | null; return Boolean(el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) }
const ICONS = { danger: AlertOctagon, warning: AlertTriangle, info: Bell, success: CheckCircle2 }
// Good news (an indicator back on target, a corrective action completed) is green; the database keeps it as «info».
const GOOD_NEWS = new Set(['indicator_recovered', 'capa_closed'])

function timeOf(value: string, en: boolean) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000))
  if (minutes < 1) return en ? 'now' : 'τώρα'
  if (minutes < 60) return en ? `${minutes} min ago` : `πριν ${minutes} λεπτά`
  return date.toLocaleString(en ? 'en-GB' : 'el-GR', { timeZone: 'Europe/Athens', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function LiveMessageCards({ hold }: { hold: boolean }) {
  const n = useNotifications()
  const navigate = useNavigate()
  const { language } = useLanguage()
  const en = language === 'en'
  const queue = n.liveQueue
  const [free, setFree] = useState(() => !typing())
  useEffect(() => { if (!queue.length) return undefined; const id = window.setInterval(() => setFree(!typing()), CHECK_MS); setFree(!typing()); return () => window.clearInterval(id) }, [queue.length])
  if (hold || !free || !queue.length) return null
  const shown = queue.slice(0, SHOWN), rest = queue.length - shown.length
  const later = (items: NotificationItem[]) => n.markLive(items.map(item => String(item.liveId)), 'popped')
  const open = (item: NotificationItem) => { n.markLive([String(item.liveId)], 'read'); if (item.to) navigate(item.to) }
  return <section className="live-messages" aria-label={en ? 'New messages' : 'Νέα μηνύματα'} aria-live="polite">
    {shown.map(item => {
      const tone = GOOD_NEWS.has(String(item.kind || '')) ? 'success' : item.tone === 'danger' || item.tone === 'warning' ? item.tone : 'info'
      const Icon = ICONS[tone as keyof typeof ICONS]
      return <article key={item.id} className={`live-message is-${tone}`}>
        <span className="live-message-icon"><Icon size={18} aria-hidden="true"/></span>
        <div className="live-message-text">
          <small>{en ? 'New message' : 'Νέο μήνυμα'} · {timeOf(String(item.createdAt || ''), en)}</small>
          <strong>{String(item.title || '')}</strong>
          {item.message && <span>{String(item.message)}</span>}
          <div className="live-message-actions">
            <Button onClick={() => open(item)}>{en ? 'Open' : 'Άνοιγμα'}</Button>
            <Button variant="secondary" onClick={() => later([item])}>{en ? 'Later' : 'Αργότερα'}</Button>
          </div>
        </div>
        <button type="button" className="live-message-close" aria-label={en ? 'Later' : 'Αργότερα'} title={en ? 'Later' : 'Αργότερα'} onClick={() => later([item])}><X size={15} aria-hidden="true"/></button>
      </article>
    })}
    {rest > 0 && <button type="button" className="live-messages-more" onClick={() => later(shown)}>{en ? `${rest} more · hide these` : `${rest} ακόμη · απόκρυψη αυτών`}</button>}
  </section>
}
