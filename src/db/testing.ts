// Writes for test results entry (S5, TEST-1). Deterministic ids, as in logging.ts: one test
// session per planned session, one result per test and attempt, so two devices merge.
import { sortTests, testsOf, type TestDef } from '../lib/testBattery'
import type { TestWithResults } from '../lib/testMetrics'
import { srpe } from '../lib/status'
import { TIME_PRECISION_S } from '../lib/swimTime'
import { db } from './db'
import { readinessId } from './readiness'
import { patch, remove, save, transact, type SyncedTable } from './repo'
import type { PlannedSession, SessionStatus, TestResult, TestSession } from './types'

export const testSessionIdFor = (plannedSessionId: string) => `ts-${plannedSessionId}`
export const testResultIdFor = (testSessionId: string, testKey: string, attempt: number) =>
  `${testSessionId}-${testKey}-${attempt}`

export const TEST_TABLES: SyncedTable[] = [
  'testSessions',
  'testResults',
  'plannedSessions',
  'sessionTemplates',
  'weekPlans',
  'templateTests',
]

/** A test session's tests (PLAN-8), in order. */
export async function testsForTemplate(templateId: string): Promise<TestDef[]> {
  return sortTests(await db.templateTests.where('templateId').equals(templateId).toArray())
}

/** Conditions block fields (and the date, for a postponed test). */
export type TestConditions = Partial<
  Pick<TestSession, 'date' | 'meal' | 'caffeine' | 'notes' | 'sessionRpe' | 'durationMin'>
>

export type TestArrayField = 'splits' | 'strokeCounts' | 'breaths' | 'udkCounts'

const ARRAY_LABELS: Record<TestArrayField, (d: TestDef) => unknown[] | undefined> = {
  splits: (d) => d.splits,
  strokeCounts: (d) => d.strokes,
  breaths: (d) => d.breaths,
  udkCounts: (d) => d.udk,
}

async function ensureTestSession(planned: PlannedSession): Promise<TestSession> {
  const id = testSessionIdFor(planned.id)
  const existing = await db.testSessions.get(id)
  if (existing) return existing
  const template = await db.sessionTemplates.get(planned.templateId)
  const week = await db.weekPlans.get(planned.weekPlanId)
  const session: TestSession = {
    id,
    plannedSessionId: planned.id,
    weekPlanId: planned.weekPlanId,
    code: template?.code ?? '',
    date: planned.date,
    readinessId: readinessId(planned.date),
  }
  if (week?.blockId) session.blockId = week.blockId
  await save('testSessions', session)
  return session
}

/** A new result with the defaults for its kind: swims are filmed (video ±0.01 s). */
export function blankResult(testSessionId: string, def: TestDef, attempt: number): TestResult {
  const base = { id: testResultIdFor(testSessionId, def.key, attempt), testSessionId, testKey: def.key, attempt }
  if (def.kind === 'swim') return { ...base, unit: 's', source: 'video', precision: TIME_PRECISION_S.video }
  if (def.kind === 'jump') return { ...base, unit: 'cm', source: 'manual', precision: 1 }
  return { ...base, unit: 'kg', source: 'manual' }
}

async function requireDef(planned: PlannedSession, testKey: string): Promise<TestDef> {
  const def = (await testsForTemplate(planned.templateId)).find((t) => t.key === testKey)
  if (!def) throw new Error(`Unknown test ${testKey}`)
  return def
}

/** Merges conditions into the test session; a new date also points it at that day's readiness. */
export async function saveTestSession(planned: PlannedSession, changes: TestConditions): Promise<void> {
  await transact(TEST_TABLES, async () => {
    const session = await ensureTestSession(planned)
    const next: TestSession = { ...session, ...changes }
    if (changes.date) next.readinessId = readinessId(changes.date)
    if ('sessionRpe' in changes || 'durationMin' in changes) {
      next.srpe = srpe(next.sessionRpe, next.durationMin)
      const defs = await testsForTemplate(planned.templateId)
      next.loadKind = defs.length > 0 && defs.every((d) => d.kind === 'swim') ? 'swim' : 'gym'
    }
    await save('testSessions', next)
  })
}

/** Merges changes into one result. A new time source resets the precision (±1 s / ±0.01 s). */
export async function saveTestResult(
  planned: PlannedSession,
  testKey: string,
  attempt: number,
  changes: Partial<TestResult>,
): Promise<void> {
  await transact(TEST_TABLES, async () => {
    const def = await requireDef(planned, testKey)
    const session = await ensureTestSession(planned)
    const id = testResultIdFor(session.id, testKey, attempt)
    const current = (await db.testResults.get(id)) ?? blankResult(session.id, def, attempt)
    const next: TestResult = { ...current, ...changes }
    if (def.kind === 'swim' && changes.source && changes.precision === undefined) {
      next.precision = TIME_PRECISION_S[changes.source]
    }
    await save('testResults', next)
    await refreshTestStatus(planned.id)
  })
}

/** Sets one split / stroke count / breath / UDK count, read and merged inside the transaction. */
export async function saveTestArrayValue(
  planned: PlannedSession,
  testKey: string,
  attempt: number,
  field: TestArrayField,
  index: number,
  value: number | undefined,
): Promise<void> {
  await transact(TEST_TABLES, async () => {
    const def = await requireDef(planned, testKey)
    const size = ARRAY_LABELS[field](def)?.length ?? 0
    if (index < 0 || index >= size) throw new Error(`${testKey} has no ${field}[${index}]`)
    const session = await ensureTestSession(planned)
    const id = testResultIdFor(session.id, testKey, attempt)
    const current = (await db.testResults.get(id)) ?? blankResult(session.id, def, attempt)
    const values = Array.from({ length: size }, (_, i) => current[field]?.[i] ?? null)
    values[index] = value ?? null
    await save('testResults', { ...current, [field]: values.some((v) => v !== null) ? values : undefined })
  })
}

/** Each planned test session's tests with that session's results, for the derived metrics. */
export function testsWithResults(planned: PlannedSession[], defs: TestDef[], results: TestResult[]): TestWithResults[] {
  return planned.flatMap((p) =>
    testsOf(defs, p.templateId).map((def) => ({
      def,
      templateId: p.templateId,
      results: results.filter((r) => r.testSessionId === testSessionIdFor(p.id)),
    })),
  )
}

/** The test's main number is in: a time, a height, or reps for a lift. */
export function hasMainValue(def: TestDef, result?: TestResult): boolean {
  if (!result) return false
  return def.kind === 'lift' ? result.reps !== undefined : result.value !== undefined
}

/** Every attempt of the test has its main number. */
export function testEntered(def: TestDef, results: TestResult[]): boolean {
  return Array.from({ length: def.attempts }, (_, i) =>
    results.find((r) => r.testKey === def.key && r.attempt === i + 1),
  ).every((r) => hasMainValue(def, r))
}

/** done when every test (and every attempt) has its main number, otherwise partial. */
export function testStatus(defs: TestDef[], results: TestResult[]): SessionStatus {
  return defs.every((def) => testEntered(def, results)) ? 'done' : 'partial'
}

/** Saves the results: from now on the planned session's status follows them. */
export async function finishTest(planned: PlannedSession): Promise<void> {
  await transact(TEST_TABLES, async () => {
    const session = await ensureTestSession(planned)
    if (session.finishedAt === undefined) await save('testSessions', { ...session, finishedAt: Date.now() })
    await refreshTestStatus(planned.id)
  })
}

/**
 * Deletes a test session's results and conditions (meal, caffeine, load, notes). The planned test goes
 * back to planned (or moved); skipped stays skipped. Readiness belongs to the day, so it stays.
 */
export async function discardTestSession(plannedSessionId: string): Promise<void> {
  await transact(TEST_TABLES, async () => {
    const id = testSessionIdFor(plannedSessionId)
    const results = await db.testResults.where('testSessionId').equals(id).toArray()
    await remove('testResults', results.map((r) => r.id))
    if (await db.testSessions.get(id)) await remove('testSessions', [id])
    const planned = await db.plannedSessions.get(plannedSessionId)
    if (planned && planned.status !== 'skipped') {
      const status = planned.movedFromDate ? 'moved' : 'planned'
      if (planned.status !== status) await patch('plannedSessions', planned.id, { status })
    }
  })
}

/** Recomputes the planned session's status once the results have been saved. */
export async function refreshTestStatus(plannedSessionId: string): Promise<void> {
  await transact(TEST_TABLES, async () => {
    const session = await db.testSessions.get(testSessionIdFor(plannedSessionId))
    if (!session || session.finishedAt === undefined) return
    const planned = await db.plannedSessions.get(plannedSessionId)
    if (!planned || planned.status === 'skipped') return
    const results = await db.testResults.where('testSessionId').equals(session.id).toArray()
    const status = testStatus(await testsForTemplate(planned.templateId), results)
    if (status !== planned.status) await patch('plannedSessions', planned.id, { status })
  })
}
