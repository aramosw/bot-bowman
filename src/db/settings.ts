// App settings (S9): one synced row, id `settings`. Fatigue thresholds store only changed values (FAT-3).
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { resolveThresholds, type FatigueThresholds, type ThresholdKey } from '../lib/fatigueThresholds'
import { DEFAULT_METRICS, type MetricDef } from '../lib/metricCatalogue'
import { DEFAULT_NIGGLE_ADVICE, DEFAULT_STROKE_COUNT_STROKES } from '../lib/niggleAdvice'
import { db } from './db'
import { save, transact } from './repo'
import type { NiggleAdvice, Settings } from './types'

export const SETTINGS_ID = 'settings'

/** Sets one threshold; `undefined` goes back to the default. Merged inside the transaction. */
export async function setThreshold(key: ThresholdKey, value: number | undefined): Promise<void> {
  await transact(['settings'], async () => {
    const current = await db.settings.get(SETTINGS_ID)
    const thresholds = { ...current?.thresholds }
    if (value === undefined || !Number.isFinite(value) || value < 0) delete thresholds[key]
    else thresholds[key] = value
    await save('settings', { ...current, id: SETTINGS_ID, thresholds })
  })
}

export async function resetThresholds(): Promise<void> {
  await transact(['settings'], async () => {
    const current = await db.settings.get(SETTINGS_ID)
    await save('settings', { ...current, id: SETTINGS_ID, thresholds: {} })
  })
}

/** The thresholds in force (defaults merged in); undefined while loading. */
export function useThresholds(): { thresholds: FatigueThresholds; stored: Record<string, number> } | undefined {
  const row = useLiveQuery(async () => (await db.settings.get(SETTINGS_ID)) ?? null, [])
  return useMemo(() => {
    if (row === undefined) return undefined
    const stored = row?.thresholds ?? {}
    return { thresholds: resolveThresholds(stored), stored }
  }, [row])
}

/** Merges `changes` into the settings row inside one transaction. */
export async function updateSettings(changes: Partial<Omit<Settings, 'id' | 'updatedAt'>>): Promise<void> {
  await transact(['settings'], async () => {
    const current = await db.settings.get(SETTINGS_ID)
    await save('settings', { ...current, ...changes, id: SETTINGS_ID })
  })
}

/** Niggle advice per area; `undefined` goes back to the defaults. Blank rows are dropped. */
export async function setNiggleAdvice(advice: NiggleAdvice[] | undefined): Promise<void> {
  const kept = advice?.filter((a) => a.area.trim() && a.advice.trim()).map((a) => ({ area: a.area.trim(), advice: a.advice.trim() }))
  await updateSettings({ niggleAdvice: kept })
}

export async function setStrokeCountStrokes(strokes: string[] | undefined): Promise<void> {
  await updateSettings({ strokeCountStrokes: strokes })
}

export interface FatigueSettings {
  niggleAdvice: NiggleAdvice[]
  strokeCountStrokes: string[]
  /** True when the user changed them from the defaults. */
  customAdvice: boolean
  customStrokes: boolean
}

export function resolveFatigueSettings(row?: Settings | null): FatigueSettings {
  return {
    niggleAdvice: row?.niggleAdvice ?? DEFAULT_NIGGLE_ADVICE,
    strokeCountStrokes: row?.strokeCountStrokes ?? DEFAULT_STROKE_COUNT_STROKES,
    customAdvice: row?.niggleAdvice !== undefined,
    customStrokes: row?.strokeCountStrokes !== undefined,
  }
}

/** Niggle advice and stroke-count strokes in force; undefined while loading. */
export function useFatigueSettings(): FatigueSettings | undefined {
  const row = useLiveQuery(async () => (await db.settings.get(SETTINGS_ID)) ?? null, [])
  return useMemo(() => (row === undefined ? undefined : resolveFatigueSettings(row)), [row])
}

/** The chosen test metrics (TEST-6); the defaults until the user changes the list. */
export function resolveTestMetrics(row?: Settings | null): MetricDef[] {
  return row?.testMetrics ?? DEFAULT_METRICS
}

/** The chosen test metrics; undefined while loading. */
export function useTestMetricDefs(): MetricDef[] | undefined {
  const row = useLiveQuery(async () => (await db.settings.get(SETTINGS_ID)) ?? null, [])
  return useMemo(() => (row === undefined ? undefined : resolveTestMetrics(row)), [row])
}

export async function setTestMetrics(defs: MetricDef[]): Promise<void> {
  await updateSettings({ testMetrics: defs })
}
