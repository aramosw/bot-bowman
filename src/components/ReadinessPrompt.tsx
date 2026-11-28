import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { isComplete, READINESS_ITEMS, readinessId } from '../db/readiness'
import type { IsoDate } from '../lib/dates'
import { href } from '../routes'

/** Week view: a Check in card while today's check is missing; a one-line summary once done. */
export function ReadinessPrompt({ date }: { date: IsoDate }) {
  const check = useLiveQuery(() => db.readiness.get(readinessId(date)), [date], null)
  if (check === null) return null

  if (!isComplete(check)) {
    return (
      <a className="card readiness-prompt" href={href({ name: 'readiness' })}>
        <span className="day-status__title">Readiness check</span>
        <span className="button button--primary">Check in</span>
      </a>
    )
  }

  return (
    <a className="readiness-summary label" href={href({ name: 'readiness' })}>
      Readiness · {READINESS_ITEMS.map((i) => `${i.label} ${check![i.key]}`).join(' · ')}
    </a>
  )
}
