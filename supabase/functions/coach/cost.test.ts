import { describe, expect, it } from 'vitest'
import { canSpend, capGbp, costUsd, gbpRate, monthKey, pickModel } from './cost'

const u = (input = 0, output = 0, cacheRead = 0, cacheWrite = 0) => ({ input, output, cacheRead, cacheWrite })

describe('coach cost', () => {
  it('prices a call from its usage', () => {
    // 6k uncached in, 4k cache read, 2.5k out on Sonnet 5.5
    expect(costUsd('claude-sonnet-5-5', u(6000, 2500, 4000))).toBeCloseTo(0.012 + 0.0004 + 0.025, 6)
    expect(costUsd('claude-opus-5-5', u(0, 1_000_000))).toBe(20)
    expect(costUsd('claude-sonnet-5-5', u(0, 0, 0, 1_000_000))).toBe(2.5)
    expect(costUsd('gemini-3.8-flash', u(1_000_000, 1_000_000))).toBe(4.5)
  })

  it('costs nothing on a free tier and the top price for an unknown model', () => {
    expect(costUsd('gemini-3.8-flash', u(1_000_000, 1_000_000), true)).toBe(0)
    expect(costUsd('mystery', u(0, 1_000_000))).toBe(50)
  })

  it('picks a known model for the provider, else its default', () => {
    expect(pickModel('claude')).toBe('claude-sonnet-5-5')
    expect(pickModel('claude', 'claude-haiku-5-5')).toBe('claude-haiku-5-5')
    expect(pickModel('gemini', 'claude-haiku-5-5')).toBe('gemini-3.8-flash')
  })

  it('keys months in Europe/London', () => {
    expect(monthKey(new Date('2026-11-30T23:30:00Z'))).toBe('2026-11')
    expect(monthKey(new Date('2027-06-30T23:30:00Z'))).toBe('2027-07')
  })

  it('caps at the ceiling and stops just short of it', () => {
    expect(capGbp(undefined, 20)).toBe(20)
    expect(capGbp(50, 20)).toBe(20)
    expect(capGbp(8, 20)).toBe(8)
    expect(canSpend(19.7, 20)).toBe(true)
    expect(canSpend(19.75, 20)).toBe(false)
    expect(gbpRate(undefined)).toBe(1)
    expect(gbpRate(0.79)).toBe(0.79)
  })
})
