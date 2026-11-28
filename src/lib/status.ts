// Planned-session status from what was logged (DASH-2).
import type {
  ExerciseLog,
  LoggedState,
  PlannedSession,
  SessionStatus,
  SetLog,
  SwimRep,
  SwimSection,
  SwimSetLog,
} from '../db/types'
import { hasValues } from './history'
import { isDetailedSection } from './swimPlan'

export interface StatusInput {
  finished: boolean
  /** Template exercises with this session's target set count. */
  planned: Array<{ templateExerciseId: string; sets: number }>
  logs: ExerciseLog[]
  sets: SetLog[]
}

/**
 * done = finished with every planned exercise at its planned sets (a substitute counts);
 * partial = finished with something skipped or short; planned = not finished yet.
 * `skipped` (whole session) and `moved` are set by the user, not derived.
 */
export function deriveStatus({ finished, planned, logs, sets }: StatusInput): SessionStatus {
  if (!finished) return 'planned'
  const setCount = new Map<string, number>()
  for (const s of sets) {
    if (hasValues(s)) setCount.set(s.exerciseLogId, (setCount.get(s.exerciseLogId) ?? 0) + 1)
  }
  const short = planned.some((p) => {
    const log = logs.find((l) => l.templateExerciseId === p.templateExerciseId)
    if (!log || log.status === 'skipped') return true
    return (setCount.get(log.id) ?? 0) < p.sets
  })
  return short ? 'partial' : 'done'
}

/** Internal load: session RPE × duration in minutes (SPEC §8). */
export function srpe(sessionRpe?: number, durationMin?: number): number | undefined {
  if (!sessionRpe || !durationMin) return undefined
  return Math.round(sessionRpe * durationMin)
}

/** Any time, stroke count or RPE entered for a swim set. */
export function hasSwimValues(
  log: Pick<SwimSetLog, 'firstS' | 'lastS' | 'minS' | 'maxS' | 'scFirst' | 'scLast' | 'setRpe'>,
  reps: Array<Pick<SwimRep, 'timeS' | 'strokeCount'>> = [],
): boolean {
  const fields = [log.firstS, log.lastS, log.minS, log.maxS, log.scFirst, log.scLast, log.setRpe]
  return fields.some((v) => v !== undefined) || reps.some((r) => r.timeS !== undefined || r.strokeCount !== undefined)
}

export interface SwimStatusInput {
  finished: boolean
  /** Planned sets this week: speed / main sets by template set id; the other sections by section. */
  planned: Array<{ id: string; section: SwimSection }>
  /** Log for a planned speed / main set, or for a whole section. */
  logFor: (set: { id: string; section: SwimSection }) => SwimSetLog | undefined
  reps: SwimRep[]
}

/**
 * done = finished with every planned section and speed / main set logged and none skipped;
 * partial = finished with something skipped or not logged.
 */
export function deriveSwimStatus({ finished, planned, logFor, reps }: SwimStatusInput): SessionStatus {
  if (!finished) return 'planned'
  const short = planned.some((p) => {
    const log = logFor(p)
    if (!log || log.status !== 'done') return true
    if (!isDetailedSection(p.section) || log.detailLevel === 'as_planned') return false
    return !hasSwimValues(log, reps.filter((r) => r.swimSetLogId === log.id))
  })
  return short ? 'partial' : 'done'
}

/** What a planned session shows: a started, unfinished log reads as in progress. */
export type ShownStatus = SessionStatus | 'in-progress'

export function shownStatus(planned: PlannedSession, logged?: LoggedState): ShownStatus {
  return logged && logged.finishedAt === undefined && planned.status === 'planned' ? 'in-progress' : planned.status
}

/** Logged sessions and test results, keyed by the planned session they belong to. */
export function loggedByPlanned(
  sessions: Array<LoggedState & { plannedSessionId?: string }>,
  tests: Array<LoggedState & { plannedSessionId: string }>,
): Record<string, LoggedState> {
  const map: Record<string, LoggedState> = {}
  for (const s of sessions) if (s.plannedSessionId) map[s.plannedSessionId] = s
  for (const t of tests) map[t.plannedSessionId] = t
  return map
}
