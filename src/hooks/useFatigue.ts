import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../db/db'
import { useFatigueSettings, useThresholds, type FatigueSettings } from '../db/settings'
import type { Niggle } from '../db/types'
import type { IsoDate } from '../lib/dates'
import { fatigueEngine, isOpenNiggle, type DayFatigue } from '../lib/fatigue'
import type { FatigueThresholds } from '../lib/fatigueThresholds'

export interface FatigueView {
  /** Status for each of `days` up to today (later days are left out). */
  days: DayFatigue[]
  today?: DayFatigue
  openNiggles: Niggle[]
  thresholds: FatigueThresholds
  /** Niggle advice and stroke-count strokes from settings. */
  settings: FatigueSettings
  /** Nothing marked yet, so these signals can't fire. */
  noJumps: boolean
  noMainLifts: boolean
}

/** Fatigue status for the days on show (FAT-1/2). One athlete's data is small, so whole tables are read. */
export function useFatigue(days: IsoDate[], today: IsoDate): FatigueView | undefined {
  const t = useThresholds()
  const fs = useFatigueSettings()
  const rows = useLiveQuery(async () => {
    const [sessions, setLogs, exercises, swimSetLogs, swimReps, templateSwimSets, readiness, niggles, testSessions] = await Promise.all([
      db.sessions.toArray(),
      db.setLogs.toArray(),
      db.exercises.toArray(),
      db.swimSetLogs.toArray(),
      db.swimReps.toArray(),
      db.templateSwimSets.toArray(),
      db.readiness.toArray(),
      db.niggles.toArray(),
      db.testSessions.toArray(),
    ])
    return { sessions, setLogs, exercises, swimSetLogs, swimReps, templateSwimSets, readiness, niggles, testSessions }
  }, [])

  const key = days.join('|')
  return useMemo(() => {
    if (!rows || !t || !fs) return undefined
    const engine = fatigueEngine(rows, t.thresholds, { strokeCountStrokes: fs.strokeCountStrokes })
    const shown = days.filter((d) => d <= today).map((d) => engine.statusOn(d))
    return {
      days: shown,
      today: days.includes(today) ? engine.statusOn(today) : undefined,
      openNiggles: rows.niggles.filter((n) => isOpenNiggle(n, today)).sort((a, b) => a.startDate.localeCompare(b.startDate)),
      thresholds: t.thresholds,
      settings: fs,
      noJumps: !rows.exercises.some((e) => e.fatigueMarker),
      noMainLifts: !rows.exercises.some((e) => e.mainLift),
    }
  }, [rows, t, fs, key, today]) // eslint-disable-line react-hooks/exhaustive-deps -- `days` is keyed by its contents
}
