// The optional starter plan (SPEC D15, PLAN-9): the content of TRAINING_PLAN.md as it stood when
// the plan became user-defined. Nothing here is applied unless the user loads the starter, except
// that devices seeded before 29 Nov 2026 get the layouts and tests migrated in (db/planMigration.ts).
import type { SessionKind, SlotTimes, Slot, TemplateTest, WeekType } from '../db/types'

export interface StarterTemplate {
  code: string
  name: string
  kind: SessionKind
}

/** In Plan-tab order. Exercises and swim blocks start empty (D13). */
export const STARTER_TEMPLATES: StarterTemplate[] = [
  { code: 'LA', name: 'Lower A', kind: 'gym' },
  { code: 'UA', name: 'Upper A', kind: 'gym' },
  { code: 'LB', name: 'Lower B', kind: 'gym' },
  { code: 'UB', name: 'Upper B', kind: 'gym' },
  { code: 'S1', name: 'Swim 1 · Freestyle', kind: 'swim' },
  { code: 'S2', name: 'Swim 2 · Breaststroke', kind: 'swim' },
  { code: 'S3', name: 'Swim 3 · Skills + Speed', kind: 'swim' },
  { code: 'T1', name: 'T1 · Speed Test', kind: 'test' },
  { code: 'T2', name: 'T2 · 100s Test', kind: 'test' },
  { code: 'T3', name: 'T3 · Aerobic Test', kind: 'test' },
  { code: 'T4', name: 'T4 · Gym Tests', kind: 'test' },
]

/** [day index (Mon = 0), slot, template code] */
export type StarterLayout = Array<[number, Slot, string]>

export const STARTER_LAYOUTS: Partial<Record<WeekType, StarterLayout>> = {
  normal: [
    [0, 'am', 'LA'],
    [0, 'pm', 'S1'],
    [2, 'am', 'UA'],
    [2, 'pm', 'S2'],
    [3, 'am', 'LB'],
    [4, 'am', 'UB'],
    [4, 'pm', 'S3'],
  ],
  // TRAINING_PLAN §7.2: no lower-body gym until the Saturday gym tests.
  test: [
    [0, 'pm', 'T1'],
    [1, 'am', 'UA'],
    [2, 'pm', 'T2'],
    [3, 'am', 'UB'],
    [4, 'pm', 'T3'],
    [5, 'am', 'T4'],
  ],
}

export const STARTER_SLOT_TIMES: SlotTimes = { am: '08:00', pm: '14:00' }

export interface StarterWeek {
  type: WeekType
  notes?: string
}

/** Week 0 baseline tests, weeks 1–8 with the deload in week 4 and the retest in week 8. */
export const STARTER_FIRST_WEEK_NO = 0
export const STARTER_WEEKS: StarterWeek[] = [
  { type: 'test', notes: 'Baseline tests' },
  { type: 'normal' },
  { type: 'normal' },
  { type: 'normal' },
  { type: 'deload', notes: 'Deload' },
  { type: 'normal' },
  { type: 'normal' },
  { type: 'normal' },
  { type: 'test', notes: 'Retest' },
]

/** A test as the starter defines it: everything but the ids and the order. */
export type StarterTest = Omit<TemplateTest, 'id' | 'templateId' | 'order' | 'updatedAt'>

const lengths = (n: number) => Array.from({ length: n }, (_, i) => `L${i + 1}`)

/** The test battery (TRAINING_PLAN §7.1) and the fields of its results template (§7.5), per test session. */
export const STARTER_TESTS: Record<string, StarterTest[]> = {
  T1: [
    { key: 'free15', label: '15 m Free', kind: 'swim', attempts: 3, distanceM: 15, stroke: 'free', udk: ['UDK'], breakout: true },
    { key: 'breast15', label: '15 m Breast', kind: 'swim', attempts: 3, distanceM: 15, stroke: 'breast', pullout: true, breakout: true },
    {
      key: 'free50', label: '50 Free', kind: 'swim', attempts: 1, distanceM: 50, stroke: 'free',
      splits: [25], strokes: lengths(2), breaths: lengths(2), udk: ['push', 'turn'],
    },
    { key: 'breast50', label: '50 Breast', kind: 'swim', attempts: 1, distanceM: 50, stroke: 'breast', splits: [25], strokes: lengths(2) },
  ],
  T2: [
    { key: 'free100', label: '100 Free', kind: 'swim', attempts: 1, distanceM: 100, stroke: 'free', splits: [25, 50, 75], strokes: lengths(4) },
    { key: 'breast100', label: '100 Breast', kind: 'swim', attempts: 1, distanceM: 100, stroke: 'breast', splits: [25, 50, 75], strokes: lengths(4) },
  ],
  T3: [
    { key: 'free400', label: '400 Free', kind: 'swim', attempts: 1, distanceM: 400, stroke: 'free', splits: [100, 200, 300], hint: '100 splits if visible' },
    { key: 'free200', label: '200 Free', kind: 'swim', attempts: 1, distanceM: 200, stroke: 'free', splits: [100] },
    {
      key: 'breast200', label: '200 Breast', kind: 'swim', attempts: 1, distanceM: 200, stroke: 'breast',
      splits: [50, 100, 150], strokes: ['L1', 'L8'], stops: true,
    },
  ],
  T4: [
    { key: 'broad', label: 'Broad Jump', kind: 'jump', attempts: 1, hint: 'Best of 3, cm' },
    { key: 'ncm', label: 'NCM Jump', kind: 'jump', attempts: 1, frames: true, hint: 'Best of 3' },
    { key: 'cmj', label: 'CMJ', kind: 'jump', attempts: 1, frames: true, hint: 'Best of 3' },
    { key: 'squat', label: 'Back Squat', kind: 'lift', attempts: 1, hint: 'Load × reps @ RIR' },
    { key: 'hipThrust', label: 'Hip Thrust', kind: 'lift', attempts: 1, hint: 'Load × reps @ RIR' },
    { key: 'pullUp', label: 'Pull-Up', kind: 'lift', attempts: 1, bodyweight: true, hint: 'Max reps at BW, or added kg × reps' },
  ],
}

/** The starter's tests for one test session, as rows of `templateId`. */
export function starterTestRows(code: string, templateId: string, idFor: (key: string) => string): TemplateTest[] {
  return (STARTER_TESTS[code] ?? []).map((t, order) => ({ ...t, id: idFor(t.key), templateId, order }))
}
