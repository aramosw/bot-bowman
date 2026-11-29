import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { STARTER_TESTS } from '../lib/starterPlan'
import { db } from './db'
import { migratedTestId, migratePlan } from './planMigration'
import { remove } from './repo'
import { buildSeed } from './seed'
import { decide } from '../sync/merge'
import { syncOnce } from '../sync/engine'
import { FakeRemote } from '../sync/fakeRemote'
import { toRemote } from '../sync/mapping'
import { bootstrap } from '../sync/engine'

/** A device seeded before 29 Nov 2026: the old rows, no tests, layouts or times. */
async function oldSeed() {
  const seed = buildSeed()
  await db.blocks.bulkPut(seed.blocks)
  await db.weekPlans.bulkPut(seed.weekPlans)
  await db.sessionTemplates.bulkPut(seed.sessionTemplates)
  await db.plannedSessions.bulkPut(seed.plannedSessions)
  await db.meta.put({ key: 'seedVersion', value: '1' })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('migratePlan', () => {
  it('gives T1–T4 the former battery, keeping the result keys', async () => {
    await oldSeed()
    await migratePlan()
    const t1 = await db.templateTests.where('templateId').equals('tpl-T1').sortBy('order')
    expect(t1.map((t) => t.key)).toEqual(['free15', 'breast15', 'free50', 'breast50'])
    expect(t1[0]).toMatchObject({ id: 'tt-tpl-T1-free15', label: '15 m Free', attempts: 3, updatedAt: 1 })
    const all = await db.templateTests.count()
    expect(all).toBe(Object.values(STARTER_TESTS).flat().length)
  })

  it('adds the former layouts and times to block 1, one tick after the seeded row', async () => {
    await oldSeed()
    await db.blocks.update('block-1', { updatedAt: 1234 })
    await migratePlan()
    const block = await db.blocks.get('block-1')
    expect(block?.slotTimes).toEqual({ am: '08:00', pm: '14:00' })
    expect(block?.updatedAt).toBe(1235)
    expect(block?.layouts?.normal).toHaveLength(7)
    expect(block?.layouts?.normal?.[0]).toEqual({ day: 0, slot: 'am', templateId: 'tpl-LA' })
    expect(block?.layouts?.test?.map((e) => e.templateId)).toEqual(['tpl-T1', 'tpl-UA', 'tpl-T2', 'tpl-UB', 'tpl-T3', 'tpl-T4'])
    expect(block?.layouts?.deload).toBeUndefined()
    const pending = await db.outbox.get('blocks:block-1')
    expect(pending?.at).toBe(1235)
  })

  it('orders the seeded templates as the Plan tab did, and leaves weeks and sessions alone', async () => {
    await oldSeed()
    const before = { weeks: await db.weekPlans.toArray(), planned: await db.plannedSessions.toArray() }
    await migratePlan()
    const order = (await db.sessionTemplates.toArray()).sort((a, b) => a.order! - b.order!).map((t) => t.code)
    expect(order).toEqual(['LA', 'UA', 'LB', 'UB', 'S1', 'S2', 'S3', 'T1', 'T2', 'T3', 'T4'])
    expect(await db.weekPlans.toArray()).toEqual(before.weeks)
    expect(await db.plannedSessions.toArray()).toEqual(before.planned)
  })

  it('runs once: a test removed afterwards stays removed, and user edits stay', async () => {
    await oldSeed()
    await migratePlan()
    await remove('templateTests', [migratedTestId('tpl-T3', 'free400')])
    await db.blocks.update('block-1', { slotTimes: { am: '07:30', pm: '13:00' } })
    await migratePlan()
    expect(await db.templateTests.get(migratedTestId('tpl-T3', 'free400'))).toBeUndefined()
    expect((await db.blocks.get('block-1'))?.slotTimes).toEqual({ am: '07:30', pm: '13:00' })
  })

  it('leaves test sessions that already have tests, and waits on an empty device', async () => {
    await migratePlan()
    expect(await db.meta.get('migration.userDefinedPlan')).toBeUndefined()
    await oldSeed()
    await db.templateTests.put({ id: 'mine', templateId: 'tpl-T2', order: 0, key: 'k', label: 'Mine', kind: 'swim', attempts: 1 })
    await migratePlan()
    expect((await db.templateTests.where('templateId').equals('tpl-T2').toArray()).map((t) => t.id)).toEqual(['mine'])
  })

  it('loses to a real edit from another device on pull', () => {
    // An upgraded row is queued at 1; any real write (a ms timestamp) wins and drops the pending copy.
    expect(decide({ localExists: true, localUpdatedAt: 1, pendingAt: 1, remoteUpdatedAt: 5, remoteDeleted: false })).toEqual({
      action: 'put',
      clearPending: true,
    })
  })

  it('survives the server’s seeded block being pulled again, and reaches the server (29 Nov 2026 bug)', async () => {
    // The server holds block 1 as seeded (updatedAt 0) and was the last block row this device pulled,
    // so the 2-minute overlap pulls it again on every sync. A tie went to the server and wiped the upgrade.
    await oldSeed()
    const remote = new FakeRemote()
    await remote.upsert('blocks', [toRemote('blocks', (await db.blocks.get('block-1'))!, 'u')])
    await bootstrap('u')
    await syncOnce(remote, 'u')
    await migratePlan()
    await syncOnce(remote, 'u')
    await syncOnce(remote, 'u')
    expect((await db.blocks.get('block-1'))?.layouts?.normal).toHaveLength(7)
    expect(remote.rows('blocks')[0]).toMatchObject({ updated_at: 1, slot_times: { am: '08:00', pm: '14:00' } })
  })

  it('repairs a block 1 a device already upgraded and then lost, at the next start', async () => {
    await oldSeed()
    await migratePlan()
    const { layouts: _l, slotTimes: _t, ...bare } = (await db.blocks.get('block-1'))!
    await db.blocks.put({ ...bare, updatedAt: 0 })
    await migratePlan()
    expect((await db.blocks.get('block-1'))?.slotTimes).toEqual({ am: '08:00', pm: '14:00' })
  })
})
