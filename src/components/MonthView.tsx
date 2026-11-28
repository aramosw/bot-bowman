import type { LoggedState, PlannedSession, SessionTemplate, WeekPlan } from '../db/types'
import type { DateRange } from '../lib/calendar'
import { dayLong, dayOfMonth, formatDayMonth, monthOf, type IsoDate, type IsoMonth } from '../lib/dates'
import { shownStatus } from '../lib/status'
import { href } from '../routes'

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

interface Props {
  month: IsoMonth
  today: IsoDate
  rows: IsoDate[][]
  weeks: WeekPlan[]
  range?: DateRange
  byDate: Record<IsoDate, PlannedSession[]>
  templates: Record<string, SessionTemplate>
  logged: Record<string, LoggedState>
}

/**
 * A month grid: week rows labelled with the block week, test and deload weeks tinted. Sessions are coloured
 * marks on the phone (solid = done, outline = planned) and named chips on the laptop. A day opens the Day view.
 */
export function MonthView({ month, today, rows, weeks, range, byDate, templates, logged }: Props) {
  return (
    <section className="month" aria-label="Month">
      <div className="month__dows label" aria-hidden="true">
        <span className="month__gutter-head" />
        {DOW.map((d) => (
          <span key={d}>
            <span className="month__dow-short">{d[0]}</span>
            <span className="month__dow-long">{d}</span>
          </span>
        ))}
      </div>
      {rows.map((days) => {
        const week = weeks.find((w) => w.startDate === days[0])
        return (
          <div key={days[0]} className={`month__row${week ? ` month__row--${week.type}` : ''}`}>
            {week ? (
              <a className="month__gutter" href={href({ name: 'calendar', view: 'week', date: week.startDate })}>
                <span className="label label--ink">Week {week.weekNo}</span>
                {week.type !== 'normal' && <span className={`tag tag--${week.type}`}>{week.type === 'test' ? 'Test' : 'Deload'}</span>}
              </a>
            ) : (
              <span className="month__gutter" />
            )}
            {days.map((date) => {
              const items = byDate[date] ?? []
              const inBlock = !!range && date >= range.start && date <= range.end
              const num = (
                <span className={`month__num${date === today ? ' is-today' : ''}${monthOf(date) === month ? '' : ' is-out'}`}>
                  {dayOfMonth(date)}
                </span>
              )
              const marks = (
                <span className="month__items">
                  {items.map((s) => {
                    const t = templates[s.templateId]
                    const status = shownStatus(s, logged[s.id])
                    return (
                      <span key={s.id} className={`month-item month-item--${t?.kind ?? 'gym'} month-item--${status}`}>
                        <span className={`dot dot--${t?.kind ?? 'gym'}`} />
                        <span className="month-item__name">{t?.name ?? 'Session'}</span>
                        <span className="month-item__slot">{s.slot.toUpperCase()}</span>
                      </span>
                    )
                  })}
                </span>
              )
              const label = `${dayLong(date)} ${formatDayMonth(date)}: ${
                items.length ? items.map((s) => `${templates[s.templateId]?.name ?? 'Session'}, ${shownStatus(s, logged[s.id])}`).join('; ') : 'rest'
              }`
              return inBlock ? (
                <a key={date} className="month__cell" href={href({ name: 'calendar', view: 'day', date })} aria-label={label}>
                  {num}
                  {marks}
                </a>
              ) : (
                <div key={date} className="month__cell month__cell--off" aria-hidden="true">
                  {num}
                </div>
              )
            })}
          </div>
        )
      })}
    </section>
  )
}
