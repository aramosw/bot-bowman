import { describe, expect, it } from 'vitest'
import type { TemplateExercise } from '../db/types'
import { effectivePrescription, formatRest, formatTarget, prescriptionLines } from './prescription'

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

  it('takes a target load from the override only', () => {
    expect(effectivePrescription(te).weightKg).toBeUndefined()
    const p = effectivePrescription(te, { overrides: { 'te-1': { weightKg: 62.5 } } })
    expect(p).toMatchObject({ weightKg: 62.5, overridden: true })
  })

  it('ignores overrides for other exercises', () => {
    expect(effectivePrescription(te, { overrides: { other: { sets: 1 } } }).overridden).toBe(false)
  })
})

describe('formatTarget', () => {
  it('formats sets, rep range and RIR', () => {
    expect(formatTarget(te, 'kg')).toBe('4 × 4–6 @ RIR 3')
  })

  it('adds a target load for loaded and bodyweight lifts', () => {
    expect(formatTarget({ sets: 3, repMin: 8, repMax: 8, weightKg: 62, targetRir: 2 }, 'kg')).toBe('3 × 8 @ 62 kg, RIR 2')
    expect(formatTarget({ sets: 3, repMin: 6, repMax: 8, weightKg: 10 }, 'bw')).toBe('3 × 6–8 @ +10 kg')
    expect(formatTarget({ sets: 3, repMin: 2, repMax: 2, weightKg: 10 }, 'cm')).toBe('3 × 2')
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

describe('prescriptionLines', () => {
  it('lists the template exercises in order with overrides applied', () => {
    const items: TemplateExercise[] = [
      { ...te, id: 'te-2', exerciseId: 'ex-calf', order: 2, sets: 3, repMin: 8, repMax: 12, targetRir: undefined },
      te,
      { ...te, id: 'te-x', templateId: 'tpl-LA', order: 0 },
    ]
    const exercises = {
      'ex-squat': { name: 'Back squat', unit: 'kg' as const },
      'ex-calf': { name: 'Calf raise', unit: 'kg' as const },
    }
    const planned = { templateId: 'tpl-LB', overrides: { 'te-1': { targetRir: 2 } } }
    expect(prescriptionLines(planned, items, exercises)).toEqual([
      'Back squat 4 × 4–6 @ RIR 2',
      'Calf raise 3 × 8–12',
    ])
  })
})
