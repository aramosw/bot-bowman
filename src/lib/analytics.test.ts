import { describe, expect, it } from 'vitest'
import type {
  Exercise,
  PlannedSession,
  Session,
  SetLog,
  SwimRep,
  SwimSetLog,
  TemplateSwimSet,
  TemplateTest,
  TestResult,
  TestSession,
  WeekPlan,
} from '../db/types'
import { adherence, e1rm, gymTrends, swimTrends, testHistory, testValue, withinNoise } from './analytics'

const week = (id: string, startDate: string, type: WeekPlan['type'] = 'test', weekNo = 0): WeekPlan => ({ id, blockId: 'b', weekNo, startDate, type })
const planned = (id: string, weekPlanId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, weekPlanId, templateId: 'tpl-T1', date, slot: 'pm', status: 'planned', ...extra,
})
const def = (key: string, extra: Partial<TemplateTest> = {}): TemplateTest => ({
  id: `def-${key}`, templateId: 'tpl-T1', order: 0, key, label: key, kind: 'swim', attempts: 1, ...extra,
})
const testSession = (p: PlannedSession): TestSession => ({
  id: `ts-${p.id}`, plannedSessionId: p.id, weekPlanId: p.weekPlanId, code: 'T1', date: p.date, readinessId: `rdy-${p.date}`,
})
const result = (p: PlannedSession, key: string, attempt: number, extra: Partial<TestResult>): TestResult => ({
  id: `ts-${p.id}-${key}-${attempt}`, testSessionId: `ts-${p.id}`, testKey: key, attempt, unit: 's', source: 'video', ...extra,
})

describe('e1rm', () => {
  it('uses reps plus RIR as effective reps (Epley)', () => {
    expect(e1rm(100, 5, 2)).toBe(123.3)
    expect(e1rm(100, 5)).toBe(116.7)
  })
})

describe('testValue', () => {
  it('takes the best time of repeated attempts, with their SD as noise', () => {
    const d = def('15free', { attempts: 3 })
    const p = planned('p1', 'w0', '2026-11-30')
    const v = testValue(d, [result(p, '15free', 1, { value: 7.9 }), result(p, '15free', 2, { value: 8.1 }), result(p, '15free', 3, { value: 8.0 })])!
    expect(v.value).toBe(7.9)
    expect(v.sd).toBeCloseTo(0.1)
    expect(v.precision).toBe(0.01)
  })

  it('gives a loaded lift its e1RM and a bodyweight lift its effective reps', () => {
    const p = planned('p1', 'w0', '2026-11-30')
    expect(testValue(def('squat', { kind: 'lift' }), [result(p, 'squat', 1, { unit: 'kg', weight: 100, reps: 5, rir: 2 })])).toMatchObject({ value: 123.3, unit: 'kg' })
    expect(testValue(def('pullup', { kind: 'lift', bodyweight: true }), [result(p, 'pullup', 1, { unit: 'kg', reps: 8, rir: 1 })])).toMatchObject({ value: 9, unit: 'reps' })
  })

  it('is undefined with nothing entered', () => {
    expect(testValue(def('50free'), [])).toBeUndefined()
  })
})

describe('withinNoise', () => {
  it('judges a change by the earlier SD when there were repeated attempts', () => {
    expect(withinNoise({ value: 7.9, unit: 's', sd: 0.1 }, { value: 7.85, unit: 's' })).toBe(true)
    expect(withinNoise({ value: 7.9, unit: 's', sd: 0.1 }, { value: 7.7, unit: 's' })).toBe(false)
  })

  it('otherwise by the coarser precision: a pace-clock time is ±1 s', () => {
    expect(withinNoise({ value: 30, unit: 's', precision: 0.01 }, { value: 29.5, unit: 's', precision: 1 })).toBe(true)
    expect(withinNoise({ value: 30, unit: 's', precision: 0.01 }, { value: 29.5, unit: 's', precision: 0.01 })).toBe(false)
  })

  it('has no verdict for lifts or values without a precision', () => {
    expect(withinNoise({ value: 120, unit: 'kg' }, { value: 125, unit: 'kg' })).toBeUndefined()
    expect(withinNoise({ value: 40, unit: 'cm' }, { value: 42, unit: 'cm' })).toBeUndefined()
  })
})

describe('testHistory', () => {
  it('compares each test with the last test week it was done, across blocks', () => {
    const weeks = [week('w9', '2027-02-01'), week('w0', '2026-11-30'), week('w4', '2026-12-28'), week('n1', '2026-12-07', 'normal')]
    const p0 = planned('p0', 'w0', '2026-11-30')
    const p4 = planned('p4', 'w4', '2026-12-28')
    const p9 = planned('p9', 'w9', '2027-02-01')
    const defs = [def('50free')]
    const results = [result(p0, '50free', 1, { value: 30 }), result(p9, '50free', 1, { value: 29.2 })]
    const h = testHistory(weeks, [p0, p4, p9], [p0, p4, p9].map(testSession), results, defs)

    expect(h.weeks.map((w) => w.week.id)).toEqual(['w0', 'w4', 'w9'])
    expect(h.weeks.map((w) => w.entered)).toEqual([true, false, true])
    expect(h.rows).toHaveLength(1)
    const [first, missed, last] = h.rows[0].cells
    expect(first.change).toBeUndefined()
    expect(missed.value).toBeUndefined()
    expect(last.change).toBe(-0.8)
    expect(last.withinNoise).toBe(false)
    expect(h.rows[0].lowerIsBetter).toBe(true)
  })
})

let n = 0
const session = (date: string, extra: Partial<Session> = {}): Session => ({
  id: `s${++n}`, date, slot: 'am', kind: 'gym', startedAt: n, finishedAt: n, origin: 'logger', ...extra,
})
const set = (s: Session, exerciseId: string, setNo: number, weight: number, reps: number, rir?: number): SetLog => ({
  id: `${s.id}-${exerciseId}-${setNo}`, sessionId: s.id, exerciseLogId: 'el', exerciseId, setNo, weight, reps, rir, carryForward: false, source: 'manual',
})
const SQUAT: Exercise = { id: 'squat', name: 'Back Squat', unit: 'kg', mainLift: true }

describe('gymTrends', () => {
  it('gives each session the best set e1RM and the RIR at the load used most often', () => {
    const a = session('2026-12-07')
    const b = session('2026-12-10')
    const c = session('2026-12-14')
    const later = session('2027-03-01')
    const sets = [
      set(a, 'squat', 1, 100, 6, 2), set(a, 'squat', 2, 105, 4, 1),
      set(b, 'squat', 1, 100, 6, 1),
      set(c, 'squat', 1, 100, 6, 3), set(c, 'squat', 2, 110, 3, 0),
      set(later, 'squat', 1, 200, 1, 0),
    ]
    const [trend] = gymTrends([a, b, c, later], sets, [SQUAT, { id: 'curl', name: 'Curl', unit: 'kg' }], '2026-12-07', '2027-01-31')
    expect(trend.exercise.id).toBe('squat')
    expect(trend.points.map((p) => p.e1rm)).toEqual([126.7, 123.3, 130])
    expect(trend.fixedLoad).toEqual({
      weight: 100,
      sets: [
        { date: '2026-12-07', reps: 6, rir: 2 },
        { date: '2026-12-10', reps: 6, rir: 1 },
        { date: '2026-12-14', reps: 6, rir: 3 },
      ],
    })
  })

  it('leaves out unfinished sessions and lifts not marked as main', () => {
    const open = session('2026-12-07', { finishedAt: undefined })
    expect(gymTrends([open], [set(open, 'squat', 1, 100, 5)], [SQUAT], '2026-12-01', '2026-12-31')[0].points).toEqual([])
    expect(gymTrends([], [], [{ ...SQUAT, mainLift: false }], '2026-12-01', '2026-12-31')).toEqual([])
  })
})

describe('swimTrends', () => {
  const tplSpeed: TemplateSwimSet = { id: 'tss-speed', templateId: 'S1', order: 0, section: 'speed', reps: 4, distanceM: 15, stroke: 'free', description: '' }
  const tplBreast: TemplateSwimSet = { id: 'tss-br', templateId: 'S2', order: 1, section: 'aerobic', reps: 6, distanceM: 100, stroke: 'breast', description: '' }
  const log = (s: Session, t: TemplateSwimSet, extra: Partial<SwimSetLog> = {}): SwimSetLog => ({
    id: `${s.id}-${t.id}`, sessionId: s.id, templateSwimSetId: t.id, order: 0, section: t.section, description: '', detailLevel: 'per_rep',
    status: 'done', source: 'video', precisionS: 0.01, ...extra,
  })
  const rep = (l: SwimSetLog, repNo: number, timeS: number, strokeCount?: number, source: SwimRep['source'] = 'video'): SwimRep => ({
    id: `${l.id}-${repNo}`, sessionId: l.sessionId, swimSetLogId: l.id, repNo, timeS, strokeCount, source, precisionS: 0.01,
  })

  it('finds speed bests, stroke count against time and breaststroke aerobic pace', () => {
    const a = session('2026-12-07', { kind: 'swim' })
    const b = session('2026-12-09', { kind: 'swim' })
    const la = log(a, tplSpeed)
    const lb = log(b, tplSpeed)
    const br = log(a, tplBreast)
    const sum = log(b, tplBreast, { detailLevel: 'summary', firstS: 100, lastS: 104, scFirst: 9, scLast: 11, source: 'pace_clock' })
    const reps = [
      rep(la, 1, 8.2, 9), rep(la, 2, 8.0, 10), rep(la, 3, 8.4, 10),
      rep(lb, 1, 7.9, 9, 'pace_clock'),
      rep(br, 1, 96, 8), rep(br, 2, 98, 8),
    ]
    const t = swimTrends([a, b], [la, lb, br, sum], reps, [tplSpeed, tplBreast], '2026-12-01', '2026-12-31')

    expect(t.speedBests).toEqual([
      { label: '15 m free', points: [{ date: '2026-12-07', value: 8.0, paceClock: false }, { date: '2026-12-09', value: 7.9, paceClock: true }] },
    ])
    expect(t.strokeVsPace.map((g) => [g.label, g.points.length])).toEqual([['15 m free', 4]])
    expect(t.breastAerobic).toEqual([
      { date: '2026-12-07', pace100S: 97, strokeCount: 8, paceClock: false },
      { date: '2026-12-09', pace100S: 102, strokeCount: 10, paceClock: true },
    ])
  })

  it('leaves out skipped blocks and blocks added without a template set', () => {
    const a = session('2026-12-07', { kind: 'swim' })
    const skipped = log(a, tplSpeed, { status: 'skipped' })
    const added = { ...log(a, tplSpeed), id: 'added', templateSwimSetId: undefined }
    const t = swimTrends([a], [skipped, added], [rep(skipped, 1, 8), rep(added, 1, 8)], [tplSpeed], '2026-12-01', '2026-12-31')
    expect(t.speedBests).toEqual([])
  })
})

describe('adherence', () => {
  it('counts sessions done or partly done out of those due by today, week by week', () => {
    const weeks = [week('w1', '2026-12-07', 'normal', 1), week('w2', '2026-12-14', 'normal', 2), week('w3', '2026-12-21', 'normal', 3)]
    const sessions = [
      planned('a', 'w1', '2026-12-07', { status: 'done' }),
      planned('b', 'w1', '2026-12-09', { status: 'skipped' }),
      planned('c', 'w1', '2026-12-11', { status: 'partial' }),
      planned('d', 'w2', '2026-12-14', { status: 'done' }),
      planned('e', 'w2', '2026-12-16', { status: 'planned' }),
      planned('f', 'w2', '2026-12-18', { status: 'planned' }),
    ]
    expect(adherence(weeks, sessions, '2026-12-16').map((w) => [w.week.id, w.done, w.skipped, w.due])).toEqual([
      ['w1', 2, 1, 3],
      ['w2', 1, 0, 2],
    ])
  })
})
