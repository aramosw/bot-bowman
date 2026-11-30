import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { claimDevice, unsyncedForOtherAccount } from './deviceOwner'
import { db } from './db'
import { saveMany } from './repo'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await saveMany('exercises', [{ id: 'ex-1', name: 'Back squat', unit: 'kg' }])
  await db.meta.put({ key: 'sync.cursor.a.exercises', value: '2026-11-30T00:00:00Z' })
  await db.meta.put({ key: 'plan.migrated', value: 'yes' })
})

describe('claimDevice', () => {
  it('adopts the data on a device nobody has signed in on', async () => {
    expect(await claimDevice('a', 'a@example.com')).toBe('adopted')
    expect(await db.exercises.count()).toBe(1)
    expect(await db.outbox.count()).toBe(1)
  })

  it('keeps everything when the same account signs in again', async () => {
    await claimDevice('a')
    expect(await claimDevice('a')).toBe('same')
    expect(await db.exercises.count()).toBe(1)
    expect(await db.meta.get('sync.cursor.a.exercises')).toBeDefined()
  })

  it('clears the data, outbox and sync state when another account signs in', async () => {
    await claimDevice('a', 'a@example.com')
    expect(await claimDevice('b', 'b@example.com')).toBe('switched')
    expect(await db.exercises.count()).toBe(0)
    expect(await db.outbox.count()).toBe(0)
    expect(await db.meta.get('sync.cursor.a.exercises')).toBeUndefined()
    expect((await db.meta.get('plan.migrated'))?.value).toBe('yes')
    expect((await db.meta.get('device.owner'))?.value).toBe('b')
  })
})

describe('unsyncedForOtherAccount', () => {
  it('counts pending changes only when another account would clear them', async () => {
    expect(await unsyncedForOtherAccount('b@example.com')).toBe(0)
    await claimDevice('a', 'a@example.com')
    expect(await unsyncedForOtherAccount(' A@example.com')).toBe(0)
    expect(await unsyncedForOtherAccount('b@example.com')).toBe(1)
  })
})
