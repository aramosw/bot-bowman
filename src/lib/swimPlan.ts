// Planned swim sets for one session: the template, with this week's changes applied (SWIM-1).
import type { PlannedSession, SwimSection, SwimSetOverride, TemplateSwimSet } from '../db/types'
import { formatSwimTime } from './swimTime'

export const SECTIONS: SwimSection[] = ['warmup', 'technique', 'speed', 'main', 'kick', 'cooldown']

export const SECTION_LABEL: Record<SwimSection, string> = {
  warmup: 'Warm-up',
  technique: 'Technique',
  speed: 'Speed',
  main: 'Main',
  kick: 'Kick',
  cooldown: 'Cool-down',
}

export const STROKES = ['free', 'breast', 'back', 'fly', 'IM', 'choice'] as const

/** Speed and main sets are logged rep by rep or as a summary; the rest "as planned" (SWIM-4). */
export function isDetailedSection(section: SwimSection): boolean {
  return section === 'speed' || section === 'main'
}

export interface PlannedSwimSet extends TemplateSwimSet {
  /** True when this planned session changes the template set. */
  overridden: boolean
}

export function effectiveSwimSet(set: TemplateSwimSet, override?: SwimSetOverride): PlannedSwimSet {
  const o = override ?? {}
  const has = (k: keyof SwimSetOverride) => o[k] !== undefined && o[k] !== ''
  return {
    ...set,
    reps: has('reps') ? o.reps! : set.reps,
    distanceM: has('distanceM') ? o.distanceM! : set.distanceM,
    description: has('description') ? o.description! : set.description,
    target: has('target') ? o.target : set.target,
    overridden: (['reps', 'distanceM', 'description', 'target'] as const).some(has),
  }
}

/** The template's sets in order, with overrides applied and sets omitted this week left out. */
export function plannedSwimSets(
  planned: Pick<PlannedSession, 'templateId' | 'swimOverrides'>,
  sets: TemplateSwimSet[],
): PlannedSwimSet[] {
  return sets
    .filter((s) => s.templateId === planned.templateId && !planned.swimOverrides?.[s.id]?.omit)
    .sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || a.order - b.order)
    .map((s) => effectiveSwimSet(s, planned.swimOverrides?.[s.id]))
}

/** "12 × 50 m breast", "300 m free" */
export function formatVolume(set: Pick<TemplateSwimSet, 'reps' | 'distanceM' | 'stroke'>): string {
  const stroke = set.stroke ? ` ${set.stroke}` : ''
  return set.reps > 1 ? `${set.reps} × ${set.distanceM} m${stroke}` : `${set.distanceM} m${stroke}`
}

/** "12 × 50 m breast · 20 s rest · RPE 6–7" */
export function formatSwimSet(set: Pick<TemplateSwimSet, 'reps' | 'distanceM' | 'stroke' | 'restS' | 'intervalS' | 'target'>): string {
  const parts = [formatVolume(set)]
  if (set.intervalS) parts.push(`@ ${formatSwimTime(set.intervalS)}`)
  else if (set.restS) parts.push(`${set.restS} s rest`)
  if (set.target) parts.push(set.target)
  return parts.join(' · ')
}

export function totalDistance(sets: Array<Pick<TemplateSwimSet, 'reps' | 'distanceM'>>): number {
  return sets.reduce((sum, s) => sum + s.reps * s.distanceM, 0)
}

/** Key lines for a session card (DASH-3): speed and main sets, then the other sections. */
export function swimLines(
  planned: Pick<PlannedSession, 'templateId' | 'swimOverrides'>,
  sets: TemplateSwimSet[],
): string[] {
  const list = plannedSwimSets(planned, sets)
  if (list.length === 0) return []
  const lines = list
    .filter((s) => isDetailedSection(s.section))
    .map((s) => `${SECTION_LABEL[s.section]}: ${formatVolume(s)}`)
  const others = SECTIONS.filter((sec) => !isDetailedSection(sec) && list.some((s) => s.section === sec))
  if (others.length) lines.push(`+ ${others.map((s) => SECTION_LABEL[s].toLowerCase()).join(', ')}`)
  lines.push(`≈ ${totalDistance(list).toLocaleString('en-GB')} m`)
  return lines
}
