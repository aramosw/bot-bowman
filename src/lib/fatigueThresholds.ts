// Fatigue thresholds (FAT-3). Defaults from TRAINING_PLAN §8; only the values the user changes are stored.

export interface FatigueThresholds {
  /** jump_drop: best jump this many % below the rolling baseline. */
  jumpDropPct: number
  /** Earlier sessions in the rolling baseline. */
  jumpBaselineSessions: number
  /** Fewest earlier sessions before the jump is checked [J]. */
  jumpMinSessions: number
  /** low_readiness: items at or below this score… */
  readinessLowScore: number
  /** …this many of them. */
  readinessLowItems: number
  /** speed_drop: a rep this many s slower than the best so far is "off"… */
  speedOffBestS: number
  /** …this many off reps… */
  speedOffReps: number
  /** …within the first this many reps. */
  speedWithinReps: number
  /** gym_harder: same load, RIR this much lower than last time. */
  gymRirDrop: number
  /** stroke_count_rise: SC this much above rep 1… */
  strokeCountRise: number
  /** …within the first this many reps [J]. */
  strokeCountWithinReps: number
  /** load_spike: week-so-far sRPE this many % above the baseline mean [J]. */
  loadSpikePct: number
  /** Previous full weeks in the load baseline. */
  loadBaselineWeeks: number
  /** Distinct signals on one day for amber. */
  amberSignals: number
  /** Days with a signal for red… */
  redSignalDays: number
  /** …within this many days (including today). */
  redWindowDays: number
}

export const DEFAULT_THRESHOLDS: FatigueThresholds = {
  jumpDropPct: 5,
  jumpBaselineSessions: 4,
  jumpMinSessions: 2,
  readinessLowScore: 2,
  readinessLowItems: 2,
  speedOffBestS: 0.5,
  speedOffReps: 2,
  speedWithinReps: 3,
  gymRirDrop: 2,
  strokeCountRise: 2,
  strokeCountWithinReps: 4,
  loadSpikePct: 25,
  loadBaselineWeeks: 3,
  amberSignals: 2,
  redSignalDays: 4,
  redWindowDays: 7,
}

export type ThresholdKey = keyof FatigueThresholds

export interface ThresholdField {
  key: ThresholdKey
  label: string
  unit?: string
  decimal?: boolean
}

/** Settings form, grouped by signal. */
export const THRESHOLD_GROUPS: Array<{ title: string; fields: ThresholdField[] }> = [
  {
    title: 'Jump drop',
    fields: [
      { key: 'jumpDropPct', label: 'Below baseline by more than', unit: '%', decimal: true },
      { key: 'jumpBaselineSessions', label: 'Baseline: last … sessions' },
      { key: 'jumpMinSessions', label: 'Check after … sessions' },
    ],
  },
  {
    title: 'Low readiness',
    fields: [
      { key: 'readinessLowItems', label: 'Items' },
      { key: 'readinessLowScore', label: 'At or below', unit: '/ 5' },
    ],
  },
  {
    title: 'Speed drop (stop rule)',
    fields: [
      { key: 'speedOffBestS', label: 'Slower than best by more than', unit: 's', decimal: true },
      { key: 'speedOffReps', label: 'Off reps' },
      { key: 'speedWithinReps', label: 'Within the first … reps' },
    ],
  },
  { title: 'Gym harder', fields: [{ key: 'gymRirDrop', label: 'Same load, RIR lower by', unit: 'RIR' }] },
  {
    title: 'Stroke count rise (breast aerobic)',
    fields: [
      { key: 'strokeCountRise', label: 'Above rep 1 by', unit: 'SC' },
      { key: 'strokeCountWithinReps', label: 'Within the first … reps' },
    ],
  },
  {
    title: 'Load spike',
    fields: [
      { key: 'loadSpikePct', label: 'Week so far above baseline by', unit: '%', decimal: true },
      { key: 'loadBaselineWeeks', label: 'Baseline: previous … weeks' },
    ],
  },
  {
    title: 'Status',
    fields: [
      { key: 'amberSignals', label: 'Amber: signals on one day' },
      { key: 'redSignalDays', label: 'Red: days with a signal' },
      { key: 'redWindowDays', label: 'Red: in the last … days' },
    ],
  },
]

/** Stored values over the defaults; anything missing, non-numeric or negative falls back. */
export function resolveThresholds(stored?: Record<string, number>): FatigueThresholds {
  const out = { ...DEFAULT_THRESHOLDS }
  for (const key of Object.keys(DEFAULT_THRESHOLDS) as ThresholdKey[]) {
    const v = stored?.[key]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[key] = v
  }
  return out
}
