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

/** A real YYYY-MM-DD date (so 2026-02-30 is not). */
export function isIsoDate(value: string): value is IsoDate {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value
}

/** "2026-12" */
export type IsoMonth = string

export function isIsoMonth(value: string): value is IsoMonth {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

export function monthOf(date: IsoDate): IsoMonth {
  return date.slice(0, 7)
}

export function firstOfMonth(month: IsoMonth): IsoDate {
  return `${month}-01`
}

export function lastOfMonth(month: IsoMonth): IsoDate {
  const [y, m] = month.split('-').map(Number)
  return fromUtc(new Date(Date.UTC(y, m, 0)))
}

/** The first of the month `delta` months away. */
export function addMonths(month: IsoMonth, delta: number): IsoMonth {
  const [y, m] = month.split('-').map(Number)
  return monthOf(fromUtc(new Date(Date.UTC(y, m - 1 + delta, 1))))
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function dayShort(date: IsoDate): string {
  return DAY_SHORT[weekdayIndex(date)]
}

export function dayLong(date: IsoDate): string {
  return DAY_LONG[weekdayIndex(date)]
}

/** "9 December" */
export function formatDayMonthLong(date: IsoDate): string {
  const d = toUtc(date)
  return `${d.getUTCDate()} ${MONTH_LONG[d.getUTCMonth()]}`
}

/** "December" */
export function monthName(month: IsoMonth): string {
  return MONTH_LONG[Number(month.slice(5, 7)) - 1]
}

export function yearOf(date: IsoDate): number {
  return Number(date.slice(0, 4))
}

export function dayOfMonth(date: IsoDate): number {
  return Number(date.slice(8, 10))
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
