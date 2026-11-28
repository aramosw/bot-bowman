// Changes to seeded rows, for devices that were seeded before the change. Each fix only touches a row
// the user hasn't changed, writes through the repository (so it syncs), and is safe to run every launch.
import { db } from './db'
import { patch } from './repo'
import { TEMPLATES } from './seed'

/** Template names went to title case on 28 Nov 2026 ("T1 · Speed test" → "T1 · Speed Test"). */
const OLD_NAMES: Record<string, string> = {
  'tpl-S3': 'Swim 3 · Skills + speed',
  'tpl-T1': 'T1 · Speed test',
  'tpl-T2': 'T2 · 100s test',
  'tpl-T3': 'T3 · Aerobic test',
  'tpl-T4': 'T4 · Gym tests',
}

export async function fixSeededNames(): Promise<void> {
  const rows = await db.sessionTemplates.bulkGet(Object.keys(OLD_NAMES))
  for (const row of rows) {
    if (!row || row.name !== OLD_NAMES[row.id]) continue
    const name = TEMPLATES.find((t) => t.id === row.id)?.name
    if (name) await patch('sessionTemplates', row.id, { name })
  }
}
