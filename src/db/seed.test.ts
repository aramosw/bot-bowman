import { describe, expect, it } from 'vitest'
import { weekdayIndex } from '../lib/dates'
import { buildSeed } from './seed'

describe('buildSeed', () => {
  const seed = buildSeed()

  it('covers Week 0 to week 8, 30 Nov 2026 to 31 Jan 2027', () => {
    expect(seed.blocks[0]).toMatchObject({ startDate: '2026-11-30', endDate: '2027-01-31' })
    expect(seed.weekPlans.map((w) => w.weekNo)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(seed.weekPlans.every((w) => weekdayIndex(w.startDate) === 0)).toBe(true)
  })

  it('marks the test weeks and the Christmas deload', () => {
    const types = Object.fromEntries(seed.weekPlans.map((w) => [w.weekNo, w.type]))
    expect(types).toEqual({
      0: 'test', 1: 'normal', 2: 'normal', 3: 'normal', 4: 'deload',
      5: 'normal', 6: 'normal', 7: 'normal', 8: 'test',
    })
    expect(seed.weekPlans.find((w) => w.weekNo === 4)?.startDate).toBe('2026-12-28')
  })

  it('places 7 sessions in training weeks and 6 in test weeks', () => {
    for (const week of seed.weekPlans) {
      const count = seed.plannedSessions.filter((s) => s.weekPlanId === week.id).length
      expect(count).toBe(week.type === 'test' ? 6 : 7)
    }
  })

  it('follows the weekly template', () => {
    const week1 = seed.plannedSessions.filter((s) => s.weekPlanId === 'week-1-1')
    const codes = week1.map((s) => `${s.date} ${s.slot} ${s.templateId}`)
    expect(codes).toEqual([
      '2026-12-07 am tpl-LA',
      '2026-12-07 pm tpl-S1',
      '2026-12-09 am tpl-UA',
      '2026-12-09 pm tpl-S2',
      '2026-12-10 am tpl-LB',
      '2026-12-11 am tpl-UB',
      '2026-12-11 pm tpl-S3',
    ])
  })

  it('keeps lower-body gym out of test weeks until the Saturday gym tests', () => {
    const week0 = seed.plannedSessions.filter((s) => s.weekPlanId === 'week-1-0')
    expect(week0.map((s) => s.templateId)).toEqual([
      'tpl-T1', 'tpl-UA', 'tpl-T2', 'tpl-UB', 'tpl-T3', 'tpl-T4',
    ])
    expect(week0.at(-1)?.date).toBe('2026-12-05')
  })

  it('gives every planned session a unique id and a known template', () => {
    const ids = new Set(seed.plannedSessions.map((s) => s.id))
    expect(ids.size).toBe(seed.plannedSessions.length)
    const templateIds = new Set(seed.sessionTemplates.map((t) => t.id))
    expect(seed.plannedSessions.every((s) => templateIds.has(s.templateId))).toBe(true)
  })
})
