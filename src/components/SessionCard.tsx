import { setPlannedSkipped } from '../db/logging'
import type { LoggedState, PlannedSession, SessionTemplate } from '../db/types'
import { href } from '../routes'
import { MovePanel } from './MovePanel'

const SLOT_LABEL = { am: 'AM · 08:00', pm: 'PM · 14:00' } as const

const KIND_LABEL = { gym: 'Gym', swim: 'Swim', test: 'Test', mobility: 'Mobility' } as const

const PLACEHOLDER = {
  gym: 'Exercises not set yet',
  swim: 'Sets not set yet',
  test: 'Protocol in the training plan',
  mobility: 'Routine not set yet',
} as const

const LATER = 'Mobility logging comes later'

interface Props {
  session: PlannedSession
  template?: SessionTemplate
  /** Key prescriptions, e.g. "Back squat 4 × 4–6 @ RIR 2". */
  lines?: string[]
  /** Carry-forward notes from last time, "Exercise: note". */
  notes?: string[]
  /** The logged session (or test results), once started. */
  logged?: LoggedState
}

export function SessionCard({ session, template, lines = [], notes = [], logged }: Props) {
  const kind = template?.kind ?? 'gym'
  const inProgress = !!logged && logged.finishedAt === undefined
  const status = inProgress && session.status === 'planned' ? 'in progress' : session.status
  const logLabel = logged
    ? inProgress
      ? 'Resume'
      : kind === 'test'
        ? 'View results'
        : 'View log'
    : kind === 'test'
      ? 'Enter results'
      : 'Log'

  return (
    <article className={`session-card session-card--${kind}`}>
      <div className="session-card__top">
        <span className="session-card__slot">{SLOT_LABEL[session.slot]}</span>
        <span className={`status-chip status-chip--${status.replace(' ', '-')}`}>{status}</span>
      </div>
      <h3 className="session-card__name">{template?.name ?? 'Unknown session'}</h3>
      <p className="session-card__meta">
        <span className={`kind-tag kind-tag--${kind}`}>{KIND_LABEL[kind]}</span>
        {lines.length === 0 && <span className="muted">{PLACEHOLDER[kind]}</span>}
      </p>
      {notes.map((n, i) => (
        <p key={i} className="carry-note session-card__note">
          ↻ {n}
        </p>
      ))}
      {lines.length > 0 && (
        <ul className="session-card__lines">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {kind !== 'mobility' && <MovePanel planned={session} />}
      {kind !== 'mobility' ? (
        <div className="button-row">
          <a className="button button--primary" href={href({ name: 'log', plannedSessionId: session.id })}>
            {logLabel}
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
        </div>
      ) : (
        <p className="muted session-card__later">{LATER}</p>
      )}
    </article>
  )
}
