// Pure helpers for blocks the user defines (PLAN-4–6): weeks, layouts, and which sessions may be replaced.
import type { Block, LayoutEntry, NamedLayout, PlannedSession, Slot, SlotTimes, WeekLayouts, WeekPlan, WeekType } from '../db/types'
import { addDays, mondayOf, type IsoDate } from './dates'

export const WEEK_TYPES: WeekType[] = ['normal', 'deload', 'test']

export const WEEK_TYPE_LABEL: Record<WeekType, string> = { normal: 'Training', deload: 'Deload', test: 'Test' }

/** The layout used for a week type: a deload without its own layout uses the training one. */
export function layoutFor(layouts: WeekLayouts | undefined, type: WeekType): LayoutEntry[] {
  return layouts?.[type] ?? (type === 'deload' ? layouts?.normal : undefined) ?? []
}

/** The named layout a week follows: Training weeks only, and only while the block still has it. */
export function namedLayoutOf(block: Pick<Block, 'namedLayouts'>, week: Pick<WeekPlan, 'type' | 'layoutId'>): NamedLayout | undefined {
  if (week.type !== 'normal' || !week.layoutId) return undefined
  return block.namedLayouts?.find((l) => l.id === week.layoutId)
}

/** The layout a week is filled from: its named layout, otherwise the one for its type. */
export function layoutForWeek(block: Pick<Block, 'layouts' | 'namedLayouts'>, week: Pick<WeekPlan, 'type' | 'layoutId'>): LayoutEntry[] {
  return namedLayoutOf(block, week)?.entries ?? layoutFor(block.layouts, week.type)
}

/**
 * Which layout each Training week from `fromNo` to `toNo` follows when `sequence` repeats over them
 * (`undefined` = the Training layout). Deload and Test weeks take their turn, so "every 3rd week"
 * stays every 3rd week by date, but keep their own layout and aren't returned.
 */
export function patternAssignments(
  weeks: WeekPlan[],
  fromNo: number,
  toNo: number,
  sequence: Array<string | undefined>,
): Array<{ weekId: string; layoutId: string | undefined }> {
  if (sequence.length === 0) return []
  return [...weeks]
    .filter((w) => w.weekNo >= fromNo && w.weekNo <= toNo)
    .sort((a, b) => a.weekNo - b.weekNo)
    .flatMap((w) => (w.type === 'normal' ? [{ weekId: w.id, layoutId: sequence[(w.weekNo - fromNo) % sequence.length] }] : []))
}

/** "Week 5", "Weeks 5–7", "Weeks 2, 4, 6" or "Weeks 1–3, 6". */
export function weekRange(weekNos: number[]): string {
  const nos = [...new Set(weekNos)].sort((a, b) => a - b)
  const runs: string[] = []
  for (let i = 0; i < nos.length; ) {
    let j = i
    while (j + 1 < nos.length && nos[j + 1] === nos[j] + 1) j++
    runs.push(j === i ? `${nos[i]}` : `${nos[i]}–${nos[j]}`)
    i = j + 1
  }
  return `Week${nos.length === 1 ? '' : 's'} ${runs.join(', ')}`
}

/**
 * The block's week summary: "Test in Week 0 · Base Phase in Weeks 1–3 · Deload in Week 4 · …", each
 * item placed at its first week. Training weeks on the Training layout aren't listed.
 */
export function blockWeekSummary(weeks: WeekPlan[], block: Pick<Block, 'namedLayouts'>): string {
  const items: Array<{ first: number; text: string }> = []
  for (const w of weeks) if (w.type !== 'normal') items.push({ first: w.weekNo, text: `${WEEK_TYPE_LABEL[w.type]} in Week ${w.weekNo}` })
  for (const layout of block.namedLayouts ?? []) {
    const nos = weeks.filter((w) => namedLayoutOf(block, w)?.id === layout.id).map((w) => w.weekNo)
    if (!nos.length) continue
    // A week's own layout keeps its "Week N" name: "Custom Week 2", not "Week 2 in Week 2".
    const range = weekRange(nos)
    items.push({ first: Math.min(...nos), text: layout.name === range ? `Custom ${range}` : `${layout.name} in ${range}` })
  }
  return items.sort((a, b) => a.first - b.first).map((i) => i.text).join(' · ')
}

/** The block's last Sunday for a start Monday and a number of weeks. */
export function blockEnd(startDate: IsoDate, weeks: number): IsoDate {
  return addDays(startDate, Math.max(1, weeks) * 7 - 1)
}

/** Planned sessions for one week from a layout, in day and slot order. */
export function layoutWeek(week: WeekPlan, layout: LayoutEntry[], newId: () => string): PlannedSession[] {
  const slotRank: Record<Slot, number> = { am: 0, pm: 1 }
  return [...layout]
    .filter((e) => e.day >= 0 && e.day <= 6 && e.templateId)
    .sort((a, b) => a.day - b.day || slotRank[a.slot] - slotRank[b.slot])
    .map((e) => ({
      id: newId(),
      weekPlanId: week.id,
      templateId: e.templateId,
      date: addDays(week.startDate, e.day),
      slot: e.slot,
      status: 'planned' as const,
    }))
}

/**
 * Touched: logged, skipped, moved, or changed for its week. Re-layouts and block edits never replace it.
 * `logged` holds the planned session ids that have a logged session or a test session.
 */
export function isTouched(planned: PlannedSession, logged: Set<string>): boolean {
  return (
    planned.status !== 'planned' ||
    logged.has(planned.id) ||
    !!planned.movedFromDate ||
    Object.keys(planned.overrides ?? {}).length > 0 ||
    Object.keys(planned.swimOverrides ?? {}).length > 0
  )
}

/** Whether a block from `start` to `end` would overlap another block (ignoring `exceptId`). */
export function overlapsBlock(blocks: Block[], start: IsoDate, end: IsoDate, exceptId?: string): Block | undefined {
  return blocks.find((b) => b.id !== exceptId && start <= b.endDate && end >= b.startDate)
}

export function isMonday(date: IsoDate): boolean {
  return mondayOf(date) === date
}

/** Today if it's a Monday, otherwise the next Monday: the first day a new block can sensibly start. */
export function upcomingMonday(today: IsoDate): IsoDate {
  return isMonday(today) ? today : addDays(mondayOf(today), 7)
}

/** "08:00", or undefined when the slot has no time. */
export function slotTime(times: SlotTimes | undefined, slot: Slot): string | undefined {
  const t = times?.[slot]?.trim()
  return t ? t : undefined
}

/** "AM · 08:00", or "AM" when the block gives no time. */
export function slotLabel(times: SlotTimes | undefined, slot: Slot): string {
  const t = slotTime(times, slot)
  return t ? `${slot.toUpperCase()} · ${t}` : slot.toUpperCase()
}

export function sortBlocks(blocks: Block[]): Block[] {
  return [...blocks].sort((a, b) => a.startDate.localeCompare(b.startDate))
}

/** The block holding `date`, if any. */
export function blockAt(blocks: Block[], date: IsoDate): Block | undefined {
  return blocks.find((b) => date >= b.startDate && date <= b.endDate)
}

/** The first block starting after `date`. */
export function nextBlockAfter(blocks: Block[], date: IsoDate): Block | undefined {
  return sortBlocks(blocks).find((b) => b.startDate > date)
}

/** The last block ending before `date`. */
export function previousBlockBefore(blocks: Block[], date: IsoDate): Block | undefined {
  return sortBlocks(blocks)
    .reverse()
    .find((b) => b.endDate < date)
}

/** The block's weeks, in order. */
export function weeksOf(weeks: WeekPlan[], blockId: string): WeekPlan[] {
  return weeks.filter((w) => w.blockId === blockId).sort((a, b) => a.startDate.localeCompare(b.startDate))
}

/** "of N" for a block: its highest week number. */
export function lastWeekNo(weeks: WeekPlan[], blockId: string): number {
  return Math.max(0, ...weeksOf(weeks, blockId).map((w) => w.weekNo))
}
