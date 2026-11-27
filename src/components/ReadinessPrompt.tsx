import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { isComplete, READINESS_ITEMS, readinessId } from '../db/readiness'
import type { IsoDate } from '../lib/dates'
import { href } from '../routes'

/** Dashboard prompt while today's check is missing; a one-line summary once done. */
export function ReadinessPrompt({ date }: { date: IsoDate }) {
  const check = useLiveQuery(() => db.readiness.get(readinessId(date)), [date], null)
  if (check === null) return null

  if (!isComplete(check)) {
    return (
      <a className="banner readiness-prompt" href={href({ name: 'readiness' })}>
        <strong>Readiness check</strong> <span>· 10 s, tap to answer ›</span>
      </a>
    )
  }

  return (
    <a className="readiness-summary" href={href({ name: 'readiness' })}>
      Readiness {READINESS_ITEMS.map((i) => `${i.label.toLowerCase()} ${check![i.key]}`).join(' · ')}
    </a>
  )
}
