// Blocks the user defines (PLAN-4–6): create, change and delete them, their weeks and their layouts.
// Every write goes through the repository, so it syncs. Nothing touched is ever replaced: a planned
// session that is logged, skipped, moved or changed for its week stays (lib/blocks.isTouched).
import { blockEnd, isMonday, isTouched, layoutForWeek, layoutWeek, overlapsBlock, patternAssignments, weeksOf } from '../lib/blocks'
import { addDays, daysBetween, formatDayMonth, type IsoDate } from '../lib/dates'
import { newId } from '../lib/exercises'
import { db } from './db'
import { patch, remove, save, saveMany, transact, type SyncedTable } from './repo'
import type { Block, LayoutEntry, NamedLayout, PlannedSession, SlotTimes, WeekLayouts, WeekPlan, WeekType } from './types'

const TABLES: SyncedTable[] = ['blocks', 'weekPlans', 'plannedSessions', 'sessions', 'testSessions']

/** A change the plan can't take, with a message for the screen. */
export class PlanError extends Error {}

const plannedId = () => newId('ps')

export interface NewBlock {
  name: string
  /** A Monday. */
  startDate: IsoDate
  /** Number of weeks, at least 1. */
  weeks: number
  /** 0 when the first week is a baseline week, otherwise 1. */
  firstWeekNo?: number
  slotTimes?: SlotTimes
  layouts?: WeekLayouts
  /** Copied from another block; the new block's weeks start on the Training layout. */
  namedLayouts?: NamedLayout[]
  /** Type and note per week; the rest are training weeks. */
  weekTypes?: Array<{ type: WeekType; notes?: string }>
}

/** Planned session ids with a logged session or a test session. */
async function loggedIds(): Promise<Set<string>> {
  const [sessions, tests] = await Promise.all([db.sessions.toArray(), db.testSessions.toArray()])
  return new Set([...sessions, ...tests].flatMap((s) => (s.plannedSessionId ? [s.plannedSessionId] : [])))
}

async function checkSpan(start: IsoDate, end: IsoDate, exceptId?: string): Promise<void> {
  if (!isMonday(start)) throw new PlanError('A block starts on a Monday.')
  const clash = overlapsBlock(await db.blocks.toArray(), start, end, exceptId)
  if (clash) throw new PlanError(`That overlaps ${clash.name} (${formatDayMonth(clash.startDate)} – ${formatDayMonth(clash.endDate)}).`)
}

/** Creates a block with its weeks, each filled from the layout for its type. Returns its id. */
export async function createBlock(input: NewBlock): Promise<string> {
  const weeks = Math.max(1, Math.round(input.weeks))
  const id = newId('blk')
  await transact(TABLES, async () => {
    const endDate = blockEnd(input.startDate, weeks)
    await checkSpan(input.startDate, endDate)
    const block: Block = { id, name: input.name.trim() || 'Block', startDate: input.startDate, endDate }
    if (input.slotTimes) block.slotTimes = input.slotTimes
    if (input.layouts) block.layouts = input.layouts
    if (input.namedLayouts?.length) block.namedLayouts = input.namedLayouts
    const first = input.firstWeekNo ?? 1
    const weekPlans: WeekPlan[] = Array.from({ length: weeks }, (_, i) => {
      const w: WeekPlan = {
        id: newId('wk'),
        blockId: id,
        weekNo: first + i,
        startDate: addDays(input.startDate, i * 7),
        type: input.weekTypes?.[i]?.type ?? 'normal',
      }
      const notes = input.weekTypes?.[i]?.notes
      if (notes) w.notes = notes
      return w
    })
    await save('blocks', block)
    await saveMany('weekPlans', weekPlans)
    await saveMany('plannedSessions', weekPlans.flatMap((w) => layoutWeek(w, layoutForWeek(block, w), plannedId)))
  })
  return id
}

export async function updateBlock(id: string, changes: Partial<Pick<Block, 'name' | 'slotTimes' | 'layouts'>>): Promise<void> {
  await patch('blocks', id, changes)
}

/** Replaces a week's untouched sessions with those of the layout for its type. */
async function relayout(block: Block, week: WeekPlan, logged: Set<string>): Promise<void> {
  const planned = await db.plannedSessions.where('weekPlanId').equals(week.id).toArray()
  const untouched = planned.filter((p) => !isTouched(p, logged))
  const kept = planned.filter((p) => isTouched(p, logged))
  // A touched session already covers its own layout entry (same template, day and slot it was planned on).
  const fresh = layoutWeek(week, layoutForWeek(block, week), plannedId).filter(
    (n) => !kept.some((k) => k.templateId === n.templateId && (k.movedFromDate ?? k.date) === n.date && (k.movedFromSlot ?? k.slot) === n.slot),
  )
  await remove('plannedSessions', untouched.map((p) => p.id))
  await saveMany('plannedSessions', fresh)
}

/** Changes a week's type (PLAN-5) and re-lays out its untouched sessions from the new type's layout. */
export async function setWeekType(weekId: string, type: WeekType): Promise<void> {
  await transact(TABLES, async () => {
    const week = await db.weekPlans.get(weekId)
    const block = week && (await db.blocks.get(week.blockId))
    if (!week || !block || week.type === type) return
    const next = { ...week, type }
    await save('weekPlans', next)
    await relayout(block, next, await loggedIds())
  })
}

/** Which named layout a Training week follows (`undefined`: the Training layout); re-lays out its untouched sessions. */
export async function setWeekLayout(weekId: string, layoutId: string | undefined): Promise<void> {
  await transact(TABLES, async () => {
    const week = await db.weekPlans.get(weekId)
    const block = week && (await db.blocks.get(week.blockId))
    if (!week || !block || (week.layoutId ?? undefined) === layoutId) return
    const next = withLayout(week, layoutId)
    await save('weekPlans', next)
    await relayout(block, next, await loggedIds())
  })
}

function withLayout(week: WeekPlan, layoutId: string | undefined): WeekPlan {
  const next: WeekPlan = { ...week }
  if (layoutId) next.layoutId = layoutId
  else delete next.layoutId
  return next
}

/**
 * Repeats `sequence` over weeks `fromNo` to `toNo` (see lib/blocks.patternAssignments) and re-lays out
 * the untouched sessions of the weeks whose layout changed. Returns how many changed.
 */
export async function applyPattern(blockId: string, fromNo: number, toNo: number, sequence: Array<string | undefined>): Promise<number> {
  return transact(TABLES, async () => {
    const block = await db.blocks.get(blockId)
    if (!block) return 0
    const weeks = await db.weekPlans.where('blockId').equals(blockId).toArray()
    const logged = await loggedIds()
    let changed = 0
    for (const { weekId, layoutId } of patternAssignments(weeks, fromNo, toNo, sequence)) {
      const week = weeks.find((w) => w.id === weekId)!
      if ((week.layoutId ?? undefined) === layoutId) continue
      const next = withLayout(week, layoutId)
      await save('weekPlans', next)
      await relayout(block, next, logged)
      changed++
    }
    return changed
  })
}

/** A new named layout, a copy of `entries` (the Training layout by default). Returns its id. */
export async function addNamedLayout(blockId: string, name: string, entries?: LayoutEntry[]): Promise<string> {
  const id = newId('lay')
  await transact(['blocks'], async () => {
    const block = await db.blocks.get(blockId)
    if (!block) throw new PlanError('Block not found.')
    const copy = (entries ?? block.layouts?.normal ?? []).map((e) => ({ ...e }))
    await save('blocks', { ...block, namedLayouts: [...(block.namedLayouts ?? []), { id, name: name.trim() || 'Layout', entries: copy }] })
  })
  return id
}

/**
 * A layout of its own for one Training week: a copy of what it follows now, named "Week N". Its sessions
 * stay as they are until that layout changes. Returns the new layout's id.
 */
export async function customiseWeek(weekId: string): Promise<string> {
  return transact(TABLES, async () => {
    const week = await db.weekPlans.get(weekId)
    const block = week && (await db.blocks.get(week.blockId))
    if (!week || !block) throw new PlanError('Week not found.')
    if (week.type !== 'normal') throw new PlanError('Only Training weeks follow a layout of their own.')
    const id = await addNamedLayout(block.id, `Week ${week.weekNo}`, layoutForWeek(block, week))
    await save('weekPlans', withLayout(week, id))
    return id
  })
}

export async function updateNamedLayout(blockId: string, id: string, changes: { name?: string; entries?: LayoutEntry[] }): Promise<void> {
  await transact(['blocks'], async () => {
    const block = await db.blocks.get(blockId)
    if (!block?.namedLayouts?.some((l) => l.id === id)) return
    const namedLayouts = block.namedLayouts.map((l) =>
      l.id === id ? { ...l, ...(changes.name !== undefined && { name: changes.name.trim() || l.name }), ...(changes.entries && { entries: changes.entries }) } : l,
    )
    await save('blocks', { ...block, namedLayouts })
  })
}

/** Deletes a named layout; its weeks go back to the Training layout (re-laid out if they haven't started). */
export async function deleteNamedLayout(blockId: string, id: string, today: IsoDate): Promise<void> {
  await transact(TABLES, async () => {
    const block = await db.blocks.get(blockId)
    if (!block) return
    const next: Block = { ...block, namedLayouts: (block.namedLayouts ?? []).filter((l) => l.id !== id) }
    if (!next.namedLayouts!.length) delete next.namedLayouts
    await save('blocks', next)
    const weeks = (await db.weekPlans.where('blockId').equals(blockId).toArray()).filter((w) => w.layoutId === id)
    const logged = await loggedIds()
    for (const w of weeks) {
      const cleared = withLayout(w, undefined)
      await save('weekPlans', cleared)
      if (w.startDate > today) await relayout(next, cleared, logged)
    }
  })
}

export async function setWeekNote(weekId: string, notes?: string): Promise<void> {
  await transact(['weekPlans'], async () => {
    const week = await db.weekPlans.get(weekId)
    if (!week) return
    const next: WeekPlan = { ...week }
    if (notes?.trim()) next.notes = notes.trim()
    else delete next.notes
    await save('weekPlans', next)
  })
}

/** Weeks of the block that haven't started by `today`. */
export function weeksNotStarted(weeks: WeekPlan[], blockId: string, today: IsoDate): WeekPlan[] {
  return weeksOf(weeks, blockId).filter((w) => w.startDate > today)
}

/** After a layout change (PLAN-6): re-lays out the untouched sessions of the weeks that haven't started. */
export async function relayoutWeeksNotStarted(blockId: string, today: IsoDate): Promise<number> {
  return transact(TABLES, async () => {
    const block = await db.blocks.get(blockId)
    if (!block) return 0
    const weeks = weeksNotStarted(await db.weekPlans.where('blockId').equals(blockId).toArray(), blockId, today)
    const logged = await loggedIds()
    for (const w of weeks) await relayout(block, w, logged)
    return weeks.length
  })
}

/** A training week after the last one, laid out. */
export async function addWeek(blockId: string): Promise<void> {
  await transact(TABLES, async () => {
    const block = await db.blocks.get(blockId)
    if (!block) return
    const weeks = weeksOf(await db.weekPlans.where('blockId').equals(blockId).toArray(), blockId)
    const last = weeks.at(-1)
    const startDate = last ? addDays(last.startDate, 7) : block.startDate
    const endDate = addDays(startDate, 6)
    await checkSpan(block.startDate, endDate, blockId)
    const week: WeekPlan = { id: newId('wk'), blockId, weekNo: last ? last.weekNo + 1 : 1, startDate, type: 'normal' }
    await save('weekPlans', week)
    await saveMany('plannedSessions', layoutWeek(week, layoutForWeek(block, week), plannedId))
    await save('blocks', { ...block, endDate })
  })
}

async function assertUntouched(weeks: WeekPlan[], what: string): Promise<PlannedSession[]> {
  const logged = await loggedIds()
  const planned = await db.plannedSessions.where('weekPlanId').anyOf(weeks.map((w) => w.id)).toArray()
  if (planned.some((p) => isTouched(p, logged))) {
    throw new PlanError(`${what}: it has sessions that are logged, skipped, moved or changed for their week.`)
  }
  return planned
}

/** Removes the last week, only if nothing in it is touched; a block keeps at least one week. */
export async function removeLastWeek(blockId: string): Promise<void> {
  await transact(TABLES, async () => {
    const block = await db.blocks.get(blockId)
    if (!block) return
    const weeks = weeksOf(await db.weekPlans.where('blockId').equals(blockId).toArray(), blockId)
    const last = weeks.at(-1)
    if (!last || weeks.length === 1) throw new PlanError('A block keeps at least one week.')
    const planned = await assertUntouched([last], `Week ${last.weekNo} can't be removed`)
    await remove('plannedSessions', planned.map((p) => p.id))
    await remove('weekPlans', [last.id])
    await save('blocks', { ...block, endDate: addDays(last.startDate, -1) })
  })
}

/** Moves the whole block to start on another Monday, only while nothing in it is touched. */
export async function moveBlockStart(blockId: string, startDate: IsoDate): Promise<void> {
  await transact(TABLES, async () => {
    const block = await db.blocks.get(blockId)
    if (!block || block.startDate === startDate) return
    const shift = daysBetween(block.startDate, startDate)
    const endDate = addDays(block.endDate, shift)
    await checkSpan(startDate, endDate, blockId)
    const weeks = await db.weekPlans.where('blockId').equals(blockId).toArray()
    const planned = await assertUntouched(weeks, `${block.name} can't move`)
    await saveMany('weekPlans', weeks.map((w) => ({ ...w, startDate: addDays(w.startDate, shift) })))
    await saveMany('plannedSessions', planned.map((p) => ({ ...p, date: addDays(p.date, shift) })))
    await save('blocks', { ...block, startDate, endDate })
  })
}

/** Deletes a block with its weeks and sessions, only if nothing in it is touched. */
export async function deleteBlock(blockId: string): Promise<void> {
  await transact(TABLES, async () => {
    const block = await db.blocks.get(blockId)
    if (!block) return
    const weeks = await db.weekPlans.where('blockId').equals(blockId).toArray()
    const planned = await assertUntouched(weeks, `${block.name} can't be deleted`)
    await remove('plannedSessions', planned.map((p) => p.id))
    await remove('weekPlans', weeks.map((w) => w.id))
    await remove('blocks', [blockId])
  })
}
