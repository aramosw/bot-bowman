import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { orderBlocks, plannedSwimSets, type PlannedSwimSet } from '../lib/swimPlan'
import { db } from './db'
import { discardSession, finishSession, keyForPlanned, type SessionKey } from './logging'
import { saveMany } from './repo'
import { seedIfEmpty } from './seed'
import {
  addSwimSet,
  addTemplateBlock,
  moveTemplateBlock,
  removeSwimSet,
  saveSwimRep,
  saveSwimSet,
  setSwimOverride,
  setSwimStatus,
} from './swimLogging'

const PS = 'ps-2026-12-09-pm' // Swim 2, week 1
let key: SessionKey
let sets: PlannedSwimSet[]

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
  await db.outbox.clear()
  await saveMany('templateSwimSets', [
    { id: 'tss-wu', templateId: 'tpl-S2', section: 'warmup', order: 0, reps: 1, distanceM: 300, stroke: 'free', description: '' },
    { id: 'tss-kick', templateId: 'tpl-S2', section: 'warmup', order: 1, reps: 4, distanceM: 50, stroke: 'breast', description: 'kick on back' },
    { id: 'tss-speed', templateId: 'tpl-S2', section: 'speed', order: 0, reps: 6, distanceM: 15, stroke: 'breast', description: '', intervalS: 120 },
    { id: 'tss-main', templateId: 'tpl-S2', section: 'main', order: 0, reps: 12, distanceM: 50, stroke: 'breast', description: '', restS: 20 },
  ])
  const planned = (await db.plannedSessions.get(PS))!
  key = keyForPlanned(planned)
  sets = plannedSwimSets(planned, await db.templateSwimSets.toArray())
})

const status = async () => (await db.plannedSessions.get(PS))?.status
const set = (id: string) => sets.find((s) => s.id === id)!
/** The two warm-up blocks, done as planned. */
async function warmUpDone(status: 'done' | 'open' = 'done') {
  await setSwimStatus(key, { set: set('tss-wu') }, status)
  await setSwimStatus(key, { set: set('tss-kick') }, status)
}

async function logAll() {
  await warmUpDone()
  await saveSwimSet(key, { set: set('tss-speed') }, { firstS: 8, lastS: 9 })
  await saveSwimSet(key, { set: set('tss-main') }, { firstS: 45, lastS: 47, scFirst: 8, scLast: 9, setRpe: 7 })
}

describe('swim logging', () => {
  it('logs a block as planned in one tap, one row per block', async () => {
    await setSwimStatus(key, { set: set('tss-wu') }, 'done')
    await setSwimStatus(key, { set: set('tss-wu') }, 'done')
    const logs = await db.swimSetLogs.toArray()
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({
      id: 's-ps-2026-12-09-pm-tss-wu',
      section: 'warmup',
      detailLevel: 'as_planned',
      status: 'done',
      description: '300 m free',
    })
    expect(await db.sessions.get(key.sessionId)).toMatchObject({ kind: 'swim', plannedSessionId: PS })
  })

  it('opens a timed block in summary entry and an old main set as aerobic', async () => {
    await saveSwimSet(key, { set: set('tss-main') }, { firstS: 45 })
    expect(await db.swimSetLogs.get('s-ps-2026-12-09-pm-tss-main')).toMatchObject({ section: 'aerobic', detailLevel: 'summary' })
  })

  it('still counts a warm-up logged as a whole section before blocks', async () => {
    await saveSwimSet(key, { set: set('tss-speed') }, { firstS: 8, lastS: 9 })
    await saveSwimSet(key, { set: set('tss-main') }, { firstS: 45 })
    await db.swimSetLogs.put({
      id: 's-ps-2026-12-09-pm-warmup',
      sessionId: key.sessionId,
      section: 'warmup',
      order: 0,
      description: '300 m free | 4 × 50 m breast · kick on back',
      detailLevel: 'as_planned',
      status: 'done',
      source: 'pace_clock',
      precisionS: 1,
    })
    await finishSession(key, { sessionRpe: 6, durationMin: 90 })
    expect(await status()).toBe('done')
  })

  it('stores a summary with source and precision (SWIM-3, SWIM-6)', async () => {
    await saveSwimSet(key, { set: set('tss-main') }, { firstS: 45, lastS: 47, scFirst: 8, scLast: 9, setRpe: 7 })
    expect(await db.swimSetLogs.get('s-ps-2026-12-09-pm-tss-main')).toMatchObject({
      detailLevel: 'summary',
      source: 'pace_clock',
      precisionS: 1,
      reps: 12,
      distanceM: 50,
      description: '12 × 50 m breast · 20 s rest',
    })
  })

  it('discards a swim log: blocks, reps and the session go, the swim is planned again', async () => {
    const ref = { set: set('tss-speed') }
    await saveSwimSet(key, ref, { detailLevel: 'per_rep' })
    await saveSwimRep(key, ref, 1, { timeS: 8.4 })
    await addSwimSet({ ...key, kind: 'swim' }, { section: 'kick', reps: 4, distanceM: 50, stroke: 'breast', description: '' })
    await finishSession({ ...key, kind: 'swim' }, { sessionRpe: 6, durationMin: 80 })
    await discardSession(key.sessionId)
    expect(await db.sessions.count()).toBe(0)
    expect(await db.swimSetLogs.count()).toBe(0)
    expect(await db.swimReps.count()).toBe(0)
    expect(await status()).toBe('planned')
  })

  it('stores reps by number and carries the set source to them (SWIM-2)', async () => {
    const ref = { set: set('tss-speed') }
    await saveSwimSet(key, ref, { detailLevel: 'per_rep' })
    await saveSwimRep(key, ref, 1, { timeS: 8.4 })
    await saveSwimRep(key, ref, 1, { strokeCount: 4 })
    await saveSwimRep(key, ref, 2, { timeS: 8.6 })
    await saveSwimSet(key, ref, { source: 'video' })
    const reps = await db.swimReps.orderBy('id').toArray()
    expect(reps).toMatchObject([
      { id: 's-ps-2026-12-09-pm-tss-speed-1', repNo: 1, timeS: 8.4, strokeCount: 4, source: 'video', precisionS: 0.01 },
      { id: 's-ps-2026-12-09-pm-tss-speed-2', repNo: 2, timeS: 8.6, source: 'video', precisionS: 0.01 },
    ])
  })

  it('queues every write for sync', async () => {
    await logAll()
    await saveSwimRep(key, { set: set('tss-speed') }, 1, { timeS: 8 })
    const tables = new Set((await db.outbox.toArray()).map((e) => e.table))
    expect(tables).toEqual(new Set(['sessions', 'swimSetLogs', 'swimReps', 'templateSwimSets']))
  })

  it('marks the session done when every block is logged', async () => {
    await logAll()
    expect(await status()).toBe('planned')
    await finishSession(key, { sessionRpe: 6, durationMin: 90 })
    expect(await status()).toBe('done')
    expect((await db.sessions.get(key.sessionId))?.srpe).toBe(540)
  })

  it('is partial when a set is skipped, missing or has no values', async () => {
    await logAll()
    await setSwimStatus(key, { set: set('tss-speed') }, 'skipped')
    await finishSession(key, { sessionRpe: 6, durationMin: 90 })
    expect(await status()).toBe('partial')
    await saveSwimSet(key, { set: set('tss-speed') }, { status: 'done' })
    expect(await status()).toBe('done')
    await setSwimStatus(key, { set: set('tss-kick') }, 'open')
    expect(await status()).toBe('partial')
  })

  it('counts an empty timed block as not logged', async () => {
    await warmUpDone()
    await saveSwimSet(key, { set: set('tss-speed') }, { detailLevel: 'per_rep' })
    await saveSwimSet(key, { set: set('tss-main') }, { firstS: 45 })
    await finishSession(key, { sessionRpe: 6, durationMin: 90 })
    expect(await status()).toBe('partial')
  })

  it('ignores blocks left out this week', async () => {
    await warmUpDone()
    await saveSwimSet(key, { set: set('tss-main') }, { firstS: 45 })
    await setSwimOverride(PS, 'tss-speed', { omit: true })
    await finishSession(key, { sessionRpe: 6, durationMin: 90 })
    expect(await status()).toBe('done')
    await setSwimOverride(PS, 'tss-speed', undefined)
    expect(await status()).toBe('partial')
    expect((await db.plannedSessions.get(PS))?.swimOverrides).toEqual({})
  })

  it('merges this week’s changes field by field', async () => {
    await setSwimOverride(PS, 'tss-main', { reps: 8 })
    await setSwimOverride(PS, 'tss-main', { distanceM: 75 })
    await setSwimOverride(PS, 'tss-main', { description: '2 × (4 × 75)' })
    await setSwimOverride(PS, 'tss-main', { reps: undefined })
    expect((await db.plannedSessions.get(PS))?.swimOverrides).toEqual({
      'tss-main': { distanceM: 75, description: '2 × (4 × 75)' },
    })
  })

  it('adds and removes an unplanned block, after the planned ones', async () => {
    const id = await addSwimSet(key, { section: 'aerobic', reps: 4, distanceM: 100, stroke: 'free', description: 'extra' })
    await saveSwimRep(key, { logId: id }, 1, { timeS: 80 })
    expect(await db.swimSetLogs.get(id)).toMatchObject({ description: '4 × 100 m free · extra', detailLevel: 'summary', section: 'aerobic' })
    expect((await db.swimSetLogs.get(id))!.order).toBeGreaterThanOrEqual(10_000)
    await removeSwimSet(key, id)
    expect(await db.swimSetLogs.get(id)).toBeUndefined()
    expect(await db.swimReps.count()).toBe(0)
    expect(await db.outbox.get(`swimSetLogs:${id}`)).toMatchObject({ deleted: true })
  })
})

describe('template blocks', () => {
  const order = async () => orderBlocks(await db.templateSwimSets.where('templateId').equals('tpl-S2').toArray()).map((b) => b.id)

  it('adds a block at the end and numbers an older template on the way', async () => {
    await addTemplateBlock('tpl-S2', 'pull')
    const blocks = orderBlocks(await db.templateSwimSets.where('templateId').equals('tpl-S2').toArray())
    expect(blocks.map((b) => b.order)).toEqual([0, 1, 2, 3, 4])
    expect(blocks.slice(0, 4).map((b) => b.id)).toEqual(['tss-wu', 'tss-kick', 'tss-speed', 'tss-main'])
    expect(blocks[4]).toMatchObject({ section: 'pull', reps: 1, distanceM: 100 })
  })

  it('moves a block past another, whatever its type', async () => {
    await moveTemplateBlock('tpl-S2', 'tss-main', -1)
    await moveTemplateBlock('tpl-S2', 'tss-main', -1)
    expect(await order()).toEqual(['tss-wu', 'tss-main', 'tss-kick', 'tss-speed'])
    await moveTemplateBlock('tpl-S2', 'tss-wu', -1) // already first
    expect(await order()).toEqual(['tss-wu', 'tss-main', 'tss-kick', 'tss-speed'])
  })
})
