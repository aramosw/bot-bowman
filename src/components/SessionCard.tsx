import { useState } from 'react'
import { removePlanned, setPlannedSkipped } from '../db/logging'
import { confirmAction } from '../lib/confirm'
import type { LoggedState, PlannedSession, SessionKind, SessionTemplate } from '../db/types'
import { shownStatus } from '../lib/status'
import { href } from '../routes'
import { Icon } from './Icon'
import { useSlotTimes } from '../hooks/useSlotTimes'
import { KIND_LABEL } from './kinds'
import { MovePanel } from './MovePanel'
import { StatusMark } from './StatusMark'

const PLACEHOLDER: Record<SessionKind, string> = {
  gym: 'Exercises not set yet. Fill the template in Plan.',
  swim: 'Sets not set yet. Fill the template in Plan.',
  test: 'Protocol in the training plan',
  mobility: 'Routine not set yet',
}

const LATER = 'Mobility logging comes later'

interface Props {
  session: PlannedSession
  template?: SessionTemplate
  /** Key prescriptions, e.g. "Back squat 4 × 4–6 @ RIR 2" or "Speed: 6 × 15 m breast". */
  lines?: string[]
  /** Carry-forward notes from last time, "Exercise: note". */
  notes?: string[]
  /** The logged session (or test results), once started. */
  logged?: LoggedState
}

/** "Speed: 6 × 15 m breast" → a label and a value; other lines stay whole. */
function splitLine(line: string): [string | undefined, string] {
  const m = /^([A-Z][\w -]{0,14}): (.+)$/.exec(line)
  return m ? [m[1], m[2]] : [undefined, line]
}

export function SessionCard({ session, template, lines = [], notes = [], logged }: Props) {
  const slots = useSlotTimes()
  const kind = template?.kind ?? 'gym'
  const status = shownStatus(session, logged)
  const [refused, setRefused] = useState(false)
  const name = template?.name ?? 'this session'

  async function removeFromWeek() {
    const ok = await confirmAction(`Remove ${name} from this week? Only this day changes; the block's layout stays as it is.`, {
      confirmLabel: 'Remove',
      danger: true,
    })
    if (ok) setRefused(!(await removePlanned(session.id)))
  }
  const logLabel = logged
    ? status === 'in-progress'
      ? 'Resume'
      : kind === 'test'
        ? 'View Results'
        : 'View Log'
    : kind === 'test'
      ? 'Enter Results'
      : 'Log Session'

  return (
    <article className={`session-card session-card--${kind}`}>
      <div className="session-card__top">
        <span className="kind">
          <i className={`kind__dot kind__dot--${kind}`} aria-hidden="true" />
          {KIND_LABEL[kind]} · {slots.time(session.date, session.slot)}
        </span>
        <StatusMark status={status} />
      </div>
      <h3 className="session-card__name">{template?.name ?? 'Unknown Session'}</h3>
      {lines.length === 0 ? (
        <p className="muted session-card__empty">{PLACEHOLDER[kind]}</p>
      ) : (
        <ul className="lines">
          {lines.map((l, i) => {
            const [key, value] = splitLine(l)
            return key ? (
              <li key={i}>
                <b>{key}</b>
                <span className="lines__value">{value}</span>
              </li>
            ) : (
              <li key={i}>{value}</li>
            )
          })}
        </ul>
      )}
      {notes.map((n, i) => (
        <p key={i} className="carry-note">
          <b>From Last Time · </b>
          {n}
        </p>
      ))}
      {logged?.srpe !== undefined && (
        <p className="session-card__stat">
          <span className="display num">{logged.srpe}</span>
          <span className="label">sRPE</span>
        </p>
      )}
      {kind !== 'mobility' && <MovePanel planned={session} />}
      {kind !== 'mobility' ? (
        <div className="session-card__actions">
          <a
            className={`button${logged ? '' : ' button--primary'} session-card__log`}
            href={href({ name: 'log', plannedSessionId: session.id })}
          >
            {logLabel}
            <Icon name="arrowRight" size={16} />
          </a>
          {!logged && session.status === 'planned' && (
            <button className="button" onClick={() => setPlannedSkipped(session.id, true)}>
              Skip
            </button>
          )}
          {session.status === 'skipped' && (
            <button className="button" onClick={() => setPlannedSkipped(session.id, false)}>
              Unskip
            </button>
          )}
          {kind === 'swim' && (
            <a className="link-button session-card__print" href={href({ name: 'print', plannedSessionId: session.id })}>
              Print
            </a>
          )}
          {!(kind === 'test' && logged) && (
            <button className="link-button session-card__remove" onClick={removeFromWeek}>
              Remove
            </button>
          )}
        </div>
      ) : (
        <p className="muted session-card__empty">{LATER}</p>
      )}
      {refused && (
        <p className="banner" role="alert">
          It has training logged against it, so it stays. Clear the sets in its log first.
        </p>
      )}
    </article>
  )
}
