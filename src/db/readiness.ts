// Daily readiness check (RDY-1): one row per day, id `rdy-<date>`, so two devices can't duplicate it.
import type { IsoDate } from '../lib/dates'
import { db } from './db'
import { save, transact } from './repo'
import type { Readiness } from './types'

export const READINESS_ITEMS = [
  { key: 'sleep', label: 'Sleep', low: 'Poor', high: 'Great' },
  { key: 'soreness', label: 'Soreness', low: 'Very Sore', high: 'Fresh' },
  { key: 'stress', label: 'Stress', low: 'High', high: 'Low' },
  { key: 'motivation', label: 'Motivation', low: 'Low', high: 'High' },
] as const

export type ReadinessItem = (typeof READINESS_ITEMS)[number]['key']

export const readinessId = (date: IsoDate) => `rdy-${date}`

/** Merges one answer into the day's check. Unanswered items stay 0 until set. */
export async function saveReadiness(
  date: IsoDate,
  changes: Partial<Pick<Readiness, ReadinessItem | 'note'>>,
): Promise<void> {
  await transact(['readiness'], async () => {
    const id = readinessId(date)
    const existing = await db.readiness.get(id)
    const row: Readiness = {
      id,
      date,
      sleep: 0,
      soreness: 0,
      stress: 0,
      motivation: 0,
      ...existing,
      ...changes,
    }
    await save('readiness', row)
  })
}

/** All four items answered (1–5). */
export function isComplete(r?: Readiness): boolean {
  return !!r && READINESS_ITEMS.every((i) => r[i.key] >= 1)
}
