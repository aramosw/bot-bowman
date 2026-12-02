// Weekly load (DASH-5): sRPE summed by day and kind from logged sessions (incl. unplanned and imported)
// and test sessions.
import type { Session, TestSession } from '../db/types'
import { addDays, daysBetween, type IsoDate } from './dates'

export interface LoadTotals {
  gym: number
  swim: number
  /** All sessions with an sRPE, whatever the kind. */
  total: number
}

export interface DayLoad extends LoadTotals {
  date: IsoDate
}

export interface WeeklyLoad {
  days: DayLoad[]
  /** This week up to `until` (the whole week if `until` is after it). */
  thisWeek: LoadTotals
  /** The whole of the week before. */
  lastWeek: LoadTotals
  /** The week before, up to the same weekday as `until`. */
  lastWeekToDate: LoadTotals
  /** Sessions counted this week. */
  sessionCount: number
}

/** What the load needs from a session: its day, kind and sRPE. */
export type LoadEntry = Pick<Session, 'date' | 'kind' | 'srpe'>

/** A test session's sRPE, counted towards swim or gym. */
export function testLoad(tests: TestSession[]): LoadEntry[] {
  return tests.flatMap((t) => (t.srpe ? [{ date: t.date, kind: t.loadKind ?? 'gym', srpe: t.srpe }] : []))
}

const zero = (): LoadTotals => ({ gym: 0, swim: 0, total: 0 })

function add(t: LoadTotals, s: LoadEntry) {
  if (!s.srpe) return
  if (s.kind === 'gym') t.gym += s.srpe
  if (s.kind === 'swim') t.swim += s.srpe
  t.total += s.srpe
}

function sum(sessions: LoadEntry[], from: IsoDate, to: IsoDate): LoadTotals {
  const t = zero()
  for (const s of sessions) if (s.date >= from && s.date <= to) add(t, s)
  return t
}

export function weeklyLoad(sessions: LoadEntry[], weekStart: IsoDate, until: IsoDate): WeeklyLoad {
  const weekEnd = addDays(weekStart, 6)
  const last = until < weekEnd ? until : weekEnd
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i)
    return { date, ...sum(sessions, date, date) }
  })
  const offset = daysBetween(weekStart, last)
  return {
    days,
    thisWeek: sum(sessions, weekStart, last),
    lastWeek: sum(sessions, addDays(weekStart, -7), addDays(weekStart, -1)),
    lastWeekToDate: sum(sessions, addDays(weekStart, -7), addDays(weekStart, offset - 7)),
    sessionCount: sessions.filter((s) => s.srpe && s.date >= weekStart && s.date <= last).length,
  }
}
