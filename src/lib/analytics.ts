// Analytics across a block (S7, ANA-1–4, TEST-3/4): test history with changes and a noise flag, gym
// and swim trends, the fatigue timeline and adherence. Pure functions over whole tables (one athlete).
import { hasMainValue, testsWithResults } from '../db/testing'
import type {
  Exercise,
  PlannedSession,
  Readiness,
  Session,
  SetLog,
  SwimRep,
  SwimSetLog,
  TemplateSwimSet,
  TestResult,
  TestSession,
  ValueSource,
  WeekPlan,
  WeekType,
} from '../db/types'
import { addDays, type IsoDate } from './dates'
import type { FatigueEngine, FatigueLevel } from './fatigue'
import { testLoad, type LoadEntry } from './load'
import { isComplete } from '../db/readiness'
import { TIME_PRECISION_S } from './swimTime'
import type { TestDef } from './testBattery'
import type { MetricDef } from './metricCatalogue'
import { sampleSd, weekMetrics, type WeekMetrics } from './testMetrics'

const round1 = (n: number) => Math.round(n * 10) / 10
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

/** e1RM (Epley, SPEC §8): load × (1 + effective reps / 30), effective reps = reps + RIR. */
export function e1rm(load: number, reps: number, rir = 0): number {
  return round1(load * (1 + (reps + rir) / 30))
}

// ---------------------------------------------------------------------------------------------
// Tests (ANA-1, TEST-3, TEST-4)

/** A test's main number in one test week, the one compared week to week. */
export interface TestValue {
  /** s for swims, cm for jumps, kg (e1RM) for loaded lifts, effective reps for bodyweight lifts. */
  value: number
  unit: 's' | 'cm' | 'kg' | 'reps'
  source?: ValueSource
  /** The value's precision, in its unit, when known. */
  precision?: number
  /** SD of the week's attempts, for a swim test with more than one (its noise, SPEC §8). */
  sd?: number
  /** Lifts: what was lifted. */
  weight?: number
  reps?: number
  rir?: number
}

export interface TestCell {
  weekPlanId: string
  value?: TestValue
  /** This week − the last earlier week with a value. */
  change?: number
  /** The change is within the athlete's noise [J]; undefined when there's nothing to judge it by. */
  withinNoise?: boolean
}

export interface TestRow {
  /** `<template id>:<test key>`: the same test across weeks. */
  id: string
  def: TestDef
  /** Times: lower is better. */
  lowerIsBetter: boolean
  cells: TestCell[]
}

export interface TestWeekSummary {
  week: WeekPlan
  metrics: WeekMetrics
  /** Any result entered this week. */
  entered: boolean
}

export interface TestHistory {
  weeks: TestWeekSummary[]
  rows: TestRow[]
}

const precisionOf = (r: TestResult) => r.precision ?? (r.unit === 's' ? TIME_PRECISION_S[r.source] : undefined)

/** The main number of one test from one week's results, or undefined if none is in. */
export function testValue(def: TestDef, results: TestResult[]): TestValue | undefined {
  const done = results.filter((r) => r.testKey === def.key && hasMainValue(def, r)).sort((a, b) => a.attempt - b.attempt)
  if (done.length === 0) return undefined
  if (def.kind === 'lift') {
    const r = done[0]
    if (def.bodyweight || r.weight === undefined) {
      return { value: r.reps! + (r.rir ?? 0), unit: 'reps', weight: r.weight, reps: r.reps, rir: r.rir }
    }
    return { value: e1rm(r.weight, r.reps!, r.rir), unit: 'kg', weight: r.weight, reps: r.reps, rir: r.rir }
  }
  if (def.kind === 'jump') {
    const best = done.reduce((a, b) => (b.value! > a.value! ? b : a))
    return { value: best.value!, unit: 'cm', source: best.source, precision: precisionOf(best) }
  }
  const timed = done.filter((r) => r.value! > 0)
  if (timed.length === 0) return undefined
  const best = timed.reduce((a, b) => (b.value! < a.value! ? b : a))
  return {
    value: best.value!,
    unit: 's',
    source: best.source,
    precision: precisionOf(best),
    sd: def.attempts > 1 ? sampleSd(timed.map((r) => r.value!)) : undefined,
  }
}

/**
 * Whether a change is within noise [J]: for a swim test with repeated attempts, the earlier week's SD;
 * otherwise the coarser precision of the two values (pace clock ±1 s, video ±0.01 s, a frame of a jump).
 * Lifts have no noise estimate yet.
 */
export function withinNoise(earlier: TestValue, later: TestValue): boolean | undefined {
  if (earlier.unit === 'kg' || earlier.unit === 'reps') return undefined
  const change = Math.abs(later.value - earlier.value)
  if (earlier.sd !== undefined) return change <= earlier.sd
  const precisions = [earlier.precision, later.precision].filter((p): p is number => p !== undefined)
  if (precisions.length === 0) return undefined
  return change <= Math.max(...precisions)
}

/**
 * Every test across `weeks` (test weeks, oldest first), each with its value per week, the change since
 * the last week it was done and whether that change is within noise.
 */
export function testHistory(
  weeks: WeekPlan[],
  planned: PlannedSession[],
  testSessions: TestSession[],
  results: TestResult[],
  defs: TestDef[],
  /** The chosen derived metrics (TEST-6); the defaults when left out. */
  metricDefs?: MetricDef[],
): TestHistory {
  const testTemplates = new Set(defs.map((d) => d.templateId))
  const sorted = [...weeks].filter((w) => w.type === 'test').sort((a, b) => a.startDate.localeCompare(b.startDate))
  const sessionIds = new Set(testSessions.map((s) => s.id))
  const ours = results.filter((r) => sessionIds.has(r.testSessionId))

  const perWeek = sorted.map((week) => {
    const weekPlanned = planned
      .filter((p) => p.weekPlanId === week.id && testTemplates.has(p.templateId))
      .sort((a, b) => a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot))
    const tests = testsWithResults(weekPlanned, defs, ours)
    return { week, tests }
  })

  const rows = new Map<string, TestRow>()
  perWeek.forEach(({ tests }) => {
    for (const t of tests) {
      const id = `${t.templateId}:${t.def.key}`
      if (!rows.has(id)) rows.set(id, { id, def: t.def, lowerIsBetter: t.def.kind === 'swim', cells: [] })
    }
  })
  for (const row of rows.values()) {
    let last: TestValue | undefined
    for (const { week, tests } of perWeek) {
      const t = tests.find((x) => `${x.templateId}:${x.def.key}` === row.id)
      const value = t ? testValue(t.def, t.results) : undefined
      const cell: TestCell = { weekPlanId: week.id, value }
      if (value && last) {
        cell.change = round2(value.value - last.value)
        cell.withinNoise = withinNoise(last, value)
      }
      if (value) last = value
      row.cells.push(cell)
    }
  }

  return {
    weeks: perWeek.map(({ week, tests }) => ({
      week,
      metrics: weekMetrics(tests, metricDefs),
      entered: tests.some((t) => t.results.some((r) => r.testKey === t.def.key && hasMainValue(t.def, r))),
    })),
    rows: [...rows.values()],
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100

// ---------------------------------------------------------------------------------------------
// Gym (ANA-2)

export interface LiftPoint {
  date: IsoDate
  sessionId: string
  e1rm: number
  weight: number
  reps: number
  rir?: number
}

export interface LiftTrend {
  exercise: Exercise
  /** The best set's e1RM in each finished session, oldest first. */
  points: LiftPoint[]
  /** The load used in the most sessions, with its reps and RIR each time (first set at that load). */
  fixedLoad?: { weight: number; sets: Array<{ date: IsoDate; reps: number; rir?: number }> }
}

/** e1RM per main lift (loaded lifts only) and RIR at a fixed load, for sessions from `from` to `to`. */
export function gymTrends(sessions: Session[], setLogs: SetLog[], exercises: Exercise[], from: IsoDate, to: IsoDate): LiftTrend[] {
  const finished = sessions
    .filter((s) => s.finishedAt !== undefined && s.date >= from && s.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.finishedAt ?? 0) - (b.finishedAt ?? 0))
  return exercises
    .filter((e) => e.mainLift && e.unit === 'kg')
    .map((exercise) => {
      const perSession = finished
        .map((s) => ({
          s,
          sets: setLogs
            .filter((x) => x.sessionId === s.id && x.exerciseId === exercise.id && x.weight !== undefined && x.weight > 0 && !!x.reps)
            .sort((a, b) => a.setNo - b.setNo),
        }))
        .filter((x) => x.sets.length > 0)

      const points = perSession.map(({ s, sets }) => {
        const best = sets.reduce((a, b) => (e1rm(b.weight!, b.reps!, b.rir) > e1rm(a.weight!, a.reps!, a.rir) ? b : a))
        return { date: s.date, sessionId: s.id, e1rm: e1rm(best.weight!, best.reps!, best.rir), weight: best.weight!, reps: best.reps!, rir: best.rir }
      })

      // The load seen in the most sessions; the heavier one on a tie.
      const counts = new Map<number, number>()
      for (const { sets } of perSession) for (const w of new Set(sets.map((x) => x.weight!))) counts.set(w, (counts.get(w) ?? 0) + 1)
      const weight = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0]
      const fixedLoad =
        weight !== undefined && counts.get(weight)! > 1
          ? {
              weight,
              sets: perSession.flatMap(({ s, sets }) => {
                const set = sets.find((x) => x.weight === weight)
                return set ? [{ date: s.date, reps: set.reps!, rir: set.rir }] : []
              }),
            }
          : undefined
      return { exercise, points, fixedLoad }
    })
}

// ---------------------------------------------------------------------------------------------
// Swim (ANA-3)

export interface SwimPoint {
  date: IsoDate
  value: number
  paceClock: boolean
}

export interface SwimGroup {
  /** "50 m free" */
  label: string
  points: SwimPoint[]
}

export interface StrokePoint {
  date: IsoDate
  timeS: number
  strokeCount: number
}

export interface SwimTrends {
  /** Best rep of per-rep speed blocks, per distance and stroke, per session. */
  speedBests: SwimGroup[]
  /** Reps with a time and a stroke count, per distance and stroke (3 or more). */
  strokeVsPace: Array<{ label: string; points: StrokePoint[] }>
  /** Breaststroke aerobic blocks: mean pace per 100 m, and mean stroke count, per session. */
  breastAerobic: Array<{ date: IsoDate; pace100S: number; strokeCount?: number; paceClock: boolean }>
}

const isBreast = (stroke?: string) => !!stroke && stroke.toLowerCase().startsWith('breast')

/** Swim trends from sessions between `from` and `to`. Blocks added without a template set are left out. */
export function swimTrends(
  sessions: Session[],
  logs: SwimSetLog[],
  reps: SwimRep[],
  templateSets: TemplateSwimSet[],
  from: IsoDate,
  to: IsoDate,
): SwimTrends {
  const inRange = new Map(
    sessions.filter((s) => s.finishedAt !== undefined && s.date >= from && s.date <= to).map((s) => [s.id, s]),
  )
  const sets = new Map(templateSets.map((t) => [t.id, t]))
  const repsByLog = new Map<string, SwimRep[]>()
  for (const r of reps) repsByLog.set(r.swimSetLogId, [...(repsByLog.get(r.swimSetLogId) ?? []), r])

  const usable = logs
    .filter((l) => inRange.has(l.sessionId) && l.status !== 'skipped' && l.templateSwimSetId && sets.has(l.templateSwimSetId))
    .map((l) => {
      const t = sets.get(l.templateSwimSetId!)!
      const distanceM = l.distanceM ?? t.distanceM
      return { log: l, t, distanceM, label: `${distanceM} m ${t.stroke}`.trim(), date: inRange.get(l.sessionId)!.date }
    })
    .sort((a, b) => a.date.localeCompare(b.date))

  // Speed bests
  const speed = new Map<string, Map<IsoDate, SwimPoint>>()
  for (const u of usable) {
    if (u.log.section !== 'speed' || u.log.detailLevel !== 'per_rep') continue
    const timed = (repsByLog.get(u.log.id) ?? []).filter((r) => r.timeS !== undefined && r.timeS > 0)
    if (timed.length === 0) continue
    const best = timed.reduce((a, b) => (b.timeS! < a.timeS! ? b : a))
    const byDate = speed.get(u.label) ?? new Map<IsoDate, SwimPoint>()
    const current = byDate.get(u.date)
    if (!current || best.timeS! < current.value) byDate.set(u.date, { date: u.date, value: best.timeS!, paceClock: best.source === 'pace_clock' })
    speed.set(u.label, byDate)
  }

  // Stroke count against time, from every per-rep block
  const strokes = new Map<string, StrokePoint[]>()
  for (const u of usable) {
    if (u.log.detailLevel !== 'per_rep') continue
    for (const r of repsByLog.get(u.log.id) ?? []) {
      if (!r.timeS || r.strokeCount === undefined) continue
      strokes.set(u.label, [...(strokes.get(u.label) ?? []), { date: u.date, timeS: r.timeS, strokeCount: r.strokeCount }])
    }
  }

  // Breaststroke aerobic: pace per 100 m from rep times, or from the summary's first and last [J]
  const aerobic = new Map<IsoDate, { paces: number[]; scs: number[]; paceClock: boolean }>()
  for (const u of usable) {
    if ((u.log.section !== 'aerobic' && u.log.section !== 'main') || !isBreast(u.t.stroke) || !u.distanceM) continue
    let times: number[] = []
    let scs: number[] = []
    let paceClock = u.log.source === 'pace_clock'
    if (u.log.detailLevel === 'per_rep') {
      const rs = repsByLog.get(u.log.id) ?? []
      times = rs.filter((r) => r.timeS !== undefined && r.timeS > 0).map((r) => r.timeS!)
      scs = rs.filter((r) => r.strokeCount !== undefined).map((r) => r.strokeCount!)
      paceClock = rs.some((r) => r.source === 'pace_clock')
    } else if (u.log.detailLevel === 'summary') {
      times = [u.log.firstS, u.log.lastS].filter((x): x is number => x !== undefined && x > 0)
      scs = [u.log.scFirst, u.log.scLast].filter((x): x is number => x !== undefined)
    }
    if (times.length === 0) continue
    const day = aerobic.get(u.date) ?? { paces: [], scs: [], paceClock: false }
    day.paces.push(...times.map((t) => (t / u.distanceM) * 100))
    day.scs.push(...scs)
    day.paceClock ||= paceClock
    aerobic.set(u.date, day)
  }

  return {
    speedBests: [...speed.entries()].map(([label, byDate]) => ({ label, points: [...byDate.values()] })),
    strokeVsPace: [...strokes.entries()].filter(([, points]) => points.length >= 3).map(([label, points]) => ({ label, points })),
    breastAerobic: [...aerobic.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, d]) => ({
        date,
        pace100S: round1(mean(d.paces)),
        strokeCount: d.scs.length ? round1(mean(d.scs)) : undefined,
        paceClock: d.paceClock,
      })),
  }
}

// ---------------------------------------------------------------------------------------------
// Fatigue timeline (ANA-4)

export interface TimelineDay {
  date: IsoDate
  level: FatigueLevel
  signals: number
  /** Mean of the four check-in items (1–5), complete checks only. */
  readiness?: number
  gym: number
  swim: number
  /** Best of the main jump that day (cm). */
  jump?: number
  /** Best rep of the main speed group that day (s). */
  speed?: number
}

export interface Timeline {
  days: TimelineDay[]
  weeks: Array<{ startDate: IsoDate; weekNo: number; type: WeekType }>
  /** The fatigue-marker jump drawn, the one logged on the most days. */
  jumpName?: string
  /** The speed group drawn, the one with the most sessions. */
  speedLabel?: string
}

export interface TimelineInput {
  engine: FatigueEngine
  readiness: Readiness[]
  sessions: Session[]
  testSessions: TestSession[]
  setLogs: SetLog[]
  exercises: Exercise[]
  speedBests: SwimGroup[]
}

/** Each day from `from` to `to` (today at the latest): status, check-in, load, jump and speed. */
export function fatigueTimeline(weeks: WeekPlan[], from: IsoDate, to: IsoDate, input: TimelineInput): Timeline {
  const days: IsoDate[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d)

  const loads: LoadEntry[] = [...input.sessions, ...testLoad(input.testSessions)]
  const checks = new Map(input.readiness.filter(isComplete).map((r) => [r.date, r]))
  const sessionDate = new Map(input.sessions.map((s) => [s.id, s.date]))

  // The marker jump logged on the most days
  const markers = new Map(input.exercises.filter((e) => e.fatigueMarker).map((e) => [e.id, e]))
  const jumpDays = new Map<string, Map<IsoDate, number>>()
  for (const s of input.setLogs) {
    const date = sessionDate.get(s.sessionId)
    if (!markers.has(s.exerciseId) || s.value === undefined || !date || date < from || date > to) continue
    const byDay = jumpDays.get(s.exerciseId) ?? new Map<IsoDate, number>()
    byDay.set(date, Math.max(byDay.get(date) ?? 0, s.value))
    jumpDays.set(s.exerciseId, byDay)
  }
  const [jumpId, jumpByDay] = [...jumpDays.entries()].sort((a, b) => b[1].size - a[1].size)[0] ?? []
  const speedGroup = [...input.speedBests].sort((a, b) => b.points.length - a.points.length)[0]
  const speedByDay = new Map(speedGroup?.points.map((p) => [p.date, p.value]) ?? [])

  return {
    days: days.map((date) => {
      const status = input.engine.statusOn(date)
      const r = checks.get(date)
      const load = loads.filter((l) => l.date === date)
      const sum = (kind: 'gym' | 'swim') => load.filter((l) => l.kind === kind).reduce((a, l) => a + (l.srpe ?? 0), 0)
      return {
        date,
        level: status.level,
        signals: status.signals.length,
        readiness: r ? round1(mean([r.sleep, r.soreness, r.stress, r.motivation])) : undefined,
        gym: sum('gym'),
        swim: sum('swim'),
        jump: jumpByDay?.get(date),
        speed: speedByDay.get(date),
      }
    }),
    weeks: weeks
      .filter((w) => w.startDate <= to && addDays(w.startDate, 6) >= from)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((w) => ({ startDate: w.startDate, weekNo: w.weekNo, type: w.type })),
    jumpName: jumpId ? markers.get(jumpId)?.name : undefined,
    speedLabel: speedGroup?.label,
  }
}

// ---------------------------------------------------------------------------------------------
// Adherence

export interface WeekAdherence {
  week: WeekPlan
  /** Done or partly done. */
  done: number
  skipped: number
  /** Planned on or before today. */
  due: number
}

/** Per week up to today: sessions done (or partly done) out of those due, and those skipped. */
export function adherence(weeks: WeekPlan[], planned: PlannedSession[], today: IsoDate): WeekAdherence[] {
  return [...weeks]
    .filter((w) => w.startDate <= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((week) => {
      const due = planned.filter((p) => p.weekPlanId === week.id && p.date <= today)
      return {
        week,
        done: due.filter((p) => p.status === 'done' || p.status === 'partial').length,
        skipped: due.filter((p) => p.status === 'skipped').length,
        due: due.length,
      }
    })
}
