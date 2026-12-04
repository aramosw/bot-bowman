import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { setPlannedSkipped } from './logging'
import { saveReadiness } from './readiness'
import { seedIfEmpty } from './seed'
import {
  discardTestSession,
  finishTest,
  saveTestArrayValue,
  saveTestResult,
  saveTestSession,
  testResultIdFor,
  testSessionIdFor,
} from './testing'
import { remove, save } from './repo'
import type { PlannedSession } from './types'

const T1 = 'ps-2026-11-30-pm'
const T3 = 'ps-2026-12-04-pm'
const TS1 = testSessionIdFor(T1)
let t1: PlannedSession

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
  t1 = (await db.plannedSessions.get(T1))!
})

const status = async (id = T1) => (await db.plannedSessions.get(id))?.status

async function enterAllT1() {
  for (const attempt of [1, 2, 3]) {
    await saveTestResult(t1, 'free15', attempt, { value: 7.8 + attempt / 10 })
    await saveTestResult(t1, 'breast15', attempt, { value: 9 + attempt / 10 })
  }
  await saveTestResult(t1, 'free50', 1, { value: 27.5 })
  await saveTestResult(t1, 'breast50', 1, { value: 34.2 })
}

describe('test entry', () => {
  it('creates one test session per planned session, with its code, week and readiness', async () => {
    await saveTestSession(t1, { meal: '11:30 pasta', caffeine: false })
    await saveTestSession(t1, { notes: 'Lane to myself' })
    expect(await db.testSessions.toArray()).toEqual([
      expect.objectContaining({
        id: TS1, code: 'T1', weekPlanId: 'week-1-0', blockId: 'block-1', date: '2026-11-30',
        readinessId: 'rdy-2026-11-30', meal: '11:30 pasta', caffeine: false, notes: 'Lane to myself',
      }),
    ])
    expect(await db.outbox.get(`testSessions:${TS1}`)).toBeDefined()
  })

  it('points a postponed test at that day’s readiness', async () => {
    await saveReadiness('2026-12-01', { sleep: 4 })
    await saveTestSession(t1, { date: '2026-12-01' })
    expect((await db.testSessions.get(TS1))?.readinessId).toBe('rdy-2026-12-01')
  })

  it('stores one result per test and attempt, video by default, with merging', async () => {
    await saveTestResult(t1, 'free15', 2, { value: 7.95 })
    await saveTestResult(t1, 'free15', 2, { breakoutM: 9 })
    await saveTestResult(t1, 'free15', 2, { value: 7.92 })
    const rows = await db.testResults.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: testResultIdFor(TS1, 'free15', 2), testKey: 'free15', attempt: 2, value: 7.92, breakoutM: 9,
      unit: 's', source: 'video', precision: 0.01,
    })
  })

  it('a pace-clock time gets ±1 s precision', async () => {
    await saveTestResult(t1, 'free50', 1, { value: 28, source: 'pace_clock' })
    expect(await db.testResults.get(testResultIdFor(TS1, 'free50', 1))).toMatchObject({ source: 'pace_clock', precision: 1 })
    await saveTestResult(t1, 'free50', 1, { source: 'video' })
    expect((await db.testResults.get(testResultIdFor(TS1, 'free50', 1)))?.precision).toBe(0.01)
  })

  it('keeps array fields lined up with the battery, null where blank', async () => {
    await saveTestArrayValue(t1, 'free50', 1, 'strokeCounts', 1, 18)
    await saveTestArrayValue(t1, 'free50', 1, 'udkCounts', 0, 5)
    const r = await db.testResults.get(testResultIdFor(TS1, 'free50', 1))
    expect(r?.strokeCounts).toEqual([null, 18])
    expect(r?.udkCounts).toEqual([5, null])
    await saveTestArrayValue(t1, 'free50', 1, 'strokeCounts', 1, undefined)
    expect((await db.testResults.get(testResultIdFor(TS1, 'free50', 1)))?.strokeCounts).toBeUndefined()
    await expect(saveTestArrayValue(t1, 'free50', 1, 'splits', 3, 1)).rejects.toThrow()
  })

  it('jumps and lifts get their own units', async () => {
    const t4 = (await db.plannedSessions.get('ps-2026-12-05-am'))!
    await saveTestResult(t4, 'ncm', 1, { frames: 120, fps: 240, value: 30.7, source: 'video', precision: 0.5 })
    await saveTestResult(t4, 'squat', 1, { weight: 100, reps: 5, rir: 1 })
    const [lift, ncm] = await db.testResults.orderBy('id').reverse().toArray()
    expect(ncm).toMatchObject({ unit: 'cm', value: 30.7, precision: 0.5, source: 'video' })
    expect(lift).toMatchObject({ unit: 'kg', weight: 100, reps: 5, rir: 1, source: 'manual' })
  })
})

describe('discarding test results', () => {
  it('deletes the results and conditions, puts the test back to planned and keeps readiness', async () => {
    await saveReadiness('2026-11-30', { sleep: 4 })
    await saveTestSession(t1, { meal: '11:30 pasta' })
    await enterAllT1()
    await finishTest(t1)
    expect(await status()).toBe('done')
    await discardTestSession(T1)
    expect(await db.testSessions.count()).toBe(0)
    expect(await db.testResults.count()).toBe(0)
    expect(await status()).toBe('planned')
    expect(await db.readiness.get('rdy-2026-11-30')).toBeDefined()
  })

  it('keeps a skipped test skipped', async () => {
    await enterAllT1()
    await setPlannedSkipped(T1, true)
    await discardTestSession(T1)
    expect(await status()).toBe('skipped')
    expect(await db.testResults.count()).toBe(0)
  })
})

describe('test status', () => {
  it('stays planned until the results are saved', async () => {
    await enterAllT1()
    expect(await status()).toBe('planned')
  })

  it('follows the session’s own tests: an added test must be entered too, a removed one no longer counts', async () => {
    await save('templateTests', { id: 'tt-mine', templateId: 'tpl-T1', order: 9, key: 'mine25', label: '25 Fly', kind: 'swim', attempts: 1 })
    await enterAllT1()
    await finishTest(t1)
    expect(await status()).toBe('partial')
    await saveTestResult(t1, 'mine25', 1, { value: 14.2 })
    expect(await status()).toBe('done')
    await remove('templateTests', ['tt-tpl-T1-breast50'])
    await saveTestResult(t1, 'free50', 1, { value: 27.4 })
    expect(await status()).toBe('done')
    await expect(saveTestResult(t1, 'breast50', 1, { value: 34 })).rejects.toThrow()
  })

  it('is partial with blanks and done when every main number is in', async () => {
    await saveTestResult(t1, 'free15', 1, { value: 7.9 })
    await finishTest(t1)
    expect(await status()).toBe('partial')
    await enterAllT1()
    expect(await status()).toBe('done')
  })

  it('isn’t changed by edits while skipped, and comes back on unskip', async () => {
    const t3 = (await db.plannedSessions.get(T3))!
    await saveTestResult(t3, 'free400', 1, { value: 320 })
    await finishTest(t3)
    await setPlannedSkipped(T3, true)
    await saveTestResult(t3, 'free200', 1, { value: 150 })
    expect(await status(T3)).toBe('skipped')
    await setPlannedSkipped(T3, false)
    expect(await status(T3)).toBe('partial')
  })
})
