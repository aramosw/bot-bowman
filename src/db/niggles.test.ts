import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { isOpenNiggle } from '../lib/fatigue'
import { db } from './db'
import { flagNiggle, reopenNiggle, resolveNiggle } from './niggles'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('niggles', () => {
  it('flags, resolves and reopens a niggle, queued for sync', async () => {
    const id = await flagNiggle({ bodyArea: ' Knee ', severity: 2, startDate: '2026-12-02' })
    let n = (await db.niggles.get(id))!
    expect(n.bodyArea).toBe('Knee')
    expect(isOpenNiggle(n, '2026-12-05')).toBe(true)
    expect(await db.outbox.get(`niggles:${id}`)).toBeDefined()

    await resolveNiggle(id, '2026-12-04')
    n = (await db.niggles.get(id))!
    expect(n.endDate).toBe('2026-12-04')
    expect(isOpenNiggle(n, '2026-12-05')).toBe(false)

    await reopenNiggle(id)
    expect((await db.niggles.get(id))!.endDate).toBeUndefined()
  })

  it('never ends before it started', async () => {
    const id = await flagNiggle({ bodyArea: 'Hip', severity: 1, startDate: '2026-12-10' })
    await resolveNiggle(id, '2026-12-08')
    expect((await db.niggles.get(id))!.endDate).toBe('2026-12-10')
  })
})
