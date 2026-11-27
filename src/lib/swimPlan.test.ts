import { describe, expect, it } from 'vitest'
import type { TemplateSwimSet } from '../db/types'
import { formatSwimSet, plannedSwimSets, swimLines } from './swimPlan'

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
  it('orders by section, keeps only this template', () => {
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

  it('gives card lines for speed and main, then the rest', () => {
    expect(swimLines({ templateId: 'tpl-S2' }, sets)).toEqual([
      'Speed: 6 × 15 m breast',
      'Main: 12 × 50 m breast',
      '+ warm-up, cool-down',
      '≈ 1,190 m',
    ])
    expect(swimLines({ templateId: 'tpl-S3' }, sets)).toEqual([])
  })
})
