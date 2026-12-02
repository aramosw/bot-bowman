import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { isComplete, READINESS_ITEMS, readinessId } from '../db/readiness'
import type { Readiness } from '../db/types'
import type { IsoDate } from '../lib/dates'
import { href } from '../routes'

/** Week view: a check-in card while today's check is missing; the four scores once done. */
export function ReadinessPrompt({ date }: { date: IsoDate }) {
  const check = useLiveQuery(() => db.readiness.get(readinessId(date)), [date], null)
  if (check === null) return null

  if (!isComplete(check)) {
    return (
      <section className="card readiness-prompt">
        <div className="readiness-prompt__text">
          <h2 className="card__title">Morning Check-In</h2>
          <p className="muted">Sleep, soreness, stress and motivation. Ten seconds.</p>
        </div>
        <a className="button button--primary" href={href({ name: 'readiness' })}>
          Check In
        </a>
      </section>
    )
  }

  return (
    <a className="card readiness-summary" href={href({ name: 'readiness' })}>
      <h2 className="card__title">Today’s Check-In</h2>
      <ReadinessScoreTiles check={check!} />
    </a>
  )
}

/** The four scores, a tinted tile each: "2 / 5" over its name. */
export function ReadinessScoreTiles({ check }: { check: Readiness }) {
  return (
    <dl className="score-tiles">
      {READINESS_ITEMS.map((i) => (
        <div key={i.key}>
          <dt>{i.label}</dt>
          <dd>
            {check[i.key]}
            <span> / 5</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
