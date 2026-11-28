// Seed data from TRAINING_PLAN.md: Week 0 baseline tests + block 1 (weeks 1–8).
// Templates have names only; exercises and swim sets are filled in by the user later.
import { addDays, type IsoDate } from '../lib/dates'
import type { BotBowmanDb } from './db'
import type { Block, PlannedSession, SessionTemplate, Slot, WeekPlan, WeekType } from './types'

export const SEED_VERSION = '1'

const BLOCK_ID = 'block-1'
const WEEK0_START: IsoDate = '2026-11-30'

export const TEMPLATES: SessionTemplate[] = [
  { id: 'tpl-LA', code: 'LA', name: 'Lower A', kind: 'gym' },
  { id: 'tpl-LB', code: 'LB', name: 'Lower B', kind: 'gym' },
  { id: 'tpl-UA', code: 'UA', name: 'Upper A', kind: 'gym' },
  { id: 'tpl-UB', code: 'UB', name: 'Upper B', kind: 'gym' },
  { id: 'tpl-S1', code: 'S1', name: 'Swim 1 · Freestyle', kind: 'swim' },
  { id: 'tpl-S2', code: 'S2', name: 'Swim 2 · Breaststroke', kind: 'swim' },
  { id: 'tpl-S3', code: 'S3', name: 'Swim 3 · Skills + speed', kind: 'swim' },
  { id: 'tpl-T1', code: 'T1', name: 'T1 · Speed Test', kind: 'test' },
  { id: 'tpl-T2', code: 'T2', name: 'T2 · 100s Test', kind: 'test' },
  { id: 'tpl-T3', code: 'T3', name: 'T3 · Aerobic Test', kind: 'test' },
  { id: 'tpl-T4', code: 'T4', name: 'T4 · Gym Tests', kind: 'test' },
]

/** [day index (Mon = 0), slot, template code] */
type WeekLayout = Array<[number, Slot, string]>

const TRAINING_WEEK: WeekLayout = [
  [0, 'am', 'LA'],
  [0, 'pm', 'S1'],
  [2, 'am', 'UA'],
  [2, 'pm', 'S2'],
  [3, 'am', 'LB'],
  [4, 'am', 'UB'],
  [4, 'pm', 'S3'],
]

// TRAINING_PLAN §7.2: no lower-body gym until the Saturday gym tests.
const TEST_WEEK: WeekLayout = [
  [0, 'pm', 'T1'],
  [1, 'am', 'UA'],
  [2, 'pm', 'T2'],
  [3, 'am', 'UB'],
  [4, 'pm', 'T3'],
  [5, 'am', 'T4'],
]

function weekType(weekNo: number): WeekType {
  if (weekNo === 0 || weekNo === 8) return 'test'
  if (weekNo === 4) return 'deload'
  return 'normal'
}

const WEEK_NOTES: Record<number, string> = {
  0: 'Baseline tests',
  4: 'Christmas deload',
  8: 'Retest',
}

export interface SeedData {
  blocks: Block[]
  weekPlans: WeekPlan[]
  sessionTemplates: SessionTemplate[]
  plannedSessions: PlannedSession[]
}

export function buildSeed(): SeedData {
  const weekPlans: WeekPlan[] = []
  const plannedSessions: PlannedSession[] = []

  for (let weekNo = 0; weekNo <= 8; weekNo++) {
    const startDate = addDays(WEEK0_START, weekNo * 7)
    const type = weekType(weekNo)
    const week: WeekPlan = { id: `week-1-${weekNo}`, blockId: BLOCK_ID, weekNo, startDate, type }
    if (WEEK_NOTES[weekNo]) week.notes = WEEK_NOTES[weekNo]
    weekPlans.push(week)

    const layout = type === 'test' ? TEST_WEEK : TRAINING_WEEK
    for (const [day, slot, code] of layout) {
      const date = addDays(startDate, day)
      plannedSessions.push({
        id: `ps-${date}-${slot}`,
        weekPlanId: week.id,
        templateId: `tpl-${code}`,
        date,
        slot,
        status: 'planned',
      })
    }
  }

  const blocks: Block[] = [
    {
      id: BLOCK_ID,
      name: 'Block 1',
      startDate: WEEK0_START,
      endDate: addDays(WEEK0_START, 9 * 7 - 1),
    },
  ]

  return { blocks, weekPlans, sessionTemplates: TEMPLATES, plannedSessions }
}

/** Loads the seed once. Later edits by the user are never overwritten. */
export async function seedIfEmpty(db: BotBowmanDb): Promise<void> {
  await db.transaction(
    'rw',
    [db.meta, db.blocks, db.weekPlans, db.sessionTemplates, db.plannedSessions],
    async () => {
      const seeded = await db.meta.get('seedVersion')
      if (seeded) return
      const seed = buildSeed()
      await db.blocks.bulkPut(seed.blocks)
      await db.weekPlans.bulkPut(seed.weekPlans)
      await db.sessionTemplates.bulkPut(seed.sessionTemplates)
      await db.plannedSessions.bulkPut(seed.plannedSessions)
      await db.meta.put({ key: 'seedVersion', value: SEED_VERSION })
    },
  )
}
