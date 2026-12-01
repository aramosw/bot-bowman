import { describe, expect, it } from 'vitest'
import { paletteAt } from './palette'

const at = (h: number, m = 0) => new Date(2026, 11, 1, h, m)

describe('paletteAt', () => {
  it('is Chlorine from 05:00 until 17:00', () => {
    expect(paletteAt(at(5))).toBe('chlorine')
    expect(paletteAt(at(12))).toBe('chlorine')
    expect(paletteAt(at(16, 59))).toBe('chlorine')
  })

  it('is Night Swim from 17:00 until 05:00', () => {
    expect(paletteAt(at(17))).toBe('night')
    expect(paletteAt(at(23, 59))).toBe('night')
    expect(paletteAt(at(0))).toBe('night')
    expect(paletteAt(at(4, 59))).toBe('night')
  })
})
