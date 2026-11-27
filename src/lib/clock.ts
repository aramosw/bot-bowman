// The app's idea of "today". `?date=YYYY-MM-DD` in the URL previews the app as if it were that day.
import { today, type IsoDate } from './dates'

export function dateOverride(search: string = window.location.search): IsoDate | undefined {
  const value = new URLSearchParams(search).get('date')
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined
}

export function appToday(): IsoDate {
  return dateOverride() ?? today()
}
