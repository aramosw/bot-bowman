import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { AddExerciseButton, ExerciseLogCard } from '../components/ExerciseLogCard'
import { FinishPanel } from '../components/FinishPanel'
import { LoggerHeader, type ProgressBead } from '../components/LoggerHeader'
import { MovePanel } from '../components/MovePanel'
import { db } from '../db/db'
import { keyForPlanned, type SessionKey } from '../db/logging'
import type { Exercise, PlannedSession } from '../db/types'
import { useGymLog, type LoggerRow } from '../hooks/useGymLog'
import { hasValues } from '../lib/history'
import { returnSpot } from '../lib/calendarReturn'
import { shownStatus } from '../lib/status'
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
      <>
        <LoggerHeader date={sessionKey.date} slot={sessionKey.slot} kind={kind} title={template?.name ?? 'Session'} />
        <section className="logger">
          <p className="banner">Logging for {kind} sessions comes in a later slice.</p>
        </section>
      </>
    )
  }
  return <LoggerBody sessionKey={sessionKey} />
}

function LoggerBody({ sessionKey }: { sessionKey: SessionKey }) {
  const log = useGymLog(sessionKey)
  if (log.loading) return <p className="muted">Loading…</p>

  const { template, planned, session, rows, exercises } = log

  const status = planned ? shownStatus(planned, session) : session?.finishedAt ? 'done' : 'in-progress'
  // The exercise in hand is the first one not yet done or skipped.
  const current = rows.findIndex((r) => r.log?.status !== 'skipped' && !rowDone(r))
  const beads: ProgressBead[] = rows.map((r, i) => ({
    key: r.key,
    state: r.log?.status === 'skipped' ? 'skipped' : i === current ? 'now' : rowDone(r) ? 'done' : 'open',
  }))
  const progress =
    current >= 0
      ? `Exercise ${current + 1} of ${rows.length} · ${rows[current].exercise?.name ?? 'Unknown Exercise'}`
      : rows.length === 1
        ? 'Exercise in'
        : `All ${rows.length} exercises in`

  return (
    <>
      <LoggerHeader
        date={sessionKey.date}
        slot={sessionKey.slot}
        kind="gym"
        title={template?.name ?? 'Gym Session'}
        status={status}
        beads={beads}
        progress={progress}
      />
      <section className="logger">
        {planned && <MovePanel planned={planned} />}

        {rows.length === 0 && (
          <p className="muted">
            No exercises planned.{' '}
            {template && (
              <a className="link-button" href={href({ name: 'template', templateId: template.id })}>
                Fill the Template
              </a>
            )}
          </p>
        )}
        <ExerciseList sessionKey={sessionKey} rows={rows} exercises={exercises} current={rows[current]?.key} />
        <AddExerciseButton sessionKey={sessionKey} exercises={exercises} />
        <FinishPanel
          key={session?.finishedAt ? 'finished' : 'open'}
          sessionKey={sessionKey}
          session={session}
          onDone={() => navigate({ name: 'calendar', ...returnSpot(sessionKey.date) })}
        />
      </section>
    </>
  )
}

/** Every set planned has something in it. */
function rowDone(row: LoggerRow): boolean {
  const filled = row.sets.filter(hasValues).length
  return filled > 0 && filled >= (row.target?.sets ?? 1)
}

/**
 * The exercise in hand open, the rest folded to a line; a tap opens one. Exercises added during the
 * session open as they arrive.
 */
function ExerciseList({
  sessionKey,
  rows,
  exercises,
  current,
}: {
  sessionKey: SessionKey
  rows: LoggerRow[]
  exercises: Exercise[]
  current?: string
}) {
  // Open at first: the exercise in hand, and any added since the screen opened. A tap flips one.
  const [start] = useState(() => ({ current, keys: new Set(rows.map((r) => r.key)) }))
  const [flipped, setFlipped] = useState<Record<string, boolean>>({})
  const isOpen = (key: string) => flipped[key] ?? (key === start.current || !start.keys.has(key))
  const toggle = (key: string) => setFlipped({ ...flipped, [key]: !isOpen(key) })

  return (
    <ol className="plain-list logger__list">
      {rows.map((row, i) => (
        <ExerciseLogCard
          key={row.key}
          sessionKey={sessionKey}
          row={row}
          exercises={exercises}
          number={i + 1}
          folded={!isOpen(row.key)}
          done={rowDone(row)}
          onToggle={() => toggle(row.key)}
        />
      ))}
    </ol>
  )
}
