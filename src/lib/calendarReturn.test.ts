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
  const today = '2026-12-02'

  it('names the day, week or month from today', () => {
    expect(spotLabel({ view: 'day', date: '2026-12-02' }, today)).toBe('Today')
    expect(spotLabel({ view: 'day', date: '2026-12-03' }, today)).toBe('Tomorrow')
    expect(spotLabel({ view: 'week', date: '2026-12-09' }, today)).toBe('Next Week')
    expect(spotLabel({ view: 'month', date: '2026-12-20' }, today)).toBe('This Month')
  })

  it('gives the dates further away', () => {
    expect(spotLabel({ view: 'day', date: '2026-11-27' }, today)).toBe('Fri 27 Nov')
    expect(spotLabel({ view: 'month', date: '2027-01-01' }, today)).toBe('January')
    expect(spotLabel({ view: 'week', date: '2026-11-16' }, today)).toMatch(/16 Nov/)
  })
})
