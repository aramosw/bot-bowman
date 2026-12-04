import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { weeksOf } from '../lib/blocks'
import {
  addNamedLayout,
  addWeek,
  applyPattern,
  createBlock,
  customiseWeek,
  deleteBlock,
  deleteNamedLayout,
  moveBlockStart,
  relayoutWeeksNotStarted,
  removeLastWeek,
  setWeekLayout,
  setWeekType,
  updateBlock,
  updateNamedLayout,
} from './blocks'
import { db } from './db'
import { setPlannedSkipped } from './logging'
import { patch } from './repo'
import { seedIfEmpty } from './seed'
import type { WeekLayouts } from './types'

const layouts: WeekLayouts = {
  normal: [
    { day: 0, slot: 'am', templateId: 'tpl-LA' },
    { day: 2, slot: 'pm', templateId: 'tpl-S2' },
  ],
  test: [{ day: 0, slot: 'pm', templateId: 'tpl-T1' }],
}

const plannedOf = async (weekId: string) =>
  (await db.plannedSessions.where('weekPlanId').equals(weekId).toArray()).map((p) => `${p.date} ${p.slot} ${p.templateId}`).sort()

async function weeks(blockId: string) {
  return weeksOf(await db.weekPlans.toArray(), blockId)
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
})

describe('blocks', () => {
  it('creates a block after a gap, its weeks laid out by type', async () => {
    const id = await createBlock({
      name: 'Block 2', startDate: '2027-02-15', weeks: 3, layouts,
      weekTypes: [{ type: 'normal' }, { type: 'deload' }, { type: 'test', notes: 'Retest' }],
    })
    const block = await db.blocks.get(id)
    expect(block).toMatchObject({ startDate: '2027-02-15', endDate: '2027-03-07' })
    const [w1, w2, w3] = await weeks(id)
    expect([w1.weekNo, w2.weekNo, w3.weekNo]).toEqual([1, 2, 3])
    expect(w3).toMatchObject({ type: 'test', notes: 'Retest' })
    expect(await plannedOf(w1.id)).toEqual(['2027-02-15 am tpl-LA', '2027-02-17 pm tpl-S2'])
    expect(await plannedOf(w2.id)).toEqual(['2027-02-22 am tpl-LA', '2027-02-24 pm tpl-S2']) // deload uses training
    expect(await plannedOf(w3.id)).toEqual(['2027-03-01 pm tpl-T1'])
  })

  it('refuses overlaps and non-Monday starts', async () => {
    await expect(createBlock({ name: 'X', startDate: '2027-01-25', weeks: 2 })).rejects.toThrow(/overlaps Block 1/)
    await expect(createBlock({ name: 'X', startDate: '2027-02-02', weeks: 2 })).rejects.toThrow(/Monday/)
    expect(await db.blocks.count()).toBe(1)
  })

  it('re-lays out a week when its type changes, keeping touched sessions', async () => {
    const id = await createBlock({ name: 'B2', startDate: '2027-02-15', weeks: 2, layouts })
    const [w1] = await weeks(id)
    const la = (await db.plannedSessions.where('weekPlanId').equals(w1.id).toArray()).find((p) => p.templateId === 'tpl-LA')!
    await setPlannedSkipped(la.id, true)
    await setWeekType(w1.id, 'test')
    expect(await plannedOf(w1.id)).toEqual(['2027-02-15 am tpl-LA', '2027-02-15 pm tpl-T1'])
  })

  it('updates the weeks not started after a layout change', async () => {
    const id = await createBlock({ name: 'B2', startDate: '2027-02-15', weeks: 2, layouts })
    await updateBlock(id, { layouts: { normal: [{ day: 4, slot: 'am', templateId: 'tpl-UB' }] } })
    const [w1, w2] = await weeks(id)
    expect(await relayoutWeeksNotStarted(id, '2027-02-16')).toBe(1)
    expect(await plannedOf(w1.id)).toEqual(['2027-02-15 am tpl-LA', '2027-02-17 pm tpl-S2'])
    expect(await plannedOf(w2.id)).toEqual(['2027-02-26 am tpl-UB'])
  })

  it('adds and removes weeks at the end', async () => {
    const id = await createBlock({ name: 'B2', startDate: '2027-02-15', weeks: 1, layouts })
    await addWeek(id)
    expect((await weeks(id)).map((w) => w.weekNo)).toEqual([1, 2])
    expect((await db.blocks.get(id))?.endDate).toBe('2027-02-28')
    await removeLastWeek(id)
    expect((await weeks(id)).map((w) => w.weekNo)).toEqual([1])
    expect((await db.blocks.get(id))?.endDate).toBe('2027-02-21')
    await expect(removeLastWeek(id)).rejects.toThrow(/at least one week/)
  })

  it('won’t remove, move or delete what is touched', async () => {
    await expect(removeLastWeek('block-1')).resolves.toBeUndefined()
    await patch('plannedSessions', 'ps-2027-01-18-am', { overrides: { x: { sets: 2 } } }) // week 7
    await expect(removeLastWeek('block-1')).rejects.toThrow(/Week 7 can't be removed/)
    await expect(moveBlockStart('block-1', '2026-12-07')).rejects.toThrow(/can't move/)
    await expect(deleteBlock('block-1')).rejects.toThrow(/can't be deleted/)
  })

  it('moves an untouched block, sessions and all, and deletes one', async () => {
    const id = await createBlock({ name: 'B2', startDate: '2027-02-15', weeks: 1, layouts })
    await moveBlockStart(id, '2027-03-01')
    const [w1] = await weeks(id)
    expect(w1.startDate).toBe('2027-03-01')
    expect(await plannedOf(w1.id)).toEqual(['2027-03-01 am tpl-LA', '2027-03-03 pm tpl-S2'])
    await deleteBlock(id)
    expect(await db.blocks.get(id)).toBeUndefined()
    expect(await db.weekPlans.where('blockId').equals(id).count()).toBe(0)
    expect(await db.plannedSessions.where('weekPlanId').equals(w1.id).count()).toBe(0)
  })
})

describe('named layouts', () => {
  const fast = [{ day: 2, slot: 'pm' as const, templateId: 'tpl-S3' }]

  it('lays out a week from the layout it follows, and keeps that through a re-layout', async () => {
    const id = await createBlock({ name: 'B2', startDate: '2027-02-15', weeks: 3, layouts })
    const speed = await addNamedLayout(id, 'Speed Phase')
    expect((await db.blocks.get(id))?.namedLayouts?.[0]).toMatchObject({ name: 'Speed Phase', entries: layouts.normal })
    await updateNamedLayout(id, speed, { entries: fast })
    const [w1, w2, w3] = await weeks(id)
    const la = (await db.plannedSessions.where('weekPlanId').equals(w2.id).toArray()).find((p) => p.templateId === 'tpl-LA')!
    await setPlannedSkipped(la.id, true)
    await setWeekLayout(w2.id, speed)
    expect(await plannedOf(w2.id)).toEqual(['2027-02-22 am tpl-LA', '2027-02-24 pm tpl-S3']) // the skipped one stays
    await updateBlock(id, { layouts: { normal: [{ day: 4, slot: 'am', templateId: 'tpl-UB' }] } })
    await relayoutWeeksNotStarted(id, '2027-02-01')
    expect(await plannedOf(w1.id)).toEqual(['2027-02-19 am tpl-UB'])
    expect(await plannedOf(w2.id)).toEqual(['2027-02-22 am tpl-LA', '2027-02-24 pm tpl-S3'])
    expect(await plannedOf(w3.id)).toEqual(['2027-03-05 am tpl-UB'])
  })

  it('applies a pattern, changing only the weeks whose layout changes', async () => {
    const id = await createBlock({ name: 'B2', startDate: '2027-02-15', weeks: 4, layouts, weekTypes: [{ type: 'normal' }, { type: 'deload' }] })
    const b = await addNamedLayout(id, 'B', fast)
    expect(await applyPattern(id, 1, 4, [undefined, b])).toBe(1) // weeks 1 and 3 already Training; week 2 is a deload
    const [w1, w2, w3, w4] = await weeks(id)
    expect([w1, w2, w3, w4].map((w) => w.layoutId)).toEqual([undefined, undefined, undefined, b])
    expect(await plannedOf(w4.id)).toEqual(['2027-03-10 pm tpl-S3'])
    expect(await applyPattern(id, 1, 4, [undefined, b])).toBe(0)
  })

  it('customises a week without changing its sessions, and a deleted layout sends weeks back to Training', async () => {
    const id = await createBlock({ name: 'B2', startDate: '2027-02-15', weeks: 2, layouts })
    const [w1, w2] = await weeks(id)
    const before = await plannedOf(w2.id)
    const own = await customiseWeek(w2.id)
    expect((await db.weekPlans.get(w2.id))?.layoutId).toBe(own)
    expect((await db.blocks.get(id))?.namedLayouts?.find((l) => l.id === own)?.name).toBe('Week 2')
    expect(await plannedOf(w2.id)).toEqual(before)
    await expect(setWeekType(w1.id, 'test').then(() => customiseWeek(w1.id))).rejects.toThrow(/Training weeks/)
    await updateNamedLayout(id, own, { entries: fast })
    await relayoutWeeksNotStarted(id, '2027-02-01')
    expect(await plannedOf(w2.id)).toEqual(['2027-02-24 pm tpl-S3'])
    await deleteNamedLayout(id, own, '2027-02-01')
    expect((await db.weekPlans.get(w2.id))?.layoutId).toBeUndefined()
    expect((await db.blocks.get(id))?.namedLayouts).toBeUndefined()
    expect(await plannedOf(w2.id)).toEqual(before)
  })

  it('copies named layouts into a new block, and new weeks start on Training', async () => {
    const named = [{ id: 'lay-x', name: 'Speed Phase', entries: fast }]
    const id = await createBlock({ name: 'B2', startDate: '2027-02-15', weeks: 1, layouts, namedLayouts: named })
    expect((await db.blocks.get(id))?.namedLayouts).toEqual(named)
    await addWeek(id)
    const [, w2] = await weeks(id)
    expect(w2.layoutId).toBeUndefined()
    expect(await plannedOf(w2.id)).toEqual(['2027-02-22 am tpl-LA', '2027-02-24 pm tpl-S2'])
  })
})
