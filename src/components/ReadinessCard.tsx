import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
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

type Answer = 'yes' | 'no'
const answerKey = (date: IsoDate) => `set-split.ready.${date}`

function savedAnswer(date: IsoDate): Answer | undefined {
  try {
    const v = localStorage.getItem(answerKey(date))
    return v === 'yes' || v === 'no' ? v : undefined
  } catch {
    return undefined
  }
}

/**
 * A low check-in, put as a question rather than a rule: ready for today? If not, what to do. The
 * advice follows the fatigue rules (SPEC §7.2) and the test protocol; grades as in the evidence library.
 */
function ReadyCheck({ date }: { date: IsoDate }) {
  const [answer, setAnswer] = useState(() => savedAnswer(date))
  const choose = (a: Answer | undefined) => {
    setAnswer(a)
    try {
      if (a) localStorage.setItem(answerKey(date), a)
      else localStorage.removeItem(answerKey(date))
    } catch {
      // Storage unavailable: the answer holds for this visit.
    }
  }

  return (
    <div className="ready-check">
      <h3 className="ready-check__title">Feeling Ready for Today?</h3>
      {answer === undefined && (
        <>
          <p className="muted">Your check-in came out low. One low morning is a note, not a rule: how do you feel?</p>
          <div className="ready-check__actions">
            <button className="button button--primary" onClick={() => choose('yes')}>
              Ready to Train
            </button>
            <button className="button" onClick={() => choose('no')}>
              Not Really
            </button>
          </div>
        </>
      )}
      {answer === 'yes' && (
        <p className="muted">
          Train as planned. If the warm-up feels flat, use the plan below.{' '}
          <button className="link-button" onClick={() => choose('no')}>
            What to Do Instead
          </button>
        </p>
      )}
      {answer === 'no' && (
        <>
          <ul className="ready-check__advice">
            <li>
              <b>Warm up, then decide.</b> Many low mornings lift once you&apos;re moving. <Grade g="C" />
            </li>
            <li>
              <b>If you go, cut volume and keep quality.</b> Drop accessories first, then about a third of the main-lift
              sets. Keep speed and technique work short and sharp, and stop the speed set if the stop rule trips. <Grade g="J" />
            </li>
            <li>
              <b>Test day: postpone.</b> A bad test is worse than a late one. <Grade g="C" />
            </li>
            <li>
              <b>Ill with a fever, chest symptoms or aching all over: rest.</b> <Grade g="C" />
            </li>
            <li>
              <b>If it keeps happening, stop pushing through.</b> Signals on most days of a week turn the status red and the
              deload comes forward; a check-in that stays low beyond that is worth raising with the coach. <Grade g="J" />
            </li>
          </ul>
          <button className="link-button" onClick={() => choose(undefined)}>
            Answer Again
          </button>
        </>
      )}
    </div>
  )
}

const GRADE_NAME = { C: 'Coaching consensus', J: 'Judgement' } as const

function Grade({ g }: { g: keyof typeof GRADE_NAME }) {
  return (
    <span className="ready-check__grade" title={GRADE_NAME[g]}>
      [{g}]
    </span>
  )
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
      {date === today && fatigue?.signals.some((s) => s.type === 'low_readiness') && <ReadyCheck date={date} />}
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
