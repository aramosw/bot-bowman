import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { patch, remove, save, saveMany } from './repo'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('repository', () => {
  it('stamps updatedAt on save', async () => {
    await save('exercises', { id: 'ex-1', name: 'Back squat', unit: 'kg' })
    const row = await db.exercises.get('ex-1')
    expect(row?.updatedAt).toBeGreaterThan(0)
  })

  it('patches existing rows and refuses missing ones', async () => {
    await saveMany('exercises', [{ id: 'ex-1', name: 'Squat', unit: 'kg' }])
    expect(await patch('exercises', 'ex-1', { name: 'Back squat' })).toBe(true)
    expect((await db.exercises.get('ex-1'))?.name).toBe('Back squat')
    expect(await patch('exercises', 'nope', { name: 'x' })).toBe(false)
  })

  it('removes rows', async () => {
    await save('exercises', { id: 'ex-1', name: 'Squat', unit: 'kg' })
    await remove('exercises', ['ex-1'])
    expect(await db.exercises.count()).toBe(0)
  })
})
