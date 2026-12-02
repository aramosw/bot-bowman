import { describe, expect, it } from 'vitest'
import type { Exercise, Niggle, Readiness, Session, SetLog, SwimRep, SwimSetLog, TemplateSwimSet } from '../db/types'
import { addDays, type IsoDate } from './dates'
import { fatigueEngine, isOpenNiggle, niggleRule, type FatigueData } from './fatigue'
import { DEFAULT_THRESHOLDS, resolveThresholds } from './fatigueThresholds'

const TH = DEFAULT_THRESHOLDS

function data(partial: Partial<FatigueData> = {}): FatigueData {
  return {
    sessions: [],
    setLogs: [],
    exercises: [],
    swimSetLogs: [],
    swimReps: [],
    templateSwimSets: [],
    readiness: [],
    niggles: [],
    ...partial,
  }
}

let n = 0
function session(date: IsoDate, extra: Partial<Session> = {}): Session {
  n++
  return { id: `s${n}`, date, slot: 'am', kind: 'gym', startedAt: n, finishedAt: n + 1, origin: 'logger', ...extra }
}

function set(s: Session, exerciseId: string, setNo: number, extra: Partial<SetLog>): SetLog {
  return {
    id: `${s.id}-${exerciseId}-${setNo}`,
    sessionId: s.id,
    exerciseLogId: `${s.id}-${exerciseId}`,
    exerciseId,
    setNo,
    carryForward: false,
    source: 'manual',
    ...extra,
  }
}

const NCM: Exercise = { id: 'ncm', name: 'NCM jump', unit: 'cm', fatigueMarker: true }
const SQUAT: Exercise = { id: 'squat', name: 'Back squat', unit: 'kg', mainLift: true }
const CURL: Exercise = { id: 'curl', name: 'Preacher curl', unit: 'kg' }

/** Weekly Thursday jump sessions with the given bests, the last one on `last`. */
function jumps(bests: number[], last: IsoDate = '2026-12-31') {
  const sessions: Session[] = []
  const setLogs: SetLog[] = []
  bests.forEach((best, i) => {
    const s = session(addDays(last, -7 * (bests.length - 1 - i)))
    sessions.push(s)
    setLogs.push(set(s, 'ncm', 1, { value: best - 1 }), set(s, 'ncm', 2, { value: best }))
  })
  return { sessions, setLogs, exercises: [NCM] }
}

describe('jump_drop', () => {
  it('fires when the best is more than 5 % below the mean of the last 4 sessions', () => {
    // Older session (40) is outside the last 4: mean of 30, 31, 29, 30 = 30; 28.4 is −5.3 %.
    const d = jumps([40, 30, 31, 29, 30, 28.4])
    const [sig] = fatigueEngine(data(d), TH).signalsOn('2026-12-31')
    expect(sig.type).toBe('jump_drop')
    expect(sig.value).toBe(-5.3)
    expect(sig.text).toContain('NCM jump 28.4 cm, −5.3 % vs 30 cm (mean of 4: 3 Dec, 10 Dec, 17 Dec, 24 Dec)')
    expect(sig.refs).toContain(`${d.sessions[5].id}-ncm-2`)
    expect(sig.refs).not.toContain(`${d.sessions[0].id}-ncm-2`)
  })

  it('stays quiet at 5 % or less, and before 2 earlier sessions', () => {
    expect(fatigueEngine(data(jumps([30, 30, 30, 30, 28.5])), TH).signalsOn('2026-12-31')).toEqual([])
    expect(fatigueEngine(data(jumps([30, 20])), TH).signalsOn('2026-12-31')).toEqual([])
    expect(fatigueEngine(data(jumps([30, 30, 20])), TH).signalsOn('2026-12-31')).toHaveLength(1)
  })

  it('ignores jumps not marked as fatigue markers', () => {
    const d = jumps([30, 30, 30, 20])
    expect(fatigueEngine(data({ ...d, exercises: [{ ...NCM, fatigueMarker: false }] }), TH).signalsOn('2026-12-31')).toEqual([])
  })
})

describe('low_readiness', () => {
  const r = (v: Partial<Readiness>): Readiness => ({ id: 'rdy-2026-12-02', date: '2026-12-02', sleep: 4, soreness: 4, stress: 4, motivation: 4, ...v })

  it('fires with 2 items at 2 or below', () => {
    const [sig] = fatigueEngine(data({ readiness: [r({ sleep: 2, stress: 1 })] }), TH).signalsOn('2026-12-02')
    expect(sig).toMatchObject({ type: 'low_readiness', value: 2, refs: ['rdy-2026-12-02'] })
    expect(sig.text).toBe('Sleep and stress low on the check-in')
  })

  it('needs two items, and ignores unanswered (0) items', () => {
    expect(fatigueEngine(data({ readiness: [r({ sleep: 2 })] }), TH).signalsOn('2026-12-02')).toEqual([])
    expect(fatigueEngine(data({ readiness: [r({ sleep: 2, stress: 0 })] }), TH).signalsOn('2026-12-02')).toEqual([])
  })
})

function swimSet(s: Session, section: 'speed' | 'main' | 'aerobic' | 'kick', extra: Partial<SwimSetLog> = {}): SwimSetLog {
  return {
    id: `${s.id}-${section}`,
    sessionId: s.id,
    order: 1,
    section,
    description: section === 'speed' ? '6 × 15 m' : '2 × (6 × 50) breast',
    detailLevel: 'per_rep',
    status: 'done',
    source: 'video',
    precisionS: 0.01,
    ...extra,
  }
}

function reps(log: SwimSetLog, values: number[], field: 'timeS' | 'strokeCount' = 'timeS', source: SwimRep['source'] = 'video'): SwimRep[] {
  return values.map((v, i) => ({
    id: `${log.id}-${i + 1}`,
    sessionId: log.sessionId,
    swimSetLogId: log.id,
    repNo: i + 1,
    [field]: v,
    source,
    precisionS: 0.01,
  }))
}

describe('speed_drop', () => {
  const s = session('2026-12-04', { kind: 'swim' })
  const log = swimSet(s, 'speed')

  it('fires when two of the first three reps are more than 0.5 s off the best so far', () => {
    const [sig] = fatigueEngine(data({ sessions: [s], swimSetLogs: [log], swimReps: reps(log, [8.4, 9.0, 9.1, 8.5]) }), TH).signalsOn('2026-12-04')
    expect(sig).toMatchObject({ type: 'speed_drop', value: 2 })
    expect(sig.text).toBe('6 × 15 m: 8.4, 9, 9.1 s, 2 reps > 0.5 s off the best in the first 3')
  })

  it('uses the running best, so a slow first rep is warm-up, not a drop', () => {
    expect(fatigueEngine(data({ sessions: [s], swimSetLogs: [log], swimReps: reps(log, [9.2, 8.4, 9.0]) }), TH).signalsOn('2026-12-04')).toEqual([])
  })

  it('ignores off reps after the first three, and summary sets', () => {
    const late = reps(log, [8.4, 8.5, 8.6, 9.5, 9.6])
    expect(fatigueEngine(data({ sessions: [s], swimSetLogs: [log], swimReps: late }), TH).signalsOn('2026-12-04')).toEqual([])
    const summary = { ...log, detailLevel: 'summary' as const }
    expect(fatigueEngine(data({ sessions: [s], swimSetLogs: [summary], swimReps: reps(log, [8.4, 9.0, 9.1]) }), TH).signalsOn('2026-12-04')).toEqual([])
  })

  it('says when the times are from the pace clock', () => {
    const [sig] = fatigueEngine(data({ sessions: [s], swimSetLogs: [log], swimReps: reps(log, [8, 9, 9], 'timeS', 'pace_clock') }), TH).signalsOn('2026-12-04')
    expect(sig.text).toContain('(pace clock ±1 s)')
  })
})

describe('stroke_count_rise', () => {
  const s = session('2026-12-09', { kind: 'swim' })
  const tpl: TemplateSwimSet = { id: 'tss-1', templateId: 'tpl-S2', order: 1, section: 'main', reps: 12, distanceM: 50, stroke: 'breast', description: '' }
  const log = swimSet(s, 'main', { templateSwimSetId: 'tss-1' })

  it('fires when SC is 2 above rep 1 within the first 4 reps', () => {
    const [sig] = fatigueEngine(data({ sessions: [s], swimSetLogs: [log], swimReps: reps(log, [8, 9, 10, 10], 'strokeCount'), templateSwimSets: [tpl] }), TH).signalsOn('2026-12-09')
    expect(sig).toMatchObject({ type: 'stroke_count_rise', value: 2 })
    expect(sig.text).toBe('2 × (6 × 50) breast: SC 8 on rep 1 → 10 on rep 3')
  })

  it('stays quiet for +1, a late rise, or a freestyle main set', () => {
    const quiet = (r: number[], t = tpl) =>
      fatigueEngine(data({ sessions: [s], swimSetLogs: [log], swimReps: reps(log, r, 'strokeCount'), templateSwimSets: [t] }), TH).signalsOn('2026-12-09')
    expect(quiet([8, 9, 9, 9])).toEqual([])
    expect(quiet([8, 9, 9, 9, 10])).toEqual([])
    expect(quiet([8, 10, 10], { ...tpl, stroke: 'free' })).toEqual([])
  })

  it('checks the strokes chosen in settings', () => {
    const run = (strokes?: string[], t = tpl) =>
      fatigueEngine(data({ sessions: [s], swimSetLogs: [log], swimReps: reps(log, [8, 10, 10], 'strokeCount'), templateSwimSets: [t] }), TH, {
        strokeCountStrokes: strokes,
      }).signalsOn('2026-12-09')
    expect(run(['free', 'breast'], { ...tpl, stroke: 'free' }).map((x) => x.type)).toEqual(['stroke_count_rise'])
    expect(run(['free'])).toEqual([])
    expect(run(undefined).map((x) => x.type)).toEqual(['stroke_count_rise'])
  })

  it('reads aerobic blocks, and only those', () => {
    const signals = (section: 'aerobic' | 'kick') => {
      const l = swimSet(s, section, { templateSwimSetId: 'tss-1' })
      return fatigueEngine(
        data({ sessions: [s], swimSetLogs: [l], swimReps: reps(l, [8, 10, 10], 'strokeCount'), templateSwimSets: [{ ...tpl, section }] }),
        TH,
      ).signalsOn('2026-12-09')
    }
    expect(signals('aerobic').map((x) => x.type)).toEqual(['stroke_count_rise'])
    expect(signals('kick')).toEqual([])
  })
})
describe('gym_harder', () => {
  function twoSessions(prev: Partial<SetLog>, cur: Partial<SetLog>, exercise = SQUAT) {
    const a = session('2026-12-03')
    const b = session('2026-12-10')
    return data({
      sessions: [a, b],
      exercises: [exercise],
      setLogs: [set(a, exercise.id, 1, { weight: 80, reps: 5, rir: 2, ...prev }), set(b, exercise.id, 1, { weight: 80, reps: 5, rir: 2, ...cur })],
    })
  }

  it('fires on fewer reps or RIR 2 lower at the same load', () => {
    const [fewer] = fatigueEngine(twoSessions({}, { reps: 4 }), TH).signalsOn('2026-12-10')
    expect(fewer.type).toBe('gym_harder')
    expect(fewer.text).toBe('Back squat: set 1 80 kg × 4 @ RIR 2 vs × 5 @ RIR 2 (3 Dec)')
    expect(fatigueEngine(twoSessions({}, { rir: 0 }), TH).signalsOn('2026-12-10')).toHaveLength(1)
  })

  it('stays quiet for RIR 1 lower, a different load, or a lift not marked main', () => {
    expect(fatigueEngine(twoSessions({}, { rir: 1 }), TH).signalsOn('2026-12-10')).toEqual([])
    expect(fatigueEngine(twoSessions({}, { weight: 85, reps: 3 }), TH).signalsOn('2026-12-10')).toEqual([])
    expect(fatigueEngine(twoSessions({}, { reps: 3 }, { ...CURL }), TH).signalsOn('2026-12-10')).toEqual([])
  })

  it('treats bodyweight as the same load', () => {
    const pullup: Exercise = { id: 'pu', name: 'Pull-up', unit: 'bw', mainLift: true }
    const [sig] = fatigueEngine(twoSessions({ weight: undefined, reps: 10 }, { weight: undefined, reps: 8 }, pullup), TH).signalsOn('2026-12-10')
    expect(sig.text).toContain('set 1 BW × 8')
  })
})

/** One session per day with the given sRPE. */
function load(days: Array<[IsoDate, number]>): Session[] {
  return days.map(([date, srpe]) => session(date, { srpe }))
}

describe('load_spike', () => {
  // Three baseline weeks of 2000 (Mondays 9, 16, 23 Nov), then week of 30 Nov.
  const base = load([
    ['2026-11-09', 2000],
    ['2026-11-16', 2000],
    ['2026-11-23', 2000],
  ])

  it('fires on the day the week so far passes the mean by more than 25 %, and counts once', () => {
    const d = data({ sessions: [...base, ...load([['2026-11-30', 2000], ['2026-12-02', 600], ['2026-12-03', 100]])] })
    const e = fatigueEngine(d, TH)
    expect(e.signalsOn('2026-11-30')).toEqual([])
    const [wed] = e.signalsOn('2026-12-02')
    expect(wed).toMatchObject({ type: 'load_spike', value: 30, counts: true })
    expect(wed.text).toBe('Week so far 2600 vs 3-week mean 2000 sRPE (+30 %)')
    const [thu] = e.signalsOn('2026-12-03')
    expect(thu.counts).toBe(false)
    expect(thu.text).toContain('since 2 Dec')
  })

  it('needs every baseline week to have logged sRPE', () => {
    const d = data({ sessions: [...base.slice(1), ...load([['2026-11-30', 5000]])] })
    expect(fatigueEngine(d, TH).signalsOn('2026-11-30')).toEqual([])
  })
})

describe('niggle', () => {
  const knee: Niggle = { id: 'n1', bodyArea: 'Knee', severity: 2, startDate: '2026-12-01', endDate: '2026-12-03' }

  it('is open from the start to the end date, inclusive', () => {
    expect(isOpenNiggle(knee, '2026-11-30')).toBe(false)
    expect(isOpenNiggle(knee, '2026-12-03')).toBe(true)
    expect(isOpenNiggle(knee, '2026-12-04')).toBe(false)
    expect(isOpenNiggle({ ...knee, endDate: undefined }, '2027-01-10')).toBe(true)
    const [sig] = fatigueEngine(data({ niggles: [knee] }), TH).signalsOn('2026-12-02')
    expect(sig.text).toBe('Knee (2/3) since 1 Dec')
  })

  it('maps knee and shoulder to the area rule', () => {
    expect(niggleRule('left knee')).toBe('Cut breaststroke kick volume')
    expect(niggleRule('Shoulder')).toBe('Cut pulling / paddles volume')
    expect(niggleRule('ankle')).toBeUndefined()
  })

  it('uses the advice from settings', () => {
    const advice = [{ area: 'Ankle', advice: 'No fins' }, { area: ' ', advice: 'Ignored' }]
    expect(niggleRule('right ankle', advice)).toBe('No fins')
    expect(niggleRule('knee', advice)).toBeUndefined()
  })
})

describe('daily status', () => {
  const lowDay = (date: IsoDate): Readiness => ({ id: `rdy-${date}`, date, sleep: 1, soreness: 1, stress: 4, motivation: 4 })
  const niggle: Niggle = { id: 'n1', bodyArea: 'Shoulder', severity: 1, startDate: '2026-11-01' }

  it('is green with no signals, and green with a note for one', () => {
    expect(fatigueEngine(data(), TH).statusOn('2026-12-02')).toMatchObject({ level: 'green', types: [] })
    expect(fatigueEngine(data({ readiness: [lowDay('2026-12-02')] }), TH).statusOn('2026-12-02')).toMatchObject({
      level: 'green',
      types: ['low_readiness'],
    })
  })

  it('is amber with two signal types on the same day', () => {
    const s = fatigueEngine(data({ readiness: [lowDay('2026-12-02')], niggles: [niggle] }), TH).statusOn('2026-12-02')
    expect(s.level).toBe('amber')
    expect(s.types.sort()).toEqual(['low_readiness', 'niggle'])
  })

  it('counts two harder lifts as one signal type', () => {
    const a = session('2026-12-03')
    const b = session('2026-12-10')
    const ohp: Exercise = { id: 'ohp', name: 'Overhead press', unit: 'kg', mainLift: true }
    const d = data({
      sessions: [a, b],
      exercises: [SQUAT, ohp],
      setLogs: [
        set(a, 'squat', 1, { weight: 80, reps: 5 }),
        set(b, 'squat', 1, { weight: 80, reps: 4 }),
        set(a, 'ohp', 1, { weight: 40, reps: 6 }),
        set(b, 'ohp', 1, { weight: 40, reps: 5 }),
      ],
    })
    const s = fatigueEngine(d, TH).statusOn('2026-12-10')
    expect(s.signals).toHaveLength(2)
    expect(s).toMatchObject({ level: 'green', types: ['gym_harder'] })
  })

  it('is red with signals on 4 of the last 7 days', () => {
    const readiness = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07'].map(lowDay)
    const e = fatigueEngine(data({ readiness }), TH)
    expect(e.statusOn('2026-12-06').level).toBe('green')
    expect(e.statusOn('2026-12-07')).toMatchObject({ level: 'red', signalDays: ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07'] })
    expect(e.statusOn('2026-12-08').level).toBe('green')
  })

  it('never turns red from an open niggle alone', () => {
    const e = fatigueEngine(data({ niggles: [niggle] }), TH)
    expect(e.statusOn('2026-12-07')).toMatchObject({ level: 'green', signalDays: [] })
  })

  it('follows changed thresholds', () => {
    const d = data({ readiness: [lowDay('2026-12-02')] })
    expect(fatigueEngine(d, resolveThresholds({ amberSignals: 1 })).statusOn('2026-12-02').level).toBe('amber')
    expect(fatigueEngine(d, resolveThresholds({ readinessLowItems: 3 })).signalsOn('2026-12-02')).toEqual([])
  })
})

describe('resolveThresholds', () => {
  it('keeps defaults for missing, non-numeric or negative values', () => {
    const t = resolveThresholds({ jumpDropPct: 7, loadSpikePct: -1, speedOffBestS: Number.NaN })
    expect(t.jumpDropPct).toBe(7)
    expect(t.loadSpikePct).toBe(25)
    expect(t.speedOffBestS).toBe(0.5)
  })
})
