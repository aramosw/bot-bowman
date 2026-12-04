// Two devices are simulated one after the other on the same local database: "switching device"
// wipes it and re-seeds, as a fresh install on the laptop would.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { finishSession, keyForPlanned, saveSet, type SessionKey } from '../db/logging'
import type { Block } from '../db/types'
import { remove, saveMany } from '../db/repo'
import { seedIfEmpty } from '../db/seed'
import { syncOnce } from './engine'
import { FakeRemote } from './fakeRemote'
import { toRemote } from './mapping'

const USER = 'user-1'
const PS = 'ps-2026-12-10-am'
const squat = { templateExerciseId: 'te-squat', exerciseId: 'ex-squat', order: 0 }
let remote: FakeRemote

async function freshDevice() {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
}

async function logLowerB(): Promise<SessionKey> {
  await saveMany('exercises', [{ id: 'ex-squat', name: 'Back squat', unit: 'kg' }])
  await saveMany('templateExercises', [
    { id: 'te-squat', templateId: 'tpl-LB', exerciseId: 'ex-squat', order: 0, sets: 2, repMin: 4, repMax: 6 },
  ])
  const key = keyForPlanned((await db.plannedSessions.get(PS))!)
  await saveSet(key, squat, 1, { weight: 80, reps: 5 })
  await saveSet(key, squat, 2, { weight: 80, reps: 5 })
  await finishSession(key, { sessionRpe: 7, durationMin: 50 })
  return key
}

beforeEach(async () => {
  remote = new FakeRemote()
  await freshDevice()
})

describe('sync', () => {
  it('carries a logged session to a second device without duplicates', async () => {
    await logLowerB()
    await syncOnce(remote, USER)
    expect(await db.outbox.count()).toBe(0)
    expect(remote.rows('sessions')).toHaveLength(1)
    expect(remote.rows('set_logs')).toHaveLength(2)

    await freshDevice() // the laptop
    await syncOnce(remote, USER)
    expect(await db.sessions.count()).toBe(1)
    expect(await db.setLogs.count()).toBe(2)
    expect(await db.exercises.count()).toBe(1)
    expect((await db.plannedSessions.get(PS))?.status).toBe('done')
    expect(await db.plannedSessions.count()).toBe(61)
    expect(await db.outbox.count()).toBe(0)
    // The laptop's seeded copy of the planned session didn't overwrite the phone's "done".
    expect(remote.rows('planned_sessions').find((r) => r.id === PS)?.status).toBe('done')
  })

  it('keeps offline changes and pushes them once on reconnect', async () => {
    const key = await logLowerB()
    await syncOnce(remote, USER)

    remote.offline = true
    await saveSet(key, squat, 2, { reps: 6 })
    await expect(syncOnce(remote, USER)).rejects.toThrow('Failed to fetch')
    expect(await db.outbox.count()).toBeGreaterThan(0)

    remote.offline = false
    await syncOnce(remote, USER)
    await syncOnce(remote, USER)
    expect(remote.rows('set_logs')).toHaveLength(2)
    expect(remote.rows('set_logs').find((r) => r.id === 's-ps-2026-12-10-am-te-squat-2')?.reps).toBe(6)
    expect(await db.outbox.count()).toBe(0)
  })

  it('applies the newer of two devices’ edits to the same set', async () => {
    const key = await logLowerB()
    await syncOnce(remote, USER)
    const phoneDb = await db.setLogs.toArray()

    await freshDevice()
    await syncOnce(remote, USER)
    await saveSet(key, squat, 1, { weight: 82.5 }) // laptop edit, later
    await syncOnce(remote, USER)

    // An older edit from the phone, arriving late, loses.
    const stale = { ...phoneDb.find((s) => s.setNo === 1)!, weight: 70, updatedAt: phoneDb[0].updatedAt! - 1 }
    await remote.upsert('set_logs', [toRemote('setLogs', stale, USER)])
    await syncOnce(remote, USER)
    expect((await db.setLogs.get('s-ps-2026-12-10-am-te-squat-1'))?.weight).toBe(82.5)
  })

  it('syncs deletions', async () => {
    await logLowerB()
    await syncOnce(remote, USER)
    await remove('setLogs', ['s-ps-2026-12-10-am-te-squat-2'])
    await syncOnce(remote, USER)
    expect(remote.rows('set_logs').find((r) => r.id === 's-ps-2026-12-10-am-te-squat-2')?.deleted).toBe(true)

    await freshDevice()
    await syncOnce(remote, USER)
    expect(await db.setLogs.count()).toBe(1)
  })

  describe('when the app learns new columns', () => {
    const layouts = [{ id: 'lay-speed', name: 'Speed Phase', entries: [] }]

    /**
     * A device in the state an older app version left it in: it pulled the block when the server
     * already had named layouts, kept the row without them, and its cursor moved past the row.
     */
    async function staleDevice(): Promise<Block> {
      await syncOnce(remote, USER)
      const block = (await db.blocks.toArray())[0]
      await remote.upsert('blocks', [toRemote('blocks', { ...block, namedLayouts: layouts, updatedAt: block.updatedAt! + 1 } as Block, USER)])
      await syncOnce(remote, USER)
      expect((await db.blocks.get(block.id))?.namedLayouts).toEqual(layouts)
      await db.blocks.update(block.id, { namedLayouts: undefined }) // dropped by the old fromRemote
      return (await db.blocks.get(block.id))!
    }

    it('keeps rows already pulled while the columns stay the same', async () => {
      const block = await staleDevice()
      await syncOnce(remote, USER)
      expect((await db.blocks.get(block.id))?.namedLayouts).toBeUndefined()
    })

    it('pulls the table again and fills in the missing columns', async () => {
      const block = await staleDevice()
      await db.meta.update(`sync.cursor.${USER}.blocks`, { value: '2099-01-01T00:00:00.000Z' })
      await db.meta.delete(`sync.columns.${USER}.blocks`)
      await syncOnce(remote, USER)
      expect((await db.blocks.get(block.id))?.namedLayouts).toEqual(layouts)
      expect(remote.rows('blocks').find((r) => r.id === block.id)?.named_layouts).toEqual(layouts)
      expect(await db.outbox.count()).toBe(0)
    })

    it('keeps a newer unpushed local change', async () => {
      const block = await staleDevice()
      await db.meta.put({ key: `sync.columns.${USER}.blocks`, value: 'id,name' })
      await saveMany('blocks', [{ ...block, name: 'Edited Offline' }])
      await syncOnce(remote, USER)
      expect((await db.blocks.get(block.id))?.name).toBe('Edited Offline')
      expect(remote.rows('blocks').find((r) => r.id === block.id)?.name).toBe('Edited Offline')
    })
  })
})
