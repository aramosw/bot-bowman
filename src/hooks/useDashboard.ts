import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../db/db'
import type { Exercise, SessionTemplate } from '../db/types'
import { containsDate, nextTestWeek, resolveWeek, weekAt, weekEnd } from '../lib/calendar'
import { appToday } from '../lib/clock'
import { loggedByPlanned } from '../lib/status'
import { addDays, type IsoDate } from '../lib/dates'
import { href } from '../routes'

/** Reads the seeded plan for the week containing `anchor` (today when not given). */
export function useDashboard(anchor?: IsoDate) {
  const today = appToday()
  const weeks = useLiveQuery(() => db.weekPlans.orderBy('startDate').toArray(), [])
  const templateList = useLiveQuery(() => db.sessionTemplates.toArray(), [])
  const block = useLiveQuery(() => db.blocks.orderBy('startDate').first(), [])
  const templateExercises = useLiveQuery(() => db.templateExercises.toArray(), [])
  const templateSwimSets = useLiveQuery(() => db.templateSwimSets.toArray(), [])
  const templateTests = useLiveQuery(() => db.templateTests.toArray(), [])
  const exerciseList = useLiveQuery(() => db.exercises.toArray(), [])

  const current = weeks ? resolveWeek(weeks, today) : undefined
  // Only the plan week that holds the date: outside the block there is none, and the calendar shows an empty week.
  const week = weeks ? weekAt(weeks, anchor ?? today) : undefined

  const sessions = useLiveQuery(
    () => (week ? db.plannedSessions.where('weekPlanId').equals(week.id).sortBy('date') : []),
    [week?.id],
  )

  const loggedList = useLiveQuery(
    () => (week ? db.sessions.where('date').between(week.startDate, weekEnd(week), true, true).toArray() : []),
    [week?.id],
  )
  const testList = useLiveQuery(
    () => (week ? db.testSessions.where('weekPlanId').equals(week.id).toArray() : []),
    [week?.id],
  )
  /** Logged sessions and test results, keyed by planned session id. */
  const logged = useMemo(() => loggedByPlanned(loggedList ?? [], testList ?? []), [loggedList, testList])

  const templates = useMemo(() => {
    const map: Record<string, SessionTemplate> = {}
    for (const t of templateList ?? []) map[t.id] = t
    return map
  }, [templateList])

  const exercises = useMemo(() => {
    const map: Record<string, Exercise> = {}
    for (const e of exerciseList ?? []) map[e.id] = e
    return map
  }, [exerciseList])

  const weekNos = weeks?.map((w) => w.weekNo) ?? []
  const minWeek = Math.min(...weekNos)
  const maxWeek = Math.max(...weekNos)

  /** The week `delta` weeks away, if the block has one. */
  function weekHref(delta: number): string | undefined {
    if (!week) return undefined
    const target = week.weekNo + delta
    if (target < minWeek || target > maxWeek) return undefined
    return href({ name: 'calendar', view: 'week', date: addDays(week.startDate, 7 * delta) })
  }

  return {
    loading:
      !weeks || !templateList || !sessions || !templateExercises || !templateSwimSets || !templateTests || !exerciseList || !loggedList || !testList,
    today,
    block,
    week,
    weeks: weeks ?? [],
    sessions: sessions ?? [],
    templates,
    templateExercises: templateExercises ?? [],
    templateSwimSets: templateSwimSets ?? [],
    templateTests: templateTests ?? [],
    exercises,
    logged,
    position: current?.position,
    isCurrentWeek: !!week && containsDate(week, today),
    countdown: weeks ? nextTestWeek(weeks, today) : undefined,
    canPrev: !!week && week.weekNo > minWeek,
    canNext: !!week && week.weekNo < maxWeek,
    prevHref: weekHref(-1),
    nextHref: weekHref(1),
  }
}
