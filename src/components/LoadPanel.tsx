import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addDays, dayShort, type IsoDate } from '../lib/dates'
import { weeklyLoad, type LoadTotals } from '../lib/load'

interface Props {
  weekStart: IsoDate
  today: IsoDate
  isCurrentWeek: boolean
}

/** DASH-5: sRPE (RPE × min) this week vs last week, gym / swim, with a bar per day. */
export function LoadPanel({ weekStart, today, isCurrentWeek }: Props) {
  const sessions = useLiveQuery(
    () => db.sessions.where('date').between(addDays(weekStart, -7), addDays(weekStart, 6), true, true).toArray(),
    [weekStart],
  )
  if (!sessions) return null
  const w = weeklyLoad(sessions, weekStart, today)
  const max = Math.max(1, ...w.days.map((d) => d.total))
  const rows: Array<[string, LoadTotals]> = [
    [isCurrentWeek ? 'This week so far' : 'This week', w.thisWeek],
    ...(isCurrentWeek ? [['Last week to the same day', w.lastWeekToDate] as [string, LoadTotals]] : []),
    ['Last week', w.lastWeek],
  ]

  return (
    <section className="panel load" aria-labelledby="load-heading">
      <h2 id="load-heading" className="section-title">
        Load
      </h2>
      <div className="card load__card">
        <table className="load__table">
          <thead>
            <tr>
              <th scope="col">sRPE</th>
              <th scope="col">Gym</th>
              <th scope="col">Swim</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, t]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{t.gym}</td>
                <td>{t.swim}</td>
                <td>
                  <strong>{t.total}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="load__bars" role="img" aria-label="Daily sRPE this week, gym and swim">
          {w.days.map((d) => (
            <div key={d.date} className={`load__day${d.date > today ? ' load__day--future' : ''}`} title={`${dayShort(d.date)}: gym ${d.gym}, swim ${d.swim}`}>
              <div className="load__stack">
                <span className="load__bar load__bar--swim" style={{ height: `${(d.swim / max) * 100}%` }} />
                <span className="load__bar load__bar--gym" style={{ height: `${(d.gym / max) * 100}%` }} />
              </div>
              <span className="load__label">{dayShort(d.date).slice(0, 2)}</span>
            </div>
          ))}
        </div>
        <p className="muted load__legend">
          <span className="load__key load__key--gym" /> Gym <span className="load__key load__key--swim" /> Swim · sRPE = session RPE × minutes. Tests
          have no RPE, so they aren&apos;t counted.
        </p>
      </div>
    </section>
  )
}
