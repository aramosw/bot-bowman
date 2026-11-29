// Coach proposal lines (COACH-2/3, SPEC §10 "Slice 6 notes"). The coach names a target and the new
// values; this module checks them against the plan as it stands, reads the target's current values
// (`before`, never taken from the model) and draws the readable diff line. Nothing here writes:
// db/proposals.ts applies an accepted line. Additions of templates and blocks come as plan drafts.
import type {
  Block,
  EvidenceGrade,
  Exercise,
  LayoutEntry,
  NiggleAdvice,
  PlannedSession,
  PrescriptionOverride,
  ProposalSignal,
  SessionTemplate,
  Settings,
  SwimSetOverride,
  TemplateExercise,
  TemplateSwimSet,
  WeekPlan,
  WeekType,
} from '../db/types'
import { WEEK_TYPE_LABEL, WEEK_TYPES } from './blocks'
import { dayShort, formatDayMonth } from './dates'
import { DEFAULT_THRESHOLDS, type ThresholdKey } from './fatigueThresholds'
import { DEFAULT_NIGGLE_ADVICE, DEFAULT_STROKE_COUNT_STROKES } from './niggleAdvice'
import { previewDraft, validateDraft, type PlanDraft } from './planDraft'
import { effectivePrescription, formatTarget } from './prescription'
import { BLOCK_TYPES, effectiveSwimSet, formatSwimSet } from './swimPlan'

export type TemplateGymFields = Partial<Pick<TemplateExercise, 'sets' | 'repMin' | 'repMax' | 'targetRir' | 'restS' | 'notes'>>
export type TemplateSwimFields = Partial<
  Pick<TemplateSwimSet, 'section' | 'reps' | 'distanceM' | 'stroke' | 'description' | 'restS' | 'intervalS' | 'target'>
>

export type ProposalChange =
  | { kind: 'session_gym'; plannedSessionId: string; templateExerciseId: string; set: PrescriptionOverride }
  | { kind: 'session_swim'; plannedSessionId: string; templateSwimSetId: string; set: SwimSetOverride }
  /** Prescription only: exercises stay fixed within a block (CLAUDE.md). */
  | { kind: 'template_gym'; templateExerciseId: string; set: TemplateGymFields }
  | { kind: 'template_swim'; action: 'update' | 'add' | 'remove'; templateId: string; templateSwimSetId?: string; set?: TemplateSwimFields }
  | { kind: 'week'; weekPlanId: string; type?: WeekType; notes?: string }
  | { kind: 'layout'; blockId: string; weekType: WeekType; entries: LayoutEntry[] }
  | { kind: 'settings'; threshold?: { key: string; value: number }; niggleAdvice?: NiggleAdvice[]; strokeCountStrokes?: string[] }
  | { kind: 'plan_draft'; draft: PlanDraft }
  /** Advice only, no change (§7.2 rule 1). */
  | { kind: 'note' }

export type ChangeKind = ProposalChange['kind']

export const CHANGE_KINDS: ChangeKind[] = [
  'session_gym', 'session_swim', 'template_gym', 'template_swim', 'week', 'layout', 'settings', 'plan_draft', 'note',
]

/** The plan as it stands, which proposals are checked against. */
export interface PlanData {
  blocks: Block[]
  weekPlans: WeekPlan[]
  sessionTemplates: SessionTemplate[]
  templateExercises: TemplateExercise[]
  templateSwimSets: TemplateSwimSet[]
  plannedSessions: PlannedSession[]
  exercises: Exercise[]
  settings?: Settings
}

const byId = <T extends { id: string }>(rows: T[], id: string | undefined) => (id ? rows.find((r) => r.id === id) : undefined)

/** What the line points at, stored on the Proposal row. */
export function targetOf(change: ProposalChange): { targetType: ChangeKind; targetId?: string } {
  switch (change.kind) {
    case 'session_gym':
      return { targetType: change.kind, targetId: `${change.plannedSessionId}/${change.templateExerciseId}` }
    case 'session_swim':
      return { targetType: change.kind, targetId: `${change.plannedSessionId}/${change.templateSwimSetId}` }
    case 'template_gym':
      return { targetType: change.kind, targetId: change.templateExerciseId }
    case 'template_swim':
      return { targetType: change.kind, targetId: change.templateSwimSetId ?? change.templateId }
    case 'week':
      return { targetType: change.kind, targetId: change.weekPlanId }
    case 'layout':
      return { targetType: change.kind, targetId: `${change.blockId}/${change.weekType}` }
    default:
      return { targetType: change.kind }
  }
}

/** Keys sorted at every level, so equal values give equal strings. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  )
}

function pick<T extends object>(row: T | undefined, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (!row) return out
  for (const k of keys) {
    const v = (row as Record<string, unknown>)[k]
    if (v !== undefined) out[k] = v
  }
  return out
}

/**
 * The target's current values for the fields the change touches. Stored as `before` when the line is
 * made; a different snapshot at accept time means the plan changed underneath, so the line is stale.
 */
export function snapshot(change: ProposalChange, data: PlanData): unknown {
  switch (change.kind) {
    case 'session_gym': {
      const p = byId(data.plannedSessions, change.plannedSessionId)
      return pick(p?.overrides?.[change.templateExerciseId], Object.keys(change.set))
    }
    case 'session_swim': {
      const p = byId(data.plannedSessions, change.plannedSessionId)
      return pick(p?.swimOverrides?.[change.templateSwimSetId], Object.keys(change.set))
    }
    case 'template_gym':
      return pick(byId(data.templateExercises, change.templateExerciseId), Object.keys(change.set))
    case 'template_swim': {
      if (change.action === 'add') return { count: data.templateSwimSets.filter((s) => s.templateId === change.templateId).length }
      const set = byId(data.templateSwimSets, change.templateSwimSetId)
      return change.action === 'remove' ? pick(set, ['id']) : pick(set, Object.keys(change.set ?? {}))
    }
    case 'week': {
      const w = byId(data.weekPlans, change.weekPlanId)
      return pick(w, [...(change.type !== undefined ? ['type'] : []), ...('notes' in change ? ['notes'] : [])])
    }
    case 'layout': {
      const b = byId(data.blocks, change.blockId)
      return { entries: b?.layouts?.[change.weekType] ?? null }
    }
    case 'settings': {
      const s = data.settings
      const out: Record<string, unknown> = {}
      if (change.threshold) out.threshold = s?.thresholds?.[change.threshold.key] ?? null
      if (change.niggleAdvice) out.niggleAdvice = s?.niggleAdvice ?? null
      if (change.strokeCountStrokes) out.strokeCountStrokes = s?.strokeCountStrokes ?? null
      return out
    }
    case 'plan_draft':
      return { blocks: data.blocks.map((b) => b.id).sort(), templates: data.sessionTemplates.map((t) => t.id).sort() }
    case 'note':
      return {}
  }
}

const isCount = (v: unknown) => v === undefined || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100)
const isAmount = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10000)

function checkNumbers(set: object, counts: string[], amounts: string[]): string[] {
  const issues: string[] = []
  const v = set as Record<string, unknown>
  for (const k of counts) if (!isCount(v[k])) issues.push(`${k} must be a whole number from 0 to 100.`)
  for (const k of amounts) if (!isAmount(v[k])) issues.push(`${k} must be a number of 0 or more.`)
  const min = v.repMin as number | undefined
  const max = v.repMax as number | undefined
  if (min !== undefined && max !== undefined && min > max) issues.push('repMin is above repMax.')
  return issues
}

function plannedOf(data: PlanData, id: string, kind: 'gym' | 'swim'): string[] {
  const p = byId(data.plannedSessions, id)
  if (!p) return [`Planned session ${id} doesn't exist.`]
  const tpl = byId(data.sessionTemplates, p.templateId)
  if (tpl && tpl.kind !== kind) return [`Planned session ${id} isn't a ${kind} session.`]
  return []
}

/** Problems that stop the line being shown as a proposal; empty when it can be. */
export function validateChange(change: ProposalChange, data: PlanData): string[] {
  if (!change || !CHANGE_KINDS.includes(change.kind)) return ['Unknown change.']
  switch (change.kind) {
    case 'session_gym': {
      const issues = plannedOf(data, change.plannedSessionId, 'gym')
      const te = byId(data.templateExercises, change.templateExerciseId)
      const p = byId(data.plannedSessions, change.plannedSessionId)
      if (!te || (p && te.templateId !== p.templateId)) issues.push(`Exercise ${change.templateExerciseId} isn't in that session.`)
      if (!change.set || Object.keys(change.set).length === 0) issues.push('Nothing to change.')
      return [...issues, ...checkNumbers(change.set ?? {}, ['sets', 'repMin', 'repMax', 'targetRir'], ['weightKg'])]
    }
    case 'session_swim': {
      const issues = plannedOf(data, change.plannedSessionId, 'swim')
      const ts = byId(data.templateSwimSets, change.templateSwimSetId)
      const p = byId(data.plannedSessions, change.plannedSessionId)
      if (!ts || (p && ts.templateId !== p.templateId)) issues.push(`Swim exercise ${change.templateSwimSetId} isn't in that session.`)
      if (!change.set || Object.keys(change.set).length === 0) issues.push('Nothing to change.')
      return [...issues, ...checkNumbers(change.set ?? {}, ['reps'], ['distanceM'])]
    }
    case 'template_gym': {
      const issues: string[] = []
      if (!byId(data.templateExercises, change.templateExerciseId)) issues.push(`Exercise ${change.templateExerciseId} doesn't exist.`)
      const extra = Object.keys(change.set ?? {}).filter((k) => !['sets', 'repMin', 'repMax', 'targetRir', 'restS', 'notes'].includes(k))
      if (extra.length) issues.push(`Only the prescription can change within a block, not ${extra.join(', ')}.`)
      if (!change.set || Object.keys(change.set).length === 0) issues.push('Nothing to change.')
      return [...issues, ...checkNumbers(change.set ?? {}, ['sets', 'repMin', 'repMax', 'targetRir'], ['restS'])]
    }
    case 'template_swim': {
      const issues: string[] = []
      const tpl = byId(data.sessionTemplates, change.templateId)
      if (!tpl || tpl.kind !== 'swim') issues.push(`Swim session ${change.templateId} doesn't exist.`)
      if (change.action !== 'add') {
        const ts = byId(data.templateSwimSets, change.templateSwimSetId)
        if (!ts || ts.templateId !== change.templateId) issues.push(`Swim exercise ${change.templateSwimSetId} isn't in that session.`)
      }
      if (change.action !== 'remove' && (!change.set || Object.keys(change.set).length === 0)) issues.push('Nothing to change.')
      if (change.action === 'add' && !change.set?.section) issues.push('A new swim exercise needs a type.')
      if (change.set?.section && !BLOCK_TYPES.includes(change.set.section as never)) issues.push(`Unknown swim exercise type "${change.set.section}".`)
      return [...issues, ...checkNumbers(change.set ?? {}, ['reps'], ['distanceM', 'restS', 'intervalS'])]
    }
    case 'week': {
      const issues: string[] = []
      if (!byId(data.weekPlans, change.weekPlanId)) issues.push(`Week ${change.weekPlanId} doesn't exist.`)
      if (change.type !== undefined && !WEEK_TYPES.includes(change.type)) issues.push(`Unknown week type "${change.type}".`)
      if (change.type === undefined && !('notes' in change)) issues.push('Nothing to change.')
      return issues
    }
    case 'layout': {
      const issues: string[] = []
      if (!byId(data.blocks, change.blockId)) issues.push(`Block ${change.blockId} doesn't exist.`)
      if (!WEEK_TYPES.includes(change.weekType)) issues.push(`Unknown week type "${change.weekType}".`)
      for (const e of change.entries ?? []) {
        if (!byId(data.sessionTemplates, e.templateId)) issues.push(`Session ${e.templateId} doesn't exist.`)
        if (!(Number.isInteger(e.day) && e.day >= 0 && e.day <= 6) || (e.slot !== 'am' && e.slot !== 'pm')) issues.push('A layout entry has no valid day or slot.')
      }
      return issues
    }
    case 'settings': {
      const issues: string[] = []
      if (change.threshold) {
        if (!(change.threshold.key in DEFAULT_THRESHOLDS)) issues.push(`Unknown threshold "${change.threshold.key}".`)
        if (!isAmount(change.threshold.value)) issues.push('A threshold must be a number of 0 or more.')
      }
      if (change.niggleAdvice?.some((a) => !a.area?.trim() || !a.advice?.trim())) issues.push('Each niggle advice needs an area and a text.')
      if (!change.threshold && !change.niggleAdvice && !change.strokeCountStrokes) issues.push('Nothing to change.')
      return issues
    }
    case 'plan_draft':
      return validateDraft(change.draft ?? {}, { blocks: data.blocks, templates: data.sessionTemplates })
    case 'note':
      return []
  }
}

function plannedLabel(data: PlanData, plannedSessionId: string): string {
  const p = byId(data.plannedSessions, plannedSessionId)
  if (!p) return ''
  return ` (${dayShort(p.date)} ${formatDayMonth(p.date)})`
}

function gymTemplate(te: TemplateExercise | undefined, data: PlanData, set: TemplateGymFields) {
  const ex = te && byId(data.exercises, te.exerciseId)
  const unit = ex?.unit ?? 'kg'
  const before = te ? formatTarget(te, unit) : '?'
  const after = te ? formatTarget({ ...te, ...set }, unit) : '?'
  return { name: ex?.name ?? 'Exercise', before, after }
}

/** "Seated row (Mon 7 Dec): 3 × 8 → 3 × 8 @ 62 kg". Uses the current plan, so call it when the line is made. */
export function diffLine(change: ProposalChange, data: PlanData): string {
  switch (change.kind) {
    case 'session_gym': {
      const p = byId(data.plannedSessions, change.plannedSessionId)
      const te = byId(data.templateExercises, change.templateExerciseId)
      const ex = te && byId(data.exercises, te.exerciseId)
      if (!p || !te) return 'Change a gym exercise'
      const unit = ex?.unit ?? 'kg'
      const before = effectivePrescription(te, p)
      const after = effectivePrescription(te, { overrides: { ...p.overrides, [te.id]: { ...p.overrides?.[te.id], ...change.set } } })
      const note = change.set.note !== undefined ? ` · note "${change.set.note}"` : ''
      return `${ex?.name ?? 'Exercise'}${plannedLabel(data, p.id)}: ${formatTarget(before, unit)} → ${formatTarget(after, unit)}${note}`
    }
    case 'session_swim': {
      const p = byId(data.plannedSessions, change.plannedSessionId)
      const ts = byId(data.templateSwimSets, change.templateSwimSetId)
      if (!p || !ts) return 'Change a swim exercise'
      const before = effectiveSwimSet(ts, p.swimOverrides?.[ts.id])
      const after = effectiveSwimSet(ts, { ...p.swimOverrides?.[ts.id], ...change.set })
      const tail = change.set.omit ? 'leave out this week' : formatSwimSet(after) + (after.description !== before.description ? ` · "${after.description}"` : '')
      return `Swim${plannedLabel(data, p.id)}: ${formatSwimSet(before)} → ${tail}`
    }
    case 'template_gym': {
      const g = gymTemplate(byId(data.templateExercises, change.templateExerciseId), data, change.set)
      const tpl = byId(data.sessionTemplates, byId(data.templateExercises, change.templateExerciseId)?.templateId)
      return `${g.name} in ${tpl?.name ?? 'template'}, from now on: ${g.before} → ${g.after}`
    }
    case 'template_swim': {
      const tpl = byId(data.sessionTemplates, change.templateId)
      const ts = byId(data.templateSwimSets, change.templateSwimSetId)
      const name = tpl?.name ?? 'swim'
      if (change.action === 'remove') return `Remove from ${name}: ${ts ? formatSwimSet(ts) : 'a swim exercise'}`
      if (change.action === 'add') {
        const s = { reps: 1, distanceM: 0, stroke: '', ...change.set }
        return `Add to ${name}: ${formatSwimSet(s)}${s.description ? ` · "${s.description}"` : ''}`
      }
      return `${name}, from now on: ${ts ? formatSwimSet(ts) : '?'} → ${ts ? formatSwimSet({ ...ts, ...change.set }) : '?'}`
    }
    case 'week': {
      const w = byId(data.weekPlans, change.weekPlanId)
      const parts: string[] = []
      if (change.type !== undefined) parts.push(`${w ? WEEK_TYPE_LABEL[w.type] : '?'} → ${WEEK_TYPE_LABEL[change.type]} week`)
      if ('notes' in change) parts.push(`note "${change.notes ?? ''}"`)
      return `Week ${w?.weekNo ?? '?'}${w ? ` (from ${formatDayMonth(w.startDate)})` : ''}: ${parts.join(', ')}`
    }
    case 'layout': {
      const b = byId(data.blocks, change.blockId)
      return `${b?.name ?? 'Block'}: new ${WEEK_TYPE_LABEL[change.weekType].toLowerCase()} week layout, ${change.entries.length} session${change.entries.length === 1 ? '' : 's'}; weeks not started are updated`
    }
    case 'settings': {
      const parts: string[] = []
      if (change.threshold) {
        const key = change.threshold.key as ThresholdKey
        const now = data.settings?.thresholds?.[key] ?? DEFAULT_THRESHOLDS[key]
        parts.push(`${change.threshold.key}: ${now} → ${change.threshold.value}`)
      }
      if (change.niggleAdvice) {
        const now = data.settings?.niggleAdvice ?? DEFAULT_NIGGLE_ADVICE
        parts.push(`niggle advice: ${now.length} → ${change.niggleAdvice.map((a) => `${a.area}: ${a.advice}`).join('; ')}`)
      }
      if (change.strokeCountStrokes) {
        const now = data.settings?.strokeCountStrokes ?? DEFAULT_STROKE_COUNT_STROKES
        parts.push(`stroke count checks: ${now.join(', ')} → ${change.strokeCountStrokes.join(', ')}`)
      }
      return `Settings: ${parts.join(' · ')}`
    }
    case 'plan_draft':
      return previewDraft(change.draft).join(' · ') || 'Add to the plan'
    case 'note':
      return 'Note (no plan change)'
  }
}

/** A proposal line as the coach returns it (the structured output's `proposals[]`). */
export interface CoachLine {
  change: ProposalChange
  rationale: string
  evidence_grade: EvidenceGrade
  source: 'literature' | 'data'
  evidence_ids?: string[]
  signals?: ProposalSignal[]
  check?: string
}

const GRADES: EvidenceGrade[] = ['S', 'M', 'L', 'C', 'J']

export interface CheckedLine {
  line: CoachLine
  /** Shown to the user next to the line; the line still appears. */
  warnings: string[]
  /** The line can't be shown as a proposal. */
  issues: string[]
}

/**
 * The §9.2 rules on top of the change check: a rationale and a grade; literature needs evidence ids
 * from the ones sent (others are dropped as unverified citations, COACH-4); weak evidence needs a
 * measurable check. A literature line left with no ids falls back to the athlete's data.
 */
export function checkLine(line: CoachLine, data: PlanData, sentEvidenceIds: string[]): CheckedLine {
  const issues = validateChange(line.change, data)
  const warnings: string[] = []
  if (!line.rationale?.trim()) issues.push('No rationale.')
  if (!GRADES.includes(line.evidence_grade)) issues.push(`Unknown evidence grade "${line.evidence_grade}".`)
  const ids = line.evidence_ids ?? []
  const known = ids.filter((id) => sentEvidenceIds.includes(id))
  const unknown = ids.filter((id) => !sentEvidenceIds.includes(id))
  if (unknown.length) warnings.push(`Unverified citation dropped: ${unknown.join(', ')}`)
  let source = line.source === 'literature' ? 'literature' : 'data'
  if (source === 'literature' && known.length === 0) {
    source = 'data'
    warnings.push('No verified evidence cited, so this rests on your data or judgement.')
  }
  const weak = line.evidence_grade === 'L' || line.evidence_grade === 'J'
  if (weak && line.change?.kind !== 'note' && !line.check?.trim()) warnings.push('Weak evidence and no check given: treat it as an experiment.')
  return { line: { ...line, source: source as CoachLine['source'], evidence_ids: known }, warnings, issues }
}
