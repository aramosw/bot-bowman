// The plan as devices were seeded before 29 Nov 2026 (Week 0 baseline tests + block 1, weeks 1–8),
// with the ids those devices hold. The app no longer seeds by itself (SPEC D15): this is what
// db/planMigration.ts upgrades in place, and the fixture most tests start from.
import { addDays, type IsoDate } from '../lib/dates'
import { STARTER_LAYOUTS, STARTER_TEMPLATES, type StarterLayout } from '../lib/starterPlan'
import type { BotBowmanDb } from './db'
import { migratePlan } from './planMigration'
import type { Block, PlannedSession, SessionTemplate, WeekPlan, WeekType } from './types'

export const SEED_VERSION = '1'

export const LEGACY_BLOCK_ID = 'block-1'
const WEEK0_START: IsoDate = '2026-11-30'

/** Test weeks as seeded before 30 Nov 2026, with Upper A and Upper B (db/planUpdates.ts takes them out). */
const LEGACY_TEST_LAYOUT: StarterLayout = [
  [0, 'pm', 'T1'],
  [1, 'am', 'UA'],
  [2, 'pm', 'T2'],
  [3, 'am', 'UB'],
  [4, 'pm', 'T3'],
  [5, 'am', 'T4'],
]

export const legacyTemplateId = (code: string) => `tpl-${code}`

/** The seeded templates as they were stored (no order yet). */
export const TEMPLATES: SessionTemplate[] = STARTER_TEMPLATES.map((t) => ({
  id: legacyTemplateId(t.code),
  code: t.code,
  name: t.name,
  kind: t.kind,
}))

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
    const week: WeekPlan = { id: `week-1-${weekNo}`, blockId: LEGACY_BLOCK_ID, weekNo, startDate, type }
    if (WEEK_NOTES[weekNo]) week.notes = WEEK_NOTES[weekNo]
    weekPlans.push(week)

    const layout = (type === 'test' ? LEGACY_TEST_LAYOUT : STARTER_LAYOUTS.normal) ?? []
    for (const [day, slot, code] of layout) {
      const date = addDays(startDate, day)
      plannedSessions.push({
        id: `ps-${date}-${slot}`,
        weekPlanId: week.id,
        templateId: legacyTemplateId(code),
        date,
        slot,
        status: 'planned',
      })
    }
  }

  const blocks: Block[] = [
    {
      id: LEGACY_BLOCK_ID,
      name: 'Block 1',
      startDate: WEEK0_START,
      endDate: addDays(WEEK0_START, 9 * 7 - 1),
    },
  ]

  return { blocks, weekPlans, sessionTemplates: TEMPLATES, plannedSessions }
}

/** Writes the old seed once, as devices seeded before hold it, then upgrades it (test fixture). */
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
  await migratePlan()
}
