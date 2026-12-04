import { describe, expect, it } from 'vitest'
import { batteryLine, testsLine } from './testBattery'
import type { TemplateTest, TestResult } from '../db/types'
import { starterTestRows } from './starterPlan'
import { aerobicIndex, css, derivedSummary, lapTimes, repStats, weekMetrics, type TestWithResults } from './testMetrics'

describe('css', () => {
  it('is 200 / (T400 − T200) with pace per 100 m', () => {
    const r = css({ value: 320, source: 'video' }, { value: 150, source: 'video' })!
    expect(r.mps).toBeCloseTo(1.176, 3)
    expect(r.pace100S).toBe(85)
    expect(r.paceClock).toBe(false)
  })

  it('is 100 / (T200 − T100) for the 200 + 100 pair', () => {
    const r = css({ value: 150 }, { value: 68 }, 100)!
    expect(r.mps).toBeCloseTo(1.22, 2)
    expect(r.pace100S).toBe(82)
  })

  it('flags pace-clock inputs', () => {
    expect(css({ value: 320, source: 'pace_clock' }, { value: 150, source: 'video' })?.paceClock).toBe(true)
  })

  it.each([
    [undefined, 150],
    [320, undefined],
    [150, 150],
    [140, 150],
  ])('is undefined for 400 = %s, 200 = %s', (t400, t200) => {
    expect(css({ value: t400 }, { value: t200 })).toBeUndefined()
  })
})

describe('aerobicIndex', () => {
  it('is (T200 / 4) ÷ best 50', () => {
    const r = aerobicIndex({ value: 180 }, { value: 36 })!
    expect(r.per50S).toBe(45)
    expect(r.index).toBe(1.25)
  })

  it('needs both times', () => {
    expect(aerobicIndex({ value: 180 }, {})).toBeUndefined()
  })
})

describe('repStats', () => {
  it('gives best, mean and spread of the reps entered', () => {
    const r = repStats([{ value: 7.9 }, {}, { value: 8.1 }])!
    expect(r.n).toBe(2)
    expect(r.best).toBe(7.9)
    expect(r.mean).toBeCloseTo(8)
    expect(r.spread).toBeCloseTo(0.2)
    expect(r.sd).toBeCloseTo(0.1414, 3)
  })

  it('has no SD for a single rep', () => {
    expect(repStats([{ value: 7.9 }])!.sd).toBeUndefined()
  })

  it('is undefined with no reps', () => {
    expect(repStats([{}, {}])).toBeUndefined()
  })
})

describe('lapTimes', () => {
  it('turns cumulative splits into laps', () => {
    expect(lapTimes([15.2, 31.5, 48.1], 64.3)).toEqual([15.2, 16.3, 16.6, 16.2])
    expect(lapTimes([null, 31.5], 48)).toEqual([null, null, 16.5])
  })
})

describe('test lines', () => {
  it('lists a session’s tests in order, or says there are none', () => {
    const t1 = starterTestRows('T1', 'tpl-T1', (k) => k)
    expect(batteryLine([...t1].reverse())).toBe('15 m Free ×3 · 15 m Breast ×3 · 50 Free · 50 Breast')
    expect(testsLine(t1, 'tpl-T2')).toBe('Tests not set yet')
  })
})

describe('weekMetrics', () => {
  const defs = [...starterTestRows('T1', 'tpl-T1', (k) => k), ...starterTestRows('T3', 'tpl-T3', (k) => k), ...starterTestRows('T4', 'tpl-T4', (k) => k)]
  const r = (testKey: string, value: number, extra: Partial<TestResult> = {}, attempt = 1): TestResult => ({
    id: `${testKey}-${attempt}`, testSessionId: 'ts', testKey, attempt, value, unit: 's', source: 'video', ...extra,
  })
  /** The week's tests, each with the results given for it. */
  const week = (results: TestResult[], tests: TemplateTest[] = defs): TestWithResults[] =>
    tests.map((def) => ({ def, templateId: def.templateId, results: results.filter((x) => x.testKey === def.key) }))

  it('combines T1 and T3 into CSS and the breaststroke aerobic index', () => {
    const m = weekMetrics(week([
      r('breast50', 36), r('free400', 320), r('free200', 150, { source: 'pace_clock' }), r('breast200', 180),
      r('free15', 8, {}, 1), r('free15', 7.8, {}, 2),
      r('ncm', 30.7, { unit: 'cm', frames: 120, fps: 240, precision: 0.5 }),
    ]))
    expect(m.derived.map((d) => d.def.id)).toEqual(['css-free', 'aerobicIndex-breast'])
    expect(m.derived[0].css?.pace100S).toBe(85)
    expect(m.derived[0].css?.paceClock).toBe(true)
    expect(m.derived[1].aerobic?.index).toBe(1.25)
    expect(derivedSummary(m.derived[1])).toMatchObject({ short: '1.250', detail: '200 at 45 /50', lowerIsBetter: true })
    expect(derivedSummary(m.derived[0])).toMatchObject({ short: '1:25 /100', paceClock: true })
    expect(m.reps.map((x) => [x.test.def.label, x.stats?.best])).toEqual([['15 m Free', 7.8], ['15 m Breast', undefined]])
    expect(m.jumps.find((j) => j.test.def.key === 'ncm')).toMatchObject({ cm: 30.7, precision: 0.5, fromFrames: true })
  })

  it('names the inputs still without a time', () => {
    const m = weekMetrics(week([r('free400', 320)]))
    const cssFree = m.derived.find((d) => d.def.kind === 'css')!
    expect(cssFree.css).toBeUndefined()
    expect(derivedSummary(cssFree)).toBeUndefined()
    expect(cssFree.inputs[0].value?.value).toBe(320)
    expect(cssFree.inputs[1].test?.def.label).toBe('200 Free')
    expect(cssFree.inputs[1].value).toBeUndefined()
  })

  it('leaves out a metric whose tests aren’t defined', () => {
    const noFree200 = defs.filter((d) => d.key !== 'free200')
    const m = weekMetrics(week([r('free400', 320)], noFree200))
    expect(m.derived.map((d) => d.def.id)).toEqual(['aerobicIndex-breast'])
    expect(weekMetrics([])).toEqual({ reps: [], derived: [], jumps: [] })
  })

  it('finds the inputs by stroke and distance, whatever the tests are called', () => {
    const mine: TemplateTest[] = [
      { id: 'a', templateId: 'x', order: 0, key: 'k1', label: 'Long Free', kind: 'swim', attempts: 1, stroke: 'free', distanceM: 400 },
      { id: 'b', templateId: 'x', order: 1, key: 'k2', label: 'Mid Free', kind: 'swim', attempts: 1, stroke: 'free', distanceM: 200 },
    ]
    expect(weekMetrics(week([r('k1', 320), r('k2', 150)], mine)).derived[0].css?.pace100S).toBe(85)
  })

  it('works out only the chosen metrics, in the order chosen, from tests in different sessions', () => {
    const chosen = [
      { id: 'aerobicIndex-free', kind: 'aerobicIndex' as const, stroke: 'free' },
      { id: 'aerobicIndex-breast', kind: 'aerobicIndex' as const, stroke: 'breast' },
    ]
    const m = weekMetrics(week([r('free50', 28, { source: 'pace_clock' }), r('free200', 140), r('breast50', 37), r('breast200', 200)]), chosen)
    expect(m.derived.map((d) => d.def.id)).toEqual(['aerobicIndex-free', 'aerobicIndex-breast'])
    expect(m.derived[0].aerobic?.index).toBeCloseTo(1.25)
    expect(m.derived[0].aerobic?.paceClock).toBe(true)
    expect(m.derived[0].inputs.map((i) => i.test?.templateId)).toEqual(['tpl-T3', 'tpl-T1'])
    expect(weekMetrics(week([]), []).derived).toEqual([])
  })

  it('works out CSS (200 + 100) from a 200 and a 100 of the stroke', () => {
    const mine: TemplateTest[] = [
      { id: 'a', templateId: 'T3', order: 0, key: 'f200', label: '200 Free', kind: 'swim', attempts: 1, stroke: 'free', distanceM: 200 },
      { id: 'b', templateId: 'T2', order: 0, key: 'f100', label: '100 Free', kind: 'swim', attempts: 1, stroke: 'free', distanceM: 100 },
    ]
    const chosen = [{ id: 'cssShort-free', kind: 'cssShort' as const, stroke: 'free' }]
    const m = weekMetrics(week([r('f200', 150), r('f100', 68)], mine), chosen)
    expect(m.derived[0].css?.pace100S).toBe(82)
    expect(derivedSummary(m.derived[0])).toMatchObject({ value: '1.220 m/s', short: '1:22 /100' })
  })
})
