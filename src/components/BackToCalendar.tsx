import { returnSpot, spotLabel } from '../lib/calendarReturn'
import type { IsoDate } from '../lib/dates'
import { href } from '../routes'
import { Icon } from './Icon'

/** A session screen's back link: to the calendar view it was opened from, or its day. */
export function BackToCalendar({ date }: { date: IsoDate }) {
  const spot = returnSpot(date)
  return (
    <a className="back-link label" href={href({ name: 'calendar', ...spot })}>
      <Icon name="chevronLeft" size={16} />
      {spotLabel(spot)}
    </a>
  )
}
