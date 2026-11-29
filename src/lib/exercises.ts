// Exercise catalogue lookups. Names match ignoring case, spacing and punctuation.
import type { Exercise } from '../db/types'

export function normaliseName(name: string): string {
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function findExercise(name: string, catalogue: Exercise[]): Exercise | undefined {
  const key = normaliseName(name)
  if (!key) return undefined
  return catalogue.find((e) => normaliseName(e.name) === key)
}

/**
 * A random UUID. `crypto.randomUUID` exists only on secure pages (https, localhost, 127.0.0.1), so the
 * phone on the dev server over Wi-Fi (plain http) gets one built from `getRandomValues`, which works anywhere.
 */
export function randomUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function newId(prefix: string): string {
  return `${prefix}-${randomUuid()}`
}

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'en-GB'))
}
