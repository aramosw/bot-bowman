import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { weeksOf } from '../lib/blocks'
import { db } from './db'
import { hasNoPlan, loadStarter } from './starter'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('starter plan', () => {
  it('is only offered on a device with no plan', async () => {
    expect(await hasNoPlan()).toBe(true)
    await loadStarter('2027-03-01')
    expect(await hasNoPlan()).toBe(false)
  })

  it('loads Week 0 tests, eight weeks with a deload and a retest, on the chosen Monday', async () => {
    const id = await loadStarter('2027-03-01')
    const block = await db.blocks.get(id)
    expect(block).toMatchObject({ startDate: '2027-03-01', endDate: '2027-05-02', slotTimes: { am: '08:00', pm: '14:00' } })
    const weeks = weeksOf(await db.weekPlans.toArray(), id)
    expect(weeks.map((w) => `${w.weekNo}${w.type[0]}`)).toEqual(['0t', '1n', '2n', '3n', '4d', '5n', '6n', '7n', '8t'])
    const templates = new Map((await db.sessionTemplates.toArray()).map((t) => [t.id, t.code]))
    const week1 = (await db.plannedSessions.where('weekPlanId').equals(weeks[1].id).toArray())
      .map((p) => `${p.date} ${p.slot} ${templates.get(p.templateId)}`)
      .sort()
    expect(week1).toEqual(['2027-03-08 am LA', '2027-03-08 pm S1', '2027-03-10 am UA', '2027-03-10 pm S2', '2027-03-11 am LB', '2027-03-12 am UB', '2027-03-12 pm S3'])
    expect(await db.templateTests.count()).toBe(15)
    expect(await db.outbox.count()).toBeGreaterThan(0)
  })

  it('uses fresh ids, so a second load adds rather than overwrites', async () => {
    await loadStarter('2027-03-01')
    await expect(loadStarter('2027-03-01')).rejects.toThrow(/overlaps/)
    await loadStarter('2027-06-07')
    expect(await db.sessionTemplates.count()).toBe(22)
    expect(await db.blocks.count()).toBe(2)
  })
})
