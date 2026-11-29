import { describe, expect, it } from 'vitest'
import type { PlannedSession, TemplateExercise, TemplateSwimSet } from '../db/types'
import { checkLine, diffLine, snapshot, stableJson, targetOf, validateChange, type CoachLine, type PlanData } from './proposals'

const te: TemplateExercise = { id: 'te-row', templateId: 'tpl-UA', exerciseId: 'ex-row', order: 0, sets: 3, repMin: 8, repMax: 8, targetRir: 2 }
const ts: TemplateSwimSet = { id: 'ts-1', templateId: 'tpl-S2', order: 0, section: 'aerobic', reps: 6, distanceM: 50, stroke: 'breast', description: 'Hold SC', restS: 20 }
const gym: PlannedSession = { id: 'ps-gym', weekPlanId: 'w1', templateId: 'tpl-UA', date: '2026-12-09', slot: 'am', status: 'planned' }
const swim: PlannedSession = { id: 'ps-swim', weekPlanId: 'w1', templateId: 'tpl-S2', date: '2026-12-09', slot: 'pm', status: 'planned' }

const data: PlanData = {
  blocks: [{ id: 'b1', name: 'Block 1', startDate: '2026-12-07', endDate: '2027-01-31' }],
  weekPlans: [{ id: 'w1', blockId: 'b1', weekNo: 1, startDate: '2026-12-07', type: 'normal' }],
  sessionTemplates: [
    { id: 'tpl-UA', code: 'UA', name: 'Upper A', kind: 'gym' },
    { id: 'tpl-S2', code: 'S2', name: 'Swim 2', kind: 'swim' },
  ],
  templateExercises: [te],
  templateSwimSets: [ts],
  plannedSessions: [gym, swim],
  exercises: [{ id: 'ex-row', name: 'Seated row', unit: 'kg' }],
}

describe('validateChange', () => {
  it('accepts a load for an exercise in that session', () => {
    expect(validateChange({ kind: 'session_gym', plannedSessionId: 'ps-gym', templateExerciseId: 'te-row', set: { weightKg: 62 } }, data)).toEqual([])
  })

  it('rejects unknown targets, wrong kinds and bad numbers', () => {
    expect(validateChange({ kind: 'session_gym', plannedSessionId: 'ps-swim', templateExerciseId: 'te-row', set: { sets: 2 } }, data)).toHaveLength(2)
    expect(validateChange({ kind: 'session_gym', plannedSessionId: 'ps-gym', templateExerciseId: 'te-row', set: { repMin: 10, repMax: 8 } }, data)).toEqual(['repMin is above repMax.'])
    expect(validateChange({ kind: 'week', weekPlanId: 'nope', type: 'deload' }, data)).toEqual(["Week nope doesn't exist."])
    expect(validateChange({ kind: 'settings', threshold: { key: 'madeUp', value: 1 } }, data)).toHaveLength(1)
  })

  it('keeps exercises fixed within a block', () => {
    const change = { kind: 'template_gym', templateExerciseId: 'te-row', set: { exerciseId: 'ex-other' } } as never
    expect(validateChange(change, data)[0]).toMatch(/Only the prescription/)
  })

  it('checks plan drafts with the draft rules', () => {
    expect(validateChange({ kind: 'plan_draft', draft: { blocks: [{ name: 'B2', startDate: '2026-12-08', weeks: [{ type: 'normal' }] }] } }, data)[0]).toMatch(/Monday/)
  })
})

describe('diffLine', () => {
  it('draws gym and swim changes from the current plan', () => {
    expect(diffLine({ kind: 'session_gym', plannedSessionId: 'ps-gym', templateExerciseId: 'te-row', set: { weightKg: 62 } }, data)).toBe(
      'Seated row (Wed 9 Dec): 3 × 8 @ RIR 2 → 3 × 8 @ 62 kg, RIR 2',
    )
    expect(diffLine({ kind: 'session_swim', plannedSessionId: 'ps-swim', templateSwimSetId: 'ts-1', set: { reps: 4 } }, data)).toMatch(/^Swim \(Wed 9 Dec\): 6 × 50 m breast.* → 4 × 50 m breast/)
    expect(diffLine({ kind: 'week', weekPlanId: 'w1', type: 'deload' }, data)).toBe('Week 1 (from 7 Dec): Training → Deload week')
  })
})

describe('snapshot', () => {
  it('reads only the fields the change touches, and changes when the plan does', () => {
    const change = { kind: 'session_gym', plannedSessionId: 'ps-gym', templateExerciseId: 'te-row', set: { weightKg: 62 } } as const
    expect(snapshot(change, data)).toEqual({})
    const moved = { ...data, plannedSessions: [{ ...gym, overrides: { 'te-row': { weightKg: 60, note: 'x' } } }, swim] }
    expect(snapshot(change, moved)).toEqual({ weightKg: 60 })
    expect(targetOf(change)).toEqual({ targetType: 'session_gym', targetId: 'ps-gym/te-row' })
  })

  it('stableJson ignores key order', () => {
    expect(stableJson({ b: 1, a: { d: 2, c: 3 } })).toBe(stableJson({ a: { c: 3, d: 2 }, b: 1 }))
  })
})

describe('checkLine', () => {
  const line: CoachLine = {
    change: { kind: 'session_gym', plannedSessionId: 'ps-gym', templateExerciseId: 'te-row', set: { weightKg: 62 } },
    rationale: 'All sets at 8 with RIR 2 last week.',
    evidence_grade: 'C',
    source: 'data',
  }

  it('passes a line grounded in data', () => {
    expect(checkLine(line, data, [])).toMatchObject({ issues: [], warnings: [] })
  })

  it('drops citations that were not sent and falls back to data', () => {
    const r = checkLine({ ...line, source: 'literature', evidence_grade: 'M', evidence_ids: ['ev-1', 'ev-made-up'] }, data, ['ev-1'])
    expect(r.line.evidence_ids).toEqual(['ev-1'])
    expect(r.line.source).toBe('literature')
    expect(r.warnings).toEqual(['Unverified citation dropped: ev-made-up'])
    const none = checkLine({ ...line, source: 'literature', evidence_ids: ['ev-x'] }, data, [])
    expect(none.line.source).toBe('data')
  })

  it('asks for a check on weak evidence and a rationale always', () => {
    expect(checkLine({ ...line, evidence_grade: 'J' }, data, []).warnings[0]).toMatch(/experiment/)
    expect(checkLine({ ...line, evidence_grade: 'J', check: 'Jump within 3 % next Monday' }, data, []).warnings).toEqual([])
    expect(checkLine({ ...line, rationale: ' ' }, data, []).issues).toEqual(['No rationale.'])
  })
})
