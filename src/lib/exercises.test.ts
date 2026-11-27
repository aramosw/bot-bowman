import { describe, expect, it } from 'vitest'
import type { Exercise } from '../db/types'
import { findExercise, normaliseName } from './exercises'

const catalogue: Exercise[] = [
  { id: 'ex-1', name: 'Back squat', unit: 'kg' },
  { id: 'ex-2', name: 'Pull-up', unit: 'bw' },
]

describe('normaliseName', () => {
  it('ignores case, spacing and punctuation', () => {
    expect(normaliseName('  Pull-Up ')).toBe('pull up')
    expect(normaliseName('BACK   squat')).toBe('back squat')
  })
})

describe('findExercise', () => {
  it('matches by normalised name', () => {
    expect(findExercise('back Squat', catalogue)?.id).toBe('ex-1')
    expect(findExercise('pull up', catalogue)?.id).toBe('ex-2')
  })

  it('returns undefined for unknown or blank names', () => {
    expect(findExercise('Hip thrust', catalogue)).toBeUndefined()
    expect(findExercise('  ', catalogue)).toBeUndefined()
  })
})
