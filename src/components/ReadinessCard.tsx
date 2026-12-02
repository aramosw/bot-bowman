import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { isComplete, readinessId } from '../db/readiness'
import type { IsoDate } from '../lib/dates'
import { SIGNAL_LABEL, type DayFatigue } from '../lib/fatigue'
import { href } from '../routes'
import { ReadinessScoreTiles } from './ReadinessPrompt'

const LEVEL_LABEL = { green: 'Green', amber: 'Amber', red: 'Red' } as const
const LEVEL_CHIP = { green: 'ok', amber: 'warn', red: 'bad' } as const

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
          <div className="card__head">
            <h2 className="card__title">Check-In</h2>
            {fatigue ? (
              <span className={`chip chip--${LEVEL_CHIP[fatigue.level]}`}>Fatigue {LEVEL_LABEL[fatigue.level]}</span>
            ) : (
              date === today && (
                <a className="link-button" href={href({ name: 'readiness' })}>
                  Edit
                </a>
              )
            )}
          </div>
          <ReadinessScoreTiles check={check!} />
        </>
      ) : date === today ? (
        <div className="readiness-prompt">
          <div className="readiness-prompt__text">
            <h2 className="card__title">Morning Check-In</h2>
            <p className="muted">Sleep, soreness, stress and motivation. Ten seconds.</p>
          </div>
          <a className="button button--primary" href={href({ name: 'readiness' })}>
            Check In
          </a>
        </div>
      ) : (
        <p className="muted">No check-in that day.</p>
      )}
      {fatigue && (
        <div className="fatigue-line">
          {!complete && (
            <p>
              <span className={`chip chip--${LEVEL_CHIP[fatigue.level]}`}>Fatigue {LEVEL_LABEL[fatigue.level]}</span>
            </p>
          )}
          {fatigue.signals.length === 0 ? (
            <p className="muted">No fatigue signals.</p>
          ) : (
            <ul className="lines fatigue__signals">
              {fatigue.signals.map((s, i) => (
                <li key={`${s.type}-${i}`}>
                  <span>
                    <b>{SIGNAL_LABEL[s.type]}</b> {s.text}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {complete && date === today && (
            <a className="link-button" href={href({ name: 'readiness' })}>
              Edit Check-In
            </a>
          )}
        </div>
      )}
    </section>
  )
}
