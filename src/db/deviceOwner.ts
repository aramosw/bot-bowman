// One account's data per device (AUTH-5). The first account to sign in on a device adopts what's on
// it (a plan made before accounts goes up with it); signing in as a different account clears the device first,
// so one person's rows are never pushed into another's account.
import { db } from './db'
import { SYNCED_TABLES } from './repo'

const OWNER_KEY = 'device.owner'
const OWNER_EMAIL_KEY = 'device.ownerEmail'
/** Per-account state that goes with the data: sync cursors and bootstraps, onboarding. */
const ACCOUNT_PREFIXES = ['sync.', 'onboarding.']

export type Claim = 'adopted' | 'same' | 'switched'

/** Records `userId` as this device's account, clearing another account's data first. */
export async function claimDevice(userId: string, email?: string): Promise<Claim> {
  return db.transaction('rw', [db.meta, db.outbox, ...SYNCED_TABLES.map((n) => db[n])], async () => {
    const owner = (await db.meta.get(OWNER_KEY))?.value
    let claim: Claim = 'same'
    if (!owner) claim = 'adopted'
    else if (owner !== userId) {
      claim = 'switched'
      for (const name of SYNCED_TABLES) await db[name].clear()
      await db.outbox.clear()
      const keys = (await db.meta.toCollection().primaryKeys()) as string[]
      await db.meta.bulkDelete(keys.filter((k) => ACCOUNT_PREFIXES.some((p) => k.startsWith(p))))
    }
    await db.meta.put({ key: OWNER_KEY, value: userId })
    if (email) await db.meta.put({ key: OWNER_EMAIL_KEY, value: email })
    return claim
  })
}

/**
 * Changes waiting to sync for the device's account, if signing in as `email` would clear them:
 * the device belongs to another account and its outbox isn't empty. Returns 0 otherwise.
 */
export async function unsyncedForOtherAccount(email: string): Promise<number> {
  const owner = (await db.meta.get(OWNER_EMAIL_KEY))?.value
  if (!owner || owner.toLowerCase() === email.trim().toLowerCase()) return 0
  return db.outbox.count()
}
