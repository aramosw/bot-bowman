import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { previewDraft, validateDraft, type PlanDraft } from '../lib/planDraft'
import { db } from './db'
import { applyDraft } from './planDraft'
import { seedIfEmpty } from './seed'

const draft: PlanDraft = {
  summary: 'Block 2 with a mid-block sprint test',
  templates: [
    {
      ref: 'sprint',
      kind: 'test',
      name: 'Sprint Test',
      tests: [{ label: '25 Free', kind: 'swim', attempts: 2, distanceM: 25, stroke: 'free' }],
    },
  ],
  blocks: [
    {
      name: 'Block 2',
      startDate: '2027-02-15',
      weeks: [{ type: 'normal' }, { type: 'deload' }, { type: 'test', notes: 'Sprint check' }],
      slotTimes: { am: '07:30', pm: '13:30' },
      layouts: {
        normal: [
          { day: 0, slot: 'am', template: 'tpl-LA' },
          { day: 2, slot: 'pm', template: 'tpl-S2' },
        ],
        test: [{ day: 0, slot: 'pm', template: 'sprint' }],
      },
    },
  ],
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
})

describe('plan drafts', () => {
  it('previews a draft as readable lines', () => {
    expect(previewDraft(draft)).toEqual([
      'Add test session "Sprint Test" with 1 test: 25 Free',
      'Add Block 2: 15 Feb – 7 Mar 2027, 3 weeks (deload week 2, test week 3), 2 sessions a training week',
    ])
  })

  it('finds what would stop it', async () => {
    const current = { blocks: await db.blocks.toArray(), templates: await db.sessionTemplates.toArray() }
    expect(validateDraft(draft, current)).toEqual([])
    const bad: PlanDraft = {
      blocks: [{ name: 'X', startDate: '2027-01-26', weeks: [{ type: 'normal' }], layouts: { normal: [{ day: 0, slot: 'am', template: 'nope' }] } }],
    }
    expect(validateDraft(bad, current)).toEqual([
      'X must start on a Monday.',
      'X overlaps Block 1.',
      'X: the normal layout uses an unknown session "nope".',
    ])
  })

  it('applies an accepted draft: templates, tests and the block, laid out', async () => {
    const { templateIds, blockIds } = await applyDraft(draft)
    const sprint = await db.sessionTemplates.get(templateIds.sprint)
    expect(sprint).toMatchObject({ kind: 'test', name: 'Sprint Test' })
    expect(await db.templateTests.where('templateId').equals(sprint!.id).count()).toBe(1)
    const weeks = await db.weekPlans.where('blockId').equals(blockIds[0]).sortBy('startDate')
    expect(weeks.map((w) => w.type)).toEqual(['normal', 'deload', 'test'])
    const testWeek = await db.plannedSessions.where('weekPlanId').equals(weeks[2].id).toArray()
    expect(testWeek.map((p) => `${p.date} ${p.slot} ${p.templateId}`)).toEqual([`2027-03-01 pm ${sprint!.id}`])
    expect((await db.blocks.get(blockIds[0]))?.slotTimes).toEqual({ am: '07:30', pm: '13:30' })
  })

  it('applies nothing when the draft can’t be applied', async () => {
    const before = await db.sessionTemplates.count()
    await expect(applyDraft({ ...draft, blocks: [{ ...draft.blocks![0], startDate: '2027-01-25' }] })).rejects.toThrow(/overlaps/)
    expect(await db.sessionTemplates.count()).toBe(before)
  })
})
