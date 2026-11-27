import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { buildRecords, groupSessions, parseLog } from '../lib/importLog'
import { db } from './db'
import { writeImport } from './importLog'
import { buildSeed } from './seed'

const templates = buildSeed().sessionTemplates
const ids: Record<string, string> = { 'seated row': 'ex-row', 'pull up': 'ex-pullup' }

function records(text: string) {
  return buildRecords(groupSessions(parseLog(text).rows, templates), (n) => ids[n])
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('writeImport', () => {
  it('replaces a previous import of the same sessions instead of duplicating', async () => {
    const full = '25/11/2026,Upper A,Seated row,1,59,8\n25/11/2026,Upper A,Seated row,2,59,8\n25/11/2026,Upper A,Pull-up,1,BW,10'
    await writeImport(records(full), [{ id: 'ex-row', name: 'Seated row', unit: 'kg' }])
    await writeImport(records(full), [])
    expect(await db.sessions.count()).toBe(1)
    expect(await db.exerciseLogs.count()).toBe(2)
    expect(await db.setLogs.count()).toBe(3)
    expect(await db.exercises.count()).toBe(1)

    await writeImport(records('25/11/2026,Upper A,Seated row,1,62,8'), [])
    expect(await db.exerciseLogs.count()).toBe(1)
    expect((await db.setLogs.toArray()).map((s) => s.weight)).toEqual([62])
  })
})
