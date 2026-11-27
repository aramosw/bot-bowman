import { useLiveQuery } from 'dexie-react-hooks'
import { AddExerciseButton, ExerciseLogCard } from '../components/ExerciseLogCard'
import { FinishPanel } from '../components/FinishPanel'
import { MovePanel } from '../components/MovePanel'
import { db } from '../db/db'
import { keyForPlanned, type SessionKey } from '../db/logging'
import type { PlannedSession } from '../db/types'
import { useGymLog } from '../hooks/useGymLog'
import { dayShort, formatDayMonth } from '../lib/dates'
import { href, navigate } from '../routes'
import { SwimLogger } from './SwimLogger'
import { TestEntry } from './TestEntry'

/**
 * S2 / S4: opened from a planned session (#/log/<id>) or a logged one (#/session/<id>).
 * Swim sessions go to the swim logger, test sessions to test results entry (S5).
 */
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
      kind: session.kind,
    }
  }
  if (!key) return <p className="banner">Session not found.</p>

  return <LoggerSwitch key={key.sessionId} sessionKey={key} planned={planned} />
}

function LoggerSwitch({ sessionKey, planned }: { sessionKey: SessionKey; planned?: PlannedSession }) {
  const { templateId } = sessionKey
  const template = useLiveQuery(() => (templateId ? db.sessionTemplates.get(templateId) : undefined), [templateId], null)
  if (template === null) return <p className="muted">Loading…</p>
  const kind = template?.kind ?? sessionKey.kind ?? 'gym'
  if (kind === 'swim') return <SwimLogger sessionKey={{ ...sessionKey, kind }} />
  if (kind === 'test' && planned) return <TestEntry planned={planned} />
  if (kind !== 'gym') {
    return (
      <section>
        <a className="link-button" href={href({ name: 'home' })}>
          ‹ Week
        </a>
        <h1 className="screen-title">{template?.name}</h1>
        <p className="banner">Logging for {kind} sessions comes in a later slice.</p>
      </section>
    )
  }
  return <LoggerBody sessionKey={sessionKey} />
}

function LoggerBody({ sessionKey }: { sessionKey: SessionKey }) {
  const log = useGymLog(sessionKey)
  if (log.loading) return <p className="muted">Loading…</p>

  const { template, planned, session, rows, exercises } = log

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
      {planned && <MovePanel planned={planned} />}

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
    </section>
  )
}
