// Where a session's back link and Done button go: the calendar view it was opened from
// (Day, Week or Month), if that view shows the session's date, otherwise the session's day.
import { periodEnd, periodStart, type CalendarView } from './calendar'
import { appToday } from './clock'
import { daysBetween, dayShort, formatDayMonth, formatRange, isIsoDate, mondayOf, monthName, monthOf, type IsoDate } from './dates'

const KEY = 'set-split.calendarReturn'
const VIEWS: CalendarView[] = ['day', 'week', 'month']

export interface CalendarSpot {
  view: CalendarView
  date: IsoDate
}

/** Called by the calendar whenever its view or date changes. Kept per tab, for this visit only. */
export function rememberCalendar(spot: CalendarSpot): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(spot))
  } catch {
    // Storage unavailable (private mode): sessions fall back to their day.
  }
}

function remembered(): CalendarSpot | undefined {
  try {
    const spot = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<CalendarSpot> | null
    if (spot && VIEWS.includes(spot.view as CalendarView) && typeof spot.date === 'string' && isIsoDate(spot.date)) {
      return spot as CalendarSpot
    }
  } catch {
    // Unreadable: ignore.
  }
  return undefined
}

/** The view to return to from a session on `date`. */
export function returnSpot(date: IsoDate, from: CalendarSpot | undefined = remembered()): CalendarSpot {
  if (from && date >= periodStart(from.view, from.date) && date <= periodEnd(from.view, from.date)) return from
  return { view: 'day', date }
}

/** For the back link: where the view sits from today ("This Week", "Tomorrow"), or else its dates. */
export function spotLabel(spot: CalendarSpot, today: IsoDate = appToday()): string {
  if (spot.view === 'week') {
    const away = Math.round(daysBetween(mondayOf(today), periodStart('week', spot.date)) / 7)
    if (away === 0) return 'This Week'
    if (away === 1) return 'Next Week'
    if (away === -1) return 'Last Week'
    return formatRange(periodStart('week', spot.date), periodEnd('week', spot.date))
  }
  if (spot.view === 'month') {
    const month = monthOf(spot.date)
    if (month === monthOf(today)) return 'This Month'
    return monthName(month)
  }
  const away = daysBetween(today, spot.date)
  if (away === 0) return 'Today'
  if (away === 1) return 'Tomorrow'
  if (away === -1) return 'Yesterday'
  return `${dayShort(spot.date)} ${formatDayMonth(spot.date)}`
}
