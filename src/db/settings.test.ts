import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { resolveThresholds } from '../lib/fatigueThresholds'
import { db } from './db'
import { DEFAULT_METRICS } from '../lib/metricCatalogue'
import { resetThresholds, resolveTestMetrics, setTestMetrics, setThreshold, SETTINGS_ID } from './settings'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const stored = async () => (await db.settings.get(SETTINGS_ID))?.thresholds

describe('settings', () => {
  it('stores only changed thresholds, queued for sync', async () => {
    await setThreshold('jumpDropPct', 7)
    await setThreshold('loadSpikePct', 30)
    expect(await stored()).toEqual({ jumpDropPct: 7, loadSpikePct: 30 })
    expect(resolveThresholds(await stored()).jumpDropPct).toBe(7)
    expect(await db.outbox.get('settings:settings')).toBeDefined()
  })

  it('goes back to the default when cleared or reset', async () => {
    await setThreshold('jumpDropPct', 7)
    await setThreshold('loadSpikePct', 30)
    await setThreshold('jumpDropPct', undefined)
    expect(await stored()).toEqual({ loadSpikePct: 30 })
    await resetThresholds()
    expect(await stored()).toEqual({})
  })

  it('keeps the default test metrics until the list is changed, then keeps the thresholds too', async () => {
    expect(resolveTestMetrics(await db.settings.get(SETTINGS_ID))).toEqual(DEFAULT_METRICS)
    await setThreshold('jumpDropPct', 7)
    const mine = [{ id: 'aerobicIndex-free', kind: 'aerobicIndex' as const, stroke: 'free' }]
    await setTestMetrics(mine)
    const row = await db.settings.get(SETTINGS_ID)
    expect(resolveTestMetrics(row)).toEqual(mine)
    expect(row?.thresholds).toEqual({ jumpDropPct: 7 })
    await setTestMetrics([])
    expect(resolveTestMetrics(await db.settings.get(SETTINGS_ID))).toEqual([])
  })
})
