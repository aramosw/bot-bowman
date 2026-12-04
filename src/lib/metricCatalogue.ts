// The derived test metrics the user can choose (TEST-6): each kind is tied to a stroke and names the
// tests it needs, so the Plan tab can say which are missing. The values are worked out in testMetrics.ts.
import type { SessionTemplate, TemplateTest, TestMetricDef } from '../db/types'

export type MetricDef = TestMetricDef
export type MetricKind = MetricDef['kind']

/** The kinds on offer, in the order the Add Metric select lists them. */
export const METRIC_KINDS: Array<{ kind: MetricKind; name: string }> = [
  { kind: 'aerobicIndex', name: '200 ÷ 50 Pace Ratio' },
  { kind: 'css', name: 'CSS' },
  { kind: 'cssShort', name: 'CSS (200 + 100)' },
]

export const METRIC_STROKES = ['free', 'breast', 'back', 'fly', 'IM'] as const

/** What the app showed before metrics could be chosen: CSS and the breaststroke 200 ÷ 50 pace ratio. */
export const DEFAULT_METRICS: MetricDef[] = [
  { id: 'css-free', kind: 'css', stroke: 'free' },
  { id: 'aerobicIndex-breast', kind: 'aerobicIndex', stroke: 'breast' },
]

export const metricId = (kind: MetricKind, stroke: string): string => `${kind}-${stroke}`

/** "free" → "Free"; "IM" stays. */
export function strokeName(stroke: string): string {
  return stroke === 'IM' ? 'IM' : stroke.charAt(0).toUpperCase() + stroke.slice(1)
}

/** "CSS" for freestyle, "Breast CSS" otherwise; "CSS (200 + 100)"; "Free 200 ÷ 50 Pace Ratio". */
export function metricLabel(def: Pick<MetricDef, 'kind' | 'stroke'>): string {
  const prefix = def.stroke === 'free' ? '' : `${strokeName(def.stroke)} `
  if (def.kind === 'css') return `${prefix}CSS`
  if (def.kind === 'cssShort') return `${prefix}CSS (200 + 100)`
  // Stored as 'aerobicIndex', its first name; the ratio says what it is.
  return `${strokeName(def.stroke)} 200 ÷ 50 Pace Ratio`
}

export interface MetricNeed {
  distanceM: number
  stroke: string
  /** "200 Free", as a test is named. */
  label: string
}

const need = (distanceM: number, stroke: string): MetricNeed => ({ distanceM, stroke, label: `${distanceM} ${strokeName(stroke)}` })

/**
 * The swims a metric is worked out from, in the order its formula takes them.
 * - CSS = 200 / (T400 − T200).
 * - CSS (200 + 100) = 100 / (T200 − T100): runs faster than the 400 + 200 CSS, so the two stay apart.
 * - 200 ÷ 50 pace ratio = (T200 ÷ 4) ÷ best 50.
 */
export function metricNeeds(def: Pick<MetricDef, 'kind' | 'stroke'>): MetricNeed[] {
  if (def.kind === 'css') return [need(400, def.stroke), need(200, def.stroke)]
  if (def.kind === 'cssShort') return [need(200, def.stroke), need(100, def.stroke)]
  return [need(200, def.stroke), need(50, def.stroke)]
}

/** Whether a test is the swim a metric needs: same stroke and distance, whatever it's called. */
export function meetsNeed(test: TemplateTest, n: MetricNeed): boolean {
  return test.kind === 'swim' && test.stroke === n.stroke && test.distanceM === n.distanceM
}

export interface MetricCoverage {
  def: MetricDef
  needs: Array<{ need: MetricNeed; sessions: SessionTemplate[] }>
  /** True when every test it needs is in some test session. */
  covered: boolean
}

/** For each metric, the test sessions (not archived) holding each test it needs; none means it's missing. */
export function metricCoverage(defs: MetricDef[], templates: SessionTemplate[], tests: TemplateTest[]): MetricCoverage[] {
  const sessions = templates.filter((t) => t.kind === 'test' && !t.archived)
  return defs.map((def) => {
    const needs = metricNeeds(def).map((n) => ({
      need: n,
      sessions: sessions.filter((s) => tests.some((t) => t.templateId === s.id && meetsNeed(t, n))),
    }))
    return { def, needs, covered: needs.every((n) => n.sessions.length > 0) }
  })
}
