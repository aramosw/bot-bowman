import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Session } from '../db/types'
import type { IsoDate } from '../lib/dates'
import { carryForwardNotes, lastPerformance } from '../lib/history'

/** Carry-forward notes waiting for each exercise, as of `date` (GYM-3). */
export function useCarryForward(exerciseIds: string[], date: IsoDate): Record<string, string[]> {
  const ids = [...new Set(exerciseIds)].sort()
  const notes = useLiveQuery(async () => {
    if (ids.length === 0) return {}
    const sets = await db.setLogs.where('exerciseId').anyOf(ids).toArray()
    const sessionIds = [...new Set(sets.map((s) => s.sessionId))]
    const sessions = (await db.sessions.bulkGet(sessionIds)).filter((s): s is Session => !!s)
    const result: Record<string, string[]> = {}
    for (const id of ids) {
      // Notes from a session on `date` itself belong to that session, not "next time".
      const before = sessions.filter((s) => s.date < date)
      const list = carryForwardNotes(lastPerformance(id, before, sets))
      if (list.length) result[id] = list
    }
    return result
  }, [ids.join('|'), date])
  return notes ?? {}
}
