// «Ενημερώσεις & ανακοινώσεις» of the home (owner 11/12/2026): the card lists the same notifications its line counts.
// The line counts the bell's unread notifications (announcements, laboratory positives, expiries, committee approvals,
// the role's tasks…); the list shows exactly those, the newest first as the bell has them. With nothing unread it shows
// the latest announcements, already read, and no count. A notification without a title cannot be shown: it is not counted.
import type { NotificationItem } from '../../core/notifications/notificationTypes'

export interface HomeUpdate { id: string, type: string, title: string, message: string, createdBy?: string, priority?: string, unread: boolean, to?: string, needsAnswer: boolean }

const shown = (item: NotificationItem) => Boolean(String(item?.title || '').trim())
// A committee membership and an announcement that asks for acknowledgement are answered in the notification center.
const needsAnswer = (item: NotificationItem) => item.type === 'committee_membership' || item.type === 'committee_minutes_approval' || (item.type === 'announcement' && Boolean(item.requiresAck) && !item.acknowledged)
const toUpdate = (item: NotificationItem, unread: boolean): HomeUpdate => ({ id: String(item.id), type: String(item.type || 'task'), title: String(item.title || ''), message: String(item.message || ''), createdBy: item.createdBy ? String(item.createdBy) : undefined, priority: item.priority ? String(item.priority) : undefined, unread, to: item.to ? String(item.to) : undefined, needsAnswer: unread && needsAnswer(item) })

export function homeUpdates(unreadItems: readonly NotificationItem[], announcements: readonly NotificationItem[], readLimit = 4): { unread: number, items: HomeUpdate[] } {
  const unread = unreadItems.filter(shown).map(item => toUpdate(item, true))
  if (unread.length) return { unread: unread.length, items: unread }
  return { unread: 0, items: announcements.filter(shown).slice(0, readLimit).map(item => toUpdate({ ...item, type: 'announcement' }, false)) }
}
