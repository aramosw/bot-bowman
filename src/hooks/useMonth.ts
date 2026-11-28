import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../db/db'
import type { PlannedSession, WeekPlan } from '../db/types'
import { monthGrid } from '../lib/calendar'
import type { IsoMonth } from '../lib/dates'
import { loggedByPlanned } from '../lib/status'

/** Planned sessions and their logged state for the rows of a month grid; nothing when `month` is undefined. */
export function useMonth(month: IsoMonth | undefined, weeks: WeekPlan[]) {
  const rows = useMemo(() => (month ? monthGrid(month) : []), [month])
  const start = rows[0]?.[0]
  const end = rows[rows.length - 1]?.[6]
  const weekIds = weeks.filter((w) => start && w.startDate >= start && w.startDate <= end).map((w) => w.id)

  const sessions = useLiveQuery(
    () => (start ? db.plannedSessions.where('date').between(start, end, true, true).toArray() : []),
    [start, end],
  )
  const loggedList = useLiveQuery(
    () => (start ? db.sessions.where('date').between(start, end, true, true).toArray() : []),
    [start, end],
  )
  const tests = useLiveQuery(
    () => (weekIds.length ? db.testSessions.where('weekPlanId').anyOf(weekIds).toArray() : []),
    [weekIds.join('|')],
  )

  const logged = useMemo(() => loggedByPlanned(loggedList ?? [], tests ?? []), [loggedList, tests])
  const byDate = useMemo(() => {
    const map: Record<string, PlannedSession[]> = {}
    for (const s of sessions ?? []) (map[s.date] ??= []).push(s)
    for (const list of Object.values(map)) list.sort((a, b) => a.slot.localeCompare(b.slot))
    return map
  }, [sessions])

  if (!month || !sessions || !loggedList || !tests) return undefined
  return { rows, byDate, logged }
}
