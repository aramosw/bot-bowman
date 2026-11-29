import { useEffect, useState } from 'react'
import { migratePlan } from '../db/planMigration'
import { fixSeededNames } from '../db/seedFixes'

/**
 * Brings a plan seeded by an older version up to date. Nothing is seeded any more (SPEC D15): a device
 * with no plan offers Start Blank or the starter plan. Returns an error message if it fails.
 */
export function useSeed(): string | undefined {
  const [error, setError] = useState<string>()
  useEffect(() => {
    fixSeededNames()
      .then(migratePlan)
      .catch((e: unknown) => setError(String(e)))
  }, [])
  return error
}
