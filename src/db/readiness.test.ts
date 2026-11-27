import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { isComplete, saveReadiness } from './readiness'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('readiness', () => {
  it('keeps one check per day and merges answers', async () => {
    await saveReadiness('2026-12-07', { sleep: 4 })
    await saveReadiness('2026-12-07', { soreness: 2, stress: 3 })
    expect(await db.readiness.count()).toBe(1)
    const r = await db.readiness.get('rdy-2026-12-07')
    expect(r).toMatchObject({ sleep: 4, soreness: 2, stress: 3, motivation: 0 })
    expect(isComplete(r)).toBe(false)
    await saveReadiness('2026-12-07', { motivation: 5 })
    expect(isComplete(await db.readiness.get('rdy-2026-12-07'))).toBe(true)
  })

  it('clears an answer back to unanswered', async () => {
    await saveReadiness('2026-12-07', { sleep: 4, soreness: 2, stress: 3, motivation: 5 })
    await saveReadiness('2026-12-07', { sleep: 0 })
    const r = await db.readiness.get('rdy-2026-12-07')
    expect(r?.sleep).toBe(0)
    expect(isComplete(r)).toBe(false)
  })
})
