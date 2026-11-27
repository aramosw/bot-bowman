// App settings (S9): one synced row, id `settings`. Fatigue thresholds store only changed values (FAT-3).
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { resolveThresholds, type FatigueThresholds, type ThresholdKey } from '../lib/fatigueThresholds'
import { db } from './db'
import { save, transact } from './repo'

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
