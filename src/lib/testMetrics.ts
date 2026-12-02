// Derived test metrics (SPEC §8, TEST-2). Each metric says whether a pace-clock time (±1 s) went
// into it, because then its last digits are noise.
import type { TestResult, ValueSource } from '../db/types'
import type { TestDef } from './testBattery'

/** A measured time and where it came from. */
export interface Timed {
  value?: number
  source?: ValueSource
}

const usable = (t?: Timed): t is Timed & { value: number } => !!t && typeof t.value === 'number' && t.value > 0
const fromPaceClock = (...ts: Timed[]) => ts.some((t) => t.source === 'pace_clock')

export interface Css {
  /** Critical swim speed, m/s. */
  mps: number
  /** Seconds per 100 m at CSS. */
  pace100S: number
  paceClock: boolean
}

/** CSS = 200 / (T400 − T200) m/s; pace per 100 m = 100 / CSS. */
export function css(t400?: Timed, t200?: Timed): Css | undefined {
  if (!usable(t400) || !usable(t200)) return undefined
  const diff = t400.value - t200.value
  if (diff <= 0) return undefined
  return { mps: 200 / diff, pace100S: diff / 2, paceClock: fromPaceClock(t400, t200) }
}

export interface AerobicIndex {
  /** (T200 breast / 4) ÷ best 50 breast. Lower is better. */
  index: number
  /** Mean 50 pace within the 200, s. */
  per50S: number
  paceClock: boolean
}

export function breastAerobicIndex(t200?: Timed, best50?: Timed): AerobicIndex | undefined {
  if (!usable(t200) || !usable(best50)) return undefined
  const per50S = t200.value / 4
  return { index: per50S / best50.value, per50S, paceClock: fromPaceClock(t200, best50) }
}

/** Sample standard deviation (n − 1); undefined for fewer than two values. */
export function sampleSd(values: number[]): number | undefined {
  if (values.length < 2) return undefined
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1))
}

export interface RepStats {
  n: number
  best: number
  mean: number
  /** Slowest − fastest. */
  spread: number
  /** Sample standard deviation: the athlete's noise for this test (SPEC §8, TEST-4). Needs two reps. */
  sd?: number
  paceClock: boolean
}

/** Best, mean and spread of repeated reps (e.g. the three 15 m reps, TRAINING_PLAN §7.2). */
export function repStats(reps: Timed[]): RepStats | undefined {
  const done = reps.filter(usable)
  if (done.length === 0) return undefined
  const values = done.map((r) => r.value)
  const best = Math.min(...values)
  return {
    n: done.length,
    best,
    mean: values.reduce((a, b) => a + b, 0) / values.length,
    spread: Math.max(...values) - best,
    sd: sampleSd(values),
    paceClock: fromPaceClock(...done),
  }
}

/** Lap times from cumulative splits and the final time; null where a split is missing. */
export function lapTimes(splits: Array<number | null | undefined>, final?: number): Array<number | null> {
  const marks = [...splits, final]
  return marks.map((m, i) => {
    const prev = i === 0 ? 0 : marks[i - 1]
    if (typeof m !== 'number' || typeof prev !== 'number') return null
    return Math.round((m - prev) * 100) / 100
  })
}

/** One test with its results from one test session. */
export interface TestWithResults {
  def: TestDef
  results: TestResult[]
  /** The test session's template, so a screen can pick the metrics that involve it. */
  templateId: string
}

export interface MetricInput {
  /** The test that gives the input, if the week has one. */
  test?: TestWithResults
  value?: Timed
}

export interface WeekMetrics {
  /** Each swim test with more than one attempt (e.g. the 15 m reps), with its stats. */
  reps: Array<{ test: TestWithResults; stats?: RepStats }>
  /** Shown only when the week has both a free 400 and a free 200. */
  css?: { value?: Css; t400: MetricInput; t200: MetricInput }
  /** Shown only when the week has both a breast 200 and a breast 50. */
  breastAerobic?: { value?: AerobicIndex; t200: MetricInput; best50: MetricInput }
  /** Each jump test: height or distance (cm), with its precision. */
  jumps: Array<{ test: TestWithResults; cm?: number; precision?: number; fromFrames: boolean }>
}

const isSwim = (stroke: string, distanceM: number) => (t: TestWithResults) =>
  t.def.kind === 'swim' && t.def.stroke === stroke && t.def.distanceM === distanceM

/** The best (lowest) time among a test's attempts, with its source. */
function bestTime(test?: TestWithResults): Timed | undefined {
  const times = (test?.results ?? []).filter((r) => r.testKey === test?.def.key && usable(r))
  if (times.length === 0) return undefined
  return times.reduce((a, b) => (b.value! < a.value! ? b : a))
}

/** The first test matching, preferring one with a time entered. */
function input(tests: TestWithResults[], match: (t: TestWithResults) => boolean): MetricInput {
  const all = tests.filter(match)
  const test = all.find((t) => bestTime(t)) ?? all[0]
  return { test, value: bestTime(test) }
}

/**
 * All derived metrics from one test week's tests, whichever sessions they're in (the breaststroke
 * aerobic index can take its 50 from another day). A metric whose tests aren't defined is left out.
 */
export function weekMetrics(tests: TestWithResults[]): WeekMetrics {
  const free400 = input(tests, isSwim('free', 400))
  const free200 = input(tests, isSwim('free', 200))
  const breast200 = input(tests, isSwim('breast', 200))
  const breast50 = input(tests, isSwim('breast', 50))

  return {
    reps: tests
      .filter((t) => t.def.kind === 'swim' && t.def.attempts > 1)
      .map((test) => ({ test, stats: repStats(test.results.filter((r) => r.testKey === test.def.key)) })),
    css:
      free400.test && free200.test
        ? { value: css(free400.value, free200.value), t400: free400, t200: free200 }
        : undefined,
    breastAerobic:
      breast200.test && breast50.test
        ? { value: breastAerobicIndex(breast200.value, breast50.value), t200: breast200, best50: breast50 }
        : undefined,
    jumps: tests
      .filter((t) => t.def.kind === 'jump')
      .map((test) => {
        const r = test.results.find((x) => x.testKey === test.def.key && x.attempt === 1)
        return typeof r?.value === 'number'
          ? { test, cm: r.value, precision: r.precision, fromFrames: r.frames !== undefined }
          : { test, fromFrames: false }
      }),
  }
}
