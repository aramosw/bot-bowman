import { useLiveQuery } from 'dexie-react-hooks'
import { AddExerciseButton, ExerciseLogCard } from '../components/ExerciseLogCard'
import { FinishPanel } from '../components/FinishPanel'
import { Icon } from '../components/Icon'
import { SLOT_TIME } from '../components/kinds'
import { MovePanel } from '../components/MovePanel'
import { StatusMark } from '../components/StatusMark'
import { db } from '../db/db'
import { keyForPlanned, type SessionKey } from '../db/logging'
import type { PlannedSession } from '../db/types'
import { useGymLog } from '../hooks/useGymLog'
import { dayShort, formatDayMonth } from '../lib/dates'
import { hasValues } from '../lib/history'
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
      <section className="logger">
        <a className="back-link label" href={href({ name: 'calendar', view: 'day', date: sessionKey.date })}>
          <Icon name="chevronLeft" size={16} />
          {dayShort(sessionKey.date)} {formatDayMonth(sessionKey.date)}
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
    <section className="logger logger--wide">
      <a className="back-link label" href={href({ name: 'calendar', view: 'day', date: sessionKey.date })}>
        <Icon name="chevronLeft" size={16} />
        {dayShort(sessionKey.date)} {formatDayMonth(sessionKey.date)}
      </a>
      <header className="logger__head">
        <p className="label logger__kicker">
          {sessionKey.slot.toUpperCase()} · {SLOT_TIME[sessionKey.slot]} · Gym
          <StatusMark status={status} />
        </p>
        <h1 className="screen-title">{template?.name ?? 'Gym session'}</h1>
        {rows.length > 0 && (
          <div className="logger__progress" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }} aria-hidden="true">
            {rows.map((r) => (
              <i
                key={r.key}
                className={`progress-bar progress-bar--gym progress-bar--${
                  r.log?.status === 'skipped' ? 'skipped' : r.sets.some(hasValues) ? 'done' : 'open'
                }`}
              />
            ))}
          </div>
        )}
      </header>
      {planned && <MovePanel planned={planned} />}

      <div className="logger__layout">
        <div className="logger__main">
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
          <ol className="plain-list logger__list">
            {rows.map((row, i) => (
              <ExerciseLogCard key={row.key} sessionKey={sessionKey} row={row} exercises={exercises} number={i + 1} />
            ))}
          </ol>
          <AddExerciseButton sessionKey={sessionKey} exercises={exercises} />
        </div>
        <aside className="logger__side">
          <FinishPanel
            key={session?.finishedAt ? 'finished' : 'open'}
            sessionKey={sessionKey}
            session={session}
            onDone={() => navigate({ name: 'calendar', view: 'day', date: sessionKey.date })}
          />
        </aside>
      </div>
    </section>
  )
}
