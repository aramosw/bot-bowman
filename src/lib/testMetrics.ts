// Derived test metrics (SPEC §8, TEST-2). Each metric says whether a pace-clock time (±1 s) went
// into it, because then its last digits are noise.
import type { TestResult, ValueSource } from '../db/types'
import { DEFAULT_METRICS, meetsNeed, metricNeeds, type MetricDef } from './metricCatalogue'
import { formatSwimTime } from './swimTime'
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

/**
 * CSS = gap / (T long − T short) m/s; pace per 100 m = 100 / CSS. The standard pair is 400 + 200 (gap 200);
 * 200 + 100 (gap 100) is the shorter version.
 */
export function css(tLong?: Timed, tShort?: Timed, gapM = 200): Css | undefined {
  if (!usable(tLong) || !usable(tShort)) return undefined
  const diff = tLong.value - tShort.value
  if (diff <= 0) return undefined
  return { mps: gapM / diff, pace100S: (diff * 100) / gapM, paceClock: fromPaceClock(tLong, tShort) }
}

/** The 200 ÷ 50 pace ratio (named aerobic index at first, and still so in code and stored data). */
export interface AerobicIndex {
  /** (T200 / 4) ÷ best 50, of one stroke. Lower is better: less drop-off from the 50's pace over a 200. */
  index: number
  /** Mean 50 pace within the 200, s. */
  per50S: number
  paceClock: boolean
}

export function aerobicIndex(t200?: Timed, best50?: Timed): AerobicIndex | undefined {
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

/** One chosen metric (TEST-6) in one test week. Listed only when the week has every test it needs. */
export interface DerivedMetric {
  def: MetricDef
  /** In the order of `metricNeeds(def)`. */
  inputs: MetricInput[]
  /** Set when every input has a time (and, for CSS, the longer swim is slower than the shorter). */
  css?: Css
  aerobic?: AerobicIndex
}

export interface WeekMetrics {
  /** Each swim test with more than one attempt (e.g. the 15 m reps), with its stats. */
  reps: Array<{ test: TestWithResults; stats?: RepStats }>
  /** The chosen metrics this week's tests can give, in the order chosen. */
  derived: DerivedMetric[]
  /** Each jump test: height or distance (cm), with its precision. */
  jumps: Array<{ test: TestWithResults; cm?: number; precision?: number; fromFrames: boolean }>
}

export interface DerivedSummary {
  /** "1.250", or "1.176 m/s". */
  value: string
  /** "200 at 45.00 /50", or "1:25.0 /100 m". */
  detail: string
  /** For a table cell: the index, or the CSS pace. */
  short: string
  lowerIsBetter?: boolean
  paceClock: boolean
}

const s2 = (n: number) => formatSwimTime(Math.round(n * 100) / 100)
const pace100 = (s: number) => formatSwimTime(Math.round(s * 10) / 10)

/** How a metric's value reads; undefined until it has one. */
export function derivedSummary(d: DerivedMetric): DerivedSummary | undefined {
  if (d.css) {
    const pace = pace100(d.css.pace100S)
    return { value: `${d.css.mps.toFixed(3)} m/s`, detail: `${pace} /100 m`, short: `${pace} /100`, paceClock: d.css.paceClock }
  }
  if (d.aerobic) {
    const index = d.aerobic.index.toFixed(3)
    return { value: index, detail: `200 at ${s2(d.aerobic.per50S)} /50`, short: index, lowerIsBetter: true, paceClock: d.aerobic.paceClock }
  }
  return undefined
}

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
 * All derived metrics from one test week's tests, whichever sessions they're in (a pace ratio can
 * take its 50 from another day). `defs` are the chosen metrics; one whose tests aren't defined is left out.
 */
export function weekMetrics(tests: TestWithResults[], defs: MetricDef[] = DEFAULT_METRICS): WeekMetrics {
  const derived = defs.flatMap((def): DerivedMetric[] => {
    const inputs = metricNeeds(def).map((n) => input(tests, (t) => meetsNeed(t.def, n)))
    if (inputs.some((i) => !i.test)) return []
    const [a, b] = inputs.map((i) => i.value)
    if (def.kind === 'css') return [{ def, inputs, css: css(a, b) }]
    if (def.kind === 'cssShort') return [{ def, inputs, css: css(a, b, 100) }]
    return [{ def, inputs, aerobic: aerobicIndex(a, b) }]
  })

  return {
    reps: tests
      .filter((t) => t.def.kind === 'swim' && t.def.attempts > 1)
      .map((test) => ({ test, stats: repStats(test.results.filter((r) => r.testKey === test.def.key)) })),
    derived,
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
