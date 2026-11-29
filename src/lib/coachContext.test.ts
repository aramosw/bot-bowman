import { describe, expect, it } from 'vitest'
import { buildContext, contextJson, sentEvidenceIds, type CoachRows, type ContextInput } from './coachContext'
import { DEFAULT_THRESHOLDS } from './fatigueThresholds'
import { DEFAULT_NIGGLE_ADVICE } from './niggleAdvice'

const empty: CoachRows = {
  blocks: [], weekPlans: [], sessionTemplates: [], templateExercises: [], templateSwimSets: [], templateTests: [],
  plannedSessions: [], exercises: [], sessions: [], exerciseLogs: [], setLogs: [], swimSetLogs: [], swimReps: [],
  testSessions: [], testResults: [], readiness: [], niggles: [], evidenceItems: [], proposals: [],
}

const rows: CoachRows = {
  ...empty,
  blocks: [{ id: 'b1', name: 'Block 1', startDate: '2026-12-07', endDate: '2027-01-31' }],
  weekPlans: [{ id: 'w1', blockId: 'b1', weekNo: 1, startDate: '2026-12-07', type: 'normal' }],
  sessionTemplates: [{ id: 'tpl-UA', code: 'UA', name: 'Upper A', kind: 'gym' }],
  exercises: [{ id: 'ex-pu', name: 'Pull-up', unit: 'bw' }],
  templateExercises: [{ id: 'te-pu', templateId: 'tpl-UA', exerciseId: 'ex-pu', order: 0, sets: 3, repMin: 8, repMax: 10, targetRir: 1 }],
  plannedSessions: [{ id: 'ps-1', weekPlanId: 'w1', templateId: 'tpl-UA', date: '2026-12-09', slot: 'am', status: 'done' }],
  sessions: [{ id: 's-ps-1', plannedSessionId: 'ps-1', templateId: 'tpl-UA', date: '2026-12-09', slot: 'am', kind: 'gym', startedAt: 1, durationMin: 55, sessionRpe: 7, srpe: 385, origin: 'logger' }],
  exerciseLogs: [{ id: 's-ps-1-te-pu', sessionId: 's-ps-1', templateExerciseId: 'te-pu', exerciseId: 'ex-pu', order: 0, status: 'done' }],
  setLogs: [10, 10, 6].map((reps, i) => ({
    id: `s-ps-1-te-pu-${i + 1}`, sessionId: 's-ps-1', exerciseLogId: 's-ps-1-te-pu', exerciseId: 'ex-pu', setNo: i + 1, reps, rir: i === 2 ? 0 : 1, carryForward: false, source: 'manual' as const,
  })),
  niggles: [{ id: 'n1', bodyArea: 'Left knee', severity: 1, startDate: '2026-12-08' }],
  evidenceItems: [
    { id: 'ev-1', title: 'sRPE', claim: 'Session RPE tracks load', grade: 'M', verified: true },
    { id: 'ev-2', title: 'Unchecked', claim: 'Not yet verified', grade: 'L', verified: false },
  ],
}

const input: ContextInput = {
  rows,
  today: '2026-12-09',
  fatigue: [
    {
      date: '2026-12-09', level: 'amber', types: ['low_readiness', 'niggle'], signalDays: [],
      signals: [{ type: 'low_readiness', date: '2026-12-09', value: 2, text: 'Sleep 2, soreness 2', refs: ['rdy-2026-12-09'], counts: true }],
    },
  ],
  thresholds: DEFAULT_THRESHOLDS,
  niggleAdvice: DEFAULT_NIGGLE_ADVICE,
  sessionId: 's-ps-1',
}

describe('coach context', () => {
  it('carries the debriefed session with its logged values and target ids', () => {
    const c = buildContext(input)
    expect(c.session_debriefed?.exercises?.[0]).toMatchObject({ exercise: 'Pull-up', template_exercise_id: 'te-pu' })
    expect(c.session_debriefed?.exercises?.[0].sets.map((s) => s.reps)).toEqual([10, 10, 6])
    expect(c.planned_sessions[0]).toMatchObject({ planned_session_id: 'ps-1', gym: [{ template_exercise_id: 'te-pu', target: '3 × 8–10 @ RIR 1' }] })
    expect(c.week).toMatchObject({ week_plan_id: 'w1', type: 'normal' })
  })

  it('passes the fatigue status, signals and rules (FAT-4)', () => {
    const c = buildContext(input)
    expect(c.fatigue.today).toBe('amber')
    expect(c.fatigue.rule).toMatch(/cut volume/)
    expect(c.fatigue.days[0].signals[0]).toEqual({ type: 'low_readiness', value: 2, text: 'Sleep 2, soreness 2' })
    expect(c.open_niggles[0]).toMatchObject({ area: 'Left knee', advice: 'Cut breaststroke kick volume' })
  })

  it('sends only verified evidence', () => {
    expect(buildContext(input).evidence.map((e) => e.id)).toEqual(['ev-1'])
    expect(sentEvidenceIds(rows)).toEqual(['ev-1'])
  })

  it('gives the same text for the same rows', () => {
    const shuffled = { ...input, rows: { ...rows, setLogs: [...rows.setLogs].reverse() } }
    expect(contextJson(shuffled)).toBe(contextJson(input))
    expect(contextJson(input)).not.toMatch(/undefined/)
  })
})
