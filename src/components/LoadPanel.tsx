import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addDays, dayShort, type IsoDate } from '../lib/dates'
import { weeklyLoad } from '../lib/load'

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

  return (
    <section className="card panel load" aria-labelledby="load-heading">
      <h2 id="load-heading" className="label">
        Load · sRPE
      </h2>
      <p className="panel__figure-row">
        <span className="display num panel__figure">{w.thisWeek.total}</span>
        <span className="muted">{isCurrentWeek ? 'this week so far' : 'this week'}</span>
      </p>
      <dl className="load__stats">
        <div>
          <dt className="label">Gym</dt>
          <dd className="num">{w.thisWeek.gym}</dd>
        </div>
        <div>
          <dt className="label">Swim</dt>
          <dd className="num">{w.thisWeek.swim}</dd>
        </div>
        {isCurrentWeek && (
          <div>
            <dt className="label">Last week to date</dt>
            <dd className="num">{w.lastWeekToDate.total}</dd>
          </div>
        )}
        <div>
          <dt className="label">All last week</dt>
          <dd className="num">{w.lastWeek.total}</dd>
        </div>
      </dl>
      <div className="load__bars" role="img" aria-label="Daily sRPE this week, gym and swim">
        {w.days.map((d) => (
          <div
            key={d.date}
            className={`load__day${d.date > today ? ' load__day--future' : ''}${d.date === today ? ' load__day--today' : ''}`}
            title={`${dayShort(d.date)}: gym ${d.gym}, swim ${d.swim}`}
          >
            <div className="load__stack">
              <span className="load__bar load__bar--swim" style={{ height: `${(d.swim / max) * 100}%` }} />
              <span className="load__bar load__bar--gym" style={{ height: `${(d.gym / max) * 100}%` }} />
            </div>
            <span className="load__label">{dayShort(d.date).slice(0, 1)}</span>
          </div>
        ))}
      </div>
      <p className="muted load__legend">
        <span className="load__key load__key--gym" /> Gym <span className="load__key load__key--swim" /> Swim · sRPE = session RPE × minutes.
        Tests have no RPE, so they aren&apos;t counted.
      </p>
    </section>
  )
}
