// Offline-first sync between Dexie and Supabase (DATA-1).
//  * Every local write is queued in the outbox (see db/repo.ts).
//  * Pull: rows the server changed since the last pull, merged last-write-wins (merge.ts).
//  * Push: the outbox, as upserts keyed by (user, id): retries and reconnects can't duplicate rows.
//  * First sync on a device queues every local row once, so the server gets the seeded plan too;
//    seeded rows have the same ids on every device, so they merge instead of duplicating.
//  * When the app learns new columns for a table, the table is pulled again from the start once:
//    rows pulled by an older version lost those columns, and the cursor had moved past them.
import { db, type OutboxEntry } from '../db/db'
import { SYNCED_TABLES, table, type SyncedTable } from '../db/repo'
import { decide } from './merge'
import { COLUMNS, fromRemote, REMOTE_TABLE, toRemote, tombstone, type RemoteRow } from './mapping'
import type { PulledRow, Remote } from './remote'

const PAGE = 500
/** Re-read this much before the cursor, in case a slower write committed out of order. */
const OVERLAP_MS = 2 * 60 * 1000

const cursorKey = (userId: string, name: SyncedTable) => `sync.cursor.${userId}.${name}`
/** The columns a table was last pulled with; `sync.` so it's cleared with the account (deviceOwner.ts). */
const columnsKey = (userId: string, name: SyncedTable) => `sync.columns.${userId}.${name}`
export const columnsSignature = (name: SyncedTable) => Object.keys(COLUMNS[name]).sort().join(',')
const bootstrapKey = (userId: string) => `sync.bootstrapped.${userId}`

export interface SyncReport {
  pulled: number
  pushed: number
}

export async function syncOnce(remote: Remote, userId: string): Promise<SyncReport> {
  await bootstrap(userId)
  const pulled = await pull(remote, userId)
  const pushed = await push(remote, userId)
  return { pulled, pushed }
}

/** Queues every local row once per user and device. */
export async function bootstrap(userId: string): Promise<void> {
  await db.transaction('rw', [db.meta, db.outbox, ...SYNCED_TABLES.map((n) => db[n])], async () => {
    if (await db.meta.get(bootstrapKey(userId))) return
    for (const name of SYNCED_TABLES) {
      const rows = await table(name).toArray()
      const pending = new Map((await db.outbox.where('table').equals(name).toArray()).map((e) => [e.id, e]))
      const entries: OutboxEntry[] = rows
        .filter((r) => !pending.has(r.id))
        .map((r) => ({ key: `${name}:${r.id}`, table: name, id: r.id, at: r.updatedAt ?? 0, deleted: false }))
      await db.outbox.bulkPut(entries)
    }
    await db.meta.put({ key: bootstrapKey(userId), value: new Date().toISOString() })
  })
}

export async function pull(remote: Remote, userId: string): Promise<number> {
  let total = 0
  for (const name of SYNCED_TABLES) {
    const signature = columnsSignature(name)
    const refresh = (await db.meta.get(columnsKey(userId, name)))?.value !== signature
    const stored = refresh ? undefined : (await db.meta.get(cursorKey(userId, name)))?.value
    let after = stored ? new Date(Date.parse(stored) - OVERLAP_MS).toISOString() : undefined
    for (;;) {
      const page = await remote.pullSince(REMOTE_TABLE[name], after, PAGE)
      if (page.length === 0) break
      await apply(name, page, refresh)
      total += page.length
      after = page[page.length - 1].server_updated_at
      await db.meta.put({ key: cursorKey(userId, name), value: after })
      if (page.length < PAGE) break
    }
    if (refresh) await db.meta.put({ key: columnsKey(userId, name), value: signature })
  }
  return total
}

async function apply(name: SyncedTable, page: PulledRow[], refresh: boolean): Promise<void> {
  await db.transaction('rw', [db[name], db.outbox], async () => {
    const ids = page.map((r) => r.id)
    const locals = await table(name).bulkGet(ids)
    const pendings = await db.outbox.bulkGet(ids.map((id) => `${name}:${id}`))
    for (let i = 0; i < page.length; i++) {
      const rec = page[i]
      const local = locals[i]
      const pending = pendings[i]
      const { action, clearPending } = decide({
        localExists: !!local,
        localUpdatedAt: local?.updatedAt,
        pendingAt: pending?.at,
        remoteUpdatedAt: Number(rec.updated_at),
        remoteDeleted: rec.deleted,
        refresh,
      })
      if (action === 'put') await table(name).put(fromRemote(name, rec))
      if (action === 'delete') await table(name).delete(rec.id)
      if (clearPending && pending) await db.outbox.delete(pending.key)
    }
  })
}

export async function push(remote: Remote, userId: string): Promise<number> {
  const entries = await db.outbox.toArray()
  if (entries.length === 0) return 0

  for (const name of SYNCED_TABLES) {
    const mine = entries.filter((e) => e.table === name)
    if (mine.length === 0) continue
    const rows = await table(name).bulkGet(mine.map((e) => e.id))
    const live: RemoteRow[] = []
    const dead: RemoteRow[] = []
    mine.forEach((entry, i) => {
      const row = rows[i]
      if (entry.deleted || !row) dead.push(tombstone(entry.id, entry.at, userId))
      else live.push(toRemote(name, row, userId))
    })
    for (let i = 0; i < live.length; i += PAGE) await remote.upsert(REMOTE_TABLE[name], live.slice(i, i + PAGE))
    for (let i = 0; i < dead.length; i += PAGE) await remote.upsert(REMOTE_TABLE[name], dead.slice(i, i + PAGE))
  }

  // Clear only entries that haven't changed while pushing.
  await db.transaction('rw', db.outbox, async () => {
    const now = await db.outbox.bulkGet(entries.map((e) => e.key))
    const done = entries.filter((e, i) => now[i] && now[i]!.at === e.at && now[i]!.deleted === e.deleted)
    await db.outbox.bulkDelete(done.map((e) => e.key))
  })
  return entries.length
}
