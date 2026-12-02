import { READINESS_ITEMS, saveReadiness } from '../db/readiness'
import type { Readiness } from '../db/types'
import type { IsoDate } from '../lib/dates'

const SCORES = [1, 2, 3, 4, 5]

/** The four 1–5 readiness items for one day, saved on tap (RDY-1). Tapping the chosen score again clears it. */
export function ReadinessScores({ date, check }: { date: IsoDate; check?: Readiness }) {
  return (
    <>
      {READINESS_ITEMS.map((item) => {
        const value = check?.[item.key] || undefined
        return (
          <div key={item.key} className="readiness__item" role="group" aria-label={item.label}>
            <div className="card__head">
              <h2 className="card__title">{item.label}</h2>
              <span className="readiness__value">
                {value ?? '–'} <span>/ 5</span>
              </span>
            </div>
            <div className="score">
              {SCORES.map((n) => (
                <button
                  key={n}
                  className={`score__button${value === n ? ' score__button--on' : ''}${n <= 2 ? ' score__button--low' : ''}`}
                  aria-pressed={value === n}
                  aria-label={`${item.label} ${n} of 5`}
                  onClick={() => saveReadiness(date, { [item.key]: value === n ? 0 : n })}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="readiness__ends" aria-hidden="true">
              <span>{item.low}</span>
              <span>{item.high}</span>
            </div>
          </div>
        )
      })}
    </>
  )
}
