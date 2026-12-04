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

/** One session in a week layout: which template goes on which day (Mon = 0) and slot. */
export interface LayoutEntry {
  day: number
  slot: Slot
  templateId: string
}

/** Per week type; a deload week without its own layout uses the training (`normal`) one. */
export type WeekLayouts = Partial<Record<WeekType, LayoutEntry[]>>

/** An extra layout a Training week can follow instead of the Training one (PLAN-6): a phase, a step in a pattern, or one week of its own. */
export interface NamedLayout {
  id: string
  name: string
  entries: LayoutEntry[]
}

/** Clock times ("HH:MM") for the AM and PM slots. Blank: cards show just AM / PM. */
export interface SlotTimes {
  am?: string
  pm?: string
}

/** A run of weeks the user defines (PLAN-4). Blocks don't overlap; gaps between them are allowed. */
export interface Block extends Row {
  name: string
  /** A Monday. */
  startDate: IsoDate
  /** The last week's Sunday. */
  endDate: IsoDate
  slotTimes?: SlotTimes
  layouts?: WeekLayouts
  namedLayouts?: NamedLayout[]
}

export interface WeekPlan extends Row {
  blockId: string
  /** 0 = baseline test week, then 1–8. */
  weekNo: number
  startDate: IsoDate
  type: WeekType
  notes?: string
  /** A named layout of the block, for a Training week; none (or one since deleted) means the Training layout. */
  layoutId?: string
}

export interface SessionTemplate extends Row {
  /** Short internal code, e.g. LA, S1, T1; generated for templates the user adds. */
  code: string
  name: string
  kind: SessionKind
  /** Position in the Plan tab's lists. */
  order?: number
  /** Hidden from the Plan tab's lists and the pickers; history and planned sessions keep it. */
  archived?: boolean
}

export type TestKind = 'swim' | 'jump' | 'lift'

/**
 * One test in a test session (PLAN-8). A result's array fields (splits, stroke counts, breaths, UDK)
 * line up with the labels here.
 */
export interface TemplateTest extends Row {
  templateId: string
  order: number
  /** Unique within the template; what `TestResult.testKey` holds. */
  key: string
  label: string
  kind: TestKind
  /** Rows to enter (e.g. three 15 m reps; otherwise one). */
  attempts: number
  distanceM?: number
  /** free, breast, back, fly, IM… */
  stroke?: string
  /** Distances (m) of the cumulative splits. */
  splits?: number[]
  /** Lengths with a stroke count, e.g. ['L1', 'L2']. */
  strokes?: string[]
  /** Lengths with a breath count. */
  breaths?: string[]
  /** Walls with an underwater dolphin kick count, e.g. ['push', 'turn']. */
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

/** What a swim block is for, picked when it's added. A swim is any number of blocks, in any order. */
export type SwimBlockType = 'warmup' | 'technique' | 'speed' | 'aerobic' | 'anaerobic' | 'kick' | 'pull' | 'cooldown' | 'other'

/** A block's type as stored in `section`. Rows from before blocks may say 'main', read as aerobic. */
export type SwimSection = SwimBlockType | 'main'

export interface TemplateSwimSet extends Row {
  templateId: string
  order: number
  section: SwimSection
  reps: number
  distanceM: number
  stroke: string
  description: string
  restS?: number
  /** Send-off, e.g. 120 = every 2:00. */
  intervalS?: number
  /** e.g. "RPE 6–7, hold SC ±1" */
  target?: string
}

/** Week-specific changes to one template swim set, for one planned session. */
export interface SwimSetOverride {
  reps?: number
  distanceM?: number
  description?: string
  target?: string
  /** Not done this week. */
  omit?: boolean
}

/** Week-specific changes to one template exercise, for one planned session. */
export interface PrescriptionOverride {
  sets?: number
  repMin?: number
  repMax?: number
  targetRir?: number
  /** Target load in kg (added kg for bodyweight exercises). */
  weightKg?: number
  note?: string
}

export interface PlannedSession extends Row {
  weekPlanId: string
  templateId: string
  date: IsoDate
  slot: Slot
  status: SessionStatus
  /** Unused: a moved session's `date` is its new day (DASH-9, see `movedFromDate`). */
  movedToDate?: IsoDate
  /** Set when the session is moved to another day: where it was first planned (DASH-9). */
  movedFromDate?: IsoDate
  movedFromSlot?: Slot
  /** Keyed by template exercise id. */
  overrides?: Record<string, PrescriptionOverride>
  /** Keyed by template swim set id. */
  swimOverrides?: Record<string, SwimSetOverride>
}

/** kg = loaded · bw = bodyweight (optional added kg) · cm = jumps · s = holds */
export type ExerciseUnit = 'kg' | 'bw' | 'cm' | 's'

export interface Exercise extends Row {
  name: string
  unit: ExerciseUnit
  category?: string
  /** Jumps used as fatigue markers (SPEC §7). */
  fatigueMarker?: boolean
  /** Main lifts are checked by the `gym_harder` fatigue signal. */
  mainLift?: boolean
}

/** What the dashboard needs from a logged session or test: whether it's been started and finished. */
export interface LoggedState {
  finishedAt?: number
  /** Gym and swim sessions; tests have none. */
  srpe?: number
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

export type SwimDetailLevel = 'as_planned' | 'summary' | 'per_rep'
export type SwimSetStatus = 'done' | 'skipped' | 'open'

/**
 * One logged swim set (SPEC §10 SwimSetLog, with SwimSetSummary folded in). Non-main sections
 * (warm-up, technique, kick, cool-down) are logged as one row per section, without a template set.
 */
export interface SwimSetLog extends Row {
  sessionId: string
  templateSwimSetId?: string
  order: number
  section: SwimSection
  /** What was planned (or done, for an added set), for history. */
  description: string
  detailLevel: SwimDetailLevel
  /** open = started (a note, a mode) but not marked done or skipped. */
  status: SwimSetStatus
  reps?: number
  distanceM?: number
  setRpe?: number
  note?: string
  firstS?: number
  lastS?: number
  minS?: number
  maxS?: number
  scFirst?: number
  scLast?: number
  /** Source and precision (s) of the times (SWIM-6). */
  source: ValueSource
  precisionS: number
}

export interface SwimRep extends Row {
  sessionId: string
  swimSetLogId: string
  repNo: number
  timeS?: number
  /** Strokes per length. */
  strokeCount?: number
  /** Experiment condition (SWIM-8, later). */
  condition?: 'A' | 'B'
  source: ValueSource
  precisionS: number
}

/** One test session's conditions (TRAINING_PLAN §7.5), id `ts-<planned id>`. */
export interface TestSession extends Row {
  plannedSessionId: string
  weekPlanId: string
  blockId?: string
  /** T1..T4 */
  code: string
  /** When the test was done (the planned date unless postponed). */
  date: IsoDate
  /** The readiness check for `date`: `rdy-<date>`. */
  readinessId: string
  /** Time and what. */
  meal?: string
  caffeine?: boolean
  /** No longer entered; kept so rows saved before still sync. */
  filmedBy?: string
  /** No longer entered; kept so rows saved before still sync. */
  cameraStill?: boolean
  notes?: string
  /** Set when the results are saved; the planned session's status follows from then on. */
  finishedAt?: number
  /** Session RPE (1–10; tests are near-maximal, so the entry suggests 10) and duration → sRPE for the weekly load. */
  sessionRpe?: number
  durationMin?: number
  srpe?: number
  /** Which load the sRPE counts towards: swim when every test is a swim, otherwise gym. */
  loadKind?: 'gym' | 'swim'
}

/**
 * One test (or one 15 m rep), id `<test session>-<test key>-<attempt>`. Array fields line up
 * with the labels of its test (`TemplateTest`), `null` where left blank.
 */
export interface TestResult extends Row {
  testSessionId: string
  testKey: string
  attempt: number
  /** Time (s) for swims, height or distance (cm) for jumps. */
  value?: number
  unit: 's' | 'cm' | 'kg'
  /** Cumulative split times (s). */
  splits?: Array<number | null>
  /** Strokes per length. */
  strokeCounts?: Array<number | null>
  breaths?: Array<number | null>
  /** Underwater dolphin kicks per wall. */
  udkCounts?: Array<number | null>
  breakoutM?: number
  pulloutOk?: boolean
  /** 200 breast: where and how long. */
  stops?: string
  /** Lifts: load (kg; added kg for bodyweight), reps, RIR. */
  weight?: number
  reps?: number
  rir?: number
  /** Jumps: flight time counted in slow motion. */
  frames?: number
  fps?: number
  source: ValueSource
  /** Precision of `value` (and the splits), in its unit. */
  precision?: number
  note?: string
}

export type NiggleSeverity = 1 | 2 | 3

/** A niggle (MOB-1): open from `startDate` until `endDate` (the last day it was present), or until resolved. */
export interface Niggle extends Row {
  /** e.g. knee, shoulder, "left hip" */
  bodyArea: string
  severity: NiggleSeverity
  startDate: IsoDate
  endDate?: IsoDate
  note?: string
}

/** App settings, one row with id `settings`. Only changed thresholds are stored. */
export interface Settings extends Row {
  thresholds?: Record<string, number>
  /** Coach provider, model, spend cap and texts (Slice 6). */
  coach?: CoachSettings
  /** Advice per body area for open niggles (§7.2 rule 5); defaults in lib/niggleAdvice.ts. */
  niggleAdvice?: NiggleAdvice[]
  /** Strokes whose aerobic blocks stroke_count_rise checks; default breaststroke. */
  strokeCountStrokes?: string[]
  /** The derived test metrics the user chose (TEST-6); default in lib/metricCatalogue.ts. */
  testMetrics?: TestMetricDef[]
}

/** A derived test metric for one stroke (TEST-6), e.g. the free 200 ÷ 50 pace ratio ('aerobicIndex', its first name). */
export interface TestMetricDef {
  id: string
  kind: 'css' | 'cssShort' | 'aerobicIndex'
  stroke: string
}

export interface CoachSettings {
  provider?: 'claude' | 'gemini'
  model?: string
  /** Monthly cap in £ (D4); the coach function also caps at £20. */
  capGbp?: number
  /** £ per $1, set by the user; until then costs count at 1.0. */
  usdToGbp?: number
  /** Athlete profile the coach is given (blank by default: nothing personal in code). */
  profile?: string
  /** Extra instructions appended to the coach's system prompt. */
  instructions?: string
}

export interface NiggleAdvice {
  /** Matched against the niggle's body area, ignoring case (e.g. "knee"). */
  area: string
  advice: string
}

// The coach (Slice 6, SPEC §9). Grades as in CLAUDE.md / SPEC §9.2.
export type EvidenceGrade = 'S' | 'M' | 'L' | 'C' | 'J'

export type ConversationKind = 'debrief' | 'chat'

/** A debrief of one logged session, or a free chat (COACH-1 / COACH-5). */
export interface Conversation extends Row {
  kind: ConversationKind
  sessionId?: string
  title?: string
  createdAt: number
}

export interface CoachMessage extends Row {
  conversationId: string
  role: 'user' | 'assistant'
  content: string
  /** Proposal lines that came with this reply. */
  proposalIds?: string[]
  createdAt: number
}

export type ProposalTrigger = 'debrief' | 'fatigue' | 'review' | 'chat'

/** `stale`: the target changed after the proposal was made, so it wasn't applied. */
export type ProposalStatus = 'pending' | 'accepted' | 'edited' | 'rejected' | 'stale'

/** A fatigue signal (or other data) that prompted a proposal line. */
export interface ProposalSignal {
  type: string
  value?: string
  refs?: string[]
}

/** One proposal line (COACH-2): a structured change awaiting accept / edit / reject. */
export interface Proposal extends Row {
  createdAt: number
  trigger: ProposalTrigger
  /** Lines from the same coach reply share a batch. */
  batchId: string
  conversationId?: string
  sessionId?: string
  targetType: string
  targetId?: string
  /** A `ProposalChange` (lib/proposals.ts); the edited version once edited. */
  change: { kind: string } & Record<string, unknown>
  /** The target's values when the line was made, read from local data. */
  before?: unknown
  /** The readable change line, drawn when the line was made ("Seated row: 3 × 8 → 3 × 8 @ 62 kg"). */
  diff: string
  /** Notes from the checks, e.g. an unverified citation that was dropped. */
  warnings?: string[]
  rationale: string
  evidenceIds?: string[]
  evidenceGrade: EvidenceGrade
  source: 'literature' | 'data'
  signals?: ProposalSignal[]
  /** How the change will be checked; required for weak evidence (§9.2). */
  checkText?: string
  status: ProposalStatus
  decidedAt?: number
}

/** What an accepted proposal (or later, a manual edit) changed: the plan history (PLAN-3). */
export interface PlanChange extends Row {
  proposalId?: string
  targetType: string
  targetId?: string
  before?: unknown
  after?: unknown
  at: number
}

export interface EvidenceSource {
  citation: string
  url?: string
}

/** An entry in the evidence library (COACH-4, SPEC Appendix A). Only verified items go to the coach. */
export interface EvidenceItem extends Row {
  title: string
  claim: string
  implications?: string
  grade: EvidenceGrade
  sources?: EvidenceSource[]
  verified: boolean
  caveats?: string
  tags?: string[]
}
