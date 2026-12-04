import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { formatLengths, parseLabels, parseLengths, parseNumberList, sortTests } from '../lib/testBattery'
import { db } from './db'
import { addSwimTest, addTemplate, addTemplateTest, moveTemplateTest, setArchived } from './templates'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('list fields', () => {
  it('reads splits, lengths and labels as typed', () => {
    expect(parseNumberList('25, 50 75,,')).toEqual([25, 50, 75])
    expect(parseLengths('1, 8')).toEqual(['L1', 'L8'])
    expect(formatLengths(['L1', 'L8', 'turn'])).toBe('1, 8, turn')
    expect(parseLabels(' push , turn ,')).toEqual(['push', 'turn'])
  })
})

describe('templates and tests', () => {
  it('adds templates at the end of the list, and archives them', async () => {
    const a = await addTemplate('gym')
    const b = await addTemplate('test', 'Sprint Tests')
    const [ta, tb] = await db.sessionTemplates.bulkGet([a, b])
    expect(ta).toMatchObject({ kind: 'gym', name: 'New Gym Session', order: 0 })
    expect(tb).toMatchObject({ kind: 'test', name: 'Sprint Tests', order: 1 })
    await setArchived(tb!, true)
    expect((await db.sessionTemplates.get(b))?.archived).toBe(true)
    expect(await db.outbox.count()).toBe(2)
  })

  it('adds tests with their own keys, and reorders them', async () => {
    const tpl = await addTemplate('test')
    const swim = await addTemplateTest(tpl, 'swim')
    const jump = await addTemplateTest(tpl, 'jump')
    const lift = await addTemplateTest(tpl, 'lift')
    let tests = sortTests(await db.templateTests.where('templateId').equals(tpl).toArray())
    expect(tests.map((t) => t.kind)).toEqual(['swim', 'jump', 'lift'])
    expect(new Set(tests.map((t) => t.key)).size).toBe(3)
    await moveTemplateTest(tpl, lift, -1)
    await moveTemplateTest(tpl, swim, -1)
    tests = sortTests(await db.templateTests.where('templateId').equals(tpl).toArray())
    expect(tests.map((t) => t.id)).toEqual([swim, lift, jump])
  })

  it('adds a named swim test for a metric at the end of the session', async () => {
    const tpl = await addTemplate('test')
    await addTemplateTest(tpl, 'jump')
    const id = await addSwimTest(tpl, { distanceM: 400, stroke: 'breast', label: '400 Breast' })
    expect(await db.templateTests.get(id)).toMatchObject({
      templateId: tpl, kind: 'swim', label: '400 Breast', distanceM: 400, stroke: 'breast', attempts: 1, order: 1,
    })
  })
})
