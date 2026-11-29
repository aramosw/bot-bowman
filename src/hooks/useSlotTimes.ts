import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback } from 'react'
import { db } from '../db/db'
import type { Slot } from '../db/types'
import { blockAt, slotLabel, slotTime } from '../lib/blocks'
import type { IsoDate } from '../lib/dates'

/** The AM / PM times of the block holding a date (PLAN-4): "AM · 08:00", or just "AM" outside a block or without times. */
export function useSlotTimes() {
  const blocks = useLiveQuery(() => db.blocks.toArray(), [])
  const label = useCallback((date: IsoDate, slot: Slot) => slotLabel(blockAt(blocks ?? [], date)?.slotTimes, slot), [blocks])
  const time = useCallback((date: IsoDate, slot: Slot) => slotTime(blockAt(blocks ?? [], date)?.slotTimes, slot), [blocks])
  return { label, time }
}
