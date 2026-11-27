import { describe, expect, it } from 'vitest'
import type { SetLog } from '../db/types'
import { SYNCED_TABLES } from '../db/repo'
import { COLUMNS, fromRemote, REMOTE_TABLE, remoteColumn, toRemote } from './mapping'

const migrations = import.meta.glob<string>('../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const sql = Object.values(migrations).join('\n')

function sqlColumns(remoteTable: string): string[] {
  const m = sql.match(new RegExp(`create table public\\.${remoteTable} \\(([\\s\\S]*?)\\n\\);`))
  if (!m) return []
  const created = m[1]
    .split('\n')
    .map((l) => l.trim().split(/\s+/)[0])
    .filter(Boolean)
  // Columns added by later migrations (the sync columns added in a loop aren't app fields).
  const added = [...sql.matchAll(new RegExp(`alter table public\\.${remoteTable} add column (\\w+)`, 'g'))].map(
    (a) => a[1],
  )
  return [...created, ...added]
}

describe('mapping', () => {
  it.each(SYNCED_TABLES)('%s columns match the migration', (name) => {
    const expected = Object.keys(COLUMNS[name]).map(remoteColumn).sort()
    expect(sqlColumns(REMOTE_TABLE[name]).sort()).toEqual(expected)
  })

  it('converts names, nulls out missing fields and round-trips', () => {
    const set: SetLog = {
      id: 's-1-te-1-1', updatedAt: 1700, sessionId: 's-1', exerciseLogId: 's-1-te-1', exerciseId: 'ex-1',
      setNo: 1, weight: 80, reps: 5, carryForward: true, note: 'Go up', source: 'manual',
    }
    const remote = toRemote('setLogs', set, 'user-1')
    expect(remote).toMatchObject({
      user_id: 'user-1', id: 's-1-te-1-1', updated_at: 1700, deleted: false,
      exercise_log_id: 's-1-te-1', set_no: 1, carry_forward: true, rir: null, frames: null,
    })
    expect(fromRemote('setLogs', { ...remote, weight: '80', server_updated_at: 'x' })).toEqual(set)
  })

  it('stores order as position', () => {
    expect(remoteColumn('order')).toBe('position')
    expect(remoteColumn('restS')).toBe('rest_s')
  })
})
