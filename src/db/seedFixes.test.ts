import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { fixSeededNames } from './seedFixes'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('fixSeededNames', () => {
  it('title-cases the old seeded names and queues them for sync', async () => {
    await db.sessionTemplates.bulkPut([
      { id: 'tpl-S3', code: 'S3', name: 'Swim 3 · Skills + speed', kind: 'swim' },
      { id: 'tpl-T1', code: 'T1', name: 'T1 · Speed test', kind: 'test' },
      { id: 'tpl-T4', code: 'T4', name: 'T4 · Gym tests', kind: 'test' },
    ])
    await fixSeededNames()
    expect((await db.sessionTemplates.get('tpl-S3'))?.name).toBe('Swim 3 · Skills + Speed')
    expect((await db.sessionTemplates.get('tpl-T1'))?.name).toBe('T1 · Speed Test')
    expect((await db.sessionTemplates.get('tpl-T4'))?.name).toBe('T4 · Gym Tests')
    expect(await db.outbox.count()).toBe(3)
  })

  it('leaves names the user changed, and does nothing the second time', async () => {
    await db.sessionTemplates.bulkPut([
      { id: 'tpl-T2', code: 'T2', name: 'T2 · 100 m tests', kind: 'test' },
      { id: 'tpl-T3', code: 'T3', name: 'T3 · Aerobic test', kind: 'test' },
    ])
    await fixSeededNames()
    await fixSeededNames()
    expect((await db.sessionTemplates.get('tpl-T2'))?.name).toBe('T2 · 100 m tests')
    expect((await db.sessionTemplates.get('tpl-T3'))?.name).toBe('T3 · Aerobic Test')
    expect(await db.outbox.count()).toBe(1)
  })
})
