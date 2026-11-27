// Test-week checklist (DASH-8): readiness done, meal / caffeine noted, results entered.
import { hasMainValue } from '../db/testing'
import type { Readiness, TestResult, TestSession } from '../db/types'
import { isComplete } from '../db/readiness'
import { testsFor } from './testBattery'

export interface TestChecklist {
  readiness: boolean
  /** Meal written down and caffeine answered (yes or no). */
  mealCaffeine: boolean
  /** Tests with every attempt's main number in. */
  entered: number
  total: number
  results: boolean
  /** Ticks out of 3. */
  done: number
}

export function testChecklist(
  code: string,
  session: TestSession | undefined,
  results: TestResult[],
  readiness: Readiness | undefined,
): TestChecklist {
  const byKey = new Map(results.map((r) => [`${r.testKey}-${r.attempt}`, r]))
  const defs = testsFor(code)
  const entered = defs.filter((def) =>
    Array.from({ length: def.attempts }, (_, i) => byKey.get(`${def.key}-${i + 1}`)).every((r) => hasMainValue(def, r)),
  ).length
  const check = {
    readiness: isComplete(readiness),
    mealCaffeine: !!session?.meal?.trim() && session.caffeine !== undefined,
    entered,
    total: defs.length,
    results: defs.length > 0 && entered === defs.length,
  }
  return { ...check, done: [check.readiness, check.mealCaffeine, check.results].filter(Boolean).length }
}
