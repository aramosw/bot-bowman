import { describe, expect, it } from 'vitest'
import type { Readiness, TestResult, TestSession } from '../db/types'
import { starterTestRows } from './starterPlan'
import { testChecklist } from './testChecklist'

const session: TestSession = {
  id: 'ts-ps-2026-11-30-pm',
  plannedSessionId: 'ps-2026-11-30-pm',
  weekPlanId: 'week-1-0',
  code: 'T1',
  date: '2026-11-30',
  readinessId: 'rdy-2026-11-30',
}
const ready: Readiness = { id: 'rdy-2026-11-30', date: '2026-11-30', sleep: 4, soreness: 3, stress: 4, motivation: 5 }

function result(testKey: string, attempt: number, value?: number): TestResult {
  return { id: `${session.id}-${testKey}-${attempt}`, testSessionId: session.id, testKey, attempt, unit: 's', value, source: 'video' }
}

const T1 = starterTestRows('T1', 'tpl-T1', (k) => k)

/** Every T1 test and attempt with a time. */
const allT1 = T1.flatMap((d) => Array.from({ length: d.attempts }, (_, i) => result(d.key, i + 1, 8 + i)))

describe('testChecklist', () => {
  it('is all open before anything is entered', () => {
    expect(testChecklist(T1, undefined, [], undefined)).toEqual({
      readiness: false,
      mealCaffeine: false,
      entered: 0,
      total: T1.length,
      results: false,
      done: 0,
    })
  })

  it('ticks readiness, meal and caffeine (a "no" counts), and results when every attempt is in', () => {
    const c = testChecklist(T1, { ...session, meal: '11:30 pasta', caffeine: false }, allT1, ready)
    expect(c).toMatchObject({ readiness: true, mealCaffeine: true, results: true, done: 3 })
  })

  it('needs both meal and caffeine, a full readiness check, and all three 15 m reps', () => {
    const partial = allT1.filter((r) => !(r.testKey === 'free15' && r.attempt === 3))
    const c = testChecklist(T1, { ...session, meal: 'pasta' }, partial, { ...ready, motivation: 0 })
    expect(c).toMatchObject({ readiness: false, mealCaffeine: false, results: false, entered: T1.length - 1, done: 0 })
  })
})
