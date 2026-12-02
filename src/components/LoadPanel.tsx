import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addDays, dayShort, type IsoDate } from '../lib/dates'
import { testLoad, weeklyLoad } from '../lib/load'

interface Props {
  weekStart: IsoDate
  today: IsoDate
  isCurrentWeek: boolean
}

/** DASH-5: sRPE (RPE × min) this week vs last week, gym / swim (tests included), with a bar per day. */
export function LoadPanel({ weekStart, today, isCurrentWeek }: Props) {
  const sessions = useLiveQuery(async () => {
    const [from, to] = [addDays(weekStart, -7), addDays(weekStart, 6)]
    const [logged, tests] = await Promise.all([
      db.sessions.where('date').between(from, to, true, true).toArray(),
      db.testSessions.filter((t) => t.date >= from && t.date <= to).toArray(),
    ])
    return [...logged, ...testLoad(tests)]
  }, [weekStart])
  if (!sessions) return null
  const w = weeklyLoad(sessions, weekStart, today)
  const max = Math.max(1, ...w.days.map((d) => d.total))

  // Each kind against last week: to the same day while this week is on, else the whole week.
  const before = isCurrentWeek ? w.lastWeekToDate : w.lastWeek
  const kinds = [
    { key: 'gym', label: 'Gym', now: w.thisWeek.gym, last: before.gym },
    { key: 'swim', label: 'Swim', now: w.thisWeek.swim, last: before.swim },
  ] as const

  return (
    <section className="card panel load" aria-labelledby="load-heading">
      <div className="card__head">
        <h2 id="load-heading" className="card__title">
          {isCurrentWeek ? 'Load So Far' : 'Load'}
        </h2>
        <span className="muted load__unit">sRPE, against last week{isCurrentWeek ? ' to date' : ''}</span>
      </div>
      {kinds.map((k) => {
        const top = Math.max(1, k.now, k.last)
        return (
          <div key={k.key} className="load__kind">
            <div className="load__kind-head">
              <b>{k.label}</b>
              <span className="lines__value">
                {k.now.toLocaleString('en-GB')} <span className="muted">/ {k.last.toLocaleString('en-GB')}</span>
              </span>
            </div>
            <div className="load__track">
              <span className="load__last" style={{ width: `${(k.last / top) * 100}%` }} />
              <span className={`load__now load__now--${k.key}`} style={{ width: `${(k.now / top) * 100}%` }} />
            </div>
          </div>
        )
      })}
      <p className="muted load__total">
        {w.thisWeek.total.toLocaleString('en-GB')} this week · {w.lastWeek.total.toLocaleString('en-GB')} all last week
      </p>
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
    </section>
  )
}
