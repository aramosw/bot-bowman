import { useLiveQuery } from 'dexie-react-hooks'
import { TextInput } from '../components/inputs'
import { ReadinessScores } from '../components/ReadinessScores'
import { db } from '../db/db'
import { readinessId, saveReadiness } from '../db/readiness'
import { appToday } from '../lib/clock'
import { dayShort, formatDayMonth } from '../lib/dates'
import { href, navigate } from '../routes'
import { Icon } from '../components/Icon'

/** S3: four taps and an optional note, saved as you go (RDY-1). Only today's check is editable. */
export function ReadinessScreen() {
  const date = appToday()
  const check = useLiveQuery(() => db.readiness.get(readinessId(date)), [date], null)
  if (check === null) return <p className="muted">Loading…</p>

  return (
    <section className="readiness">
      <a className="back-link label" href={href({ name: 'home' })}>
        <Icon name="chevronLeft" size={16} />
        This week
      </a>
      <h1 className="screen-title">Readiness</h1>
      <p className="muted">
        {dayShort(date)} {formatDayMonth(date)} · 1 = worst, 5 = best
      </p>
      <ReadinessScores date={date} check={check} />
      <label className="field">
        <span>Note</span>
        <TextInput label="Readiness note" value={check?.note} onChange={(note) => saveReadiness(date, { note })} />
      </label>
      <div className="button-row">
        <button className="button button--primary" onClick={() => navigate({ name: 'home' })}>
          Done
        </button>
      </div>
    </section>
  )
}
