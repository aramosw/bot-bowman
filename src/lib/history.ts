// "Last time" for an exercise (GYM-2) and the carry-forward notes it left (GYM-3).
import type { ExerciseUnit, Session, SetLog } from '../db/types'
import type { IsoDate } from './dates'

export interface PastPerformance {
  session: Session
  sets: SetLog[]
}

export function hasValues(set: Pick<SetLog, 'weight' | 'reps' | 'value'>): boolean {
  return set.weight !== undefined || set.reps !== undefined || set.value !== undefined
}

/**
 * The most recent finished session (on or before `current.date`, other than the current one)
 * in which this exercise has logged sets.
 */
export function lastPerformance(
  exerciseId: string,
  sessions: Session[],
  sets: SetLog[],
  current?: { sessionId?: string; date: IsoDate },
): PastPerformance | undefined {
  const bySession = new Map<string, SetLog[]>()
  for (const s of sets) {
    if (s.exerciseId !== exerciseId || !(hasValues(s) || s.note)) continue
    const list = bySession.get(s.sessionId) ?? []
    list.push(s)
    bySession.set(s.sessionId, list)
  }

  const candidates = sessions
    .filter(
      (s) =>
        s.finishedAt !== undefined &&
        bySession.has(s.id) &&
        s.id !== current?.sessionId &&
        (!current || s.date <= current.date),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || (b.finishedAt ?? 0) - (a.finishedAt ?? 0))

  const session = candidates[0]
  if (!session) return undefined
  return { session, sets: bySession.get(session.id)!.sort((a, b) => a.setNo - b.setNo) }
}

/** Notes flagged "next time" in the last performance: shown once, at the top of the exercise. */
export function carryForwardNotes(last?: PastPerformance): string[] {
  if (!last) return []
  return last.sets.filter((s) => s.carryForward && s.note?.trim()).map((s) => s.note!.trim())
}

function formatSet(set: SetLog, unit: ExerciseUnit): string {
  switch (unit) {
    case 'cm':
      return set.value !== undefined ? `${set.value} cm` : '–'
    case 's':
      return `${set.value ?? set.reps ?? '–'} s`
    case 'bw':
      return `${set.weight ? `+${set.weight}` : 'BW'}×${set.reps ?? '–'}`
    default:
      return `${set.weight ?? '–'}×${set.reps ?? '–'}`
  }
}

/** "80×5 · 85×5 · 85×4 kg", "BW×10 · BW×10 · BW×6", "29.8 cm · 30.7 cm" */
export function summariseSets(sets: SetLog[], unit: ExerciseUnit): string {
  const logged = sets.filter(hasValues)
  if (logged.length === 0) return 'No sets'
  const text = logged.map((s) => formatSet(s, unit)).join(' · ')
  return unit === 'kg' ? `${text} kg` : text
}
