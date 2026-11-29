import { describe, expect, it } from 'vitest'
import type { Block, PlannedSession, WeekPlan } from '../db/types'
import {
  blockAt,
  blockEnd,
  isMonday,
  isTouched,
  lastWeekNo,
  layoutFor,
  layoutWeek,
  nextBlockAfter,
  overlapsBlock,
  previousBlockBefore,
  slotLabel,
  upcomingMonday,
} from './blocks'

const b1: Block = { id: 'b1', name: 'Block 1', startDate: '2026-11-30', endDate: '2027-01-31' }
const b2: Block = { id: 'b2', name: 'Block 2', startDate: '2027-02-15', endDate: '2027-04-11' }

describe('blocks', () => {
  it('ends on the last week’s Sunday', () => {
    expect(blockEnd('2026-11-30', 9)).toBe('2027-01-31')
    expect(isMonday('2026-11-30')).toBe(true)
    expect(isMonday('2026-12-01')).toBe(false)
    expect(upcomingMonday('2026-11-29')).toBe('2026-11-30')
    expect(upcomingMonday('2026-11-30')).toBe('2026-11-30')
  })

  it('finds the block of a date, and the blocks either side of a gap', () => {
    expect(blockAt([b1, b2], '2027-01-31')?.id).toBe('b1')
    expect(blockAt([b1, b2], '2027-02-07')).toBeUndefined()
    expect(nextBlockAfter([b2, b1], '2027-02-07')?.id).toBe('b2')
    expect(previousBlockBefore([b1, b2], '2027-02-07')?.id).toBe('b1')
  })

  it('spots overlaps, but not with itself', () => {
    expect(overlapsBlock([b1, b2], '2027-01-25', '2027-02-14')?.id).toBe('b1')
    expect(overlapsBlock([b1, b2], '2027-02-01', '2027-02-14')).toBeUndefined()
    expect(overlapsBlock([b1], '2026-11-30', '2027-02-07', 'b1')).toBeUndefined()
  })

  it('labels slots with the block’s times, or the slot alone', () => {
    expect(slotLabel({ am: '08:00', pm: ' ' }, 'am')).toBe('AM · 08:00')
    expect(slotLabel({ am: '08:00', pm: ' ' }, 'pm')).toBe('PM')
    expect(slotLabel(undefined, 'am')).toBe('AM')
  })

  it('uses the training layout for a deload without its own', () => {
    const normal = [{ day: 0, slot: 'am' as const, templateId: 'g' }]
    expect(layoutFor({ normal }, 'deload')).toBe(normal)
    expect(layoutFor({ normal, deload: [] }, 'deload')).toEqual([])
    expect(layoutFor({ normal }, 'test')).toEqual([])
  })

  it('lays out a week in day and slot order', () => {
    const week: WeekPlan = { id: 'w', blockId: 'b1', weekNo: 1, startDate: '2026-12-07', type: 'normal' }
    let n = 0
    const planned = layoutWeek(
      week,
      [
        { day: 2, slot: 'pm', templateId: 's2' },
        { day: 0, slot: 'pm', templateId: 's1' },
        { day: 0, slot: 'am', templateId: 'g1' },
        { day: 9, slot: 'am', templateId: 'x' },
      ],
      () => `ps-${n++}`,
    )
    expect(planned.map((p) => `${p.date} ${p.slot} ${p.templateId}`)).toEqual([
      '2026-12-07 am g1',
      '2026-12-07 pm s1',
      '2026-12-09 pm s2',
    ])
    expect(planned.every((p) => p.status === 'planned' && p.weekPlanId === 'w')).toBe(true)
  })

  it('counts a session as touched once logged, skipped, moved or changed for its week', () => {
    const p: PlannedSession = { id: 'p', weekPlanId: 'w', templateId: 't', date: '2026-12-07', slot: 'am', status: 'planned' }
    expect(isTouched(p, new Set())).toBe(false)
    expect(isTouched(p, new Set(['p']))).toBe(true)
    expect(isTouched({ ...p, status: 'skipped' }, new Set())).toBe(true)
    expect(isTouched({ ...p, movedFromDate: '2026-12-08' }, new Set())).toBe(true)
    expect(isTouched({ ...p, overrides: { x: { sets: 2 } } }, new Set())).toBe(true)
    expect(isTouched({ ...p, overrides: {} }, new Set())).toBe(false)
  })

  it('gives a block’s week count as its highest week number', () => {
    const w = (id: string, blockId: string, weekNo: number): WeekPlan => ({ id, blockId, weekNo, startDate: '2026-11-30', type: 'normal' })
    expect(lastWeekNo([w('a', 'b1', 0), w('b', 'b1', 8), w('c', 'b2', 3)], 'b1')).toBe(8)
  })
})
