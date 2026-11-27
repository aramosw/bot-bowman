// Local data model (SPEC §10). Rows that sync carry `updatedAt` (ms, set by the repository).
import type { IsoDate } from '../lib/dates'

export type WeekType = 'normal' | 'deload' | 'test'
export type SessionKind = 'gym' | 'swim' | 'test' | 'mobility'
export type Slot = 'am' | 'pm'
export type SessionStatus = 'planned' | 'done' | 'partial' | 'skipped' | 'moved'

/** Every synced row: a stable id and the time it was last written locally. */
export interface Row {
  id: string
  updatedAt?: number
}

export interface Block extends Row {
  name: string
  startDate: IsoDate
  endDate: IsoDate
}

export interface WeekPlan extends Row {
  blockId: string
  /** 0 = baseline test week, then 1–8. */
  weekNo: number
  startDate: IsoDate
  type: WeekType
  notes?: string
}

export interface SessionTemplate extends Row {
  /** Short code, e.g. LA, S1, T1. */
  code: string
  name: string
  kind: SessionKind
}

export interface TemplateExercise extends Row {
  templateId: string
  exerciseId: string
  order: number
  sets: number
  repMin: number
  repMax: number
  targetRir?: number
  restS?: number
  notes?: string
}

export interface TemplateSwimSet extends Row {
  templateId: string
  order: number
  section: 'warmup' | 'technique' | 'speed' | 'main' | 'kick' | 'cooldown'
  reps: number
  distanceM: number
  stroke: string
  description: string
}

/** Week-specific changes to one template exercise, for one planned session. */
export interface PrescriptionOverride {
  sets?: number
  repMin?: number
  repMax?: number
  targetRir?: number
  note?: string
}

export interface PlannedSession extends Row {
  weekPlanId: string
  templateId: string
  date: IsoDate
  slot: Slot
  status: SessionStatus
  movedToDate?: IsoDate
  /** Keyed by template exercise id. */
  overrides?: Record<string, PrescriptionOverride>
}

/** kg = loaded · bw = bodyweight (optional added kg) · cm = jumps · s = holds */
export type ExerciseUnit = 'kg' | 'bw' | 'cm' | 's'

export interface Exercise extends Row {
  name: string
  unit: ExerciseUnit
  category?: string
  /** Jumps used as fatigue markers (SPEC §7). */
  fatigueMarker?: boolean
}

export interface Session extends Row {
  plannedSessionId?: string
  templateId?: string
  date: IsoDate
  slot: Slot
  kind: SessionKind
  /** ms timestamps */
  startedAt: number
  finishedAt?: number
  durationMin?: number
  sessionRpe?: number
  /** session RPE × duration (min) */
  srpe?: number
  notes?: string
  origin: 'logger' | 'import'
}

export type ExerciseLogStatus = 'done' | 'skipped' | 'substituted' | 'added'

/** One exercise within a logged session: planned vs actual (GYM-4). */
export interface ExerciseLog extends Row {
  sessionId: string
  templateExerciseId?: string
  /** The exercise actually done (the substitute, when substituted). */
  exerciseId: string
  order: number
  status: ExerciseLogStatus
  substitutedForExerciseId?: string
}

export type ValueSource = 'manual' | 'pace_clock' | 'video' | 'watch' | 'estimated'

export interface SetLog extends Row {
  sessionId: string
  exerciseLogId: string
  exerciseId: string
  setNo: number
  /** kg; for bodyweight exercises, added load. */
  weight?: number
  reps?: number
  /** cm for jumps, s for holds */
  value?: number
  rir?: number
  note?: string
  /** Show the note at the top of this exercise next time (GYM-3). */
  carryForward: boolean
  source: ValueSource
  /** Precision of `value`, in its unit. */
  precision?: number
  frames?: number
  fps?: number
}

export interface Readiness extends Row {
  date: IsoDate
  sleep: number
  soreness: number
  stress: number
  motivation: number
  note?: string
}
