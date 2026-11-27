import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db } from '../db/db'
import { seedIfEmpty } from '../db/seed'
import type { SessionTemplate } from '../db/types'
import { nextTestWeek, resolveWeek } from '../lib/calendar'
import { today as todayIso } from '../lib/dates'

/** `?date=YYYY-MM-DD` previews the dashboard as if it were that day. */
function dateOverride(): string | undefined {
  const value = new URLSearchParams(window.location.search).get('date')
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined
}

/** Loads the seeded plan and tracks which week the dashboard is showing. */
export function useDashboard() {
  const [seedError, setSeedError] = useState<string>()
  useEffect(() => {
    seedIfEmpty(db).catch((e: unknown) => setSeedError(String(e)))
  }, [])

  const today = dateOverride() ?? todayIso()
  const weeks = useLiveQuery(() => db.weekPlans.orderBy('startDate').toArray(), [])
  const templateList = useLiveQuery(() => db.sessionTemplates.toArray(), [])
  const block = useLiveQuery(() => db.blocks.orderBy('startDate').first(), [])

  // null = follow the week containing today.
  const [selectedWeekNo, setSelectedWeekNo] = useState<number | null>(null)

  const current = weeks ? resolveWeek(weeks, today) : undefined
  const week =
    weeks?.find((w) => w.weekNo === selectedWeekNo) ?? current?.week

  const sessions = useLiveQuery(
    () => (week ? db.plannedSessions.where('weekPlanId').equals(week.id).sortBy('date') : []),
    [week?.id],
  )

  const templates = useMemo(() => {
    const map: Record<string, SessionTemplate> = {}
    for (const t of templateList ?? []) map[t.id] = t
    return map
  }, [templateList])

  const weekNos = weeks?.map((w) => w.weekNo) ?? []
  const minWeek = Math.min(...weekNos)
  const maxWeek = Math.max(...weekNos)

  function go(delta: number) {
    if (!week) return
    const target = Math.min(maxWeek, Math.max(minWeek, week.weekNo + delta))
    setSelectedWeekNo(target === current?.week.weekNo ? null : target)
  }

  return {
    loading: !weeks || !templateList || !sessions,
    seedError,
    today,
    block,
    week,
    weeks: weeks ?? [],
    sessions: sessions ?? [],
    templates,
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
