import { useEffect, useState } from 'react'
import { discardSession, finishSession, reopenSession, updateSessionDetails, type SessionKey } from '../db/logging'
import type { Session } from '../db/types'
import { confirmAction } from '../lib/confirm'
import { srpe } from '../lib/status'
import { href } from '../routes'
import { NumberInput, RpeKeys, TextInput } from './inputs'

/** Longer than this since the first entry means it was logged later: don't guess the duration. */
const MAX_GUESS_MIN = 180

interface Props {
  sessionKey: SessionKey
  session?: Session
  onDone: () => void
  /** Guess the duration from the first entry (off for sessions logged afterwards, like swims). */
  guessDuration?: boolean
  /** One-tap durations (min). */
  durationChips?: number[]
}

/** Session RPE + duration → sRPE (GYM-8), then finish. */
export function FinishPanel({ sessionKey, session, onDone, guessDuration = true, durationChips }: Props) {
  const finished = session?.finishedAt !== undefined
  const now = useNow(30_000)
  const elapsed = session ? Math.round((now - session.startedAt) / 60000) : undefined
  const guess =
    guessDuration && elapsed !== undefined && elapsed > 0 && elapsed <= MAX_GUESS_MIN ? elapsed : undefined

  const [rpe, setRpe] = useState(session?.sessionRpe)
  const [duration, setDuration] = useState(session?.durationMin)
  const [notes, setNotes] = useState(session?.notes)

  function update(values: { sessionRpe?: number; durationMin?: number; notes?: string }) {
    if (finished) updateSessionDetails(sessionKey, { sessionRpe: rpe, durationMin: duration, notes, ...values })
  }

  async function finish() {
    await finishSession(sessionKey, { sessionRpe: rpe, durationMin: duration ?? guess, notes })
    onDone()
  }

  /** Deletes everything logged; a planned session goes back to planned, an unplanned one leaves the calendar. */
  async function discard() {
    if (!session) return
    const message = session.plannedSessionId
      ? 'Discard this log? Everything entered for this session is deleted, and it goes back to planned. This can’t be undone.'
      : 'Discard this session? Everything entered is deleted and it leaves the calendar. This can’t be undone.'
    if (!(await confirmAction(message, { confirmLabel: 'Discard', danger: true }))) return
    await discardSession(session.id)
    onDone()
  }

  const load = srpe(rpe, duration ?? (finished ? undefined : guess))

  return (
    <section className="card finish" aria-labelledby="finish-heading">
      <div className="card__head">
        <h2 id="finish-heading" className="card__title">
          {finished ? 'Session Finished' : 'Finish'}
        </h2>
        {finished && <span className="chip chip--ok">Saved</span>}
      </div>
      <div className="field">
        <span>Session RPE</span>
        <RpeKeys
          label="Session RPE"
          value={rpe}
          onPick={(n) => {
            const next = rpe === n ? undefined : n
            setRpe(next)
            update({ sessionRpe: next })
          }}
        />
      </div>
      <div className="finish__row">
        <label className="field">
          <span>Duration (min)</span>
          <NumberInput
            label="Duration in minutes"
            placeholder={guess !== undefined && !finished ? String(guess) : 'min'}
            value={duration}
            onChange={(v) => {
              setDuration(v)
              update({ durationMin: v })
            }}
          />
        </label>
        <p className="finish__load">
          <span className="finish__load-value">{load ?? '–'}</span>
          <span>sRPE</span>
        </p>
      </div>
      {durationChips && (
        <div className="chips" role="group" aria-label="Duration presets">
          {durationChips.map((min) => (
            <button
              key={min}
              className={`rpe__button${duration === min ? ' rpe__button--on' : ''}`}
              aria-pressed={duration === min}
              onClick={() => {
                const next = duration === min ? undefined : min
                setDuration(next)
                update({ durationMin: next })
              }}
            >
              {min} min
            </button>
          ))}
        </div>
      )}
      <label className="field">
        <span>Notes</span>
        <TextInput
          label="Session notes"
          multiline
          value={notes}
          onChange={(v) => {
            setNotes(v)
            update({ notes: v })
          }}
        />
      </label>
      <div className="finish__actions">
        {finished ? (
          <button className="button button--primary" onClick={onDone}>
            Done
          </button>
        ) : (
          <button className="button button--primary" onClick={finish}>
            Finish Session
          </button>
        )}
        <a className="button" href={href({ name: 'niggles' })}>
          Flag a Niggle
        </a>
        {finished && session && (
          <a className="button" href={href({ name: 'debrief', sessionId: session.id })}>
            Debrief With Coach
          </a>
        )}
        {/* Undo Finish: back to not done, with everything logged kept. */}
        {finished && session && (
          <button className="button button--quiet" onClick={() => reopenSession(session.id)}>
            Reopen Session
          </button>
        )}
        {session && (
          <button className="button button--quiet" onClick={discard}>
            Discard Log
          </button>
        )}
      </div>
    </section>
  )
}

/** The current time, refreshed every `intervalMs`. */
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
