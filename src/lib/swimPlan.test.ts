import { describe, expect, it } from 'vitest'
import type { TemplateSwimSet } from '../db/types'
import { blockType, formatSwimSet, orderBlocks, plannedSwimSets, swimLines } from './swimPlan'

const set = (id: string, section: TemplateSwimSet['section'], order: number, extra: Partial<TemplateSwimSet> = {}) =>
  ({ id, templateId: 'tpl-S2', section, order, reps: 1, distanceM: 300, stroke: 'free', description: '', ...extra }) as TemplateSwimSet

const sets = [
  set('main', 'main', 0, { reps: 12, distanceM: 50, stroke: 'breast', restS: 20, target: 'SC ±1' }),
  set('wu', 'warmup', 0),
  set('speed', 'speed', 0, { reps: 6, distanceM: 15, stroke: 'breast', intervalS: 120 }),
  set('cd', 'cooldown', 0, { distanceM: 200 }),
  set('other', 'main', 0, { templateId: 'tpl-S1' }),
]

describe('plannedSwimSets', () => {
  it('keeps the old section order for a template from before blocks', () => {
    expect(plannedSwimSets({ templateId: 'tpl-S2' }, sets).map((s) => s.id)).toEqual(['wu', 'speed', 'main', 'cd'])
  })

  it('applies this week’s changes and leaves out omitted sets', () => {
    const list = plannedSwimSets(
      { templateId: 'tpl-S2', swimOverrides: { main: { reps: 8, distanceM: 75, description: '8 × 75' }, cd: { omit: true } } },
      sets,
    )
    expect(list.map((s) => s.id)).toEqual(['wu', 'speed', 'main'])
    expect(list[2]).toMatchObject({ reps: 8, distanceM: 75, description: '8 × 75', restS: 20, overridden: true })
    expect(list[0].overridden).toBe(false)
  })
})

describe('formatting', () => {
  it('formats a set with rest or send-off and target', () => {
    expect(formatSwimSet(sets[0])).toBe('12 × 50 m breast · 20 s rest · SC ±1')
    expect(formatSwimSet(sets[2])).toBe('6 × 15 m breast · @ 2:00')
    expect(formatSwimSet(sets[1])).toBe('300 m free')
  })

  it('shows a set with no distance (timed, like vertical kick) by its reps', () => {
    expect(formatSwimSet({ reps: 4, distanceM: 0, stroke: '', restS: 40, target: '20 s each' })).toBe('4 reps · 40 s rest · 20 s each')
  })

  it('gives card lines for the timed blocks, then the other types', () => {
    expect(swimLines({ templateId: 'tpl-S2' }, sets)).toEqual([
      'Speed: 6 × 15 m breast',
      'Aerobic: 12 × 50 m breast',
      '+ warm-up, cool-down',
      '≈ 1,190 m',
    ])
    expect(swimLines({ templateId: 'tpl-S3' }, sets)).toEqual([])
  })
})

describe('blocks', () => {
  it('reads an old main set as aerobic and anything unknown as other', () => {
    expect(blockType('main')).toBe('aerobic')
    expect(blockType('pull')).toBe('pull')
    expect(blockType('drills')).toBe('other')
  })

  it('orders blocks by their number once each block has its own', () => {
    const blocks = [
      set('a', 'cooldown', 0),
      set('b', 'speed', 2),
      set('c', 'kick', 1),
      set('d', 'speed', 3),
    ]
    expect(orderBlocks(blocks).map((s) => s.id)).toEqual(['a', 'c', 'b', 'd'])
  })

  it('normalises the type of planned blocks', () => {
    expect(plannedSwimSets({ templateId: 'tpl-S2' }, sets).find((s) => s.id === 'main')?.section).toBe('aerobic')
  })

  it('decides old or new order from all the template’s blocks, including ones left out this week', () => {
    const list = plannedSwimSets({ templateId: 'tpl-S2', swimOverrides: { wu: { omit: true } } }, sets)
    expect(list.map((s) => s.id)).toEqual(['speed', 'main', 'cd'])
  })
})
