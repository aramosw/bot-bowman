import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import {
  countdownLabel,
  nextTestWeek,
  resolveWeek,
  sessionsByDay,
  weekDays,
  weekLabel,
} from './calendar'

const { weekPlans, plannedSessions } = buildSeed()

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
  })

  it('counts down to the retest in weeks', () => {
    const c = nextTestWeek(weekPlans, '2026-12-07')
    expect(c?.week.weekNo).toBe(8)
    expect(countdownLabel(c!)).toBe('Retest week in 7 weeks')
  })

  it('has no countdown after the block', () => {
    expect(nextTestWeek(weekPlans, '2027-02-01')).toBeUndefined()
  })

  it('labels weeks by number and type', () => {
    expect(weekLabel(weekPlans[4])).toBe('Week 4/8 · Deload')
    expect(weekLabel(weekPlans[0])).toBe('Week 0/8 · Test week')
  })
})
