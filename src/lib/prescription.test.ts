import { describe, expect, it } from 'vitest'
import type { TemplateExercise } from '../db/types'
import { effectivePrescription, formatRest, formatTarget } from './prescription'

const te: TemplateExercise = {
  id: 'te-1', templateId: 'tpl-LB', exerciseId: 'ex-squat', order: 0,
  sets: 4, repMin: 4, repMax: 6, targetRir: 3, restS: 180,
}

describe('effectivePrescription', () => {
  it('uses the template when there is no override', () => {
    expect(effectivePrescription(te)).toMatchObject({ sets: 4, repMin: 4, repMax: 6, targetRir: 3, overridden: false })
  })

  it('applies a week-specific override', () => {
    const p = effectivePrescription(te, { overrides: { 'te-1': { targetRir: 2, sets: 3 } } })
    expect(p).toMatchObject({ sets: 3, repMin: 4, repMax: 6, targetRir: 2, overridden: true })
  })

  it('ignores overrides for other exercises', () => {
    expect(effectivePrescription(te, { overrides: { other: { sets: 1 } } }).overridden).toBe(false)
  })
})

describe('formatTarget', () => {
  it('formats sets, rep range and RIR', () => {
    expect(formatTarget(te, 'kg')).toBe('4 × 4–6 @ RIR 3')
  })

  it('collapses equal ranges and adds seconds for holds', () => {
    expect(formatTarget({ sets: 3, repMin: 2, repMax: 2 }, 'cm')).toBe('3 × 2')
    expect(formatTarget({ sets: 3, repMin: 20, repMax: 30 }, 's')).toBe('3 × 20–30 s')
  })
})

describe('formatRest', () => {
  it.each([[45, '45 s rest'], [120, '2 min rest'], [150, '2:30 min rest'], [undefined, undefined]])(
    '%s', (s, label) => expect(formatRest(s)).toBe(label),
  )
})
