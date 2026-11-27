// Writes for the gym logger. Ids are deterministic where the same thing could be logged
// on two devices (one session per planned session, one log per template exercise, one row
// per set number), so sync merges them instead of duplicating.
import { newId } from '../lib/exercises'
import { plannedExercises } from '../lib/prescription'
import { deriveStatus, deriveSwimStatus, srpe } from '../lib/status'
import { isDetailedSection, plannedSwimSets } from '../lib/swimPlan'
import type { IsoDate } from '../lib/dates'
import { db } from './db'
import { patch, save, transact } from './repo'
import { refreshTestStatus, TEST_TABLES } from './testing'
import type {
  ExerciseLog,
  PlannedSession,
  PrescriptionOverride,
  Session,
  SessionKind,
  SetLog,
  Slot,
  SwimSection,
} from './types'

export const sessionIdFor = (plannedSessionId: string) => `s-${plannedSessionId}`
export const exerciseLogIdFor = (sessionId: string, templateExerciseId: string) =>
  `${sessionId}-${templateExerciseId}`
export const setLogIdFor = (exerciseLogId: string, setNo: number) => `${exerciseLogId}-${setNo}`
/** A whole non-main swim section (warm-up, technique, kick, cool-down). */
export const sectionLogIdFor = (sessionId: string, section: SwimSection) => `${sessionId}-${section}`
/** A planned speed / main swim set. */
export const swimSetLogIdFor = (sessionId: string, templateSwimSetId: string) => `${sessionId}-${templateSwimSetId}`
export const swimRepIdFor = (swimSetLogId: string, repNo: number) => `${swimSetLogId}-${repNo}`

/** What a logger screen is logging: a planned session, or an unplanned one. */
export interface SessionKey {
  sessionId: string
  plannedSessionId?: string
  templateId?: string
  date: IsoDate
  slot: Slot
  /** Recorded on the session when it's first written; gym if not given. */
  kind?: SessionKind
}

export function keyForPlanned(planned: PlannedSession): SessionKey {
  return {
    sessionId: sessionIdFor(planned.id),
    plannedSessionId: planned.id,
    templateId: planned.templateId,
    date: planned.date,
    slot: planned.slot,
  }
}

export const LOG_TABLES = [
  'sessions',
  'exerciseLogs',
  'setLogs',
  'plannedSessions',
  'templateExercises',
  'templateSwimSets',
  'swimSetLogs',
  'swimReps',
] as const

/** Creates the session row on first write. */
export async function ensureSession(key: SessionKey): Promise<Session> {
  return transact(['sessions'], async () => {
    const existing = await db.sessions.get(key.sessionId)
    if (existing) return existing
    const session: Session = {
      id: key.sessionId,
      date: key.date,
      slot: key.slot,
      kind: key.kind ?? 'gym',
      startedAt: Date.now(),
      origin: 'logger',
    }
    if (key.plannedSessionId) session.plannedSessionId = key.plannedSessionId
    if (key.templateId) session.templateId = key.templateId
    await save('sessions', session)
    return session
  })
}

/** A planned exercise (by template exercise id) or an existing log (by id). */
export type ExerciseRef =
  | { templateExerciseId: string; exerciseId: string; order: number }
  | { logId: string }

async function ensureExerciseLog(sessionId: string, ref: ExerciseRef): Promise<ExerciseLog> {
  if ('logId' in ref) {
    const log = await db.exerciseLogs.get(ref.logId)
    if (!log) throw new Error(`Exercise log ${ref.logId} not found`)
    return log
  }
  const id = exerciseLogIdFor(sessionId, ref.templateExerciseId)
  const existing = await db.exerciseLogs.get(id)
  if (existing) return existing
  const log: ExerciseLog = {
    id,
    sessionId,
    templateExerciseId: ref.templateExerciseId,
    exerciseId: ref.exerciseId,
    order: ref.order,
    status: 'done',
  }
  await save('exerciseLogs', log)
  return log
}

/** Merges `changes` into set `setNo` of an exercise, creating rows as needed. */
export async function saveSet(
  key: SessionKey,
  ref: ExerciseRef,
  setNo: number,
  changes: Partial<SetLog>,
): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    await ensureSession(key)
    const log = await ensureExerciseLog(key.sessionId, ref)
    const id = setLogIdFor(log.id, setNo)
    const existing = await db.setLogs.get(id)
    const row: SetLog = {
      id,
      sessionId: key.sessionId,
      exerciseLogId: log.id,
      exerciseId: log.exerciseId,
      setNo,
      carryForward: false,
      source: 'manual',
      ...existing,
      ...changes,
    }
    await save('setLogs', row)
    await refreshStatus(key.sessionId)
  })
}

/** Skip / unskip a planned exercise (GYM-4). */
export async function setSkipped(key: SessionKey, ref: ExerciseRef, skipped: boolean): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    await ensureSession(key)
    const log = await ensureExerciseLog(key.sessionId, ref)
    const original = log.substitutedForExerciseId ?? log.exerciseId
    await save('exerciseLogs', {
      ...log,
      status: skipped ? 'skipped' : 'done',
      exerciseId: original,
      substitutedForExerciseId: undefined,
    })
    await refreshStatus(key.sessionId)
  })
}

/** Replace a planned exercise with another, recording what it replaced (GYM-4). */
export async function substitute(key: SessionKey, ref: ExerciseRef, exerciseId: string): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    await ensureSession(key)
    const log = await ensureExerciseLog(key.sessionId, ref)
    const original = log.substitutedForExerciseId ?? log.exerciseId
    const back = exerciseId === original
    await save('exerciseLogs', {
      ...log,
      exerciseId,
      status: back ? 'done' : 'substituted',
      substitutedForExerciseId: back ? undefined : original,
    })
    const sets = await db.setLogs.where('exerciseLogId').equals(log.id).toArray()
    for (const s of sets) await save('setLogs', { ...s, exerciseId })
    await refreshStatus(key.sessionId)
  })
}

/** An exercise that wasn't in the plan. */
export async function addExercise(key: SessionKey, exerciseId: string): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    await ensureSession(key)
    const logs = await db.exerciseLogs.where('sessionId').equals(key.sessionId).toArray()
    const order = Math.max(999, ...logs.map((l) => l.order)) + 1
    await save('exerciseLogs', { id: newId('el'), sessionId: key.sessionId, exerciseId, order, status: 'added' })
  })
}

export async function finishSession(
  key: SessionKey,
  values: { sessionRpe?: number; durationMin?: number; notes?: string },
): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    const session = await ensureSession(key)
    await save('sessions', {
      ...session,
      ...values,
      srpe: srpe(values.sessionRpe, values.durationMin),
      finishedAt: session.finishedAt ?? Date.now(),
    })
    await refreshStatus(key.sessionId)
  })
}

/** Edits RPE / duration / notes of a session without finishing it. */
export async function updateSessionDetails(
  key: SessionKey,
  values: { sessionRpe?: number; durationMin?: number; notes?: string },
): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    const session = await ensureSession(key)
    const next = { ...session, ...values }
    await save('sessions', { ...next, srpe: srpe(next.sessionRpe, next.durationMin) })
  })
}

/** Marks a whole planned session skipped, or back to planned. */
export async function setPlannedSkipped(plannedSessionId: string, skipped: boolean): Promise<void> {
  await transact([...LOG_TABLES, ...TEST_TABLES], async () => {
    if (skipped) {
      await patch('plannedSessions', plannedSessionId, { status: 'skipped' })
    } else {
      await patch('plannedSessions', plannedSessionId, { status: 'planned' })
      await refreshStatus(sessionIdFor(plannedSessionId))
      await refreshTestStatus(plannedSessionId)
    }
  })
}

/** Recomputes the planned session's status from its log, once the session is finished. */
export async function refreshStatus(sessionId: string): Promise<void> {
  const session = await db.sessions.get(sessionId)
  if (!session?.plannedSessionId || session.finishedAt === undefined) return
  const planned = await db.plannedSessions.get(session.plannedSessionId)
  if (!planned) return
  if (session.kind === 'swim') {
    const sets = plannedSwimSets(planned, await db.templateSwimSets.where('templateId').equals(planned.templateId).toArray())
    const logs = await db.swimSetLogs.where('sessionId').equals(sessionId).toArray()
    const byId = new Map(logs.map((l) => [l.id, l]))
    const status = deriveSwimStatus({
      finished: true,
      planned: sets,
      logFor: (p) =>
        byId.get(isDetailedSection(p.section) ? swimSetLogIdFor(sessionId, p.id) : sectionLogIdFor(sessionId, p.section)),
      reps: await db.swimReps.where('sessionId').equals(sessionId).toArray(),
    })
    if (status !== planned.status) await patch('plannedSessions', planned.id, { status })
    return
  }
  const items = await db.templateExercises.where('templateId').equals(planned.templateId).toArray()
  const logs = await db.exerciseLogs.where('sessionId').equals(sessionId).toArray()
  const sets = await db.setLogs.where('sessionId').equals(sessionId).toArray()
  const status = deriveStatus({
    finished: true,
    planned: plannedExercises(planned, items).map(({ item, target }) => ({
      templateExerciseId: item.id,
      sets: target.sets,
    })),
    logs,
    sets,
  })
  if (status !== planned.status) await patch('plannedSessions', planned.id, { status })
}

/**
 * Changes one exercise's targets for this planned session only (PLAN-2 week prescriptions).
 * `changes` are merged into the stored override (an `undefined` field clears it) inside the
 * transaction, so quick edits of different fields can't overwrite each other; `undefined`
 * resets the exercise to the template.
 */
export async function setOverride(
  plannedSessionId: string,
  templateExerciseId: string,
  changes: PrescriptionOverride | undefined,
): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    const planned = await db.plannedSessions.get(plannedSessionId)
    if (!planned) return
    const overrides = { ...planned.overrides }
    const merged = changes ? { ...overrides[templateExerciseId], ...changes } : {}
    const clean = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined && v !== ''))
    if (Object.keys(clean).length) overrides[templateExerciseId] = clean
    else delete overrides[templateExerciseId]
    await save('plannedSessions', { ...planned, overrides })
    await refreshStatus(sessionIdFor(plannedSessionId))
  })
}
