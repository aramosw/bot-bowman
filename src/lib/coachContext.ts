// The context packet sent with every coach call (SPEC §9.3). Pure: the same rows give the same
// packet, with keys in a fixed order, so the prompt prefix stays cacheable. It carries the ids the
// coach needs to name proposal targets, and the fatigue status with its signals (FAT-4).
import type {
  EvidenceItem,
  Exercise,
  ExerciseLog,
  Niggle,
  NiggleAdvice,
  PlannedSession,
  Proposal,
  Readiness,
  Session,
  SessionTemplate,
  SetLog,
  SwimRep,
  SwimSetLog,
  TemplateExercise,
  TemplateSwimSet,
  TemplateTest,
  TestResult,
  TestSession,
  WeekPlan,
  Block,
} from '../db/types'
import { blockAt, namedLayoutOf } from './blocks'
import { addDays, type IsoDate } from './dates'
import { LEVEL_RULE, niggleRule, type DayFatigue } from './fatigue'
import type { FatigueThresholds } from './fatigueThresholds'
import { effectivePrescription, formatTarget } from './prescription'
import { effectiveSwimSet, formatSwimSet, orderBlocks } from './swimPlan'
import { stableJson } from './proposals'

export interface CoachRows {
  blocks: Block[]
  weekPlans: WeekPlan[]
  sessionTemplates: SessionTemplate[]
  templateExercises: TemplateExercise[]
  templateSwimSets: TemplateSwimSet[]
  templateTests: TemplateTest[]
  plannedSessions: PlannedSession[]
  exercises: Exercise[]
  sessions: Session[]
  exerciseLogs: ExerciseLog[]
  setLogs: SetLog[]
  swimSetLogs: SwimSetLog[]
  swimReps: SwimRep[]
  testSessions: TestSession[]
  testResults: TestResult[]
  readiness: Readiness[]
  niggles: Niggle[]
  evidenceItems: EvidenceItem[]
  proposals: Proposal[]
}

export interface ContextInput {
  rows: CoachRows
  today: IsoDate
  /** Status for the last 7 days up to today, oldest first (from the fatigue engine). */
  fatigue: DayFatigue[]
  thresholds: FatigueThresholds
  niggleAdvice: NiggleAdvice[]
  profile?: string
  /** The session being debriefed. */
  sessionId?: string
  /** Earlier sessions of the same template to include. */
  historyCount?: number
}

const round = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 100) / 100)

function gymSets(rows: CoachRows, session: Session) {
  const exName = (id: string) => rows.exercises.find((e) => e.id === id)?.name ?? id
  return rows.exerciseLogs
    .filter((l) => l.sessionId === session.id)
    .sort((a, b) => a.order - b.order)
    .map((log) => ({
      exercise: exName(log.exerciseId),
      template_exercise_id: log.templateExerciseId,
      status: log.status,
      substituted_for: log.substitutedForExerciseId ? exName(log.substitutedForExerciseId) : undefined,
      sets: rows.setLogs
        .filter((s) => s.exerciseLogId === log.id)
        .sort((a, b) => a.setNo - b.setNo)
        .map((s) => ({ set: s.setNo, kg: s.weight, reps: s.reps, value: s.value, rir: s.rir, note: s.note })),
    }))
}

function swimSets(rows: CoachRows, session: Session) {
  return rows.swimSetLogs
    .filter((l) => l.sessionId === session.id)
    .sort((a, b) => a.order - b.order)
    .map((log) => ({
      type: log.section,
      template_swim_set_id: log.templateSwimSetId,
      description: log.description,
      status: log.status,
      entry: log.detailLevel,
      reps: log.reps,
      distance_m: log.distanceM,
      set_rpe: log.setRpe,
      note: log.note,
      summary:
        log.detailLevel === 'summary'
          ? { first_s: log.firstS, last_s: log.lastS, min_s: log.minS, max_s: log.maxS, sc_first: log.scFirst, sc_last: log.scLast }
          : undefined,
      per_rep:
        log.detailLevel === 'per_rep'
          ? rows.swimReps
              .filter((r) => r.swimSetLogId === log.id)
              .sort((a, b) => a.repNo - b.repNo)
              .map((r) => ({ rep: r.repNo, s: round(r.timeS), sc: r.strokeCount }))
          : undefined,
      precision_s: log.precisionS,
    }))
}

function sessionSummary(rows: CoachRows, session: Session) {
  const tpl = rows.sessionTemplates.find((t) => t.id === session.templateId)
  return {
    session_id: session.id,
    date: session.date,
    slot: session.slot,
    template: tpl?.name,
    kind: session.kind,
    duration_min: session.durationMin,
    session_rpe: session.sessionRpe,
    srpe: session.srpe,
    notes: session.notes,
    exercises: session.kind === 'gym' ? gymSets(rows, session) : undefined,
    swim: session.kind === 'swim' ? swimSets(rows, session) : undefined,
  }
}

function plannedSummary(rows: CoachRows, p: PlannedSession) {
  const tpl = rows.sessionTemplates.find((t) => t.id === p.templateId)
  const exName = (id: string) => rows.exercises.find((e) => e.id === id)
  return {
    planned_session_id: p.id,
    date: p.date,
    slot: p.slot,
    template_id: p.templateId,
    template: tpl?.name,
    kind: tpl?.kind,
    status: p.status,
    gym:
      tpl?.kind === 'gym'
        ? rows.templateExercises
            .filter((te) => te.templateId === p.templateId)
            .sort((a, b) => a.order - b.order)
            .map((te) => {
              const ex = exName(te.exerciseId)
              const target = effectivePrescription(te, p)
              return { template_exercise_id: te.id, exercise: ex?.name, target: formatTarget(target, ex?.unit ?? 'kg'), this_week: target.overridden || undefined }
            })
        : undefined,
    swim:
      tpl?.kind === 'swim'
        ? orderBlocks(rows.templateSwimSets.filter((s) => s.templateId === p.templateId)).map((s) => {
            const o = p.swimOverrides?.[s.id]
            const e = effectiveSwimSet(s, o)
            return { template_swim_set_id: s.id, type: s.section, set: formatSwimSet(e), description: e.description || undefined, omitted: o?.omit || undefined }
          })
        : undefined,
    tests:
      tpl?.kind === 'test'
        ? rows.templateTests.filter((t) => t.templateId === p.templateId).sort((a, b) => a.order - b.order).map((t) => t.label)
        : undefined,
  }
}

function latestTests(rows: CoachRows) {
  const finished = rows.testSessions.filter((t) => t.finishedAt).sort((a, b) => b.date.localeCompare(a.date))
  const latestWeek = finished[0]?.weekPlanId
  if (!latestWeek) return undefined
  const sessions = finished.filter((t) => t.weekPlanId === latestWeek)
  return sessions.map((ts) => {
    const pl = rows.plannedSessions.find((p) => p.id === ts.plannedSessionId)
    const label = (key: string) => rows.templateTests.find((t) => t.templateId === pl?.templateId && t.key === key)?.label ?? key
    return {
      date: ts.date,
      results: rows.testResults
        .filter((r) => r.testSessionId === ts.id && r.value !== undefined)
        .sort((a, b) => a.testKey.localeCompare(b.testKey) || a.attempt - b.attempt)
        .map((r) => ({ test: label(r.testKey), attempt: r.attempt, value: round(r.value), unit: r.unit, precision: r.precision })),
    }
  })
}

/** The packet as a plain object; `contextJson` gives the text sent to the coach. */
export function buildContext(input: ContextInput) {
  const { rows, today } = input
  const block = blockAt(rows.blocks, today)
  const week = rows.weekPlans.find((w) => w.startDate <= today && addDays(w.startDate, 6) >= today)
  const horizon = addDays(today, 13)
  const upcoming = rows.plannedSessions
    .filter((p) => p.date >= addDays(today, -6) && p.date <= horizon)
    .sort((a, b) => a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot))
  const session = input.sessionId ? rows.sessions.find((s) => s.id === input.sessionId) : undefined
  const history = session?.templateId
    ? rows.sessions
        .filter((s) => s.templateId === session.templateId && s.id !== session.id && s.date <= session.date)
        .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt)
        .slice(0, input.historyCount ?? 3)
    : []
  const today7 = addDays(today, -6)
  const fatigueToday = input.fatigue.find((d) => d.date === today)

  return {
    today,
    athlete_profile: input.profile?.trim() || undefined,
    block: block && { block_id: block.id, name: block.name, start: block.startDate, end: block.endDate },
    week: week && {
      week_plan_id: week.id, week_no: week.weekNo, type: week.type, layout: block && namedLayoutOf(block, week)?.name, notes: week.notes, start: week.startDate,
    },
    weeks: block
      ? rows.weekPlans
          .filter((w) => w.blockId === block.id)
          .sort((a, b) => a.startDate.localeCompare(b.startDate))
          .map((w) => ({ week_plan_id: w.id, week_no: w.weekNo, type: w.type, layout: namedLayoutOf(block, w)?.name, start: w.startDate, notes: w.notes }))
      : undefined,
    planned_sessions: upcoming.map((p) => plannedSummary(rows, p)),
    session_debriefed: session && sessionSummary(rows, session),
    same_session_history: history.map((s) => sessionSummary(rows, s)),
    readiness: rows.readiness
      .filter((r) => r.date >= today7 && r.date <= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({ date: r.date, sleep: r.sleep, soreness: r.soreness, stress: r.stress, motivation: r.motivation, note: r.note })),
    fatigue: {
      today: fatigueToday?.level ?? 'green',
      rule: fatigueToday ? LEVEL_RULE[fatigueToday.level](fatigueToday.types.length) : undefined,
      days: input.fatigue.map((d) => ({
        date: d.date,
        level: d.level,
        signals: d.signals.map((s) => ({ type: s.type, value: round(s.value), text: s.text })),
      })),
      thresholds: input.thresholds,
    },
    open_niggles: rows.niggles
      .filter((n) => n.startDate <= today && (!n.endDate || n.endDate >= today))
      .map((n) => ({ area: n.bodyArea, severity: n.severity, since: n.startDate, note: n.note, advice: niggleRule(n.bodyArea, input.niggleAdvice) })),
    niggle_advice: input.niggleAdvice,
    latest_tests: latestTests(rows),
    evidence: rows.evidenceItems
      .filter((e) => e.verified)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((e) => ({ id: e.id, title: e.title, claim: e.claim, implications: e.implications, grade: e.grade, caveats: e.caveats })),
    pending_proposals: rows.proposals.filter((p) => p.status === 'pending').map((p) => p.diff),
  }
}

/** The packet as JSON with sorted keys and undefined values left out. */
export function contextJson(input: ContextInput): string {
  return stableJson(buildContext(input))
}

/** Ids of the evidence items the packet carries: the only ones a proposal may cite (COACH-4). */
export function sentEvidenceIds(rows: Pick<CoachRows, 'evidenceItems'>): string[] {
  return rows.evidenceItems.filter((e) => e.verified).map((e) => e.id)
}
