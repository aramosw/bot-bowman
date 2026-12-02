// Niggles (MOB-1): area, severity 1–3, start and end. Open niggles feed the fatigue status.
import type { IsoDate } from '../lib/dates'
import { newId } from '../lib/exercises'
import { db } from './db'
import { patch, remove, save } from './repo'
import type { Niggle, NiggleSeverity } from './types'

export const NIGGLE_AREAS = ['Knee', 'Shoulder', 'Lower Back', 'Hip', 'Ankle'] as const

/** [J] labels for the 1–3 scale. */
export const SEVERITY_LABEL: Record<NiggleSeverity, string> = {
  1: 'Mild: Noticed, training as planned',
  2: 'Moderate: Changes how I train',
  3: 'Severe: Stops training',
}

export async function flagNiggle(n: Omit<Niggle, 'id' | 'updatedAt'>): Promise<string> {
  const id = newId('ng')
  await save('niggles', { ...n, bodyArea: n.bodyArea.trim(), id })
  return id
}

export async function updateNiggle(id: string, changes: Partial<Omit<Niggle, 'id'>>): Promise<void> {
  await patch('niggles', id, changes)
}

/** Resolved on `date`: the last day it was present. */
export async function resolveNiggle(id: string, date: IsoDate): Promise<void> {
  const n = await db.niggles.get(id)
  if (!n) return
  await patch('niggles', id, { endDate: date < n.startDate ? n.startDate : date })
}

export async function reopenNiggle(id: string): Promise<void> {
  await patch('niggles', id, { endDate: undefined })
}

export async function deleteNiggle(id: string): Promise<void> {
  await remove('niggles', [id])
}
