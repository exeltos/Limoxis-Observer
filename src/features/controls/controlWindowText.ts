// The words of a held-back entry (a daily check with set times, outside the window of its time): the button,
// its hint and the «Closed» screen. Who to ask is the infection control team (owner, 11/12/2026), not the
// administrator. Times and days are read in Athens time.
import { zonedParts } from './controlDueRules'
import type { RecordWindow } from './controlScheduling'

type Instant = Date | string | number

export const clockText = (at: Instant | null | undefined) => {
  if (!at) return ''
  const p = zonedParts(at)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}

// «σήμερα», «αύριο» or the date (11/12), in Athens time.
export function dayText(at: Instant, now: Instant = new Date(), language = 'el') {
  const a = zonedParts(at), n = zonedParts(now)
  const days = Math.round((Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(n.year, n.month - 1, n.day)) / 86400000)
  if (days === 0) return language === 'en' ? 'today' : 'σήμερα'
  if (days === 1) return language === 'en' ? 'tomorrow' : 'αύριο'
  return `${String(a.day).padStart(2, '0')}/${String(a.month).padStart(2, '0')}`
}

// «Επόμενη: αύριο 08:00–10:00».
export function nextWindowText(next: { opens: Date, closes: Date } | null | undefined, now: Instant = new Date(), language = 'el') {
  if (!next) return ''
  return `${language === 'en' ? 'Next' : 'Επόμενη'}: ${dayText(next.opens, now, language)} ${clockText(next.opens)}–${clockText(next.closes)}`
}

export const contactText = (language = 'el') => (language === 'en' ? 'For an entry outside its time, contact the infection control team.' : 'Για καταχώριση εκτός ώρας, επικοινωνήστε με την ομάδα Ελέγχου Λοιμώξεων.')

// The button of a held-back entry: «Από 08:00» or «Έκλεισε».
export const heldText = (win: RecordWindow, language = 'el') => (win.state === 'before' ? (language === 'en' ? `From ${clockText(win.opens)}` : `Από ${clockText(win.opens)}`) : (language === 'en' ? 'Closed' : 'Έκλεισε'))

// Its hint: when the entry opens, or that the time passed and when the next window is.
export function heldHint(win: RecordWindow, language = 'el', next: { opens: Date, closes: Date } | null = null, now: Instant = new Date()) {
  const en = language === 'en'
  if (win.state === 'before') return en ? `The entry opens at ${clockText(win.opens)} (1 hour before its time). ${contactText(language)}` : `Η καταχώριση ανοίγει στις ${clockText(win.opens)} (1 ώρα πριν την ώρα του ελέγχου). ${contactText(language)}`
  const nextText = nextWindowText(next, now, language)
  return `${en ? 'The time of this check has passed.' : 'Η ώρα του ελέγχου πέρασε.'}${nextText ? ` ${nextText}.` : ''} ${contactText(language)}`
}
