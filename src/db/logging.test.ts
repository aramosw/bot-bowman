import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import {
  addExercise,
  discardSession,
  finishSession,
  keyForPlanned,
  removePlanned,
  reopenSession,
  saveSet,
  setPlannedSkipped,
  setOverride,
  setSkipped,
  substitute,
  type SessionKey,
} from './logging'
import { saveMany } from './repo'
import { seedIfEmpty } from './seed'

const PS = 'ps-2026-12-10-am' // Lower B, week 1
let key: SessionKey

const squat = { templateExerciseId: 'te-squat', exerciseId: 'ex-squat', order: 0 }
const calf = { templateExerciseId: 'te-calf', exerciseId: 'ex-calf', order: 1 }

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
  await saveMany('exercises', [
    { id: 'ex-squat', name: 'Back squat', unit: 'kg' },
    { id: 'ex-calf', name: 'Calf raise', unit: 'kg' },
    { id: 'ex-press', name: 'Leg press', unit: 'kg' },
  ])
  await saveMany('templateExercises', [
    { id: 'te-squat', templateId: 'tpl-LB', exerciseId: 'ex-squat', order: 0, sets: 2, repMin: 4, repMax: 6 },
    { id: 'te-calf', templateId: 'tpl-LB', exerciseId: 'ex-calf', order: 1, sets: 1, repMin: 8, repMax: 12 },
  ])
  key = keyForPlanned((await db.plannedSessions.get(PS))!)
})

const status = async () => (await db.plannedSessions.get(PS))?.status

describe('gym logging', () => {
  it('creates one session, log and set row per planned set, however often saved', async () => {
    await saveSet(key, squat, 1, { weight: 80 })
    await saveSet(key, squat, 1, { reps: 5 })
    expect(await db.sessions.count()).toBe(1)
    expect(await db.exerciseLogs.count()).toBe(1)
    expect(await db.setLogs.toArray()).toMatchObject([
      { id: 's-ps-2026-12-10-am-te-squat-1', weight: 80, reps: 5, exerciseId: 'ex-squat' },
    ])
  })

  it('marks the planned session done when every planned set is logged', async () => {
    await saveSet(key, squat, 1, { weight: 80, reps: 5 })
    await saveSet(key, squat, 2, { weight: 80, reps: 5 })
    await saveSet(key, calf, 1, { weight: 100, reps: 10 })
    expect(await status()).toBe('planned')
    await finishSession(key, { sessionRpe: 7, durationMin: 55 })
    expect(await status()).toBe('done')
    expect((await db.sessions.get(key.sessionId))?.srpe).toBe(385)
  })

  it('reopens a finished session, keeping its sets and RPE but not its load', async () => {
    await saveSet(key, squat, 1, { weight: 80, reps: 5 })
    await finishSession(key, { sessionRpe: 7, durationMin: 55 })
    await reopenSession(key.sessionId)
    expect(await status()).toBe('planned')
    const session = await db.sessions.get(key.sessionId)
    expect(session).toMatchObject({ sessionRpe: 7, durationMin: 55 })
    expect(session?.finishedAt).toBeUndefined()
    expect(session?.srpe).toBeUndefined()
    expect(await db.setLogs.count()).toBe(1)
    await finishSession(key, { sessionRpe: 7, durationMin: 55 })
    expect((await db.sessions.get(key.sessionId))?.srpe).toBe(385)
  })

  it('marks it partial when an exercise is skipped, and done again when unskipped and logged', async () => {
    await saveSet(key, squat, 1, { weight: 80, reps: 5 })
    await saveSet(key, squat, 2, { weight: 80, reps: 5 })
    await setSkipped(key, calf, true)
    await finishSession(key, { sessionRpe: 6, durationMin: 40 })
    expect(await status()).toBe('partial')
    await setSkipped(key, calf, false)
    await saveSet(key, calf, 1, { weight: 100, reps: 10 })
    expect(await status()).toBe('done')
  })

  it('records substitutes against the planned exercise', async () => {
    await substitute(key, calf, 'ex-press')
    await saveSet(key, calf, 1, { weight: 120, reps: 10 })
    const log = await db.exerciseLogs.get('s-ps-2026-12-10-am-te-calf')
    expect(log).toMatchObject({ status: 'substituted', exerciseId: 'ex-press', substitutedForExerciseId: 'ex-calf' })
    expect((await db.setLogs.get('s-ps-2026-12-10-am-te-calf-1'))?.exerciseId).toBe('ex-press')
  })

  it('adds unplanned exercises after the planned ones', async () => {
    await addExercise(key, 'ex-press')
    const logs = await db.exerciseLogs.toArray()
    expect(logs).toMatchObject([{ status: 'added', exerciseId: 'ex-press' }])
    expect(logs[0].order).toBeGreaterThanOrEqual(1000)
  })

  it('marks a whole session skipped and back', async () => {
    await setPlannedSkipped(PS, true)
    expect(await status()).toBe('skipped')
    await setPlannedSkipped(PS, false)
    expect(await status()).toBe('planned')
  })
})

describe('discarding a log', () => {
  it('deletes a finished session’s log and puts the planned session back to planned', async () => {
    await saveSet(key, squat, 1, { weight: 80, reps: 5 })
    await addExercise(key, 'ex-press')
    await finishSession(key, { sessionRpe: 7, durationMin: 55 })
    expect(await status()).not.toBe('planned')
    await discardSession(key.sessionId)
    expect(await db.sessions.count()).toBe(0)
    expect(await db.exerciseLogs.count()).toBe(0)
    expect(await db.setLogs.count()).toBe(0)
    expect(await status()).toBe('planned')
    expect(await db.outbox.get(`sessions:${key.sessionId}`)).toMatchObject({ deleted: true })
  })

  it('keeps a skipped session skipped', async () => {
    await saveSet(key, squat, 1, { weight: 80, reps: 5 })
    await setPlannedSkipped(PS, true)
    await discardSession(key.sessionId)
    expect(await status()).toBe('skipped')
    expect(await db.setLogs.count()).toBe(0)
  })

  it('removes an unplanned session entirely and leaves other sessions alone', async () => {
    await saveSet(key, squat, 1, { weight: 80, reps: 5 })
    const extra: SessionKey = { sessionId: 's-extra', date: '2026-12-12', slot: 'am' }
    await saveSet(extra, { templateExerciseId: 'te-x', exerciseId: 'ex-press', order: 0 }, 1, { weight: 100, reps: 10 })
    await discardSession('s-extra')
    expect((await db.sessions.toArray()).map((s) => s.id)).toEqual([key.sessionId])
    expect(await db.setLogs.count()).toBe(1)
  })
})

describe('removing a planned session', () => {
  it('takes it out of its week, with a log finished by mistake', async () => {
    await finishSession(key, { sessionRpe: 5, durationMin: 10 })
    expect(await removePlanned(PS)).toBe(true)
    expect(await db.plannedSessions.get(PS)).toBeUndefined()
    expect(await db.sessions.count()).toBe(0)
  })

  it('keeps one with a set entered', async () => {
    await saveSet(key, squat, 1, { weight: 80, reps: 5 })
    expect(await removePlanned(PS)).toBe(false)
    expect(await db.plannedSessions.get(PS)).toBeDefined()
    expect(await db.setLogs.count()).toBe(1)
  })
})

describe('week overrides', () => {
  it('changes targets for one planned session and drops empty overrides', async () => {
    await setOverride(PS, 'te-squat', { sets: 3, targetRir: 2 })
    expect((await db.plannedSessions.get(PS))?.overrides).toEqual({ 'te-squat': { sets: 3, targetRir: 2 } })
    expect((await db.plannedSessions.get('ps-2026-12-17-am'))?.overrides).toBeUndefined()
    await setOverride(PS, 'te-squat', { sets: undefined })
    expect((await db.plannedSessions.get(PS))?.overrides).toEqual({ 'te-squat': { targetRir: 2 } })
    await setOverride(PS, 'te-squat', { targetRir: undefined })
    expect((await db.plannedSessions.get(PS))?.overrides).toEqual({})
  })

  it('merges field by field, so quick edits of two fields both stick', async () => {
    await setOverride(PS, 'te-squat', { sets: 3 })
    await setOverride(PS, 'te-squat', { repMin: 4 })
    await setOverride(PS, 'te-squat', { note: 'Pause reps' })
    expect((await db.plannedSessions.get(PS))?.overrides).toEqual({ 'te-squat': { sets: 3, repMin: 4, note: 'Pause reps' } })
    await setOverride(PS, 'te-squat', undefined)
    expect((await db.plannedSessions.get(PS))?.overrides).toEqual({})
  })

  it('uses the overridden set count for the status', async () => {
    await setOverride(PS, 'te-squat', { sets: 1 })
    await saveSet(key, squat, 1, { weight: 80, reps: 5 })
    await saveSet(key, calf, 1, { weight: 100, reps: 10 })
    await finishSession(key, {})
    expect(await status()).toBe('done')
  })
})
