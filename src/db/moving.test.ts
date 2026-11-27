import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { ensureSession, keyForPlanned, moveBack, moveBlocker, moveSession, setPlannedSkipped } from './logging'
import { seedIfEmpty } from './seed'

const LB = 'ps-2026-12-10-am' // Lower B, Thu of week 1

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
})

const get = async (id = LB) => (await db.plannedSessions.get(id))!

describe('moving a session (DASH-9)', () => {
  it('moves to another day of the week as moved, keeping where it was planned', async () => {
    expect(await moveSession(LB, '2026-12-12', 'am')).toBe(true)
    expect(await get()).toMatchObject({
      date: '2026-12-12',
      slot: 'am',
      status: 'moved',
      movedFromDate: '2026-12-10',
      movedFromSlot: 'am',
    })
    expect(await db.outbox.get(`plannedSessions:${LB}`)).toBeDefined()

    // Moved again: the first planned day is kept.
    await moveSession(LB, '2026-12-13', 'pm')
    expect(await get()).toMatchObject({ date: '2026-12-13', slot: 'pm', movedFromDate: '2026-12-10', movedFromSlot: 'am' })
  })

  it('moves back to the planned day and slot', async () => {
    await moveSession(LB, '2026-12-12', 'pm')
    expect(await moveBack(LB)).toBe(true)
    const p = await get()
    expect(p).toMatchObject({ date: '2026-12-10', slot: 'am', status: 'planned' })
    expect(p.movedFromDate).toBeUndefined()

    // Choosing the planned day again is also a move back.
    await moveSession(LB, '2026-12-12', 'pm')
    await moveSession(LB, '2026-12-10', 'am')
    expect(await get()).toMatchObject({ date: '2026-12-10', status: 'planned', movedFromDate: undefined })
  })

  it('stays within the week, and only before the session is started', async () => {
    expect(await moveSession(LB, '2026-12-14', 'am')).toBe(false)
    expect((await get()).date).toBe('2026-12-10')

    await ensureSession(keyForPlanned(await get()))
    expect(await moveBlocker(await get())).toBe('It has been started')
    expect(await moveSession(LB, '2026-12-12', 'am')).toBe(false)
  })

  it('logs a moved session on its new day', async () => {
    await moveSession(LB, '2026-12-12', 'am')
    const session = await ensureSession(keyForPlanned(await get()))
    expect(session.date).toBe('2026-12-12')
  })

  it('unskips a moved session back to moved', async () => {
    await moveSession(LB, '2026-12-12', 'am')
    await setPlannedSkipped(LB, true)
    expect(await moveBlocker(await get())).toBe("It's skipped")
    await setPlannedSkipped(LB, false)
    expect((await get()).status).toBe('moved')
  })
})
