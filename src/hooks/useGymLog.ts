import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { ExerciseRef, SessionKey } from '../db/logging'
import type { Exercise, ExerciseLog, PrescriptionOverride, Session, SetLog, TemplateExercise } from '../db/types'
import { lastPerformance, type PastPerformance } from '../lib/history'
import { plannedExercises, type Prescription } from '../lib/prescription'

export interface LoggerRow {
  key: string
  ref: ExerciseRef
  /** The planned template exercise, if this row comes from the plan. */
  item?: TemplateExercise
  target?: Prescription
  /** This planned session's change to the template targets. */
  override?: PrescriptionOverride
  log?: ExerciseLog
  /** The exercise being done (the substitute when substituted). */
  exercise?: Exercise
  /** The planned exercise, when substituted. */
  replaced?: Exercise
  sets: SetLog[]
  last?: PastPerformance
}

/** Everything the gym logger shows for one session, kept live from Dexie. */
export function useGymLog(key: SessionKey) {
  const { sessionId, templateId, plannedSessionId, date } = key
  const template = useLiveQuery(
    () => (templateId ? db.sessionTemplates.get(templateId) : undefined),
    [templateId],
  )
  const planned = useLiveQuery(
    () => (plannedSessionId ? db.plannedSessions.get(plannedSessionId) : undefined),
    [plannedSessionId],
  )
  const items = useLiveQuery(
    () => (templateId ? db.templateExercises.where('templateId').equals(templateId).toArray() : []),
    [templateId],
  )
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId], null)
  const logs = useLiveQuery(() => db.exerciseLogs.where('sessionId').equals(sessionId).toArray(), [sessionId])
  const sets = useLiveQuery(() => db.setLogs.where('sessionId').equals(sessionId).toArray(), [sessionId])
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])

  const exerciseIds = [
    ...new Set([...(items ?? []).map((i) => i.exerciseId), ...(logs ?? []).map((l) => l.exerciseId)]),
  ].sort()
  const history = useLiveQuery(async () => {
    if (exerciseIds.length === 0) return { sessions: [] as Session[], sets: [] as SetLog[] }
    const historySets = await db.setLogs.where('exerciseId').anyOf(exerciseIds).toArray()
    const ids = [...new Set(historySets.map((s) => s.sessionId))]
    const historySessions = (await db.sessions.bulkGet(ids)).filter((s): s is Session => !!s)
    return { sessions: historySessions, sets: historySets }
  }, [exerciseIds.join('|')])

  const loading = !items || session === null || !logs || !sets || !exercises || !history
  if (loading) return { loading: true as const }

  const byId = Object.fromEntries(exercises.map((e) => [e.id, e]))
  const last = (exerciseId: string) =>
    lastPerformance(exerciseId, history.sessions, history.sets, { sessionId, date })
  const setsFor = (log?: ExerciseLog) =>
    log ? sets.filter((s) => s.exerciseLogId === log.id).sort((a, b) => a.setNo - b.setNo) : []

  const plannedRows: LoggerRow[] = plannedExercises(
    { templateId: templateId ?? '', overrides: planned?.overrides },
    items,
  ).map(({ item, target }) => {
    const log = logs.find((l) => l.templateExerciseId === item.id)
    const exerciseId = log?.exerciseId ?? item.exerciseId
    return {
      key: item.id,
      ref: { templateExerciseId: item.id, exerciseId: item.exerciseId, order: item.order },
      item,
      target,
      override: planned?.overrides?.[item.id],
      log,
      exercise: byId[exerciseId],
      replaced: log?.substitutedForExerciseId ? byId[log.substitutedForExerciseId] : undefined,
      sets: setsFor(log),
      last: last(exerciseId),
    }
  })

  const plannedIds = new Set(items.map((i) => i.id))
  const extraRows: LoggerRow[] = logs
    .filter((l) => !l.templateExerciseId || !plannedIds.has(l.templateExerciseId))
    .sort((a, b) => a.order - b.order)
    .map((log) => ({
      key: log.id,
      ref: { logId: log.id },
      log,
      exercise: byId[log.exerciseId],
      sets: setsFor(log),
      last: last(log.exerciseId),
    }))

  return {
    loading: false as const,
    template,
    planned,
    session: session ?? undefined,
    exercises,
    rows: [...plannedRows, ...extraRows],
  }
}
