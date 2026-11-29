// Plan drafts (PLAN-10): the format in which the coach (Slice 6, SPEC D16) proposes new parts of the
// plan, to be previewed and accepted by the user. A draft only adds: new session templates (with
// their tests) and new blocks (weeks, types, notes, times, layouts). Changes to what exists come as
// proposals with the coach (COACH-2/3). Nothing here writes; db/planDraft.ts applies an accepted draft.
import type { Block, SessionKind, SessionTemplate, Slot, SlotTimes, TestKind, WeekType } from '../db/types'
import { blockEnd, isMonday, overlapsBlock, WEEK_TYPE_LABEL } from './blocks'
import { formatRange, type IsoDate } from './dates'
import type { StarterTest } from './starterPlan'

/** A test in a drafted test session; its key is generated when missing. */
export type DraftTest = Omit<StarterTest, 'key'> & { key?: string }

export interface DraftTemplate {
  /** How the draft's layouts refer to this template. */
  ref: string
  kind: SessionKind
  name: string
  tests?: DraftTest[]
}

export interface DraftLayoutEntry {
  day: number
  slot: Slot
  /** A drafted template's `ref`, or the id of a template that already exists. */
  template: string
}

export interface DraftBlock {
  name: string
  /** A Monday. */
  startDate: IsoDate
  /** 0 when the first week is a baseline week, otherwise 1. */
  firstWeekNo?: number
  /** One entry per week, in order. */
  weeks: Array<{ type: WeekType; notes?: string }>
  slotTimes?: SlotTimes
  layouts?: Partial<Record<WeekType, DraftLayoutEntry[]>>
}

export interface PlanDraft {
  /** One line on what the draft is for. */
  summary?: string
  templates?: DraftTemplate[]
  blocks?: DraftBlock[]
}

/** What the draft is checked against: the plan as it stands. */
export interface CurrentPlan {
  blocks: Block[]
  templates: SessionTemplate[]
}

const SESSION_KINDS: SessionKind[] = ['gym', 'swim', 'test', 'mobility']
const TEST_KINDS: TestKind[] = ['swim', 'jump', 'lift']
const WEEK_TYPES: WeekType[] = ['normal', 'deload', 'test']

/** Problems that stop the draft being applied; empty when it can be. */
export function validateDraft(draft: PlanDraft, current: CurrentPlan): string[] {
  const issues: string[] = []
  const refs = new Set<string>()
  for (const t of draft.templates ?? []) {
    if (!t.ref || refs.has(t.ref)) issues.push(`Template "${t.name}" needs its own ref.`)
    refs.add(t.ref)
    if (!SESSION_KINDS.includes(t.kind)) issues.push(`Template "${t.name}" has an unknown kind "${t.kind}".`)
    if (!t.name?.trim()) issues.push('A template has no name.')
    if (t.tests?.length && t.kind !== 'test') issues.push(`"${t.name}" has tests but isn't a test session.`)
    for (const test of t.tests ?? []) {
      if (!TEST_KINDS.includes(test.kind)) issues.push(`Test "${test.label}" has an unknown kind "${test.kind}".`)
      if (!(test.attempts >= 1)) issues.push(`Test "${test.label}" needs at least one attempt.`)
    }
  }
  const existing = new Set(current.templates.map((t) => t.id))
  const placed: Block[] = [...current.blocks]
  for (const b of draft.blocks ?? []) {
    if (!isMonday(b.startDate)) issues.push(`${b.name} must start on a Monday.`)
    if (b.weeks.length === 0) issues.push(`${b.name} has no weeks.`)
    if (b.weeks.some((w) => !WEEK_TYPES.includes(w.type))) issues.push(`${b.name} has a week of an unknown type.`)
    const end = blockEnd(b.startDate, b.weeks.length)
    const clash = overlapsBlock(placed, b.startDate, end)
    if (clash) issues.push(`${b.name} overlaps ${clash.name}.`)
    placed.push({ id: `draft-${placed.length}`, name: b.name, startDate: b.startDate, endDate: end })
    for (const [type, entries] of Object.entries(b.layouts ?? {})) {
      for (const e of entries ?? []) {
        if (!refs.has(e.template) && !existing.has(e.template)) issues.push(`${b.name}: the ${type} layout uses an unknown session "${e.template}".`)
        if (!(e.day >= 0 && e.day <= 6) || (e.slot !== 'am' && e.slot !== 'pm')) issues.push(`${b.name}: a layout entry has no valid day or slot.`)
      }
    }
  }
  return issues
}

const KIND_WORD: Record<SessionKind, string> = { gym: 'gym', swim: 'swim', test: 'test', mobility: 'mobility' }

/** The draft as readable change lines, for the user to accept or reject. */
export function previewDraft(draft: PlanDraft): string[] {
  const lines: string[] = []
  for (const t of draft.templates ?? []) {
    const tests = t.tests?.length ? ` with ${t.tests.length} test${t.tests.length === 1 ? '' : 's'}: ${t.tests.map((x) => x.label).join(', ')}` : ''
    lines.push(`Add ${KIND_WORD[t.kind]} session "${t.name}"${tests}`)
  }
  for (const b of draft.blocks ?? []) {
    const first = b.firstWeekNo ?? 1
    const special = b.weeks
      .map((w, i) => (w.type === 'normal' ? undefined : `${WEEK_TYPE_LABEL[w.type].toLowerCase()} week ${first + i}`))
      .filter(Boolean)
    const perWeek = b.layouts?.normal?.length
    lines.push(
      `Add ${b.name}: ${formatRange(b.startDate, blockEnd(b.startDate, b.weeks.length))}, ${b.weeks.length} week${b.weeks.length === 1 ? '' : 's'}` +
        (special.length ? ` (${special.join(', ')})` : '') +
        (perWeek ? `, ${perWeek} session${perWeek === 1 ? '' : 's'} a training week` : ''),
    )
  }
  return lines
}
