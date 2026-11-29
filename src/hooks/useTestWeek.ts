import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { testSessionIdFor } from '../db/testing'
import type { TemplateTest, TestResult, TestSession } from '../db/types'
import { testsOf } from '../lib/testBattery'
import type { TestWithResults } from '../lib/testMetrics'

export interface TestWeek {
  sessions: TestSession[]
  results: TestResult[]
  /** The tests of every session planned this week. */
  defs: TemplateTest[]
  /** Each planned test session's tests with that session's results, for the derived metrics. */
  tests: TestWithResults[]
}

/** A test week's test sessions, their tests and all their results, kept live from Dexie. */
export function useTestWeek(weekPlanId?: string): TestWeek | undefined {
  return useLiveQuery(async () => {
    if (!weekPlanId) return { sessions: [], results: [], defs: [], tests: [] }
    const planned = await db.plannedSessions.where('weekPlanId').equals(weekPlanId).toArray()
    const sessions = await db.testSessions.where('weekPlanId').equals(weekPlanId).toArray()
    const results = await db.testResults.where('testSessionId').anyOf(sessions.map((s) => s.id)).toArray()
    const defs = await db.templateTests.where('templateId').anyOf([...new Set(planned.map((p) => p.templateId))]).toArray()
    const tests = planned.flatMap((p) =>
      testsOf(defs, p.templateId).map((def) => ({
        def,
        templateId: p.templateId,
        results: results.filter((r) => r.testSessionId === testSessionIdFor(p.id)),
      })),
    )
    return { sessions, results, defs, tests }
  }, [weekPlanId])
}
