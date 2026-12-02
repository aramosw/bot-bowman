import { describe, expect, it } from 'vitest'
import type { Session, TestSession } from '../db/types'
import { testLoad, weeklyLoad } from './load'

let n = 0
const s = (date: string, kind: Session['kind'], srpe?: number): Session => ({
  id: `s${++n}`, date, slot: 'am', kind, startedAt: n, origin: 'logger', srpe,
})

describe('weeklyLoad', () => {
  const sessions = [
    s('2026-11-23', 'gym', 300),
    s('2026-11-23', 'swim', 500),
    s('2026-11-27', 'gym', 400),
    s('2026-11-30', 'gym', 350),
    s('2026-11-30', 'swim', 600),
    s('2026-12-02', 'swim', 550),
    s('2026-12-02', 'test'),
    s('2026-12-04', 'gym', 999),
  ]

  it('sums logged sRPE by kind, this week to date and last week', () => {
    const w = weeklyLoad(sessions, '2026-11-30', '2026-12-02')
    expect(w.thisWeek).toEqual({ gym: 350, swim: 1150, total: 1500 })
    expect(w.lastWeek).toEqual({ gym: 700, swim: 500, total: 1200 })
    expect(w.lastWeekToDate).toEqual({ gym: 300, swim: 500, total: 800 })
    expect(w.sessionCount).toBe(3)
    expect(w.days[0]).toEqual({ date: '2026-11-30', gym: 350, swim: 600, total: 950 })
    expect(w.days[4].total).toBe(999)
  })

  it('counts the whole week for a past week', () => {
    expect(weeklyLoad(sessions, '2026-11-30', '2026-12-20').thisWeek.total).toBe(2499)
  })
})

describe('testLoad', () => {
  const t = (date: string, srpe?: number, loadKind?: TestSession['loadKind']): TestSession => ({
    id: `ts${++n}`, plannedSessionId: 'p', weekPlanId: 'w', code: 'T1', date, readinessId: `rdy-${date}`, srpe, loadKind,
  })

  it('counts test sessions with an sRPE towards swim or gym', () => {
    const entries = testLoad([t('2026-11-30', 600, 'swim'), t('2026-12-01', 400, 'gym'), t('2026-12-02')])
    const w = weeklyLoad(entries, '2026-11-30', '2026-12-06')
    expect(w.thisWeek).toEqual({ gym: 400, swim: 600, total: 1000 })
  })
})
