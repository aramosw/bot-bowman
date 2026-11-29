import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { checkLine, type CoachLine } from '../lib/proposals'
import { db } from './db'
import { acceptProposal, createProposals, loadPlanData, rejectProposal } from './proposals'
import { patch } from './repo'
import { seedIfEmpty } from './seed'

let gymPlanned: string
let weekId: string

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
  const ua = (await db.sessionTemplates.toArray()).find((t) => t.kind === 'gym')!
  await db.exercises.put({ id: 'ex-row', name: 'Seated row', unit: 'kg' })
  await db.templateExercises.put({ id: 'te-row', templateId: ua.id, exerciseId: 'ex-row', order: 0, sets: 3, repMin: 8, repMax: 8, targetRir: 2 })
  const planned = (await db.plannedSessions.toArray()).filter((p) => p.templateId === ua.id).sort((a, b) => a.date.localeCompare(b.date))
  gymPlanned = planned.at(-1)!.id
  weekId = planned.at(-1)!.weekPlanId
})

const line = (change: CoachLine['change'], extra: Partial<CoachLine> = {}): CoachLine => ({
  change, rationale: 'All sets at 8 @ RIR 2.', evidence_grade: 'C', source: 'data', ...extra,
})

async function propose(l: CoachLine): Promise<string> {
  const data = await loadPlanData()
  const [id] = await createProposals([checkLine(l, data, [])], { trigger: 'debrief', batchId: 'b1' }, 1000)
  return id
}

describe('proposals', () => {
  it('stores a pending line with its diff and before values', async () => {
    const id = await propose(line({ kind: 'session_gym', plannedSessionId: gymPlanned, templateExerciseId: 'te-row', set: { weightKg: 62 } }))
    const p = (await db.proposals.get(id))!
    expect(p).toMatchObject({ status: 'pending', targetType: 'session_gym', before: {}, evidenceGrade: 'C', source: 'data' })
    expect(p.diff).toMatch(/^Seated row \(.+\): 3 × 8 @ RIR 2 → 3 × 8 @ 62 kg, RIR 2$/)
    expect(await db.outbox.get(`proposals:${id}`)).toBeDefined()
  })

  it('skips lines that fail their checks', async () => {
    const data = await loadPlanData()
    const ids = await createProposals([checkLine(line({ kind: 'week', weekPlanId: 'nope', type: 'deload' }), data, [])], { trigger: 'chat', batchId: 'b' })
    expect(ids).toEqual([])
  })

  it('applies an accepted line and records the plan change', async () => {
    const id = await propose(line({ kind: 'session_gym', plannedSessionId: gymPlanned, templateExerciseId: 'te-row', set: { weightKg: 62 } }))
    expect(await acceptProposal(id, undefined, 2000)).toBe('accepted')
    expect((await db.plannedSessions.get(gymPlanned))!.overrides).toEqual({ 'te-row': { weightKg: 62 } })
    const [pc] = await db.planChanges.where('proposalId').equals(id).toArray()
    expect(pc).toMatchObject({ targetType: 'session_gym', before: {}, at: 2000 })
    expect((await db.proposals.get(id))!).toMatchObject({ status: 'accepted', decidedAt: 2000 })
    expect(await acceptProposal(id)).toBe('accepted')
  })

  it('applies an edited line, keeping its target', async () => {
    const change = { kind: 'session_gym', plannedSessionId: gymPlanned, templateExerciseId: 'te-row', set: { weightKg: 62 } } as const
    const id = await propose(line(change))
    await expect(acceptProposal(id, { ...change, templateExerciseId: 'other' })).rejects.toThrow(/same target/)
    expect(await acceptProposal(id, { ...change, set: { weightKg: 61 } })).toBe('edited')
    expect((await db.plannedSessions.get(gymPlanned))!.overrides).toEqual({ 'te-row': { weightKg: 61 } })
    expect((await db.proposals.get(id))!.diff).toMatch(/61 kg/)
  })

  it('marks a line stale when the target changed since', async () => {
    const id = await propose(line({ kind: 'template_gym', templateExerciseId: 'te-row', set: { sets: 4 } }))
    await patch('templateExercises', 'te-row', { sets: 2 })
    expect(await acceptProposal(id)).toBe('stale')
    expect((await db.templateExercises.get('te-row'))!.sets).toBe(2)
    expect(await db.planChanges.count()).toBe(0)
  })

  it('changes a week type, settings and swim templates', async () => {
    const week = await propose(line({ kind: 'week', weekPlanId: weekId, type: 'deload', notes: 'Deload brought forward' }))
    await acceptProposal(week)
    expect((await db.weekPlans.get(weekId))!).toMatchObject({ type: 'deload', notes: 'Deload brought forward' })

    const settings = await propose(line({ kind: 'settings', threshold: { key: 'jumpDropPct', value: 6 }, strokeCountStrokes: ['breast', 'free'] }))
    await acceptProposal(settings)
    expect((await db.settings.get('settings'))!).toMatchObject({ thresholds: { jumpDropPct: 6 }, strokeCountStrokes: ['breast', 'free'] })

    const swim = (await db.sessionTemplates.toArray()).find((t) => t.kind === 'swim')!
    const add = await propose(line({ kind: 'template_swim', action: 'add', templateId: swim.id, set: { section: 'kick', reps: 4, distanceM: 25, stroke: 'breast' } }))
    await acceptProposal(add)
    expect(await db.templateSwimSets.where('templateId').equals(swim.id).filter((s) => s.section === 'kick').count()).toBe(1)
  })

  it('rejects a pending line without touching the plan', async () => {
    const id = await propose(line({ kind: 'template_gym', templateExerciseId: 'te-row', set: { sets: 4 } }))
    await rejectProposal(id, 3000)
    expect((await db.proposals.get(id))!).toMatchObject({ status: 'rejected', decidedAt: 3000 })
    expect((await db.templateExercises.get('te-row'))!.sets).toBe(3)
  })
})
