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

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'en-GB'))
}
