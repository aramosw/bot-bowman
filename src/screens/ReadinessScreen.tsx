import { useLiveQuery } from 'dexie-react-hooks'
import { TextInput } from '../components/inputs'
import { db } from '../db/db'
import { READINESS_ITEMS, readinessId, saveReadiness } from '../db/readiness'
import { appToday } from '../lib/clock'
import { dayShort, formatDayMonth } from '../lib/dates'
import { href, navigate } from '../routes'

const SCORES = [1, 2, 3, 4, 5]

/** S3: four taps and an optional note, saved as you go (RDY-1). Only today's check is editable. */
export function ReadinessScreen() {
  const date = appToday()
  const check = useLiveQuery(() => db.readiness.get(readinessId(date)), [date], null)
  if (check === null) return <p className="muted">Loading…</p>

  return (
    <section className="readiness">
      <a className="link-button" href={href({ name: 'home' })}>
        ‹ Week
      </a>
      <h1 className="screen-title">Readiness</h1>
      <p className="muted">
        {dayShort(date)} {formatDayMonth(date)} · 1 = worst, 5 = best
      </p>
      {READINESS_ITEMS.map((item) => (
        <div key={item.key} className="readiness__item">
          <div className="readiness__label">
            <strong>{item.label}</strong>
            <span className="muted">
              1 {item.low} · 5 {item.high}
            </span>
          </div>
          <div className="score" role="group" aria-label={item.label}>
            {SCORES.map((n) => (
              <button
                key={n}
                className={`score__button${check?.[item.key] === n ? ' score__button--on' : ''}`}
                aria-pressed={check?.[item.key] === n}
                aria-label={`${item.label} ${n}`}
                onClick={() => saveReadiness(date, { [item.key]: n })}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ))}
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
