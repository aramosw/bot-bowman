import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../db/db'
import { useFatigueSettings, useTestMetricDefs, useThresholds } from '../db/settings'
import type { Block, WeekPlan } from '../db/types'
import {
  adherence,
  fatigueTimeline,
  gymTrends,
  swimTrends,
  testHistory,
  type LiftTrend,
  type SwimTrends,
  type TestHistory,
  type Timeline,
  type WeekAdherence,
} from '../lib/analytics'
import { blockAt, sortBlocks, weeksOf } from '../lib/blocks'
import type { IsoDate } from '../lib/dates'
import { fatigueEngine } from '../lib/fatigue'

export interface AnalyticsView {
  blocks: Block[]
  /** The block on show; undefined when there are no blocks. */
  block?: Block
  weeks: WeekPlan[]
  /** The block's test weeks so far, after the last test week before it (the baseline). */
  tests: TestHistory
  lifts: LiftTrend[]
  noMainLifts: boolean
  swim: SwimTrends
  /** Days of the block up to today; undefined before the block starts. */
  timeline?: Timeline
  adherence: WeekAdherence[]
}

/** The block to show: the one asked for, else the one holding today, else the latest that has started. */
function pickBlock(blocks: Block[], blockId: string | undefined, today: IsoDate): Block | undefined {
  return (
    blocks.find((b) => b.id === blockId) ??
    blockAt(blocks, today) ??
    [...blocks].reverse().find((b) => b.startDate <= today) ??
    blocks[0]
  )
}

/** Everything the Analytics screen draws for one block (S7). One athlete's data is small, so whole tables are read. */
export function useAnalytics(blockId: string | undefined, today: IsoDate): AnalyticsView | undefined {
  const t = useThresholds()
  const fs = useFatigueSettings()
  const metricDefs = useTestMetricDefs()
  const rows = useLiveQuery(async () => {
    const [
      blocks,
      weekPlans,
      plannedSessions,
      templateTests,
      testSessions,
      testResults,
      sessions,
      setLogs,
      exercises,
      swimSetLogs,
      swimReps,
      templateSwimSets,
      readiness,
      niggles,
    ] = await Promise.all([
      db.blocks.toArray(),
      db.weekPlans.toArray(),
      db.plannedSessions.toArray(),
      db.templateTests.toArray(),
      db.testSessions.toArray(),
      db.testResults.toArray(),
      db.sessions.toArray(),
      db.setLogs.toArray(),
      db.exercises.toArray(),
      db.swimSetLogs.toArray(),
      db.swimReps.toArray(),
      db.templateSwimSets.toArray(),
      db.readiness.toArray(),
      db.niggles.toArray(),
    ])
    return {
      blocks,
      weekPlans,
      plannedSessions,
      templateTests,
      testSessions,
      testResults,
      sessions,
      setLogs,
      exercises,
      swimSetLogs,
      swimReps,
      templateSwimSets,
      readiness,
      niggles,
    }
  }, [])

  return useMemo(() => {
    if (!rows || !t || !fs || !metricDefs) return undefined
    const blocks = sortBlocks(rows.blocks)
    const block = pickBlock(blocks, blockId, today)
    const weeks = block ? weeksOf(rows.weekPlans, block.id) : []
    const from = block?.startDate ?? today
    const to = block && block.endDate < today ? block.endDate : today

    const started = (w: WeekPlan) => w.type === 'test' && w.startDate <= today
    const baseline = rows.weekPlans
      .filter((w) => w.type === 'test' && w.startDate < from)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .at(-1)
    const testWeeks = [...(baseline ? [baseline] : []), ...weeks.filter(started)]
    const swim = swimTrends(rows.sessions, rows.swimSetLogs, rows.swimReps, rows.templateSwimSets, from, to)
    const engine = fatigueEngine(rows, t.thresholds, { strokeCountStrokes: fs.strokeCountStrokes })

    return {
      blocks,
      block,
      weeks,
      tests: testHistory(testWeeks, rows.plannedSessions, rows.testSessions, rows.testResults, rows.templateTests, metricDefs),
      lifts: gymTrends(rows.sessions, rows.setLogs, rows.exercises, from, to),
      noMainLifts: !rows.exercises.some((e) => e.mainLift),
      swim,
      timeline: block && from <= to ? fatigueTimeline(weeks, from, to, { ...rows, engine, speedBests: swim.speedBests }) : undefined,
      adherence: adherence(weeks, rows.plannedSessions, today),
    }
  }, [rows, t, fs, metricDefs, blockId, today])
}
