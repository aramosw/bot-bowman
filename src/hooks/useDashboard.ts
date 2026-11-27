import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import type { Exercise, Session, SessionTemplate } from '../db/types'
import { nextTestWeek, resolveWeek, weekEnd } from '../lib/calendar'
import { today as todayIso } from '../lib/dates'

/** `?date=YYYY-MM-DD` previews the dashboard as if it were that day. */
function dateOverride(): string | undefined {
  const value = new URLSearchParams(window.location.search).get('date')
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined
}

/** Reads the seeded plan and tracks which week the dashboard is showing. */
export function useDashboard() {
  const today = dateOverride() ?? todayIso()
  const weeks = useLiveQuery(() => db.weekPlans.orderBy('startDate').toArray(), [])
  const templateList = useLiveQuery(() => db.sessionTemplates.toArray(), [])
  const block = useLiveQuery(() => db.blocks.orderBy('startDate').first(), [])
  const templateExercises = useLiveQuery(() => db.templateExercises.toArray(), [])
  const exerciseList = useLiveQuery(() => db.exercises.toArray(), [])

  // null = follow the week containing today.
  const [selectedWeekNo, setSelectedWeekNo] = useState<number | null>(null)

  const current = weeks ? resolveWeek(weeks, today) : undefined
  const week =
    weeks?.find((w) => w.weekNo === selectedWeekNo) ?? current?.week

  const sessions = useLiveQuery(
    () => (week ? db.plannedSessions.where('weekPlanId').equals(week.id).sortBy('date') : []),
    [week?.id],
  )

  const loggedList = useLiveQuery(
    () => (week ? db.sessions.where('date').between(week.startDate, weekEnd(week), true, true).toArray() : []),
    [week?.id],
  )
  /** Logged sessions keyed by planned session id. */
  const logged = useMemo(() => {
    const map: Record<string, Session> = {}
    for (const s of loggedList ?? []) if (s.plannedSessionId) map[s.plannedSessionId] = s
    return map
  }, [loggedList])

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

  function go(delta: number) {
    if (!week) return
    const target = Math.min(maxWeek, Math.max(minWeek, week.weekNo + delta))
    setSelectedWeekNo(target === current?.week.weekNo ? null : target)
  }

  return {
    loading: !weeks || !templateList || !sessions || !templateExercises || !exerciseList || !loggedList,
    today,
    block,
    week,
    weeks: weeks ?? [],
    sessions: sessions ?? [],
    templates,
    templateExercises: templateExercises ?? [],
    exercises,
    logged,
    position: current?.position,
    isCurrentWeek: !!week && week.id === current?.week.id,
    countdown: weeks ? nextTestWeek(weeks, today) : undefined,
    canPrev: !!week && week.weekNo > minWeek,
    canNext: !!week && week.weekNo < maxWeek,
    prev: () => go(-1),
    next: () => go(1),
    goToCurrent: () => setSelectedWeekNo(null),
  }
}
