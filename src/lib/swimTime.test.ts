import { describe, expect, it } from 'vitest'
import { formatSwimTime, parseSwimTime } from './swimTime'

describe('parseSwimTime', () => {
  it.each([
    ['38', 38],
    ['38.4', 38.4],
    ['38,4', 38.4],
    ['8', 8],
    ['132', 92],
    ['132.5', 92.5],
    ['1:32', 92],
    ['1:05.25', 65.25],
    ['205', 125],
    [' 40 ', 40],
  ])('%s → %s s', (raw, expected) => {
    expect(parseSwimTime(raw)).toBe(expected)
  })

  it('treats blank as no value', () => {
    expect(parseSwimTime('')).toBeUndefined()
    expect(parseSwimTime('  ')).toBeUndefined()
  })

  it.each(['abc', '1:75', '175', '1:2:3', '-5'])('rejects %s', (raw) => {
    expect(parseSwimTime(raw)).toBeNull()
  })
})

describe('formatSwimTime', () => {
  it.each([
    [38, '38'],
    [38.4, '38.4'],
    [92, '1:32'],
    [65.25, '1:05.25'],
    [600, '10:00'],
  ])('%s s → %s', (s, expected) => {
    expect(formatSwimTime(s)).toBe(expected)
  })

  it('is blank without a value', () => {
    expect(formatSwimTime(undefined)).toBe('')
  })

  it('round-trips what it parses', () => {
    for (const raw of ['38.4', '1:32', '1:05.25']) expect(formatSwimTime(parseSwimTime(raw)!)).toBe(raw)
  })
})
