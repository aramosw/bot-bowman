import { describe, expect, it } from 'vitest'
import { returnSpot, spotLabel } from './calendarReturn'

describe('returnSpot', () => {
  it('goes back to the week a session was opened from', () => {
    expect(returnSpot('2026-12-02', { view: 'week', date: '2026-11-30' })).toEqual({ view: 'week', date: '2026-11-30' })
  })

  it('goes back to the month when the session is in it', () => {
    expect(returnSpot('2026-12-09', { view: 'month', date: '2026-12-01' })).toEqual({ view: 'month', date: '2026-12-01' })
  })

  it('falls back to the session’s day when the remembered view doesn’t show it', () => {
    expect(returnSpot('2026-12-09', { view: 'week', date: '2026-11-30' })).toEqual({ view: 'day', date: '2026-12-09' })
    expect(returnSpot('2026-12-09', undefined)).toEqual({ view: 'day', date: '2026-12-09' })
  })
})

describe('spotLabel', () => {
  it('names the day, week or month', () => {
    expect(spotLabel({ view: 'day', date: '2026-11-30' })).toBe('Mon 30 Nov')
    expect(spotLabel({ view: 'month', date: '2026-12-01' })).toBe('December')
    expect(spotLabel({ view: 'week', date: '2026-11-30' })).toMatch(/30 Nov/)
  })
})
