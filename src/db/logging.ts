// Writes for the gym logger. Ids are deterministic where the same thing could be logged
// on two devices (one session per planned session, one log per template exercise, one row
// per set number), so sync merges them instead of duplicating.
import { newId } from '../lib/exercises'
import { hasValues } from '../lib/history'
import { plannedExercises } from '../lib/prescription'
import { deriveStatus, deriveSwimStatus, srpe } from '../lib/status'
import { plannedSwimSets } from '../lib/swimPlan'
import { addDays, type IsoDate } from '../lib/dates'
import { db } from './db'
import { patch, remove, save, transact } from './repo'
import { refreshTestStatus, TEST_TABLES, testSessionIdFor } from './testing'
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
/** A whole swim section, as logged before blocks (warm-up, technique, kick, cool-down): read only. */
export const sectionLogIdFor = (sessionId: string, section: SwimSection) => `${sessionId}-${section}`
/** A planned swim block. */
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

/**
 * Undoes Finish: the session is open again, its planned session back to planned (or moved), and its
 * load no longer counted. RPE, duration, notes and every logged set stay, ready to finish again.
 */
export async function reopenSession(sessionId: string): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    const session = await db.sessions.get(sessionId)
    if (!session || session.finishedAt === undefined) return
    await save('sessions', { ...session, finishedAt: undefined, srpe: undefined })
    const planned = session.plannedSessionId ? await db.plannedSessions.get(session.plannedSessionId) : undefined
    if (planned && planned.status !== 'skipped') {
      const status = planned.movedFromDate ? 'moved' : 'planned'
      if (planned.status !== status) await patch('plannedSessions', planned.id, { status })
    }
  })
}

/**
 * Deletes a session's log, started or finished: every set, swim block and rep, RPE and notes. A planned
 * session goes back to planned (or moved) and can be logged afresh; skipped stays skipped. An unplanned
 * session leaves the calendar.
 */
export async function discardSession(sessionId: string): Promise<void> {
  await transact([...LOG_TABLES], async () => {
    const session = await db.sessions.get(sessionId)
    if (!session) return
    const ids = async (rows: Promise<Array<{ id: string }>>) => (await rows).map((r) => r.id)
    await remove('setLogs', await ids(db.setLogs.where('sessionId').equals(sessionId).toArray()))
    await remove('exerciseLogs', await ids(db.exerciseLogs.where('sessionId').equals(sessionId).toArray()))
    await remove('swimReps', await ids(db.swimReps.where('sessionId').equals(sessionId).toArray()))
    await remove('swimSetLogs', await ids(db.swimSetLogs.where('sessionId').equals(sessionId).toArray()))
    await remove('sessions', [sessionId])
    const planned = session.plannedSessionId ? await db.plannedSessions.get(session.plannedSessionId) : undefined
    if (planned && planned.status !== 'skipped') {
      const status = planned.movedFromDate ? 'moved' : 'planned'
      if (planned.status !== status) await patch('plannedSessions', planned.id, { status })
    }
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
      const planned = await db.plannedSessions.get(plannedSessionId)
      await patch('plannedSessions', plannedSessionId, { status: planned?.movedFromDate ? 'moved' : 'planned' })
      await refreshStatus(sessionIdFor(plannedSessionId))
      await refreshTestStatus(plannedSessionId)
    }
  })
}

/**
 * Takes a planned session out of its week, e.g. one left over from an old layout. Refused (false) when
 * training was logged against it: a gym session with any set entered, or any swim or test log. A gym
 * session finished by mistake, with no set entered, goes with it.
 */
export async function removePlanned(plannedSessionId: string): Promise<boolean> {
  return transact([...LOG_TABLES, ...TEST_TABLES], async () => {
    const planned = await db.plannedSessions.get(plannedSessionId)
    if (!planned) return false
    if (await db.testSessions.get(testSessionIdFor(plannedSessionId))) return false
    const logs = await db.sessions.where('plannedSessionId').equals(plannedSessionId).toArray()
    const ids = logs.map((s) => s.id)
    const sets = await db.setLogs.where('sessionId').anyOf(ids).toArray()
    if (sets.some(hasValues) || (await db.swimSetLogs.where('sessionId').anyOf(ids).count()) > 0) return false
    await remove('setLogs', sets.map((r) => r.id))
    await remove('exerciseLogs', (await db.exerciseLogs.where('sessionId').anyOf(ids).toArray()).map((r) => r.id))
    await remove('sessions', ids)
    await remove('plannedSessions', [plannedSessionId])
    return true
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
        // Before blocks, warm-up, technique, kick and cool-down were logged once per section.
        byId.get(swimSetLogIdFor(sessionId, p.id)) ?? byId.get(sectionLogIdFor(sessionId, p.section)),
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

/** Why a planned session can't be moved, or undefined if it can (DASH-9). */
export async function moveBlocker(planned: PlannedSession): Promise<string | undefined> {
  if (planned.status !== 'planned' && planned.status !== 'moved') return `It's ${planned.status}`
  const started = (await db.sessions.get(sessionIdFor(planned.id))) ?? (await db.testSessions.get(testSessionIdFor(planned.id)))
  return started ? 'It has been started' : undefined
}

/**
 * Moves a planned session to another day (and slot) of its week (DASH-9). `date` becomes the new
 * day, so the dashboard and loggers follow; the first planned day and slot are kept in
 * `movedFromDate` / `movedFromSlot`. Moving it back to where it was planned is a move back.
 * Returns false (and changes nothing) if it can't be moved.
 */
export async function moveSession(plannedSessionId: string, date: IsoDate, slot: Slot): Promise<boolean> {
  return transact([...LOG_TABLES, ...TEST_TABLES], async () => {
    const planned = await db.plannedSessions.get(plannedSessionId)
    const week = planned && (await db.weekPlans.get(planned.weekPlanId))
    if (!planned || !week || (await moveBlocker(planned))) return false
    if (date < week.startDate || date > addDays(week.startDate, 6)) return false
    const fromDate = planned.movedFromDate ?? planned.date
    const fromSlot = planned.movedFromSlot ?? planned.slot
    if (date === fromDate && slot === fromSlot) return moveBack(plannedSessionId)
    if (date === planned.date && slot === planned.slot) return true
    await save('plannedSessions', { ...planned, date, slot, movedFromDate: fromDate, movedFromSlot: fromSlot, status: 'moved' })
    return true
  })
}

/** Puts a moved session back on the day and slot it was planned for. */
export async function moveBack(plannedSessionId: string): Promise<boolean> {
  return transact([...LOG_TABLES, ...TEST_TABLES], async () => {
    const planned = await db.plannedSessions.get(plannedSessionId)
    if (!planned?.movedFromDate || (await moveBlocker(planned))) return false
    await save('plannedSessions', {
      ...planned,
      date: planned.movedFromDate,
      slot: planned.movedFromSlot ?? planned.slot,
      movedFromDate: undefined,
      movedFromSlot: undefined,
      status: 'planned',
    })
    return true
  })
}
