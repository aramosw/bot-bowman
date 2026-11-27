import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { TestResult, TestSession } from '../db/types'

/** A test week's test sessions and all their results, kept live from Dexie. */
export function useTestWeek(weekPlanId?: string) {
  return useLiveQuery(async () => {
    if (!weekPlanId) return { sessions: [] as TestSession[], results: [] as TestResult[] }
    const sessions = await db.testSessions.where('weekPlanId').equals(weekPlanId).toArray()
    const results = await db.testResults.where('testSessionId').anyOf(sessions.map((s) => s.id)).toArray()
    return { sessions, results }
  }, [weekPlanId])
}
