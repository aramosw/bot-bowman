import { describe, expect, it } from 'vitest'
import type { SessionTemplate, TemplateTest } from '../db/types'
import { DEFAULT_METRICS, metricCoverage, metricLabel, metricNeeds } from './metricCatalogue'

const swim = (id: string, templateId: string, distanceM: number, stroke: string): TemplateTest => ({
  id, templateId, order: 0, key: id, label: `${distanceM} ${stroke}`, kind: 'swim', attempts: 1, distanceM, stroke,
})

describe('metric catalogue', () => {
  it('names each metric by its stroke', () => {
    expect(metricLabel({ kind: 'css', stroke: 'free' })).toBe('CSS')
    expect(metricLabel({ kind: 'css', stroke: 'breast' })).toBe('Breast CSS')
    expect(metricLabel({ kind: 'cssShort', stroke: 'free' })).toBe('CSS (200 + 100)')
    expect(metricLabel({ kind: 'cssShort', stroke: 'breast' })).toBe('Breast CSS (200 + 100)')
    expect(metricLabel({ kind: 'aerobicIndex', stroke: 'free' })).toBe('Free 200 ÷ 50 Pace Ratio')
    expect(metricLabel({ kind: 'aerobicIndex', stroke: 'IM' })).toBe('IM 200 ÷ 50 Pace Ratio')
  })

  it('lists the swims each metric needs, in formula order', () => {
    expect(metricNeeds({ kind: 'css', stroke: 'free' }).map((n) => n.label)).toEqual(['400 Free', '200 Free'])
    expect(metricNeeds({ kind: 'aerobicIndex', stroke: 'breast' }).map((n) => n.label)).toEqual(['200 Breast', '50 Breast'])
    expect(metricNeeds({ kind: 'cssShort', stroke: 'free' }).map((n) => n.label)).toEqual(['200 Free', '100 Free'])
    expect(DEFAULT_METRICS.map(metricLabel)).toEqual(['CSS', 'Breast 200 ÷ 50 Pace Ratio'])
  })

  it('finds the test sessions holding each needed swim, and what is missing', () => {
    const templates: SessionTemplate[] = [
      { id: 'T1', code: 'T1', name: 'T1 · Speed Test', kind: 'test' },
      { id: 'T3', code: 'T3', name: 'T3 · Aerobic Test', kind: 'test' },
      { id: 'T9', code: 'T9', name: 'Old Test', kind: 'test', archived: true },
      { id: 'S1', code: 'S1', name: 'Swim 1', kind: 'swim' },
    ]
    const tests = [swim('a', 'T1', 50, 'free'), swim('b', 'T3', 200, 'free'), swim('c', 'T9', 400, 'free')]
    const [aerobic, cssFree] = metricCoverage(
      [{ id: 'x', kind: 'aerobicIndex', stroke: 'free' }, { id: 'y', kind: 'css', stroke: 'free' }],
      templates,
      tests,
    )
    expect(aerobic.covered).toBe(true)
    expect(aerobic.needs.map((n) => n.sessions.map((s) => s.id))).toEqual([['T3'], ['T1']])
    expect(cssFree.covered).toBe(false)
    expect(cssFree.needs.map((n) => n.sessions.map((s) => s.id))).toEqual([[], ['T3']])
  })
})
