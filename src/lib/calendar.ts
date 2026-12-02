// Pure calendar queries over the plan's weeks (from any number of blocks, with gaps) and planned sessions.
import type { PlannedSession, Slot, WeekPlan } from '../db/types'
import {
  addDays,
  addMonths,
  daysBetween,
  firstOfMonth,
  lastOfMonth,
  mondayOf,
  monthOf,
  type IsoDate,
  type IsoMonth,
} from './dates'

/** The calendar's three views; each shows the period (day, week, month) around a date. */
export type CalendarView = 'day' | 'week' | 'month'

export const CALENDAR_VIEWS: CalendarView[] = ['day', 'week', 'month']

export interface DateRange {
  start: IsoDate
  end: IsoDate
}

/** The first plan week's Monday to the last one's Sunday, across all blocks. */
export function blockRange(weeks: WeekPlan[]): DateRange | undefined {
  const sorted = sortWeeks(weeks)
  if (sorted.length === 0) return undefined
  return { start: sorted[0].startDate, end: weekEnd(sorted[sorted.length - 1]) }
}

/** The block's dates stretched to take in today, so the calendar can show today's (empty) week before or after the block. */
export function calendarRange(weeks: WeekPlan[], today: IsoDate): DateRange | undefined {
  const block = blockRange(weeks)
  if (!block) return undefined
  return { start: today < block.start ? today : block.start, end: today > block.end ? today : block.end }
}

/** The plan week containing `date`, if any (no clamping to the block). */
export function weekAt(weeks: WeekPlan[], date: IsoDate): WeekPlan | undefined {
  return weeks.find((w) => containsDate(w, date))
}

/** A stand-in for a week outside the block: the same dates, no planned sessions. */
export function emptyWeek(date: IsoDate): WeekPlan {
  const monday = mondayOf(date)
  return { id: `off-${monday}`, blockId: '', weekNo: 0, startDate: monday, type: 'normal' }
}

export function clampDate(date: IsoDate, range: DateRange): IsoDate {
  return date < range.start ? range.start : date > range.end ? range.end : date
}

export function periodStart(view: CalendarView, date: IsoDate): IsoDate {
  if (view === 'week') return mondayOf(date)
  if (view === 'month') return firstOfMonth(monthOf(date))
  return date
}

export function periodEnd(view: CalendarView, date: IsoDate): IsoDate {
  if (view === 'week') return addDays(mondayOf(date), 6)
  if (view === 'month') return lastOfMonth(monthOf(date))
  return date
}

/** The anchor date one period earlier (-1) or later (+1). */
export function stepPeriod(view: CalendarView, date: IsoDate, delta: number): IsoDate {
  if (view === 'week') return addDays(mondayOf(date), 7 * delta)
  if (view === 'month') return firstOfMonth(addMonths(monthOf(date), delta))
  return addDays(date, delta)
}

/** Whether the period one step away still overlaps the block. */
export function canStep(view: CalendarView, date: IsoDate, delta: number, range: DateRange): boolean {
  const next = stepPeriod(view, date, delta)
  return periodEnd(view, next) >= range.start && periodStart(view, next) <= range.end
}

/** Switching views keeps today if it's in the period on show, otherwise the period's first day (inside the block). */
export function switchView(from: CalendarView, date: IsoDate, today: IsoDate, range?: DateRange): IsoDate {
  const start = periodStart(from, date)
  const anchor = today >= start && today <= periodEnd(from, date) ? today : start
  return range ? clampDate(anchor, range) : anchor
}

/** Monday-start rows of seven dates covering the month, spilling into the months either side. */
export function monthGrid(month: IsoMonth): IsoDate[][] {
  const last = lastOfMonth(month)
  const rows: IsoDate[][] = []
  for (let monday = mondayOf(firstOfMonth(month)); monday <= last; monday = addDays(monday, 7)) {
    rows.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)))
  }
  return rows
}

/** Where a date sits against the plan: in a week, before the first, after the last, or between blocks. */
export type WeekPosition = 'before' | 'within' | 'gap' | 'after'

export interface ResolvedWeek {
  week: WeekPlan
  /** Where `date` sits relative to the whole block. */
  position: WeekPosition
}

function sortWeeks(weeks: WeekPlan[]): WeekPlan[] {
  return [...weeks].sort((a, b) => a.startDate.localeCompare(b.startDate))
}

/** The week containing `date`; before the plan → first week, after → last week, between blocks → the week before the gap. */
export function resolveWeek(weeks: WeekPlan[], date: IsoDate): ResolvedWeek | undefined {
  const sorted = sortWeeks(weeks)
  if (sorted.length === 0) return undefined
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  if (date < first.startDate) return { week: first, position: 'before' }
  if (date > weekEnd(last)) return { week: last, position: 'after' }
  const week = sorted.find((w) => date >= w.startDate && date <= weekEnd(w))
  if (week) return { week, position: 'within' }
  return { week: [...sorted].reverse().find((w) => w.startDate < date)!, position: 'gap' }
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

const TYPE_LABEL = { normal: 'Training', deload: 'Deload', test: 'Test Week' } as const

/** "Week 3 of 8 · Training", where 8 is the block's last week number (DASH-12). */
export function weekMeta(week: WeekPlan, lastWeekNo?: number): string {
  return `Week ${week.weekNo}${lastWeekNo === undefined ? '' : ` of ${lastWeekNo}`} · ${TYPE_LABEL[week.type]}`
}

/** "Week 3/8 · Training" */
export function weekLabel(week: WeekPlan, lastWeekNo?: number): string {
  return `Week ${week.weekNo}${lastWeekNo === undefined ? '' : `/${lastWeekNo}`} · ${TYPE_LABEL[week.type]}`
}

/** "Retest in 5 weeks" / "Test Week in 3 days" / "Baseline tests now": named by the week's note. */
export function countdownLabel(countdown: TestCountdown): string {
  const name = countdown.week.notes?.trim() || 'Test Week'
  const d = countdown.daysUntil
  if (d === 0) return `${name} now`
  if (d < 14) return `${name} in ${d} day${d === 1 ? '' : 's'}`
  return `${name} in ${Math.round(d / 7)} weeks`
}
