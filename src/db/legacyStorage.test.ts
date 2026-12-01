import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, SetSplitDb } from './db'
import { LEGACY_DB_NAME, moveLegacyStorage } from './legacyStorage'

// Node has no localStorage: a small stand-in.
const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
})

beforeEach(async () => {
  db.close()
  await db.delete()
  await Dexie.delete(LEGACY_DB_NAME)
  await db.open()
  localStorage.clear()
})

describe('moveLegacyStorage', () => {
  it('copies the Bot Bowman database, outbox included, then deletes it', async () => {
    const old = new SetSplitDb(LEGACY_DB_NAME)
    await old.sessionTemplates.put({ id: 'tpl-LA', code: 'LA', name: 'Lower A', kind: 'gym' })
    await old.outbox.put({ key: 'sessions:s-1', table: 'sessions', id: 's-1', at: 5, deleted: false })
    old.close()
    localStorage.setItem('bot-bowman.jumpFps', '120')
    localStorage.setItem('bb.guest', '1')

    await moveLegacyStorage()
    expect((await db.sessionTemplates.get('tpl-LA'))?.name).toBe('Lower A')
    expect(await db.outbox.count()).toBe(1)
    expect(await Dexie.exists(LEGACY_DB_NAME)).toBe(false)
    expect(localStorage.getItem('set-split.jumpFps')).toBe('120')
    expect(localStorage.getItem('bot-bowman.jumpFps')).toBeNull()
    expect(localStorage.getItem('bb.guest')).toBeNull()
  })

  it('leaves the old database alone when the new one already has data', async () => {
    const old = new SetSplitDb(LEGACY_DB_NAME)
    await old.sessionTemplates.put({ id: 'tpl-old', code: 'X', name: 'Old', kind: 'gym' })
    old.close()
    await db.sessionTemplates.put({ id: 'tpl-new', code: 'Y', name: 'New', kind: 'gym' })

    await moveLegacyStorage()
    expect(await db.sessionTemplates.get('tpl-old')).toBeUndefined()
    expect(await Dexie.exists(LEGACY_DB_NAME)).toBe(true)
  })
})
