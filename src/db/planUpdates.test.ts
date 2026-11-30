import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { applyPlanUpdates, swimSetId } from './planUpdates'
import { save } from './repo'
import { seedIfEmpty } from './seed'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
})

const templatesOn = async (weekId: string) =>
  (await db.plannedSessions.where('weekPlanId').equals(weekId).sortBy('date')).map((p) => p.templateId)

describe('applyPlanUpdates', () => {
  it('takes the gym sessions out of both test weeks and their layout', async () => {
    expect(await templatesOn('week-1-0')).toContain('tpl-UA')
    expect(await applyPlanUpdates()).toBe(true)
    expect(await templatesOn('week-1-0')).toEqual(['tpl-T1', 'tpl-T2', 'tpl-T3', 'tpl-T4'])
    expect(await templatesOn('week-1-8')).toEqual(['tpl-T1', 'tpl-T2', 'tpl-T3', 'tpl-T4'])
    expect((await db.blocks.get('block-1'))?.layouts?.test?.map((e) => e.templateId)).toEqual(['tpl-T1', 'tpl-T2', 'tpl-T3', 'tpl-T4'])
    expect(await templatesOn('week-1-1')).toContain('tpl-UA')
  })

  it('keeps a test-week gym session with sets logged', async () => {
    await save('sessions', {
      id: 's-1', plannedSessionId: 'ps-2026-12-01-am', templateId: 'tpl-UA', date: '2026-12-01', slot: 'am', kind: 'gym', startedAt: 1, origin: 'logger',
    })
    await save('setLogs', { id: 'set-1', sessionId: 's-1', exerciseLogId: 'el-1', exerciseId: 'ex-1', setNo: 1, weight: 40, reps: 8, carryForward: false, source: 'manual' })
    await applyPlanUpdates()
    expect(await templatesOn('week-1-0')).toContain('tpl-UA')
    expect(await templatesOn('week-1-0')).not.toContain('tpl-UB')
  })

  it('removes a test-week gym session finished by mistake, with its empty log', async () => {
    await save('sessions', {
      id: 's-ub', plannedSessionId: 'ps-2026-12-03-am', templateId: 'tpl-UB', date: '2026-12-03', slot: 'am', kind: 'gym', startedAt: 1, finishedAt: 2, origin: 'logger',
    })
    await db.plannedSessions.update('ps-2026-12-03-am', { status: 'done' })
    await applyPlanUpdates()
    expect(await templatesOn('week-1-0')).toEqual(['tpl-T1', 'tpl-T2', 'tpl-T3', 'tpl-T4'])
    expect(await db.sessions.get('s-ub')).toBeUndefined()
  })

  it('fills Swim 1 and Swim 3, with odd and even main sets and the deload', async () => {
    await applyPlanUpdates()
    expect(await db.templateSwimSets.where('templateId').equals('tpl-S1').count()).toBe(10)
    expect(await db.templateSwimSets.where('templateId').equals('tpl-S3').count()).toBe(10)
    const odd = await db.plannedSessions.get('ps-2026-12-07-pm')
    const even = await db.plannedSessions.get('ps-2026-12-14-pm')
    const deload = await db.plannedSessions.get('ps-2026-12-28-pm')
    expect(odd?.swimOverrides).toEqual({ [swimSetId('S1', 8)]: { omit: true } })
    expect(even?.swimOverrides).toEqual({ [swimSetId('S1', 7)]: { omit: true } })
    expect(deload?.swimOverrides?.[swimSetId('S1', 8)]?.reps).toBe(4)
    expect((await db.plannedSessions.get('ps-2027-01-01-pm'))?.swimOverrides?.[swimSetId('S3', 8)]?.reps).toBe(4)
  })

  it('leaves a swim the user has started filling, and runs once', async () => {
    await save('templateSwimSets', {
      id: 'mine', templateId: 'tpl-S1', order: 0, section: 'warmup', reps: 1, distanceM: 400, stroke: 'free', description: '',
    })
    await applyPlanUpdates()
    expect(await db.templateSwimSets.where('templateId').equals('tpl-S1').count()).toBe(1)
    expect((await db.plannedSessions.get('ps-2026-12-07-pm'))?.swimOverrides).toBeUndefined()
    expect(await applyPlanUpdates()).toBe(false)
  })
})
