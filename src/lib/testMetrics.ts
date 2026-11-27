// Derived test metrics (SPEC §8, TEST-2). Each metric says whether a pace-clock time (±1 s) went
// into it, because then its last digits are noise.
import type { TestResult, ValueSource } from '../db/types'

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

export interface RepStats {
  n: number
  best: number
  mean: number
  /** Slowest − fastest. */
  spread: number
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

export interface WeekMetrics {
  free15?: RepStats
  breast15?: RepStats
  css?: Css
  breastAerobic?: AerobicIndex
  /** Jump heights / distance (cm), with their precision. */
  jumps: Partial<Record<'broad' | 'ncm' | 'cmj', { cm: number; precision?: number; fromFrames: boolean }>>
  /** Which inputs each swim metric still needs. */
  missing: { css: string[]; breastAerobic: string[] }
}

/** All derived metrics from one test week's results (T1 gives the 50 breast for the T3 index). */
export function weekMetrics(results: TestResult[]): WeekMetrics {
  const one = (key: string) => results.find((r) => r.testKey === key && r.attempt === 1)
  const reps = (key: string) => results.filter((r) => r.testKey === key)
  const has = (key: string) => usable(one(key))

  const jumps: WeekMetrics['jumps'] = {}
  for (const key of ['broad', 'ncm', 'cmj'] as const) {
    const r = one(key)
    if (typeof r?.value === 'number') jumps[key] = { cm: r.value, precision: r.precision, fromFrames: r.frames !== undefined }
  }

  return {
    free15: repStats(reps('free15')),
    breast15: repStats(reps('breast15')),
    css: css(one('free400'), one('free200')),
    breastAerobic: breastAerobicIndex(one('breast200'), one('breast50')),
    jumps,
    missing: {
      css: [has('free400') ? '' : '400 free', has('free200') ? '' : '200 free'].filter(Boolean),
      breastAerobic: [has('breast200') ? '' : '200 breast', has('breast50') ? '' : '50 breast (T1)'].filter(Boolean),
    },
  }
}
