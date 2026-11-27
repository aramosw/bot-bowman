import { READINESS_ITEMS, saveReadiness } from '../db/readiness'
import type { Readiness } from '../db/types'
import type { IsoDate } from '../lib/dates'

const SCORES = [1, 2, 3, 4, 5]

/** The four 1–5 readiness items for one day, saved on tap (RDY-1). Tapping the chosen score again clears it. */
export function ReadinessScores({ date, check }: { date: IsoDate; check?: Readiness }) {
  return (
    <>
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
                onClick={() => saveReadiness(date, { [item.key]: check?.[item.key] === n ? 0 : n })}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}
