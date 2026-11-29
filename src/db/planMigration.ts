// Brings a plan seeded before 29 Nov 2026 up to the user-defined plan (SPEC D15, Slice 5b), in place:
//  * T1–T4 get the test battery that used to be built in, as their own tests;
//  * block 1 gets the week layouts and AM / PM times that used to be built in;
//  * the seeded templates get the order the Plan tab used to hard-code.
// Weeks, planned sessions, template contents, logs and results are left as they are.
//
// Rows are written one tick after the seeded row they upgrade (`updatedAt` 0 → 1, repo.saveKeepingTime):
// newer than the seeded copy the server still holds, which sync re-pulls (its 2-minute overlap) and
// which would win a tie, yet older than any real edit (a ms timestamp) made on another device.
// The tests and the order are added once per device, so a test the user later removes isn't brought
// back; block 1 is checked at every start until it has layouts or times (it never loses both again).
import { STARTER_LAYOUTS, STARTER_SLOT_TIMES, STARTER_TEMPLATES, starterTestRows } from '../lib/starterPlan'
import { db } from './db'
import { saveKeepingTime } from './repo'
import type { Block, LayoutEntry, SessionTemplate, TemplateTest, WeekLayouts } from './types'

const DONE_KEY = 'migration.userDefinedPlan'

const LEGACY_BLOCK_ID = 'block-1'
const templateIdOf = (code: string) => `tpl-${code}`
export const migratedTestId = (templateId: string, key: string) => `tt-${templateId}-${key}`

/** One tick after a seeded row's time. */
const upgraded = <T extends { updatedAt?: number }>(row: T): T => ({ ...row, updatedAt: (row.updatedAt ?? 0) + 1 })

export async function migratePlan(): Promise<void> {
  await upgradeLegacyBlock()
  if (await db.meta.get(DONE_KEY)) return
  const templates = await db.sessionTemplates.toArray()
  // Nothing here yet (a new device): try again once a plan has synced in.
  if (templates.length === 0) return
  const byId = new Map(templates.map((t) => [t.id, t]))

  // Tests for the seeded test sessions that have none yet.
  const tests: TemplateTest[] = []
  for (const { code, kind } of STARTER_TEMPLATES) {
    const id = templateIdOf(code)
    if (kind !== 'test' || byId.get(id)?.kind !== 'test') continue
    if ((await db.templateTests.where('templateId').equals(id).count()) > 0) continue
    tests.push(...starterTestRows(code, id, (key) => migratedTestId(id, key)).map(upgraded))
  }
  await saveKeepingTime('templateTests', tests)

  // The seeded templates' Plan-tab order.
  const ordered: SessionTemplate[] = []
  STARTER_TEMPLATES.forEach(({ code }, order) => {
    const t = byId.get(templateIdOf(code))
    if (t && t.order === undefined) ordered.push(upgraded({ ...t, order }))
  })
  await saveKeepingTime('sessionTemplates', ordered)

  await db.meta.put({ key: DONE_KEY, value: new Date().toISOString() })
}

/**
 * Block 1's week layouts and AM / PM times, while it has neither (it has both once upgraded, and
 * editing either leaves an object behind). Safe to run at every start.
 */
async function upgradeLegacyBlock(): Promise<void> {
  const block = await db.blocks.get(LEGACY_BLOCK_ID)
  if (!block || block.layouts || block.slotTimes) return
  const templateIds = new Set((await db.sessionTemplates.toArray()).map((t) => t.id))
  const layouts: WeekLayouts = {}
  for (const [type, layout] of Object.entries(STARTER_LAYOUTS) as Array<[keyof WeekLayouts, typeof STARTER_LAYOUTS.normal]>) {
    layouts[type] = (layout ?? [])
      .filter(([, , code]) => templateIds.has(templateIdOf(code)))
      .map(([day, slot, code]): LayoutEntry => ({ day, slot, templateId: templateIdOf(code) }))
  }
  const next: Block = upgraded({ ...block, layouts, slotTimes: { ...STARTER_SLOT_TIMES } })
  await saveKeepingTime('blocks', [next])
}
