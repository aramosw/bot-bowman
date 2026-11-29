// Where a session's back link and Done button go: the calendar view it was opened from
// (Day, Week or Month), if that view shows the session's date, otherwise the session's day.
import { periodEnd, periodStart, type CalendarView } from './calendar'
import { dayShort, formatDayMonth, formatRange, isIsoDate, monthName, monthOf, type IsoDate } from './dates'

const KEY = 'bot-bowman.calendarReturn'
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

/** "Mon 30 Nov", "30 Nov – 6 Dec" or "December", for the back link. */
export function spotLabel(spot: CalendarSpot): string {
  if (spot.view === 'week') return formatRange(periodStart('week', spot.date), periodEnd('week', spot.date))
  if (spot.view === 'month') return monthName(monthOf(spot.date))
  return `${dayShort(spot.date)} ${formatDayMonth(spot.date)}`
}
