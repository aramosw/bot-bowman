// The test battery (TRAINING_PLAN §7.1) and the fields of the results template (§7.5), per test.
// Array fields of a result (splits, stroke counts, breaths, UDK) line up with the labels here.

export type TestCode = 'T1' | 'T2' | 'T3' | 'T4'
export type TestKind = 'swim' | 'jump' | 'lift'

export interface TestDef {
  /** Stable key, part of the result id. */
  key: string
  code: TestCode
  label: string
  kind: TestKind
  /** Rows to enter (three 15 m reps; otherwise one). */
  attempts: number
  distanceM?: number
  stroke?: 'free' | 'breast'
  /** Distances (m) of the cumulative splits. */
  splits?: number[]
  /** Lengths with a stroke count, e.g. ['L1', 'L2']. */
  strokes?: string[]
  /** Lengths with a breath count. */
  breaths?: string[]
  /** Walls with an underwater dolphin kick count. */
  udk?: string[]
  breakout?: boolean
  pullout?: boolean
  stops?: boolean
  /** Jumps: height in cm, or frames + fps (flight time). */
  frames?: boolean
  /** Lifts: bodyweight exercise, load is added kg. */
  bodyweight?: boolean
  /** Shown under the label. */
  hint?: string
}

const lengths = (n: number) => Array.from({ length: n }, (_, i) => `L${i + 1}`)

export const TEST_BATTERY: TestDef[] = [
  { key: 'free15', code: 'T1', label: '15 m Free', kind: 'swim', attempts: 3, distanceM: 15, stroke: 'free', udk: ['UDK'], breakout: true },
  { key: 'breast15', code: 'T1', label: '15 m Breast', kind: 'swim', attempts: 3, distanceM: 15, stroke: 'breast', pullout: true, breakout: true },
  {
    key: 'free50', code: 'T1', label: '50 Free', kind: 'swim', attempts: 1, distanceM: 50, stroke: 'free',
    splits: [25], strokes: lengths(2), breaths: lengths(2), udk: ['push', 'turn'],
  },
  { key: 'breast50', code: 'T1', label: '50 Breast', kind: 'swim', attempts: 1, distanceM: 50, stroke: 'breast', splits: [25], strokes: lengths(2) },

  { key: 'free100', code: 'T2', label: '100 Free', kind: 'swim', attempts: 1, distanceM: 100, stroke: 'free', splits: [25, 50, 75], strokes: lengths(4) },
  { key: 'breast100', code: 'T2', label: '100 Breast', kind: 'swim', attempts: 1, distanceM: 100, stroke: 'breast', splits: [25, 50, 75], strokes: lengths(4) },

  { key: 'free400', code: 'T3', label: '400 Free', kind: 'swim', attempts: 1, distanceM: 400, stroke: 'free', splits: [100, 200, 300], hint: '100 splits if visible' },
  { key: 'free200', code: 'T3', label: '200 Free', kind: 'swim', attempts: 1, distanceM: 200, stroke: 'free', splits: [100] },
  {
    key: 'breast200', code: 'T3', label: '200 Breast', kind: 'swim', attempts: 1, distanceM: 200, stroke: 'breast',
    splits: [50, 100, 150], strokes: ['L1', 'L8'], stops: true,
  },

  { key: 'broad', code: 'T4', label: 'Broad Jump', kind: 'jump', attempts: 1, hint: 'Best of 3, cm' },
  { key: 'ncm', code: 'T4', label: 'NCM Jump', kind: 'jump', attempts: 1, frames: true, hint: 'Best of 3' },
  { key: 'cmj', code: 'T4', label: 'CMJ', kind: 'jump', attempts: 1, frames: true, hint: 'Best of 3' },
  { key: 'squat', code: 'T4', label: 'Back Squat', kind: 'lift', attempts: 1, hint: 'Load × reps @ RIR' },
  { key: 'hipThrust', code: 'T4', label: 'Hip Thrust', kind: 'lift', attempts: 1, hint: 'Load × reps @ RIR' },
  { key: 'pullUp', code: 'T4', label: 'Pull-Up', kind: 'lift', attempts: 1, bodyweight: true, hint: 'Max reps at BW, or added kg × reps' },
]

export function testsFor(code: string): TestDef[] {
  return TEST_BATTERY.filter((t) => t.code === code)
}

export function testDef(key: string): TestDef | undefined {
  return TEST_BATTERY.find((t) => t.key === key)
}

export function isTestCode(code: string): code is TestCode {
  return code === 'T1' || code === 'T2' || code === 'T3' || code === 'T4'
}

/** "15 m free ×3 · 15 m breast ×3 · 50 free · 50 breast", for the dashboard card. */
export function batteryLine(code: string): string {
  return testsFor(code)
    .map((t) => (t.attempts > 1 ? `${t.label} ×${t.attempts}` : t.label))
    .join(' · ')
}
