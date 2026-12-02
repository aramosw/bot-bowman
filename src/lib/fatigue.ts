// Fatigue engine (SPEC §7): signals from stored logs (FAT-1) and the daily status (FAT-2).
// Pure: the same rows and thresholds always give the same signals. Outputs are notes and a status;
// nothing here changes the plan (proposals come with the coach).
import type {
  Exercise,
  Niggle,
  NiggleAdvice,
  Readiness,
  Session,
  SetLog,
  SwimRep,
  SwimSetLog,
  TemplateSwimSet,
  TestSession,
} from '../db/types'
import { addDays, formatDayMonth, mondayOf, type IsoDate } from './dates'
import type { FatigueThresholds } from './fatigueThresholds'
import { lastPerformance } from './history'
import { adviceFor, DEFAULT_STROKE_COUNT_STROKES } from './niggleAdvice'
import { blockType } from './swimPlan'
import { formatSwimTime } from './swimTime'

export type SignalType =
  | 'jump_drop'
  | 'low_readiness'
  | 'speed_drop'
  | 'gym_harder'
  | 'stroke_count_rise'
  | 'load_spike'
  | 'niggle'

export const SIGNAL_LABEL: Record<SignalType, string> = {
  jump_drop: 'Jump Drop',
  low_readiness: 'Low Readiness',
  speed_drop: 'Speed Drop',
  gym_harder: 'Gym Harder',
  stroke_count_rise: 'Stroke Count Rise',
  load_spike: 'Load Spike',
  niggle: 'Niggle',
}

export interface Signal {
  type: SignalType
  date: IsoDate
  /** The headline number: % for jumps and load, items, off reps, SC rise, lifts, niggles. */
  value: number
  /** What happened, with the numbers it came from. */
  text: string
  /** Ids of the stored rows it was computed from. */
  refs: string[]
  /** false for a load spike that tripped earlier this week: shown, not counted again. */
  counts: boolean
}

/** "Sleep", "Sleep and stress", "Sleep, stress and motivation". */
function sentenceList(items: string[]): string {
  const words = items.map((w, i) => (i === 0 ? w : w.toLowerCase()))
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}

export interface FatigueData {
  sessions: Session[]
  setLogs: SetLog[]
  exercises: Exercise[]
  swimSetLogs: SwimSetLog[]
  swimReps: SwimRep[]
  templateSwimSets: TemplateSwimSet[]
  readiness: Readiness[]
  niggles: Niggle[]
  /** Test sessions, for the weekly load only. */
  testSessions?: TestSession[]
}

export type FatigueLevel = 'green' | 'amber' | 'red'

export interface DayFatigue {
  date: IsoDate
  level: FatigueLevel
  signals: Signal[]
  /** Distinct signal types counted towards amber today. */
  types: SignalType[]
  /** Days in the red window with a signal that counts towards red (niggles don't). */
  signalDays: IsoDate[]
}

export const LEVEL_LABEL: Record<FatigueLevel, string> = { green: 'Green', amber: 'Amber', red: 'Red' }

/** The chip colour for each level. */
export const LEVEL_CHIP: Record<FatigueLevel, 'ok' | 'warn' | 'bad'> = { green: 'ok', amber: 'warn', red: 'bad' }

/** §7.2 rule text for each level. Suggestions only. */
export const LEVEL_RULE: Record<FatigueLevel, (types: number) => string> = {
  green: (n) => (n === 0 ? 'No Signals' : 'One signal: note only, no change.'),
  amber: () =>
    'Two or more signals today: cut volume ≈⅓ today and keep intensity; speed work short and maximal, or postponed. Suggested, not applied.',
  red: () => 'Signals on most of the last week: consider bringing the deload forward. Suggested, not applied.',
}

/** §7.2 rule 5 / TRAINING_PLAN §8: cut volume only for the area. Advice comes from settings. */
export function niggleRule(area: string, advice?: NiggleAdvice[]): string | undefined {
  return adviceFor(area, advice)
}

const round1 = (n: number) => Math.round(n * 10) / 10
const fmt = (n: number) => String(round1(n))
const dayList = (dates: IsoDate[]) => dates.map(formatDayMonth).join(', ')

/** Sessions ordered oldest first (by date, then start time). */
function earlier(a: Session, b: Session): boolean {
  return a.date < b.date || (a.date === b.date && a.startedAt < b.startedAt)
}

export function isOpenNiggle(n: Niggle, date: IsoDate): boolean {
  return n.startDate <= date && (!n.endDate || n.endDate >= date)
}

export interface FatigueEngine {
  signalsOn(date: IsoDate): Signal[]
  statusOn(date: IsoDate): DayFatigue
}

export interface FatigueOptions {
  /** Strokes whose aerobic blocks stroke_count_rise checks (default breaststroke). */
  strokeCountStrokes?: string[]
}

export function fatigueEngine(data: FatigueData, th: FatigueThresholds, options: FatigueOptions = {}): FatigueEngine {
  const scStrokes = (options.strokeCountStrokes ?? DEFAULT_STROKE_COUNT_STROKES).map((x) => x.toLowerCase())
  const exercises = new Map(data.exercises.map((e) => [e.id, e]))
  const templateSets = new Map(data.templateSwimSets.map((s) => [s.id, s]))
  const sessionsByDate = new Map<IsoDate, Session[]>()
  for (const s of data.sessions) sessionsByDate.set(s.date, [...(sessionsByDate.get(s.date) ?? []), s])
  const setsBySession = new Map<string, SetLog[]>()
  for (const s of data.setLogs) setsBySession.set(s.sessionId, [...(setsBySession.get(s.sessionId) ?? []), s])
  const repsBySet = new Map<string, SwimRep[]>()
  for (const r of data.swimReps) repsBySet.set(r.swimSetLogId, [...(repsBySet.get(r.swimSetLogId) ?? []), r])
  const swimBySession = new Map<string, SwimSetLog[]>()
  for (const l of data.swimSetLogs) swimBySession.set(l.sessionId, [...(swimBySession.get(l.sessionId) ?? []), l])

  /** Best value of a jump in one session. */
  function bestJump(sessionId: string, exerciseId: string): { best: number; ids: string[] } | undefined {
    const sets = (setsBySession.get(sessionId) ?? []).filter((s) => s.exerciseId === exerciseId && s.value !== undefined)
    if (sets.length === 0) return undefined
    return { best: Math.max(...sets.map((s) => s.value!)), ids: sets.map((s) => s.id) }
  }

  function jumpDrop(session: Session): Signal[] {
    const out: Signal[] = []
    const jumpIds = new Set(
      (setsBySession.get(session.id) ?? []).map((s) => s.exerciseId).filter((id) => exercises.get(id)?.fatigueMarker),
    )
    for (const exerciseId of jumpIds) {
      const today = bestJump(session.id, exerciseId)
      if (!today) continue
      const history = data.sessions
        .filter((s) => s.id !== session.id && earlier(s, session))
        .map((s) => ({ s, jump: bestJump(s.id, exerciseId) }))
        .filter((h): h is { s: Session; jump: { best: number; ids: string[] } } => !!h.jump)
        .sort((a, b) => (earlier(a.s, b.s) ? 1 : -1))
        .slice(0, th.jumpBaselineSessions)
      if (history.length === 0 || history.length < th.jumpMinSessions) continue
      const mean = history.reduce((sum, h) => sum + h.jump.best, 0) / history.length
      const dropPct = ((mean - today.best) / mean) * 100
      if (dropPct <= th.jumpDropPct) continue
      const name = exercises.get(exerciseId)?.name ?? 'Jump'
      const dates = history.map((h) => h.s.date).sort()
      out.push({
        type: 'jump_drop',
        date: session.date,
        value: -round1(dropPct),
        text: `${name} ${fmt(today.best)} cm, −${fmt(dropPct)} % vs ${fmt(mean)} cm (mean of ${history.length}: ${dayList(dates)})`,
        refs: [...today.ids, ...history.flatMap((h) => h.jump.ids)],
        counts: true,
      })
    }
    return out
  }

  function lowReadiness(date: IsoDate): Signal[] {
    const r = data.readiness.find((x) => x.date === date)
    if (!r) return []
    const items = [
      ['Sleep', r.sleep],
      ['Soreness', r.soreness],
      ['Stress', r.stress],
      ['Motivation', r.motivation],
    ] as const
    const low = items.filter(([, v]) => v >= 1 && v <= th.readinessLowScore)
    if (low.length < th.readinessLowItems) return []
    return [
      {
        type: 'low_readiness',
        date,
        value: low.length,
        text: `${sentenceList(low.map(([label]) => label))} low on the check-in`,
        refs: [r.id],
        counts: true,
      },
    ]
  }

  function sortedReps(logId: string): SwimRep[] {
    return [...(repsBySet.get(logId) ?? [])].sort((a, b) => a.repNo - b.repNo)
  }

  function speedDrop(session: Session): Signal[] {
    const out: Signal[] = []
    for (const log of swimBySession.get(session.id) ?? []) {
      if (blockType(log.section) !== 'speed' || log.detailLevel !== 'per_rep' || log.status === 'skipped') continue
      const reps = sortedReps(log.id).filter((r) => r.timeS !== undefined && r.repNo <= th.speedWithinReps)
      let best = Infinity
      let off = 0
      for (const r of reps) {
        if (r.timeS! - best > th.speedOffBestS) off++
        best = Math.min(best, r.timeS!)
      }
      if (off < th.speedOffReps) continue
      const clock = reps.some((r) => r.source === 'pace_clock') ? ' (pace clock ±1 s)' : ''
      out.push({
        type: 'speed_drop',
        date: session.date,
        value: off,
        text: `${log.description}: ${reps.map((r) => formatSwimTime(r.timeS)).join(', ')} s, ${off} reps > ${th.speedOffBestS} s off the best in the first ${th.speedWithinReps}${clock}`,
        refs: [log.id, ...reps.map((r) => r.id)],
        counts: true,
      })
    }
    return out
  }

  function strokeCountRise(session: Session): Signal[] {
    const out: Signal[] = []
    for (const log of swimBySession.get(session.id) ?? []) {
      if (blockType(log.section) !== 'aerobic' || log.detailLevel !== 'per_rep' || log.status === 'skipped') continue
      const tpl = log.templateSwimSetId ? templateSets.get(log.templateSwimSetId) : undefined
      const stroke = tpl ? tpl.stroke.toLowerCase() : scStrokes.find((x) => log.description.toLowerCase().includes(x))
      if (!stroke || !scStrokes.includes(stroke)) continue
      const reps = sortedReps(log.id).filter((r) => r.strokeCount !== undefined)
      const first = reps[0]
      if (!first) continue
      const early = reps.filter((r) => r !== first && r.repNo <= th.strokeCountWithinReps)
      const risen = early.find((r) => r.strokeCount! - first.strokeCount! >= th.strokeCountRise)
      if (!risen) continue
      out.push({
        type: 'stroke_count_rise',
        date: session.date,
        value: risen.strokeCount! - first.strokeCount!,
        text: `${log.description}: SC ${first.strokeCount} on rep ${first.repNo} → ${risen.strokeCount} on rep ${risen.repNo}`,
        refs: [log.id, first.id, risen.id],
        counts: true,
      })
    }
    return out
  }

  function gymHarder(session: Session): Signal[] {
    const out: Signal[] = []
    const sets = setsBySession.get(session.id) ?? []
    const lifts = new Set(sets.map((s) => s.exerciseId).filter((id) => exercises.get(id)?.mainLift))
    for (const exerciseId of lifts) {
      const last = lastPerformance(exerciseId, data.sessions, data.setLogs, { sessionId: session.id, date: session.date })
      if (!last) continue
      const name = exercises.get(exerciseId)?.name ?? 'Lift'
      const reasons: string[] = []
      const refs: string[] = []
      for (const cur of sets.filter((s) => s.exerciseId === exerciseId && s.reps !== undefined)) {
        const prev = last.sets.find((p) => p.setNo === cur.setNo && p.reps !== undefined)
        if (!prev || (prev.weight ?? 0) !== (cur.weight ?? 0)) continue
        const fewer = cur.reps! < prev.reps!
        const rirDrop = cur.rir !== undefined && prev.rir !== undefined && prev.rir - cur.rir >= th.gymRirDrop
        if (!fewer && !rirDrop) continue
        const load = cur.weight ? `${cur.weight} kg` : 'BW'
        const rir = (r?: number) => (r !== undefined ? ` @ RIR ${r}` : '')
        reasons.push(`set ${cur.setNo} ${load} × ${cur.reps}${rir(cur.rir)} vs × ${prev.reps}${rir(prev.rir)}`)
        refs.push(cur.id, prev.id)
      }
      if (reasons.length === 0) continue
      out.push({
        type: 'gym_harder',
        date: session.date,
        value: reasons.length,
        text: `${name}: ${reasons.join('; ')} (${formatDayMonth(last.session.date)})`,
        refs,
        counts: true,
      })
    }
    return out
  }

  // Everything with an sRPE: logged sessions and test sessions.
  const loaded: Array<{ id: string; date: IsoDate; srpe?: number }> = [...data.sessions, ...(data.testSessions ?? [])]

  function srpeBetween(from: IsoDate, to: IsoDate): number {
    let sum = 0
    for (const s of loaded) if (s.date >= from && s.date <= to && s.srpe) sum += s.srpe
    return sum
  }

  function spikeOn(date: IsoDate): { soFar: number; mean: number; pct: number } | undefined {
    const monday = mondayOf(date)
    const weeks = Array.from({ length: th.loadBaselineWeeks }, (_, i) => {
      const start = addDays(monday, -7 * (i + 1))
      return srpeBetween(start, addDays(start, 6))
    })
    if (weeks.length === 0 || weeks.some((w) => w <= 0)) return undefined
    const mean = weeks.reduce((a, b) => a + b, 0) / weeks.length
    const soFar = srpeBetween(monday, date)
    const pct = ((soFar - mean) / mean) * 100
    return pct > th.loadSpikePct ? { soFar, mean, pct } : undefined
  }

  function loadSpike(date: IsoDate): Signal[] {
    const spike = spikeOn(date)
    if (!spike) return []
    // Counted on the day it first trips; later days that week show it as context.
    let since = date
    while (since !== mondayOf(date) && spikeOn(addDays(since, -1))) since = addDays(since, -1)
    const ids = loaded.filter((s) => s.date >= mondayOf(date) && s.date <= date && s.srpe).map((s) => s.id)
    return [
      {
        type: 'load_spike',
        date,
        value: round1(spike.pct),
        text: `Week so far ${Math.round(spike.soFar)} vs ${th.loadBaselineWeeks}-week mean ${Math.round(spike.mean)} sRPE (+${fmt(spike.pct)} %)${since === date ? '' : `, since ${formatDayMonth(since)}`}`,
        refs: ids,
        counts: since === date,
      },
    ]
  }

  function niggles(date: IsoDate): Signal[] {
    const open = data.niggles.filter((n) => isOpenNiggle(n, date))
    if (open.length === 0) return []
    return [
      {
        type: 'niggle',
        date,
        value: open.length,
        text: open.map((n) => `${n.bodyArea} (${n.severity}/3) since ${formatDayMonth(n.startDate)}`).join(' · '),
        refs: open.map((n) => n.id),
        counts: true,
      },
    ]
  }

  const cache = new Map<IsoDate, Signal[]>()

  function signalsOn(date: IsoDate): Signal[] {
    const hit = cache.get(date)
    if (hit) return hit
    const sessions = [...(sessionsByDate.get(date) ?? [])].sort((a, b) => a.startedAt - b.startedAt)
    const signals = [
      ...sessions.flatMap(jumpDrop),
      ...lowReadiness(date),
      ...sessions.flatMap(speedDrop),
      ...sessions.flatMap(gymHarder),
      ...sessions.flatMap(strokeCountRise),
      ...loadSpike(date),
      ...niggles(date),
    ]
    cache.set(date, signals)
    return signals
  }

  function statusOn(date: IsoDate): DayFatigue {
    const signals = signalsOn(date)
    const types = [...new Set(signals.filter((s) => s.counts).map((s) => s.type))]
    const signalDays = Array.from({ length: th.redWindowDays }, (_, i) => addDays(date, -i))
      .filter((d) => signalsOn(d).some((s) => s.counts && s.type !== 'niggle'))
      .sort()
    const level: FatigueLevel =
      th.redSignalDays > 0 && signalDays.length >= th.redSignalDays
        ? 'red'
        : th.amberSignals > 0 && types.length >= th.amberSignals
          ? 'amber'
          : 'green'
    return { date, level, signals, types, signalDays }
  }

  return { signalsOn, statusOn }
}
