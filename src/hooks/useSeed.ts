import { useEffect, useState } from 'react'
import { db } from '../db/db'
import { migratePlan } from '../db/planMigration'
import { seedIfEmpty } from '../db/seed'
import { fixSeededNames } from '../db/seedFixes'

/** Loads the seeded plan once per device, then brings older seeds up to date. Returns an error message if it fails. */
export function useSeed(): string | undefined {
  const [error, setError] = useState<string>()
  useEffect(() => {
    seedIfEmpty(db)
      .then(fixSeededNames)
      .then(migratePlan)
      .catch((e: unknown) => setError(String(e)))
  }, [])
  return error
}
