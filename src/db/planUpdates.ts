// Changes to the athlete's Block 1 that the athlete asked for on 30 Nov 2026, applied once per device
// after a sync pull, so the device works from the latest plan:
//  * no gym sessions in test weeks (TRAINING_PLAN §7.2);
//  * Swim 1 (freestyle) and Swim 3 (skills + speed) get their sets from TRAINING_PLAN §4, with the
//    odd / even week main sets and the week-4 deload as week-specific changes.
// Each change only fills what is empty or removes what nobody has touched, so a second device, or a
// plan the user has since changed, is left as it is.
import { hasValues } from '../lib/history'
import { db } from './db'
import { patch, remove, saveKeepingTime } from './repo'
import type { PlannedSession, SwimSection, SwimSetOverride, TemplateSwimSet } from './types'

const DONE_KEY = 'update.2026-11-30.testWeeksAndSwims'
const BLOCK_ID = 'block-1'

type SetSpec = [section: SwimSection, reps: number, distanceM: number, stroke: string, description: string, extra?: Partial<TemplateSwimSet>]

/** TRAINING_PLAN §4, Swim 1: Freestyle (Mon). */
const SWIM_1: SetSpec[] = [
  ['warmup', 1, 300, 'free', 'Easy'],
  ['warmup', 4, 50, 'free', 'Kick / swim by 25 (snorkel if available)'],
  ['warmup', 4, 25, 'free', 'Build'],
  ['technique', 4, 50, 'free', 'With snorkel: 25 side kick (lower arm extended, head in line, hips at the surface) / 25 swim with a continuous six-beat kick'],
  ['technique', 4, 50, 'free', 'With snorkel: 6-kick switch'],
  ['technique', 4, 25, 'free', 'With fins: fast six-beat kick in streamline', { restS: 30 }],
  ['speed', 6, 15, 'free', 'Max from a push, holding a six-beat kick. 6–8 reps', { intervalS: 120 }],
  ['aerobic', 10, 100, 'free', 'Odd weeks. 8–12 reps', { restS: 20, target: 'CSS pace' }],
  ['anaerobic', 8, 50, 'free', 'Even weeks: 2 rounds of 4 × 50, 4 min between rounds', { restS: 60, target: '100 race pace' }],
  ['cooldown', 1, 200, 'choice', 'Easy'],
]

/** TRAINING_PLAN §4, Swim 3: Skills + speed, both strokes (Fri). */
const SWIM_3: SetSpec[] = [
  ['warmup', 1, 200, 'choice', 'Easy'],
  ['warmup', 4, 50, 'choice', 'Drill'],
  ['technique', 4, 15, 'free', 'First 4 × 20 s vertical dolphin kick (arms crossed on chest → streamline). Then UDK with fins: feel the wave start at the chest'],
  ['technique', 5, 15, 'free', 'UDK without fins. 4–6 reps. On experiment weeks, these are the trials (§6)', { restS: 60 }],
  ['technique', 8, 25, 'free', 'Turns: approach at speed → tight flip → push on back / side → 3–5 UDK → breakout'],
  ['technique', 4, 25, 'breast', 'Turns: two-hand touch → fast turn → pullout'],
  ['speed', 4, 25, 'free', 'Including turns and breakouts', { intervalS: 90, target: 'Race pace' }],
  ['speed', 4, 25, 'breast', 'Including turns and breakouts', { intervalS: 90, target: 'Race pace' }],
  ['kick', 6, 50, 'free', 'On side or back (snorkel optional), continuous six-beat. 6–8 reps', { restS: 15, target: 'Steady' }],
  ['cooldown', 1, 200, 'choice', 'Easy'],
]

export const swimSetId = (code: string, n: number) => `tss-${code}-${String(n + 1).padStart(2, '0')}`

const S1_ODD_MAIN = swimSetId('S1', 7)
const S1_EVEN_MAIN = swimSetId('S1', 8)
const S3_KICK = swimSetId('S3', 8)

/** Week-specific changes by Block 1 week number. Deload (week 4): ≈60 % of the volume, speed and technique kept (§8). */
function variants(code: string, weekNo: number, deload: boolean): Record<string, SwimSetOverride> {
  if (code === 'S1') {
    if (deload) return { [S1_ODD_MAIN]: { omit: true }, [S1_EVEN_MAIN]: { reps: 4, description: 'Deload: 1 round of 4 × 50' } }
    return weekNo % 2 === 1 ? { [S1_EVEN_MAIN]: { omit: true } } : { [S1_ODD_MAIN]: { omit: true } }
  }
  if (code === 'S3' && deload) return { [S3_KICK]: { reps: 4, description: 'Deload: 4 reps, on side or back, continuous six-beat' } }
  return {}
}

/** Runs once per device; call after a sync pull. Returns whether anything changed. */
export async function applyPlanUpdates(): Promise<boolean> {
  if (await db.meta.get(DONE_KEY)) return false
  const changed = (await dropGymFromTestWeeks()) + (await fillSwims())
  await db.meta.put({ key: DONE_KEY, value: new Date().toISOString() })
  return changed > 0
}

async function dropGymFromTestWeeks(): Promise<number> {
  const block = await db.blocks.get(BLOCK_ID)
  if (!block) return 0
  const gym = new Set((await db.sessionTemplates.toArray()).filter((t) => t.kind === 'gym').map((t) => t.id))
  let changed = 0

  const test = block.layouts?.test
  if (test?.some((e) => gym.has(e.templateId))) {
    await patch('blocks', block.id, { layouts: { ...block.layouts, test: test.filter((e) => !gym.has(e.templateId)) } })
    changed++
  }

  const testWeeks = await db.weekPlans.where('blockId').equals(block.id).filter((w) => w.type === 'test').toArray()
  const ids: string[] = []
  const emptyLogs: string[] = []
  for (const w of testWeeks) {
    for (const ps of await db.plannedSessions.where('weekPlanId').equals(w.id).toArray()) {
      if (!gym.has(ps.templateId)) continue
      // A session finished by mistake (e.g. Thu 3 Dec Upper B, marked done with no sets) isn't a real
      // log: it goes with its session. One with any set entered is kept, as training that happened.
      const logs = await db.sessions.where('plannedSessionId').equals(ps.id).toArray()
      let real = false
      for (const s of logs) if ((await db.setLogs.where('sessionId').equals(s.id).toArray()).some(hasValues)) real = true
      if (real) continue
      ids.push(ps.id)
      emptyLogs.push(...logs.map((s) => s.id))
    }
  }
  if (emptyLogs.length) {
    await remove('setLogs', (await db.setLogs.where('sessionId').anyOf(emptyLogs).toArray()).map((r) => r.id))
    await remove('exerciseLogs', (await db.exerciseLogs.where('sessionId').anyOf(emptyLogs).toArray()).map((r) => r.id))
    await remove('sessions', emptyLogs)
  }
  await remove('plannedSessions', ids)
  return changed + ids.length
}

async function fillSwims(): Promise<number> {
  let changed = 0
  for (const [code, specs] of [['S1', SWIM_1], ['S3', SWIM_3]] as const) {
    const templateId = `tpl-${code}`
    if ((await db.sessionTemplates.get(templateId))?.kind !== 'swim') continue
    if (await db.templateSwimSets.where('templateId').equals(templateId).count()) continue
    // One tick after nothing: older than any real edit made on another device.
    const rows: TemplateSwimSet[] = specs.map(([section, reps, distanceM, stroke, description, extra], order) => ({
      id: swimSetId(code, order),
      templateId,
      order,
      section,
      reps,
      distanceM,
      stroke,
      description,
      ...extra,
      updatedAt: 1,
    }))
    await saveKeepingTime('templateSwimSets', rows)
    changed += rows.length + (await addVariants(code, templateId))
  }
  return changed
}

async function addVariants(code: string, templateId: string): Promise<number> {
  const weeks = await db.weekPlans.where('blockId').equals(BLOCK_ID).toArray()
  let changed = 0
  for (const w of weeks) {
    if (w.type === 'test') continue
    const wanted = variants(code, w.weekNo, w.type === 'deload')
    if (!Object.keys(wanted).length) continue
    const sessions: PlannedSession[] = await db.plannedSessions
      .where('weekPlanId')
      .equals(w.id)
      .filter((ps) => ps.templateId === templateId && ps.status === 'planned')
      .toArray()
    for (const ps of sessions) {
      await patch('plannedSessions', ps.id, { swimOverrides: { ...wanted, ...ps.swimOverrides } })
      changed++
    }
  }
  return changed
}
