// Session templates and the tests in test sessions, as the user makes them (PLAN-7, PLAN-8).
import { sortTests } from '../lib/testBattery'
import { newId, randomUuid } from '../lib/exercises'
import { db } from './db'
import { save, saveMany, transact } from './repo'
import type { SessionKind, SessionTemplate, TemplateTest, TestKind } from './types'

export const KIND_NEW_NAME: Record<SessionKind, string> = {
  gym: 'New Gym Session',
  swim: 'New Swim Session',
  test: 'New Test Session',
  mobility: 'New Mobility Session',
}

/** In the user's order; templates without one (none since the migration) go last, by name. */
export function sortTemplates(templates: SessionTemplate[]): SessionTemplate[] {
  return [...templates].sort(
    (a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.name.localeCompare(b.name, 'en-GB'),
  )
}

/** A short internal code for a template the user adds (LA, S1, T1 were the seeded ones). */
const shortCode = (kind: SessionKind) => `${kind[0].toUpperCase()}-${randomUuid().slice(0, 6)}`

/** A new, empty template at the end of the Plan tab's list. Returns its id. */
export async function addTemplate(kind: SessionKind, name = KIND_NEW_NAME[kind]): Promise<string> {
  const id = newId('tpl')
  await transact(['sessionTemplates'], async () => {
    const all = await db.sessionTemplates.toArray()
    const order = all.length ? Math.max(...all.map((t) => t.order ?? 0)) + 1 : 0
    await save('sessionTemplates', { id, code: shortCode(kind), name, kind, order })
  })
  return id
}

/** Archived templates leave the Plan tab's lists and the pickers; planned sessions and history keep them. */
export async function setArchived(template: SessionTemplate, archived: boolean): Promise<void> {
  await save('sessionTemplates', { ...template, archived: archived || undefined })
}

const NEW_TEST: Record<TestKind, Omit<TemplateTest, 'id' | 'templateId' | 'order' | 'key'>> = {
  swim: { label: 'New Swim Test', kind: 'swim', attempts: 1, distanceM: 50, stroke: 'free' },
  jump: { label: 'New Jump', kind: 'jump', attempts: 1 },
  lift: { label: 'New Lift', kind: 'lift', attempts: 1 },
}

/** A new test of `kind` at the end of a test session. Returns its id. */
export async function addTemplateTest(templateId: string, kind: TestKind): Promise<string> {
  const id = newId('tt')
  await transact(['templateTests'], async () => {
    const tests = await db.templateTests.where('templateId').equals(templateId).toArray()
    const order = tests.length ? Math.max(...tests.map((t) => t.order)) + 1 : 0
    await save('templateTests', { ...NEW_TEST[kind], id, templateId, order, key: `t-${randomUuid().slice(0, 8)}` })
  })
  return id
}

/** A single-attempt swim test (e.g. "50 Free") at the end of a test session, for a metric that needs it (TEST-6). */
export async function addSwimTest(templateId: string, swim: { distanceM: number; stroke: string; label: string }): Promise<string> {
  const id = newId('tt')
  await transact(['templateTests'], async () => {
    const tests = await db.templateTests.where('templateId').equals(templateId).toArray()
    const order = tests.length ? Math.max(...tests.map((t) => t.order)) + 1 : 0
    await save('templateTests', {
      ...NEW_TEST.swim,
      label: swim.label,
      distanceM: swim.distanceM,
      stroke: swim.stroke,
      id,
      templateId,
      order,
      key: `t-${randomUuid().slice(0, 8)}`,
    })
  })
  return id
}

export async function moveTemplateTest(templateId: string, id: string, delta: number): Promise<void> {
  await transact(['templateTests'], async () => {
    const tests = sortTests(await db.templateTests.where('templateId').equals(templateId).toArray())
    const i = tests.findIndex((t) => t.id === id)
    const j = i + delta
    if (i === -1 || j < 0 || j >= tests.length) return
    ;[tests[i], tests[j]] = [tests[j], tests[i]]
    await saveMany(
      'templateTests',
      tests.map((t, n) => ({ ...t, order: n })).filter((t, n) => tests[n].order !== t.order || t.id === id),
    )
  })
}

/** How many stored results a test has, across all its test sessions. */
export async function resultCount(test: TemplateTest): Promise<number> {
  const planned = await db.plannedSessions.toArray()
  const sessions = new Set(planned.filter((p) => p.templateId === test.templateId).map((p) => `ts-${p.id}`))
  return db.testResults.filter((r) => r.testKey === test.key && sessions.has(r.testSessionId)).count()
}
