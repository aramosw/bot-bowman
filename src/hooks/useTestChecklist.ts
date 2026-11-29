import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { readinessId } from '../db/readiness'
import { testSessionIdFor } from '../db/testing'
import type { PlannedSession, SessionTemplate, WeekPlan } from '../db/types'
import { testsOf } from '../lib/testBattery'
import { testChecklist, type TestChecklist } from '../lib/testChecklist'

/** Checklist per test planned session of a test week, keyed by planned session id. */
export function useTestChecklist(
  week: WeekPlan | undefined,
  sessions: PlannedSession[],
  templates: Record<string, SessionTemplate>,
): Record<string, TestChecklist> | undefined {
  const tests = sessions.filter((s) => templates[s.templateId]?.kind === 'test')
  const ids = tests.map((s) => `${s.id}@${s.date}`).join('|')
  return useLiveQuery(async () => {
    if (week?.type !== 'test' || tests.length === 0) return {}
    const testSessions = await db.testSessions.bulkGet(tests.map((s) => testSessionIdFor(s.id)))
    const results = await db.testResults
      .where('testSessionId')
      .anyOf(tests.map((s) => testSessionIdFor(s.id)))
      .toArray()
    const defs = await db.templateTests.where('templateId').anyOf(tests.map((s) => s.templateId)).toArray()
    const out: Record<string, TestChecklist> = {}
    for (const [i, planned] of tests.entries()) {
      const ts = testSessions[i]
      const readiness = await db.readiness.get(readinessId(ts?.date ?? planned.date))
      out[planned.id] = testChecklist(
        testsOf(defs, planned.templateId),
        ts,
        results.filter((r) => r.testSessionId === testSessionIdFor(planned.id)),
        readiness,
      )
    }
    return out
  }, [week?.id, week?.type, ids, Object.keys(templates).length])
}
