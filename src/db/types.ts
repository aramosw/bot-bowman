// Subset of the SPEC §10 data model needed for the This Week dashboard.
import type { IsoDate } from '../lib/dates'

export type WeekType = 'normal' | 'deload' | 'test'
export type SessionKind = 'gym' | 'swim' | 'test' | 'mobility'
export type Slot = 'am' | 'pm'
export type SessionStatus = 'planned' | 'done' | 'partial' | 'skipped' | 'moved'

export interface Block {
  id: string
  name: string
  startDate: IsoDate
  endDate: IsoDate
}

export interface WeekPlan {
  id: string
  blockId: string
  /** 0 = baseline test week, then 1–8. */
  weekNo: number
  startDate: IsoDate
  type: WeekType
  notes?: string
}

export interface SessionTemplate {
  id: string
  /** Short code, e.g. LA, S1, T1. */
  code: string
  name: string
  kind: SessionKind
}

export interface TemplateExercise {
  id: string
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

export interface TemplateSwimSet {
  id: string
  templateId: string
  order: number
  section: 'warmup' | 'technique' | 'speed' | 'main' | 'kick' | 'cooldown'
  reps: number
  distanceM: number
  stroke: string
  description: string
}

export interface PlannedSession {
  id: string
  weekPlanId: string
  templateId: string
  date: IsoDate
  slot: Slot
  status: SessionStatus
  movedToDate?: IsoDate
}
