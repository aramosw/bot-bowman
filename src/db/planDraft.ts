// Applies an accepted plan draft (PLAN-10) in one transaction, through the repository so it syncs.
// The coach (Slice 6) calls this once the user accepts the draft's preview (lib/planDraft.previewDraft).
import { newId } from '../lib/exercises'
import { validateDraft, type PlanDraft } from '../lib/planDraft'
import { createBlock, PlanError } from './blocks'
import { db } from './db'
import { saveMany, transact } from './repo'
import type { LayoutEntry, SessionTemplate, TemplateTest, WeekLayouts } from './types'

export interface AppliedDraft {
  templateIds: Record<string, string>
  blockIds: string[]
}

export async function applyDraft(draft: PlanDraft): Promise<AppliedDraft> {
  return transact(
    ['sessionTemplates', 'templateTests', 'blocks', 'weekPlans', 'plannedSessions', 'sessions', 'testSessions'],
    async () => {
      const current = { blocks: await db.blocks.toArray(), templates: await db.sessionTemplates.toArray() }
      const issues = validateDraft(draft, current)
      if (issues.length) throw new PlanError(issues.join(' '))

      const next = current.templates.length ? Math.max(...current.templates.map((t) => t.order ?? 0)) + 1 : 0
      const templateIds: Record<string, string> = {}
      const templates: SessionTemplate[] = []
      const tests: TemplateTest[] = []
      ;(draft.templates ?? []).forEach((t, i) => {
        const id = newId('tpl')
        templateIds[t.ref] = id
        templates.push({ id, code: `${t.kind[0].toUpperCase()}-${id.slice(4, 10)}`, name: t.name.trim(), kind: t.kind, order: next + i })
        t.tests?.forEach((test, order) => {
          const testId = newId('tt')
          tests.push({ ...test, id: testId, templateId: id, order, key: test.key ?? `t-${testId.slice(3, 11)}` })
        })
      })
      await saveMany('sessionTemplates', templates)
      await saveMany('templateTests', tests)

      const blockIds: string[] = []
      for (const b of draft.blocks ?? []) {
        const layouts: WeekLayouts = {}
        for (const [type, entries] of Object.entries(b.layouts ?? {}) as Array<[keyof WeekLayouts, NonNullable<typeof b.layouts>['normal']]>) {
          layouts[type] = (entries ?? []).map((e): LayoutEntry => ({ day: e.day, slot: e.slot, templateId: templateIds[e.template] ?? e.template }))
        }
        blockIds.push(
          await createBlock({
            name: b.name,
            startDate: b.startDate,
            weeks: b.weeks.length,
            firstWeekNo: b.firstWeekNo,
            slotTimes: b.slotTimes,
            layouts,
            weekTypes: b.weeks,
          }),
        )
      }
      return { templateIds, blockIds }
    },
  )
}
