import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  daysBetween,
  dayShort,
  formatDayMonthLong,
  formatRange,
  isIsoDate,
  isIsoMonth,
  lastOfMonth,
  mondayOf,
  monthName,
  today,
  weekdayIndex,
} from './dates'

describe('dates', () => {
  it('adds days across month, year and DST boundaries', () => {
    expect(addDays('2026-11-30', 6)).toBe('2026-12-06')
    expect(addDays('2026-12-28', 6)).toBe('2027-01-03')
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29') // UK clocks change 28 Mar
  })

  it('counts days between dates', () => {
    expect(daysBetween('2026-11-27', '2026-11-30')).toBe(3)
    expect(daysBetween('2026-12-07', '2026-11-30')).toBe(-7)
  })

  it('treats Monday as the first day of the week', () => {
    expect(weekdayIndex('2026-11-30')).toBe(0) // Monday
    expect(weekdayIndex('2026-12-06')).toBe(6) // Sunday
    expect(dayShort('2026-11-27')).toBe('Fri')
    expect(mondayOf('2026-12-06')).toBe('2026-11-30')
    expect(mondayOf('2027-01-01')).toBe('2026-12-28')
  })

  it('formats a week range', () => {
    expect(formatRange('2026-11-30', '2026-12-06')).toBe('30 Nov – 6 Dec 2026')
  })

  it('reads today in local time', () => {
    expect(today(new Date(2026, 10, 27, 23, 30))).toBe('2026-11-27')
  })
})

describe('month helpers', () => {
  it('finds the last day of a month, leap years included', () => {
    expect(lastOfMonth('2026-12')).toBe('2026-12-31')
    expect(lastOfMonth('2028-02')).toBe('2028-02-29')
  })

  it('steps months across a year', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
  })

  it('names months and days', () => {
    expect(monthName('2026-12')).toBe('December')
    expect(formatDayMonthLong('2026-12-09')).toBe('9 December')
  })

  it('accepts only real dates and months', () => {
    expect(isIsoDate('2026-12-09')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2026-12-9')).toBe(false)
    expect(isIsoMonth('2026-12')).toBe(true)
    expect(isIsoMonth('2026-13')).toBe(false)
  })
})
