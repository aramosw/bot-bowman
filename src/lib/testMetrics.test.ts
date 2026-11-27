import { describe, expect, it } from 'vitest'
import { batteryLine, testsFor } from './testBattery'
import { breastAerobicIndex, css, lapTimes, repStats } from './testMetrics'

describe('css', () => {
  it('is 200 / (T400 − T200) with pace per 100 m', () => {
    const r = css({ value: 320, source: 'video' }, { value: 150, source: 'video' })!
    expect(r.mps).toBeCloseTo(1.176, 3)
    expect(r.pace100S).toBe(85)
    expect(r.paceClock).toBe(false)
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

describe('breastAerobicIndex', () => {
  it('is (T200 / 4) ÷ best 50', () => {
    const r = breastAerobicIndex({ value: 180 }, { value: 36 })!
    expect(r.per50S).toBe(45)
    expect(r.index).toBe(1.25)
  })

  it('needs both times', () => {
    expect(breastAerobicIndex({ value: 180 }, {})).toBeUndefined()
  })
})

describe('repStats', () => {
  it('gives best, mean and spread of the reps entered', () => {
    const r = repStats([{ value: 7.9 }, {}, { value: 8.1 }])!
    expect(r.n).toBe(2)
    expect(r.best).toBe(7.9)
    expect(r.mean).toBeCloseTo(8)
    expect(r.spread).toBeCloseTo(0.2)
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

describe('test battery', () => {
  it('covers the results template for each session', () => {
    expect(testsFor('T1').map((t) => t.key)).toEqual(['free15', 'breast15', 'free50', 'breast50'])
    expect(testsFor('T3').map((t) => t.key)).toEqual(['free400', 'free200', 'breast200'])
    expect(testsFor('T4')).toHaveLength(6)
    expect(batteryLine('T1')).toBe('15 m free ×3 · 15 m breast ×3 · 50 free · 50 breast')
  })
})
