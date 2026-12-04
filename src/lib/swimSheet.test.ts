import { describe, expect, it } from 'vitest'
import type { Block, TemplateSwimSet, WeekPlan } from '../db/types'
import { formatVolume } from './swimPlan'
import { sheetDistance, sheetRows, sheetWeekLabel } from './swimSheet'

const set = (id: string, section: TemplateSwimSet['section'], order: number, extra: Partial<TemplateSwimSet> = {}) =>
  ({ id, templateId: 'tpl-X', section, order, reps: 1, distanceM: 300, stroke: 'free', description: '', ...extra }) as TemplateSwimSet

const sets = [
  set('wu', 'warmup', 0, { description: 'Easy' }),
  set('vk', 'kick', 1, { reps: 4, distanceM: 0, stroke: '', restS: 40, target: '20 s each', description: 'Vertical kick · hands out' }),
  set('rp', 'anaerobic', 2, { reps: 20, distanceM: 25, intervalS: 40, target: '≤ 17 s', description: 'Race-pace 25s' }),
  set('aero', 'aerobic', 3, { reps: 6, distanceM: 50, stroke: 'breast', intervalS: 75 }),
  set('cd', 'cooldown', 4, { distanceM: 200 }),
]

describe('swim sheet', () => {
  it('lists every block in order with its set, send-off or rest, target and description', () => {
    expect(sheetRows({ templateId: 'tpl-X' }, sets)).toEqual([
      { id: 'wu', no: 1, type: 'Warm-Up', set: '300 m free', rest: '', target: '', description: 'Easy', thisWeek: false },
      { id: 'vk', no: 2, type: 'Kick', set: '4 reps', rest: '40 s rest', target: '20 s each', description: 'Vertical kick · hands out', thisWeek: false },
      { id: 'rp', no: 3, type: 'Anaerobic', set: '20 × 25 m free', rest: '@ 40', target: '≤ 17 s', description: 'Race-pace 25s', thisWeek: false },
      { id: 'aero', no: 4, type: 'Aerobic', set: '6 × 50 m breast', rest: '@ 1:15', target: '', description: '', thisWeek: false },
      { id: 'cd', no: 5, type: 'Cool-Down', set: '200 m free', rest: '', target: '', description: '', thisWeek: false },
    ])
  })

  it('applies this week’s edits, drops omitted blocks and renumbers', () => {
    const planned = { templateId: 'tpl-X', swimOverrides: { aero: { reps: 8 }, vk: { omit: true } } }
    const rows = sheetRows(planned, sets)
    expect(rows.map((r) => [r.no, r.id, r.thisWeek])).toEqual([
      [1, 'wu', false],
      [2, 'rp', false],
      [3, 'aero', true],
      [4, 'cd', false],
    ])
    expect(rows[2].set).toBe('8 × 50 m breast')
    expect(sheetDistance(planned, sets)).toBe(300 + 500 + 400 + 200)
  })

  it('counts a set with no distance as 0 m', () => {
    expect(sheetDistance({ templateId: 'tpl-X' }, sets)).toBe(300 + 500 + 300 + 200)
    expect(formatVolume({ reps: 1, distanceM: 0, stroke: 'free' })).toBe('1 rep free')
  })

  it('names the week by its layout, else its note, else its type', () => {
    const block = { id: 'b', name: 'Block 1', namedLayouts: [{ id: 'lay-1', name: 'Build Phase', entries: [] }] } as unknown as Block
    const week = { id: 'w', blockId: 'b', weekNo: 2, startDate: '2026-12-14', type: 'normal' } as WeekPlan
    expect(sheetWeekLabel(block, { ...week, layoutId: 'lay-1', notes: 'Note' })).toBe('Block 1 · Week 2 · Build Phase')
    expect(sheetWeekLabel(block, { ...week, type: 'deload', notes: 'Christmas Deload' })).toBe('Block 1 · Week 2 · Christmas Deload')
    expect(sheetWeekLabel(block, week)).toBe('Block 1 · Week 2 · Training')
    expect(sheetWeekLabel(undefined, undefined)).toBe('')
  })
})
