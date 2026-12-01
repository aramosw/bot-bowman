// The app was called Bot Bowman until 1 Dec 2026. A device that ran it then keeps its data in the
// `bot-bowman` IndexedDB database and `bot-bowman.*` storage keys; this moves them to the new names
// once, before anything opens the database, so nothing waiting to sync is lost.
import Dexie from 'dexie'
import { db, SetSplitDb } from './db'

export const LEGACY_DB_NAME = 'bot-bowman'
const LEGACY_KEYS: Record<string, string> = { 'bot-bowman.jumpFps': 'set-split.jumpFps' }
/** Gone: the guest choice (the app now needs an account) and the coach access cache, refetched. */
const DROPPED_PREFIXES = ['bb.']

export async function moveLegacyStorage(): Promise<void> {
  for (const [from, to] of Object.entries(LEGACY_KEYS)) {
    const value = localStorage.getItem(from)
    if (value !== null && localStorage.getItem(to) === null) localStorage.setItem(to, value)
    localStorage.removeItem(from)
  }
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i)
    if (key && DROPPED_PREFIXES.some((p) => key.startsWith(p))) localStorage.removeItem(key)
  }

  if (!(await Dexie.exists(LEGACY_DB_NAME))) return
  const old = new SetSplitDb(LEGACY_DB_NAME)
  await old.open()
  // The new database already holds data (copied before, or synced in): leave the old one alone.
  const used = (await Promise.all(db.tables.map((t) => t.count()))).some((n) => n > 0)
  if (!used) {
    // Read it all first: awaiting the other database inside this transaction would end it.
    const rows = await Promise.all(old.tables.map(async (t) => [t.name, await t.toArray()] as const))
    await db.transaction('rw', db.tables, async () => {
      for (const [name, list] of rows) await db.table(name).bulkPut(list)
    })
  }
  old.close()
  if (!used) await Dexie.delete(LEGACY_DB_NAME)
}
