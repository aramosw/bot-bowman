// Calendar dates are ISO strings (YYYY-MM-DD) in local time. Weeks start on Monday.

export type IsoDate = string

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Parses YYYY-MM-DD as a UTC date, so day arithmetic ignores DST changes. */
function toUtc(date: IsoDate): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function fromUtc(date: Date): IsoDate {
  return date.toISOString().slice(0, 10)
}

/** Today's date in the device's local timezone. */
export function today(now: Date = new Date()): IsoDate {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const d = toUtc(date)
  d.setUTCDate(d.getUTCDate() + days)
  return fromUtc(d)
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / MS_PER_DAY)
}

/** Day of week with Monday = 0 … Sunday = 6. */
export function weekdayIndex(date: IsoDate): number {
  return (toUtc(date).getUTCDay() + 6) % 7
}

export function mondayOf(date: IsoDate): IsoDate {
  return addDays(date, -weekdayIndex(date))
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function dayShort(date: IsoDate): string {
  return DAY_SHORT[weekdayIndex(date)]
}

/** "30 Nov" */
export function formatDayMonth(date: IsoDate): string {
  const d = toUtc(date)
  return `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`
}

/** "30 Nov – 6 Dec 2026" */
export function formatRange(start: IsoDate, end: IsoDate): string {
  return `${formatDayMonth(start)} – ${formatDayMonth(end)} ${toUtc(end).getUTCFullYear()}`
}
