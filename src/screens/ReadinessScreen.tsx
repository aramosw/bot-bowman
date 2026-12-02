import { useLiveQuery } from 'dexie-react-hooks'
import { TextInput } from '../components/inputs'
import { WaterHeader } from '../components/pool/Water'
import { ReadinessScores } from '../components/ReadinessScores'
import { db } from '../db/db'
import { readinessId, saveReadiness } from '../db/readiness'
import { useFatigue } from '../hooks/useFatigue'
import { appToday } from '../lib/clock'
import { dayLong, formatDayMonthLong } from '../lib/dates'
import { LEVEL_RULE } from '../lib/fatigue'
import { href, navigate } from '../routes'

const LEVEL_LABEL = { green: 'Green', amber: 'Amber', red: 'Red' } as const

/** S3: four taps and an optional note, saved as you go (RDY-1). Only today's check is editable. */
export function ReadinessScreen() {
  const date = appToday()
  const check = useLiveQuery(() => db.readiness.get(readinessId(date)), [date], null)
  // Today's fatigue, worked out again as each score is saved.
  const fatigue = useFatigue([date], date)?.today

  return (
    <>
      <WaterHeader
        back={{ href: href({ name: 'home' }), label: 'This Week' }}
        eyebrow={`${dayLong(date)} ${formatDayMonthLong(date)}`}
        title="Readiness Check"
        lede="Four taps, about ten seconds. 1 is worst, 5 is best."
      />
      {check === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <section className="readiness">
          <div className="card readiness__card">
            <ReadinessScores date={date} check={check} />
            <label className="field readiness__note">
              <span>
                Note <span className="muted">(optional)</span>
              </span>
              <TextInput label="Readiness note" value={check?.note} onChange={(note) => saveReadiness(date, { note })} />
            </label>
          </div>
          {fatigue && (
            <section className="card readiness__signal" aria-live="polite">
              <i className={`readiness__signal-dot readiness__signal-dot--${fatigue.level}`} aria-hidden="true" />
              <div>
                <b>Fatigue {LEVEL_LABEL[fatigue.level]}</b>
                <p>{LEVEL_RULE[fatigue.level](fatigue.types.length)}</p>
                {fatigue.signals.map((s, i) => (
                  <p key={`${s.type}-${i}`} className="muted">
                    {s.text}
                  </p>
                ))}
              </div>
            </section>
          )}
          <button className="button button--primary" onClick={() => navigate({ name: 'home' })}>
            Done
          </button>
        </section>
      )}
    </>
  )
}
