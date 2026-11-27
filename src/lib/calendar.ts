// Pure calendar queries over the block's weeks and planned sessions.
import type { PlannedSession, Slot, WeekPlan } from '../db/types'
import { addDays, daysBetween, type IsoDate } from './dates'

export type WeekPosition = 'before' | 'within' | 'after'

export interface ResolvedWeek {
  week: WeekPlan
  /** Where `date` sits relative to the whole block. */
  position: WeekPosition
}

function sortWeeks(weeks: WeekPlan[]): WeekPlan[] {
  return [...weeks].sort((a, b) => a.startDate.localeCompare(b.startDate))
}

/** The week containing `date`; before the block → first week, after → last week. */
export function resolveWeek(weeks: WeekPlan[], date: IsoDate): ResolvedWeek | undefined {
  const sorted = sortWeeks(weeks)
  if (sorted.length === 0) return undefined
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  if (date < first.startDate) return { week: first, position: 'before' }
  if (date > weekEnd(last)) return { week: last, position: 'after' }
  const week = sorted.find((w) => date >= w.startDate && date <= weekEnd(w))
  return week ? { week, position: 'within' } : undefined
}

export function weekEnd(week: WeekPlan): IsoDate {
  return addDays(week.startDate, 6)
}

export function weekDays(week: WeekPlan): IsoDate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(week.startDate, i))
}

export function containsDate(week: WeekPlan, date: IsoDate): boolean {
  return date >= week.startDate && date <= weekEnd(week)
}

/** A moved session can share a slot with another, so each slot holds a list. */
export type DaySessions = Partial<Record<Slot, PlannedSession[]>>

/** Planned sessions for each day of the week, keyed by date then slot. */
export function sessionsByDay(
  week: WeekPlan,
  sessions: PlannedSession[],
): Record<IsoDate, DaySessions> {
  const days: Record<IsoDate, DaySessions> = {}
  for (const date of weekDays(week)) days[date] = {}
  for (const s of sessions) {
    if (s.weekPlanId === week.id && days[s.date]) days[s.date][s.slot] = [...(days[s.date][s.slot] ?? []), s]
  }
  return days
}

export interface TestCountdown {
  week: WeekPlan
  /** 0 when `date` is inside the test week. */
  daysUntil: number
}

/** The current or next test week from `date`, if any remain. */
export function nextTestWeek(weeks: WeekPlan[], date: IsoDate): TestCountdown | undefined {
  const upcoming = sortWeeks(weeks).find((w) => w.type === 'test' && weekEnd(w) >= date)
  if (!upcoming) return undefined
  return { week: upcoming, daysUntil: Math.max(0, daysBetween(date, upcoming.startDate)) }
}

const TYPE_LABEL = { normal: 'Training', deload: 'Deload', test: 'Test week' } as const

/** "Week 3/8 · Training" */
export function weekLabel(week: WeekPlan, totalWeeks = 8): string {
  return `Week ${week.weekNo}/${totalWeeks} · ${TYPE_LABEL[week.type]}`
}

/** "Retest week in 5 weeks" / "in 3 days" / "Test week now" */
export function countdownLabel(countdown: TestCountdown): string {
  const name = countdown.week.weekNo === 0 ? 'Baseline tests' : 'Retest week'
  const d = countdown.daysUntil
  if (d === 0) return `${name} now`
  if (d < 14) return `${name} in ${d} day${d === 1 ? '' : 's'}`
  return `${name} in ${Math.round(d / 7)} weeks`
}
