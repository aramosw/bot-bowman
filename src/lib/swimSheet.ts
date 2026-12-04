// A swim as a printable sheet (SWIM-9): one row per block, this week's changes applied.
import type { Block, PlannedSession, TemplateSwimSet, WeekPlan } from '../db/types'
import { namedLayoutOf } from './blocks'
import { blockLabel, formatVolume, plannedSwimSets, totalDistance } from './swimPlan'
import { formatSwimTime } from './swimTime'

export interface SheetRow {
  id: string
  no: number
  type: string
  set: string
  /** "@ 1:15" or "20 s rest", or empty. */
  rest: string
  target: string
  description: string
  /** Changed by this week's edits. */
  thisWeek: boolean
}

export function sheetRows(planned: Pick<PlannedSession, 'templateId' | 'swimOverrides'>, sets: TemplateSwimSet[]): SheetRow[] {
  return plannedSwimSets(planned, sets).map((s, i) => ({
    id: s.id,
    no: i + 1,
    type: blockLabel(s.section),
    set: formatVolume(s),
    rest: s.intervalS ? `@ ${formatSwimTime(s.intervalS)}` : s.restS ? `${s.restS} s rest` : '',
    target: s.target ?? '',
    description: s.description,
    thisWeek: s.overridden,
  }))
}

export function sheetDistance(planned: Pick<PlannedSession, 'templateId' | 'swimOverrides'>, sets: TemplateSwimSet[]): number {
  return totalDistance(plannedSwimSets(planned, sets))
}

const WEEK_TYPE: Record<WeekPlan['type'], string> = { normal: 'Training', deload: 'Deload', test: 'Test Week' }

/** "Block 1 · Week 2 · Build Phase": the week's named layout, else its note, else its type. */
export function sheetWeekLabel(block: Block | undefined, week: WeekPlan | undefined): string {
  if (!week) return block?.name ?? ''
  const phase = (block && namedLayoutOf(block, week)?.name) || week.notes || WEEK_TYPE[week.type]
  return [block?.name, `Week ${week.weekNo}`, phase].filter(Boolean).join(' · ')
}
