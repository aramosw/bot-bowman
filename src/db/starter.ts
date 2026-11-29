// Loads the optional starter plan (PLAN-9, SPEC D15) on a chosen Monday. Everything gets fresh ids,
// so loading it on a device that later syncs in a real plan adds to that plan instead of clashing.
import {
  STARTER_FIRST_WEEK_NO,
  STARTER_LAYOUTS,
  STARTER_SLOT_TIMES,
  STARTER_TEMPLATES,
  STARTER_WEEKS,
  starterTestRows,
} from '../lib/starterPlan'
import { newId } from '../lib/exercises'
import { createBlock } from './blocks'
import { db } from './db'
import { saveMany, transact } from './repo'
import type { LayoutEntry, SessionTemplate, WeekLayouts } from './types'

/** Whether the device has no plan at all: no blocks and no templates. */
export async function hasNoPlan(): Promise<boolean> {
  return (await db.blocks.count()) === 0 && (await db.sessionTemplates.count()) === 0
}

/** The starter's templates, tests and one block from `startDate` (a Monday). Returns the block id. */
export async function loadStarter(startDate: string): Promise<string> {
  const ids = new Map(STARTER_TEMPLATES.map((t) => [t.code, newId('tpl')]))
  const templates: SessionTemplate[] = STARTER_TEMPLATES.map((t, order) => ({
    id: ids.get(t.code)!,
    code: t.code,
    name: t.name,
    kind: t.kind,
    order,
  }))
  const tests = STARTER_TEMPLATES.flatMap((t) => starterTestRows(t.code, ids.get(t.code)!, () => newId('tt')))
  const layouts: WeekLayouts = {}
  for (const [type, layout] of Object.entries(STARTER_LAYOUTS) as Array<[keyof WeekLayouts, typeof STARTER_LAYOUTS.normal]>) {
    layouts[type] = (layout ?? []).map(([day, slot, code]): LayoutEntry => ({ day, slot, templateId: ids.get(code)! }))
  }
  return transact(['sessionTemplates', 'templateTests', 'blocks', 'weekPlans', 'plannedSessions', 'sessions', 'testSessions'], async () => {
    await saveMany('sessionTemplates', templates)
    await saveMany('templateTests', tests)
    return createBlock({
      name: 'Block 1',
      startDate,
      weeks: STARTER_WEEKS.length,
      firstWeekNo: STARTER_FIRST_WEEK_NO,
      slotTimes: { ...STARTER_SLOT_TIMES },
      layouts,
      weekTypes: STARTER_WEEKS,
    })
  })
}
