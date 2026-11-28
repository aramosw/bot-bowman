import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { isComplete, READINESS_ITEMS, readinessId } from '../db/readiness'
import type { IsoDate } from '../lib/dates'
import { SIGNAL_LABEL, type DayFatigue } from '../lib/fatigue'
import { href } from '../routes'

const LEVEL_LABEL = { green: 'green', amber: 'amber', red: 'red' } as const

interface Props {
  date: IsoDate
  today: IsoDate
  /** The day's fatigue status, for days up to today. */
  fatigue?: DayFatigue
}

/** Day view: the day's readiness (RDY-1, editable on the day) and its fatigue status with any signals. */
export function ReadinessCard({ date, today, fatigue }: Props) {
  const check = useLiveQuery(() => db.readiness.get(readinessId(date)), [date], null)
  if (check === null || date > today) return null
  const complete = isComplete(check)

  return (
    <section className="card day-status" aria-label="Readiness and fatigue">
      {complete ? (
        <>
          <div className="day-status__head">
            <h2 className="label">Readiness</h2>
            {date === today && (
              <a className="label label--ink" href={href({ name: 'readiness' })}>
                Edit
              </a>
            )}
          </div>
          <dl className="readiness-figures">
            {READINESS_ITEMS.map((i) => (
              <div key={i.key}>
                <dt className="muted">{i.label}</dt>
                <dd className="display num">{check![i.key]}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : date === today ? (
        <div className="day-status__prompt">
          <span className="day-status__title">Readiness check</span>
          <a className="button button--primary" href={href({ name: 'readiness' })}>
            Check in
          </a>
        </div>
      ) : (
        <p className="muted">No readiness check that day.</p>
      )}
      {fatigue && (
        <>
          <hr className="rule" />
          <div className="fatigue-line">
            <p>
              <span className={`level-dot level-dot--${fatigue.level}`} aria-hidden="true" />
              <strong>Fatigue {LEVEL_LABEL[fatigue.level]}</strong>
              <span className="muted">
                {' · '}
                {fatigue.signals.length === 0
                  ? 'no signals'
                  : `${fatigue.signals.length} signal${fatigue.signals.length === 1 ? '' : 's'}`}
              </span>
            </p>
            {fatigue.signals.length > 0 && (
              <ul className="plain-list fatigue-line__signals">
                {fatigue.signals.map((s, i) => (
                  <li key={`${s.type}-${i}`}>
                    <span className="label">{SIGNAL_LABEL[s.type]}</span> {s.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  )
}
