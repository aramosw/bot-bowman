// Writes for test results entry (S5, TEST-1). Deterministic ids, as in logging.ts: one test
// session per planned session, one result per test and attempt, so two devices merge.
import { testDef, testsFor, type TestDef } from '../lib/testBattery'
import { TIME_PRECISION_S } from '../lib/swimTime'
import { db } from './db'
import { readinessId } from './readiness'
import { patch, save, transact, type SyncedTable } from './repo'
import type { PlannedSession, SessionStatus, TestResult, TestSession } from './types'

export const testSessionIdFor = (plannedSessionId: string) => `ts-${plannedSessionId}`
export const testResultIdFor = (testSessionId: string, testKey: string, attempt: number) =>
  `${testSessionId}-${testKey}-${attempt}`

export const TEST_TABLES: SyncedTable[] = ['testSessions', 'testResults', 'plannedSessions', 'sessionTemplates', 'weekPlans']

/** Conditions block fields (and the date, for a postponed test). */
export type TestConditions = Partial<
  Pick<TestSession, 'date' | 'meal' | 'caffeine' | 'filmedBy' | 'cameraStill' | 'notes'>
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

function requireDef(testKey: string): TestDef {
  const def = testDef(testKey)
  if (!def) throw new Error(`Unknown test ${testKey}`)
  return def
}

/** Merges conditions into the test session; a new date also points it at that day's readiness. */
export async function saveTestSession(planned: PlannedSession, changes: TestConditions): Promise<void> {
  await transact(TEST_TABLES, async () => {
    const session = await ensureTestSession(planned)
    const next: TestSession = { ...session, ...changes }
    if (changes.date) next.readinessId = readinessId(changes.date)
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
  const def = requireDef(testKey)
  await transact(TEST_TABLES, async () => {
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
  const def = requireDef(testKey)
  const size = ARRAY_LABELS[field](def)?.length ?? 0
  if (index < 0 || index >= size) throw new Error(`${testKey} has no ${field}[${index}]`)
  await transact(TEST_TABLES, async () => {
    const session = await ensureTestSession(planned)
    const id = testResultIdFor(session.id, testKey, attempt)
    const current = (await db.testResults.get(id)) ?? blankResult(session.id, def, attempt)
    const values = Array.from({ length: size }, (_, i) => current[field]?.[i] ?? null)
    values[index] = value ?? null
    await save('testResults', { ...current, [field]: values.some((v) => v !== null) ? values : undefined })
  })
}

/** The test's main number is in: a time, a height, or reps for a lift. */
export function hasMainValue(def: TestDef, result?: TestResult): boolean {
  if (!result) return false
  return def.kind === 'lift' ? result.reps !== undefined : result.value !== undefined
}

/** done when every test (and every 15 m rep) has its main number, otherwise partial. */
export function testStatus(code: string, results: TestResult[]): SessionStatus {
  const byKey = new Map(results.map((r) => [`${r.testKey}-${r.attempt}`, r]))
  const all = testsFor(code).every((def) =>
    Array.from({ length: def.attempts }, (_, i) => byKey.get(`${def.key}-${i + 1}`)).every((r) => hasMainValue(def, r)),
  )
  return all ? 'done' : 'partial'
}

/** Saves the results: from now on the planned session's status follows them. */
export async function finishTest(planned: PlannedSession): Promise<void> {
  await transact(TEST_TABLES, async () => {
    const session = await ensureTestSession(planned)
    if (session.finishedAt === undefined) await save('testSessions', { ...session, finishedAt: Date.now() })
    await refreshTestStatus(planned.id)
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
    const status = testStatus(session.code, results)
    if (status !== planned.status) await patch('plannedSessions', planned.id, { status })
  })
}
