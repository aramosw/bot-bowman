import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import type { Exercise, SessionTemplate } from '../db/types'
import { blockAt } from '../lib/blocks'
import { containsDate, nextTestWeek, resolveWeek, weekAt, weekEnd } from '../lib/calendar'
import { appToday } from '../lib/clock'
import { loggedByPlanned } from '../lib/status'
import type { IsoDate } from '../lib/dates'

/** Reads the plan for the week containing `anchor` (today when not given), from whichever block holds it. */
export function useDashboard(anchor?: IsoDate) {
  const today = appToday()
  const weeks = useLiveQuery(() => db.weekPlans.orderBy('startDate').toArray(), [])
  const templateList = useLiveQuery(() => db.sessionTemplates.toArray(), [])
  const blocks = useLiveQuery(() => db.blocks.orderBy('startDate').toArray(), [])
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

  // The block of the week on show; outside any week, the block holding the date (none in a gap).
  const block = week ? blocks?.find((b) => b.id === week.blockId) : blockAt(blocks ?? [], anchor ?? today)

  // Loading only until the first read: a new week's rows arrive a moment later, and the calendar keeps
  // its header (and the view switch's slide) rather than flashing "Loading…".
  const waiting =
    !weeks || !blocks || !templateList || !sessions || !templateExercises || !templateSwimSets || !templateTests || !exerciseList || !loggedList || !testList
  const [loaded, setLoaded] = useState(false)
  if (!waiting && !loaded) setLoaded(true)

  return {
    loading: waiting && !loaded,
    today,
    block,
    blocks: blocks ?? [],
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
  }
}
