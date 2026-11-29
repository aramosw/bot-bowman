// Brings a plan seeded before 29 Nov 2026 up to the user-defined plan (SPEC D15, Slice 5b), in place:
//  * T1–T4 get the test battery that used to be built in, as their own tests;
//  * block 1 gets the week layouts and AM / PM times that used to be built in;
//  * the seeded templates get the order the Plan tab used to hard-code.
// Weeks, planned sessions, template contents, logs and results are left as they are. Rows are written
// without a new timestamp (repo.saveKeepingTime), so an edit made on another device always wins.
// Runs once per device: a test the user later removes isn't brought back.
import { STARTER_LAYOUTS, STARTER_SLOT_TIMES, STARTER_TEMPLATES, starterTestRows } from '../lib/starterPlan'
import { db } from './db'
import { saveKeepingTime } from './repo'
import type { Block, LayoutEntry, SessionTemplate, TemplateTest, WeekLayouts } from './types'

const DONE_KEY = 'migration.userDefinedPlan'

const LEGACY_BLOCK_ID = 'block-1'
const templateIdOf = (code: string) => `tpl-${code}`
export const migratedTestId = (templateId: string, key: string) => `tt-${templateId}-${key}`

export async function migratePlan(): Promise<void> {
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
    tests.push(...starterTestRows(code, id, (key) => migratedTestId(id, key)).map((t) => ({ ...t, updatedAt: 0 })))
  }
  await saveKeepingTime('templateTests', tests)

  // Block 1's layouts and slot times.
  const block = await db.blocks.get(LEGACY_BLOCK_ID)
  if (block && !block.layouts && !block.slotTimes) {
    const layouts: WeekLayouts = {}
    for (const [type, layout] of Object.entries(STARTER_LAYOUTS) as Array<[keyof WeekLayouts, typeof STARTER_LAYOUTS.normal]>) {
      const entries: LayoutEntry[] = (layout ?? [])
        .filter(([, , code]) => byId.has(templateIdOf(code)))
        .map(([day, slot, code]) => ({ day, slot, templateId: templateIdOf(code) }))
      layouts[type] = entries
    }
    const next: Block = { ...block, layouts, slotTimes: { ...STARTER_SLOT_TIMES } }
    await saveKeepingTime('blocks', [next])
  }

  // The seeded templates' Plan-tab order.
  const ordered: SessionTemplate[] = []
  STARTER_TEMPLATES.forEach(({ code }, order) => {
    const t = byId.get(templateIdOf(code))
    if (t && t.order === undefined) ordered.push({ ...t, order })
  })
  await saveKeepingTime('sessionTemplates', ordered)

  await db.meta.put({ key: DONE_KEY, value: new Date().toISOString() })
}
