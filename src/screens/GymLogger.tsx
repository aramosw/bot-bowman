import { useLiveQuery } from 'dexie-react-hooks'
import { AddExerciseButton, ExerciseLogCard } from '../components/ExerciseLogCard'
import { FinishPanel } from '../components/FinishPanel'
import { db } from '../db/db'
import { deleteSession, keyForPlanned, type SessionKey } from '../db/logging'
import { useGymLog } from '../hooks/useGymLog'
import { dayShort, formatDayMonth } from '../lib/dates'
import { href, navigate } from '../routes'

/** S2: opened from a planned session (#/log/<id>) or a logged one (#/session/<id>). */
export function GymLogger(props: { plannedSessionId: string } | { sessionId: string }) {
  const planned = useLiveQuery(
    () => ('plannedSessionId' in props ? db.plannedSessions.get(props.plannedSessionId) : undefined),
    ['plannedSessionId' in props ? props.plannedSessionId : ''],
    null,
  )
  const session = useLiveQuery(
    () => ('sessionId' in props ? db.sessions.get(props.sessionId) : undefined),
    ['sessionId' in props ? props.sessionId : ''],
    null,
  )

  if (planned === null || session === null) return <p className="muted">Loading…</p>

  let key: SessionKey | undefined
  if (planned) key = keyForPlanned(planned)
  else if (session) {
    key = {
      sessionId: session.id,
      plannedSessionId: session.plannedSessionId,
      templateId: session.templateId,
      date: session.date,
      slot: session.slot,
    }
  }
  if (!key) return <p className="banner">Session not found.</p>

  return <LoggerBody key={key.sessionId} sessionKey={key} />
}

function LoggerBody({ sessionKey }: { sessionKey: SessionKey }) {
  const log = useGymLog(sessionKey)
  if (log.loading) return <p className="muted">Loading…</p>

  const { template, planned, session, rows, exercises } = log
  if (template && template.kind !== 'gym') {
    return (
      <section>
        <a className="link-button" href={href({ name: 'home' })}>
          ‹ Week
        </a>
        <h1 className="screen-title">{template.name}</h1>
        <p className="banner">Logging for {template.kind} sessions comes in a later slice.</p>
      </section>
    )
  }

  const status = planned?.status ?? (session?.finishedAt ? 'done' : 'planned')

  return (
    <section className="logger">
      <a className="link-button" href={href({ name: 'home' })}>
        ‹ Week
      </a>
      <div className="logger__head">
        <div>
          <h1 className="screen-title">{template?.name ?? 'Gym session'}</h1>
          <p className="muted">
            {dayShort(sessionKey.date)} {formatDayMonth(sessionKey.date)} · {sessionKey.slot.toUpperCase()}
          </p>
        </div>
        <span className={`status-chip status-chip--${status}`}>{status}</span>
      </div>

      {rows.length === 0 && (
        <p className="muted">
          No exercises planned.{' '}
          {template && (
            <a className="link-button" href={href({ name: 'template', templateId: template.id })}>
              Fill the template
            </a>
          )}
        </p>
      )}
      <ol className="plain-list">
        {rows.map((row) => (
          <ExerciseLogCard key={row.key} sessionKey={sessionKey} row={row} exercises={exercises} />
        ))}
      </ol>
      <AddExerciseButton sessionKey={sessionKey} exercises={exercises} />
      <FinishPanel
        key={session?.finishedAt ? 'finished' : 'open'}
        sessionKey={sessionKey}
        session={session}
        onDone={() => navigate({ name: 'home' })}
      />
      {session && (
        <div className="button-row logger__delete">
          <button
            className="button button--danger"
            onClick={async () => {
              const what = `${template?.name ?? 'gym session'} on ${dayShort(sessionKey.date)} ${formatDayMonth(sessionKey.date)}`
              if (!window.confirm(`Delete the log for ${what}? Its sets are removed on every device and can't be recovered.`)) return
              await deleteSession(session.id)
              navigate({ name: 'home' })
            }}
          >
            Delete this log
          </button>
        </div>
      )}
    </section>
  )
}
