// Advice per body area for open niggles (§7.2 rule 5, TRAINING_PLAN §8). The user edits it in
// Settings (D15) and the coach can propose changes; these are the defaults until then.
import type { NiggleAdvice } from '../db/types'

export const DEFAULT_NIGGLE_ADVICE: NiggleAdvice[] = [
  { area: 'knee', advice: 'Cut breaststroke kick volume' },
  { area: 'shoulder', advice: 'Cut pulling / paddles volume' },
]

/** stroke_count_rise checks aerobic blocks of these strokes (default breaststroke). */
export const DEFAULT_STROKE_COUNT_STROKES = ['breast']

/** The first advice whose area appears in the niggle's body area, ignoring case. */
export function adviceFor(bodyArea: string, advice: NiggleAdvice[] = DEFAULT_NIGGLE_ADVICE): string | undefined {
  const a = bodyArea.toLowerCase()
  return advice.find((x) => x.area.trim() && a.includes(x.area.trim().toLowerCase()))?.advice
}
