import { describe, expect, it } from 'vitest'
import { litSegments, nextMonday, timeLeft } from './countdown'

describe('nextMonday', () => {
  it('finds the coming Monday at midnight', () => {
    expect(nextMonday(new Date(2026, 11, 2, 15, 30))).toEqual(new Date(2026, 11, 7)) // Wed 2 Dec
    expect(nextMonday(new Date(2026, 11, 6, 23, 59))).toEqual(new Date(2026, 11, 7)) // Sun
  })

  it('goes a week on when it is Monday already', () => {
    expect(nextMonday(new Date(2026, 11, 7, 0, 0, 1))).toEqual(new Date(2026, 11, 14))
  })
})

describe('timeLeft', () => {
  it('splits the time into days, hours, minutes and seconds', () => {
    expect(timeLeft(new Date(2026, 11, 2, 15, 30, 10), new Date(2026, 11, 7))).toEqual({ days: 4, hours: 8, minutes: 29, seconds: 50 })
  })

  it('stops at zero', () => {
    expect(timeLeft(new Date(2026, 11, 8), new Date(2026, 11, 7))).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 })
  })
})

describe('litSegments', () => {
  it('lights the right segments', () => {
    expect(litSegments(8)).toBe('abcdefg')
    expect(litSegments(1)).toBe('bc')
    expect(litSegments(7)).toBe('abc')
  })
})
