// Swim times typed on a numeric keypad (no colon key on most phones):
//   "38" → 38 s · "38.4" → 38.4 s · "132" → 1:32 · "132.5" → 1:32.5 · "1:32" → 1:32.
// A whole number of 100 or more is read as minutes and seconds, so 100+ s must be typed as m ss.
import type { ValueSource } from '../db/types'

const round2 = (n: number) => Math.round(n * 100) / 100

/** Seconds, `undefined` for blank, `null` when it can't be read. */
export function parseSwimTime(raw: string): number | undefined | null {
  const t = raw.trim().replace(',', '.')
  if (t === '') return undefined
  const colon = t.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/)
  if (colon) {
    const s = Number(colon[2])
    if (s >= 60) return null
    return round2(Number(colon[1]) * 60 + s)
  }
  if (!/^\d+(?:\.\d+)?$/.test(t) && !/^\.\d+$/.test(t)) return null
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  if (n < 100) return round2(n)
  const whole = Math.floor(n)
  const s = whole % 100
  if (s >= 60) return null
  return round2(Math.floor(whole / 100) * 60 + s + (n - whole))
}

/** 38.4 → "38.4", 92 → "1:32", 65.25 → "1:05.25". */
export function formatSwimTime(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return ''
  const total = round2(seconds)
  const m = Math.floor(total / 60)
  const s = round2(total - m * 60)
  const sText = String(s)
  if (m === 0) return sText
  const [int, frac] = sText.split('.')
  return `${m}:${int.padStart(2, '0')}${frac ? `.${frac}` : ''}`
}

/** Typical precision (s) of a time from each source (SWIM-6). Pace clock ≈1 s; video ≈0.01 s. */
export const TIME_PRECISION_S: Record<ValueSource, number> = {
  pace_clock: 1,
  video: 0.01,
  watch: 0.1,
  manual: 0.2,
  estimated: 2,
}

export const DEFAULT_TIME_SOURCE: ValueSource = 'pace_clock'

/** The sources offered when logging a time. */
export const SOURCE_OPTIONS: Array<{ source: ValueSource; label: string }> = [
  { source: 'pace_clock', label: `Pace clock ±${TIME_PRECISION_S.pace_clock} s` },
  { source: 'video', label: `Video ±${TIME_PRECISION_S.video} s` },
]
