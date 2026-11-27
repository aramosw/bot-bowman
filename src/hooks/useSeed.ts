import { useEffect, useState } from 'react'
import { db } from '../db/db'
import { seedIfEmpty } from '../db/seed'

/** Loads the seeded plan once per device. Returns an error message if it fails. */
export function useSeed(): string | undefined {
  const [error, setError] = useState<string>()
  useEffect(() => {
    seedIfEmpty(db).catch((e: unknown) => setError(String(e)))
  }, [])
  return error
}
