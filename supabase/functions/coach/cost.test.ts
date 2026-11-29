import { describe, expect, it } from 'vitest'
import { canSpend, capGbp, costUsd, gbpRate, monthKey } from './cost'

describe('coach cost', () => {
  it('prices a call from its usage', () => {
    // 6k uncached in, 4k cache read, 2.5k out on Sonnet 5.5
    const usd = costUsd('claude-sonnet-5-5', { input_tokens: 6000, cache_read_input_tokens: 4000, output_tokens: 2500 })
    expect(usd).toBeCloseTo(0.012 + 0.0004 + 0.025, 6)
    expect(costUsd('claude-opus-5-5', { output_tokens: 1_000_000 })).toBe(20)
    expect(costUsd('claude-sonnet-5-5', { cache_creation_input_tokens: 1_000_000 })).toBe(2.5)
  })

  it('costs an unknown model at the top price', () => {
    expect(costUsd('mystery', { output_tokens: 1_000_000 })).toBe(50)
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
