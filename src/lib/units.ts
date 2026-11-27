import type { ExerciseUnit } from '../db/types'

export const UNIT_LABEL: Record<ExerciseUnit, string> = {
  kg: 'Weight (kg)',
  bw: 'Bodyweight (+ kg)',
  cm: 'Jump (cm)',
  s: 'Hold (s)',
}
