// Planned-session status from what was logged (DASH-2).
import type { ExerciseLog, SessionStatus, SetLog } from '../db/types'
import { hasValues } from './history'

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
