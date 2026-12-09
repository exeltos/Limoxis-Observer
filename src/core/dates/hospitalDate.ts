// Το νοσοκομείο μετρά τις ημέρες στην ώρα Ευρώπης/Αθήνας. Το
// `toISOString().slice(0, 10)` δίνει την ημέρα σε UTC: μετά τα μεσάνυχτα της
// Αθήνας (έως τις 02:00 ή 03:00) δείχνει ακόμη τη χθεσινή.
export const HOSPITAL_TIME_ZONE = 'Europe/Athens'

/** Ημέρα 'YYYY-MM-DD'. */
export type IsoDay = string
/** Μήνας 'YYYY-MM'. */
export type IsoMonth = string

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: HOSPITAL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

// 'YYYY-MM-DD' της στιγμής `value` στο ρολόι του νοσοκομείου ('' αν δεν είναι ημερομηνία).
export function hospitalDate(value: Date | string | number = new Date()): IsoDay {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? '' : DAY.format(date)
}

// Σήμερα, 'YYYY-MM-DD', στο ρολόι του νοσοκομείου.
export const hospitalToday = (): IsoDay => hospitalDate()

// Ο μήνας, 'YYYY-MM', στο ρολόι του νοσοκομείου.
export const hospitalMonth = (value: Date | string | number = new Date()): IsoMonth => hospitalDate(value).slice(0, 7)

const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: HOSPITAL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Η ημέρα και η ώρα στο ρολόι του νοσοκομείου. */
export interface HospitalClock {
  date: IsoDay
  /** 'HH:MM', 00:00–23:59. */
  time: string
  hour: number
}

function clockParts(value: Date | string | number): HospitalClock {
  const parts = CLOCK.formatToParts(value instanceof Date ? value : new Date(value))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? ''
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}`, hour: Number(part('hour')) % 24 }
}

// «Τώρα» στο ρολόι του νοσοκομείου: { date: 'YYYY-MM-DD', time: 'HH:MM' }.
export function hospitalNow(now: Date | string | number = new Date()): { date: IsoDay; time: string } {
  const { date, time } = clockParts(now)
  return { date, time }
}

// Η ώρα (0–23) της στιγμής `value` στο ρολόι του νοσοκομείου.
export const hospitalHour = (value: Date | string | number = new Date()): number => clockParts(value).hour

// Η ημέρα μιας ημερομηνίας ή χρονοσφραγίδας της βάσης. Η βάση δίνει τις
// χρονοσφραγίδες σε UTC (δείγμα στις 00:00 στην Ελλάδα διαβάζεται 21:00 ή 22:00
// της προηγούμενης), οπότε μια τιμή με ζώνη διαβάζεται στην ώρα του νοσοκομείου·
// μια σκέτη ημερομηνία 'YYYY-MM-DD' μένει ως έχει.
export function hospitalDay(value: unknown): IsoDay {
  const text = String(value || '')
  if (text.length <= 10 || !/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(text)) return text.slice(0, 10)
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return text.slice(0, 10)
  return hospitalDate(date)
}

// Ημέρες ημερολογίου από το `from` ως το `to` (προεπιλογή: σήμερα), στο ρολόι του
// νοσοκομείου, ανεξάρτητα από την ώρα: ίδια ημέρα = 0. null αν λείπει ή δεν ισχύει
// κάποια ημερομηνία. Η ηλικία και η διάρκεια νοσηλείας μετρούν με αυτήν.
export function hospitalDaysBetween(from: unknown, to: unknown = hospitalToday()): number | null {
  const utc = (value: unknown) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hospitalDay(value))
    return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : NaN
  }
  const days = (utc(to) - utc(from)) / 86400000
  return Number.isFinite(days) ? days : null
}

// Η στιγμή (ms) μιας ημερομηνίας 'YYYY-MM-DD' και ώρας 'HH:MM' όπως τις γράφει το
// νοσοκομείο (ρολόι Αθήνας, με τη θερινή ώρα)· null αν κάποια λείπει ή δεν ισχύει.
export function hospitalInstant(date: unknown, time: unknown): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || '')), t = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(time || ''))
  if (!d || !t) return null
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]))
  // Η διαφορά του ρολογιού της Αθήνας από το UTC εκείνη τη στιγμή (2 ή 3 ώρες).
  const offsetAt = (instant: number) => {
    const c = clockParts(instant)
    const [y, m, day] = c.date.split('-').map(Number), [h, min] = c.time.split(':').map(Number)
    return Date.UTC(y, m - 1, day, h, min) - instant
  }
  const guess = wall - offsetAt(wall)
  return wall - offsetAt(guess)
}
