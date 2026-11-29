// A test session's tests are the user's (PLAN-8, `TemplateTest` rows); these are helpers over them.
// The battery that used to be built in is the starter's (lib/starterPlan.ts).
import type { TemplateTest } from '../db/types'

/** One test of a test session, as entry, checklist and metrics read it. */
export type TestDef = TemplateTest

/** In the session's order. */
export function sortTests<T extends { order: number }>(tests: T[]): T[] {
  return [...tests].sort((a, b) => a.order - b.order)
}

/** The tests of one test session, in order. */
export function testsOf(tests: TestDef[], templateId: string): TestDef[] {
  return sortTests(tests.filter((t) => t.templateId === templateId))
}

/** The dashboard line for a test session: its tests, or a note that there are none yet. */
export function testsLine(tests: TestDef[], templateId: string): string {
  return batteryLine(testsOf(tests, templateId)) || 'Tests not set yet'
}

/** "15 m Free ×3 · 15 m Breast ×3 · 50 Free · 50 Breast", for the dashboard card. */
export function batteryLine(tests: TestDef[]): string {
  return sortTests(tests)
    .map((t) => (t.attempts > 1 ? `${t.label} ×${t.attempts}` : t.label))
    .join(' · ')
}

/** "25, 50 75" → [25, 50, 75]: positive numbers, in the order typed. */
export function parseNumberList(text?: string): number[] {
  return (text ?? '')
    .split(/[\s,;]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0)
}

/** "push, turn" → ['push', 'turn']. */
export function parseLabels(text?: string): string[] {
  return (text ?? '')
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean)
}

/** Lengths typed as numbers, "1, 8" → ['L1', 'L8']. */
export function parseLengths(text?: string): string[] {
  return parseNumberList(text).map((n) => `L${Math.round(n)}`)
}

/** ['L1', 'L8'] → "1, 8"; other labels are shown as they are. */
export function formatLengths(labels?: string[]): string {
  return (labels ?? []).map((l) => (/^L\d+$/.test(l) ? l.slice(1) : l)).join(', ')
}

/** An empty list is stored as nothing. */
export const listOrUndefined = <T,>(list: T[]): T[] | undefined => (list.length ? list : undefined)
