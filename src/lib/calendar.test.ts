import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import {
  blockRange,
  calendarRange,
  canStep,
  countdownLabel,
  emptyWeek,
  monthGrid,
  nextTestWeek,
  resolveWeek,
  sessionsByDay,
  stepPeriod,
  switchView,
  weekAt,
  weekDays,
  weekLabel,
  weekMeta,
} from './calendar'

const { weekPlans, plannedSessions } = buildSeed()
const range = blockRange(weekPlans)!

describe('blockRange', () => {
  it('runs from Week 0 Monday to Week 8 Sunday', () => {
    expect(range).toEqual({ start: '2026-11-30', end: '2027-01-31' })
  })
})

describe('before or after the block', () => {
  it('stretches the calendar to take in today', () => {
    expect(calendarRange(weekPlans, '2026-11-29')).toEqual({ start: '2026-11-29', end: '2027-01-31' })
    expect(calendarRange(weekPlans, '2027-02-10')).toEqual({ start: '2026-11-30', end: '2027-02-10' })
    expect(calendarRange(weekPlans, '2026-12-09')).toEqual(range)
  })

  it('finds no plan week outside the block, and an empty one stands in', () => {
    expect(weekAt(weekPlans, '2026-11-29')).toBeUndefined()
    expect(weekAt(weekPlans, '2026-11-30')?.weekNo).toBe(0)
    const off = emptyWeek('2026-11-29')
    expect(off.startDate).toBe('2026-11-23')
    expect(sessionsByDay(off, plannedSessions)['2026-11-29']).toEqual({})
  })

  it('lets today’s week step forward into the block but no further back', () => {
    const stretched = calendarRange(weekPlans, '2026-11-29')!
    expect(canStep('week', '2026-11-23', 1, stretched)).toBe(true)
    expect(canStep('week', '2026-11-23', -1, stretched)).toBe(false)
  })
})

describe('monthGrid', () => {
  it('fills Monday-start rows, spilling into the months either side', () => {
    const rows = monthGrid('2026-12')
    expect(rows).toHaveLength(5)
    expect(rows[0][0]).toBe('2026-11-30')
    expect(rows[4][6]).toBe('2027-01-03')
    expect(rows.every((r) => r.length === 7)).toBe(true)
  })

  it('uses six rows when the month needs them', () => {
    const rows = monthGrid('2026-11') // 1 Nov 2026 is a Sunday
    expect(rows).toHaveLength(6)
    expect(rows[0][6]).toBe('2026-11-01')
    expect(rows[5][0]).toBe('2026-11-30')
  })
})

describe('stepPeriod and canStep', () => {
  it.each([
    ['day', '2026-12-09', 1, '2026-12-10'],
    ['day', '2026-12-01', -1, '2026-11-30'],
    ['week', '2026-12-09', 1, '2026-12-14'],
    ['week', '2026-12-09', -1, '2026-11-30'],
    ['month', '2026-12-09', 1, '2027-01-01'],
    ['month', '2026-12-09', -1, '2026-11-01'],
    ['month', '2027-01-31', -1, '2026-12-01'],
  ] as const)('%s %s %i → %s', (view, date, delta, expected) => {
    expect(stepPeriod(view, date, delta)).toBe(expected)
  })

  it('stops at the block edges', () => {
    expect(canStep('day', '2026-11-30', -1, range)).toBe(false)
    expect(canStep('day', '2027-01-31', 1, range)).toBe(false)
    expect(canStep('week', '2026-12-02', -1, range)).toBe(false)
    expect(canStep('week', '2027-01-25', 1, range)).toBe(false)
    expect(canStep('month', '2026-11-30', -1, range)).toBe(false)
    expect(canStep('month', '2027-01-10', 1, range)).toBe(false)
  })

  it('allows a month that only touches the block', () => {
    expect(canStep('month', '2026-12-09', -1, range)).toBe(true) // November holds 30 Nov
    expect(canStep('week', '2026-12-09', 1, range)).toBe(true)
  })
})

describe('switchView', () => {
  it('keeps today when it is in the period on show', () => {
    expect(switchView('week', '2026-12-07', '2026-12-09', range)).toBe('2026-12-09')
    expect(switchView('month', '2026-12-01', '2026-12-30', range)).toBe('2026-12-30')
  })

  it('otherwise uses the first day of the period', () => {
    expect(switchView('week', '2026-12-14', '2026-12-09', range)).toBe('2026-12-14')
    expect(switchView('month', '2027-01-01', '2026-12-09', range)).toBe('2027-01-01')
  })

  it('stays inside the block', () => {
    expect(switchView('month', '2026-11-01', '2026-11-28', range)).toBe('2026-11-30')
  })
})

describe('resolveWeek', () => {
  it.each([
    ['2026-11-30', 0, 'within'],
    ['2026-12-06', 0, 'within'],
    ['2026-12-28', 4, 'within'],
    ['2027-01-03', 4, 'within'],
    ['2027-01-31', 8, 'within'],
    ['2026-11-27', 0, 'before'],
    ['2027-02-10', 8, 'after'],
  ])('%s → week %i (%s)', (date, weekNo, position) => {
    const resolved = resolveWeek(weekPlans, date)
    expect(resolved?.week.weekNo).toBe(weekNo)
    expect(resolved?.position).toBe(position)
  })

  it('finds a gap between blocks', () => {
    const block2 = { id: 'w2-1', blockId: 'b2', weekNo: 1, startDate: '2027-02-15', type: 'normal' as const }
    expect(resolveWeek([...weekPlans, block2], '2027-02-03')).toMatchObject({ position: 'gap', week: { weekNo: 8 } })
    expect(resolveWeek([...weekPlans, block2], '2027-02-16')).toMatchObject({ position: 'within', week: { id: 'w2-1' } })
  })

  it('returns undefined with no weeks', () => {
    expect(resolveWeek([], '2026-12-01')).toBeUndefined()
  })
})

describe('sessionsByDay', () => {
  it('lays out a training week with rest days', () => {
    const week = weekPlans[1]
    const days = sessionsByDay(week, plannedSessions)
    expect(Object.keys(days)).toEqual(weekDays(week))
    expect(days['2026-12-07'].am?.map((s) => s.templateId)).toEqual(['tpl-LA'])
    expect(days['2026-12-07'].pm?.map((s) => s.templateId)).toEqual(['tpl-S1'])
    expect(days['2026-12-08']).toEqual({}) // Tuesday rest
    expect(days['2026-12-10'].pm).toBeUndefined()
  })

  it('keeps two sessions that share a slot after a move', () => {
    const week = weekPlans[1]
    const moved = plannedSessions.map((s) => (s.id === 'ps-2026-12-07-pm' ? { ...s, date: '2026-12-09' } : s))
    expect(sessionsByDay(week, moved)['2026-12-09'].pm?.map((s) => s.templateId)).toEqual(['tpl-S1', 'tpl-S2'])
  })
})

describe('nextTestWeek and labels', () => {
  it('counts down to the baseline from before the block', () => {
    const c = nextTestWeek(weekPlans, '2026-11-27')
    expect(c?.week.weekNo).toBe(0)
    expect(c?.daysUntil).toBe(3)
    expect(countdownLabel(c!)).toBe('Baseline tests in 3 days')
  })

  it('reports the current test week as now', () => {
    const c = nextTestWeek(weekPlans, '2026-12-02')
    expect(countdownLabel(c!)).toBe('Baseline tests now')
    expect(countdownLabel({ ...c!, week: { ...c!.week, notes: undefined } })).toBe('Test Week now')
  })

  it('counts down to the retest in weeks', () => {
    const c = nextTestWeek(weekPlans, '2026-12-07')
    expect(c?.week.weekNo).toBe(8)
    expect(countdownLabel(c!)).toBe('Retest in 7 weeks')
  })

  it('has no countdown after the block', () => {
    expect(nextTestWeek(weekPlans, '2027-02-01')).toBeUndefined()
  })

  it('labels weeks by number and type', () => {
    expect(weekLabel(weekPlans[4], 8)).toBe('Week 4/8 · Deload')
    expect(weekLabel(weekPlans[0], 8)).toBe('Week 0/8 · Test Week')
    expect(weekMeta(weekPlans[1], 8)).toBe('Week 1 of 8 · Training')
    expect(weekMeta(weekPlans[1])).toBe('Week 1 · Training')
  })
})
