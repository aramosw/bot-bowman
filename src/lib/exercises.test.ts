import { describe, expect, it, vi } from 'vitest'
import type { Exercise } from '../db/types'
import { findExercise, newId, normaliseName } from './exercises'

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

describe('randomUuid', () => {
  it('works on a plain-http page, where crypto.randomUUID is missing', () => {
    const real = crypto.randomUUID
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto), randomUUID: undefined })
    try {
      const id = newId('x')
      expect(id).toMatch(/^x-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      expect(newId('x')).not.toBe(id)
    } finally {
      vi.unstubAllGlobals()
    }
    expect(crypto.randomUUID).toBe(real)
  })
})
