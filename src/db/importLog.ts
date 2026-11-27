import type { ImportRecords } from '../lib/importLog'
import { db } from './db'
import { remove, saveMany, transact } from './repo'
import type { Exercise } from './types'

/**
 * Writes imported sessions. Anything previously imported into the same sessions is replaced,
 * so importing the same text twice gives the same result.
 */
export async function writeImport(records: ImportRecords, newExercises: Exercise[]): Promise<void> {
  await transact(['exercises', 'sessions', 'exerciseLogs', 'setLogs'], async () => {
    await saveMany('exercises', newExercises)
    const ids = records.sessions.map((s) => s.id)
    const oldSets = await db.setLogs.where('sessionId').anyOf(ids).primaryKeys()
    const oldLogs = await db.exerciseLogs.where('sessionId').anyOf(ids).primaryKeys()
    await remove('setLogs', oldSets)
    await remove('exerciseLogs', oldLogs)
    await saveMany('sessions', records.sessions)
    await saveMany('exerciseLogs', records.exerciseLogs)
    await saveMany('setLogs', records.setLogs)
  })
}
